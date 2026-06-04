const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const preferences = db.collection('news_push_preferences')
const agentNews = db.collection('agent_news_daily')

const PAGE_PATH = 'pages/news-settings/index'
const CATEGORY_NAMES = {
  world: '国际要闻',
  business: '国际财经',
  technology: '科技趋势',
  climate: '气候环境',
  culture: '文化社会'
}

function pad(number) {
  return String(number).padStart(2, '0')
}

function getChinaTimeParts(input) {
  const date = input ? new Date(input) : new Date()
  const chinaDate = new Date(date.getTime() + 8 * 60 * 60 * 1000)

  return {
    date: [
      chinaDate.getUTCFullYear(),
      pad(chinaDate.getUTCMonth() + 1),
      pad(chinaDate.getUTCDate())
    ].join('-'),
    minutes: chinaDate.getUTCHours() * 60 + chinaDate.getUTCMinutes(),
    time: `${pad(chinaDate.getUTCHours())}:${pad(chinaDate.getUTCMinutes())}`
  }
}

function parseMinutes(pushTime) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(pushTime || '')) {
    return 8 * 60
  }

  const parts = pushTime.split(':')
  return Number(parts[0]) * 60 + Number(parts[1])
}

function shouldSend(preference, nowParts, force) {
  if (force) {
    return true
  }

  if (preference.lastPushDate === nowParts.date) {
    return false
  }

  const scheduledMinutes = parseMinutes(preference.pushTime)
  const minutesAfterSchedule = nowParts.minutes - scheduledMinutes
  return minutesAfterSchedule >= 0 && minutesAfterSchedule < 10
}

function clip(value, maxLength) {
  const text = String(value || '').trim()
  if (text.length <= maxLength) {
    return text
  }

  return `${text.slice(0, maxLength - 1)}…`
}

function normalizeFeed(feed) {
  if (!feed || !Array.isArray(feed.items)) {
    return null
  }

  return {
    ...feed,
    items: feed.items.filter(item => item && item.type && item.title && item.summary)
  }
}

async function loadLatestNews(event) {
  const eventFeed = normalizeFeed(event.newsFeed)
  if (eventFeed) {
    return eventFeed
  }

  const result = await agentNews.orderBy('publishedAt', 'desc').limit(1).get()
  return result.data && result.data.length ? normalizeFeed(result.data[0]) : null
}

function selectNewsForPreference(feed, preference) {
  const categories = Array.isArray(preference.categories) ? preference.categories : []
  return feed.items.filter(item => categories.indexOf(item.type) !== -1)
}

function buildTemplateData(newsItems, feed, nowParts) {
  const first = newsItems[0]
  const categoryNames = Array.from(new Set(newsItems.map(item => CATEGORY_NAMES[item.type] || item.type)))

  return {
    thing1: {
      value: clip(first.title, 20)
    },
    thing2: {
      value: clip(`${categoryNames.join('/')}，共${newsItems.length}条`, 20)
    },
    time3: {
      value: nowParts.date
    },
    thing4: {
      value: clip(first.summary, 20)
    },
    thing5: {
      value: clip(feed.generatedBy || 'cursor-agent', 20)
    }
  }
}

async function listPreferences() {
  const all = []
  const limit = 100
  let offset = 0

  while (true) {
    const result = await preferences.where({
      enabled: true,
      subscriptionAccepted: true
    }).skip(offset).limit(limit).get()

    all.push(...result.data)
    if (result.data.length < limit) {
      return all
    }

    offset += limit
  }
}

async function markPushResult(preference, data) {
  await preferences.doc(preference._id).update({
    data: {
      ...data,
      updatedAt: db.serverDate()
    }
  })
}

async function sendToPreference(preference, feed, templateId, nowParts, force) {
  if (!shouldSend(preference, nowParts, force)) {
    return { status: 'skipped' }
  }

  const newsItems = selectNewsForPreference(feed, preference)
  if (!newsItems.length) {
    return { status: 'no_news' }
  }

  const topNewsItems = newsItems.slice(0, 5)

  try {
    await cloud.openapi.subscribeMessage.send({
      touser: preference._openid,
      templateId,
      page: PAGE_PATH,
      lang: 'zh_CN',
      data: buildTemplateData(topNewsItems, feed, nowParts)
    })

    await markPushResult(preference, {
      lastPushDate: nowParts.date,
      lastPushAt: db.serverDate(),
      lastPushStatus: 'sent',
      lastPushNewsIds: topNewsItems.map(item => item.id || item.title)
    })

    return { status: 'sent' }
  } catch (error) {
    await markPushResult(preference, {
      lastPushDate: nowParts.date,
      lastPushAt: db.serverDate(),
      lastPushStatus: 'failed',
      lastPushError: error.errMsg || error.message || String(error)
    })

    return {
      status: 'failed',
      error: error.errMsg || error.message || String(error)
    }
  }
}

exports.main = async (event = {}) => {
  const templateId = event.templateId || process.env.NEWS_SUBSCRIBE_TEMPLATE_ID
  if (!templateId) {
    return {
      ok: false,
      message: 'missing NEWS_SUBSCRIBE_TEMPLATE_ID'
    }
  }

  const feed = await loadLatestNews(event)
  if (!feed || !feed.items.length) {
    return {
      ok: false,
      message: 'no agent news found'
    }
  }

  const nowParts = getChinaTimeParts(event.now)
  const users = await listPreferences()
  const summary = {
    sent: 0,
    failed: 0,
    skipped: 0,
    no_news: 0
  }
  const failures = []

  for (const preference of users) {
    const result = await sendToPreference(preference, feed, templateId, nowParts, event.force === true)
    summary[result.status] = (summary[result.status] || 0) + 1

    if (result.status === 'failed') {
      failures.push({
        openid: preference._openid,
        error: result.error
      })
    }
  }

  return {
    ok: true,
    now: nowParts.time,
    date: nowParts.date,
    feedDate: feed.date || feed.publishedAt || '',
    totalUsers: users.length,
    summary,
    failures
  }
}
