const config = require('../../config')
const localAgentNews = require('../../data/agent-news.json')

const CATEGORY_OPTIONS = [
  {
    id: 'world',
    name: '国际要闻',
    description: '外交、安全、国际组织和全球突发事件'
  },
  {
    id: 'business',
    name: '国际财经',
    description: '全球市场、贸易、能源和跨境供应链'
  },
  {
    id: 'technology',
    name: '科技趋势',
    description: 'AI、芯片、网络安全和大型科技公司动态'
  },
  {
    id: 'climate',
    name: '气候环境',
    description: '气候政策、极端天气、能源转型和环保行动'
  },
  {
    id: 'culture',
    name: '文化社会',
    description: '教育、公共卫生、社会议题和文化交流'
  }
]

const DEFAULT_SELECTED_TYPES = ['world', 'business', 'technology']
const STORAGE_KEY = 'newsPushPreference'

function buildCategories(selectedTypeIds) {
  return CATEGORY_OPTIONS.map(item => ({
    ...item,
    checked: selectedTypeIds.indexOf(item.id) !== -1
  }))
}

function getTypeName(typeId) {
  const category = CATEGORY_OPTIONS.find(item => item.id === typeId)
  return category ? category.name : typeId
}

function formatDateTime(value) {
  if (!value) {
    return ''
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  const pad = number => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

Page({
  data: {
    categories: buildCategories(DEFAULT_SELECTED_TYPES),
    selectedTypeIds: DEFAULT_SELECTED_TYPES,
    pushTime: '08:00',
    loading: false,
    saving: false,
    newsFeed: localAgentNews,
    selectedNews: [],
    lastUpdatedText: '暂无'
  },

  onLoad() {
    this.applyNewsFeed(localAgentNews)
    this.loadSavedPreference()
    this.refreshPreview()
  },

  onPullDownRefresh() {
    this.refreshPreview().finally(() => {
      wx.stopPullDownRefresh()
    })
  },

  handleCategoryChange(event) {
    const selectedTypeIds = event.detail.value
    this.setData({
      selectedTypeIds,
      categories: buildCategories(selectedTypeIds)
    })
    this.updateSelectedNews()
  },

  handleTimeChange(event) {
    this.setData({
      pushTime: event.detail.value
    })
  },

  selectAllCategories() {
    const selectedTypeIds = CATEGORY_OPTIONS.map(item => item.id)
    this.setData({
      selectedTypeIds,
      categories: buildCategories(selectedTypeIds)
    })
    this.updateSelectedNews()
  },

  clearCategories() {
    this.setData({
      selectedTypeIds: [],
      categories: buildCategories([])
    })
    this.updateSelectedNews()
  },

  async loadSavedPreference() {
    const localPreference = wx.getStorageSync(STORAGE_KEY)
    if (localPreference) {
      this.applyPreference(localPreference)
    }

    try {
      const result = await wx.cloud.callFunction({
        name: 'saveNewsPreference',
        data: { action: 'get' }
      })
      const preference = result.result && result.result.preference
      if (preference) {
        this.applyPreference(preference)
      }
    } catch (error) {
      // 云函数未部署时仍允许用户查看本地 Agent 新闻预览。
      console.warn('load preference failed', error)
    }
  },

  applyPreference(preference) {
    const selectedTypeIds = Array.isArray(preference.categories) && preference.categories.length
      ? preference.categories
      : DEFAULT_SELECTED_TYPES

    this.setData({
      selectedTypeIds,
      categories: buildCategories(selectedTypeIds),
      pushTime: preference.pushTime || '08:00'
    })
    this.updateSelectedNews()
  },

  async refreshPreview() {
    this.setData({ loading: true })

    try {
      const db = wx.cloud.database()
      const result = await db.collection('agent_news_daily')
        .orderBy('publishedAt', 'desc')
        .limit(1)
        .get()

      if (result.data && result.data.length) {
        this.applyNewsFeed(result.data[0])
        return
      }
    } catch (error) {
      console.warn('load cloud news failed, fallback to local feed', error)
    } finally {
      this.setData({ loading: false })
    }

    this.applyNewsFeed(localAgentNews)
  },

  applyNewsFeed(feed) {
    this.setData({
      newsFeed: feed || localAgentNews,
      lastUpdatedText: formatDateTime((feed || localAgentNews).publishedAt) || '暂无'
    })
    this.updateSelectedNews()
  },

  updateSelectedNews() {
    const selectedTypeIds = this.data.selectedTypeIds
    const items = this.data.newsFeed && Array.isArray(this.data.newsFeed.items)
      ? this.data.newsFeed.items
      : []

    const selectedNews = items
      .filter(item => selectedTypeIds.indexOf(item.type) !== -1)
      .map(item => ({
        ...item,
        typeName: getTypeName(item.type),
        publishedAtText: formatDateTime(item.publishedAt)
      }))

    this.setData({ selectedNews })
  },

  async saveSettings() {
    if (!this.data.selectedTypeIds.length) {
      wx.showToast({
        title: '请至少选择一类新闻',
        icon: 'none'
      })
      return
    }

    this.setData({ saving: true })

    try {
      const subscriptionAccepted = await this.requestSubscription()
      const preference = {
        categories: this.data.selectedTypeIds,
        pushTime: this.data.pushTime,
        enabled: true,
        subscriptionAccepted
      }

      await wx.cloud.callFunction({
        name: 'saveNewsPreference',
        data: {
          action: 'save',
          preference
        }
      })

      wx.setStorageSync(STORAGE_KEY, preference)
      wx.showToast({
        title: '已保存',
        icon: 'success'
      })
    } catch (error) {
      console.error('save preference failed', error)
      wx.showToast({
        title: '保存失败，请稍后重试',
        icon: 'none'
      })
    } finally {
      this.setData({ saving: false })
    }
  },

  requestSubscription() {
    if (!config.subscribeTemplateId) {
      wx.showToast({
        title: '请先配置订阅模板ID',
        icon: 'none'
      })
      return Promise.resolve(false)
    }

    return new Promise(resolve => {
      wx.requestSubscribeMessage({
        tmplIds: [config.subscribeTemplateId],
        success: result => {
          resolve(result[config.subscribeTemplateId] === 'accept')
        },
        fail: error => {
          console.warn('request subscribe message failed', error)
          resolve(false)
        }
      })
    })
  }
})
