const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const preferences = db.collection('news_push_preferences')

const ALLOWED_TYPES = ['world', 'business', 'technology', 'climate', 'culture']
const DEFAULT_TYPES = ['world', 'business', 'technology']
const DEFAULT_PUSH_TIME = '08:00'

function normalizeCategories(categories) {
  if (!Array.isArray(categories)) {
    return DEFAULT_TYPES
  }

  const normalized = categories.filter(type => ALLOWED_TYPES.indexOf(type) !== -1)
  return normalized.length ? normalized : DEFAULT_TYPES
}

function normalizePushTime(pushTime) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(pushTime) ? pushTime : DEFAULT_PUSH_TIME
}

async function getPreference(openid) {
  const result = await preferences.where({
    _openid: openid
  }).limit(1).get()

  return result.data && result.data.length ? result.data[0] : null
}

async function savePreference(openid, preference) {
  const now = db.serverDate()
  const document = {
    categories: normalizeCategories(preference.categories),
    pushTime: normalizePushTime(preference.pushTime),
    enabled: preference.enabled !== false,
    subscriptionAccepted: preference.subscriptionAccepted === true,
    updatedAt: now
  }

  const existed = await getPreference(openid)
  if (existed) {
    await preferences.doc(existed._id).update({
      data: document
    })
    return {
      ...existed,
      ...document
    }
  }

  const addResult = await preferences.add({
    data: {
      _openid: openid,
      ...document,
      createdAt: now,
      lastPushDate: ''
    }
  })

  return {
    _id: addResult._id,
    ...document,
    lastPushDate: ''
  }
}

exports.main = async (event) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  if (!openid) {
    return {
      ok: false,
      message: 'missing openid'
    }
  }

  if (event.action === 'get') {
    return {
      ok: true,
      preference: await getPreference(openid)
    }
  }

  const preference = await savePreference(openid, event.preference || {})
  return {
    ok: true,
    preference
  }
}
