const config = require('./config')

App({
  globalData: {
    cloudEnvId: config.cloudEnvId
  },

  onLaunch() {
    if (!wx.cloud) {
      wx.showModal({
        title: '基础库版本过低',
        content: '请使用支持云开发的微信版本打开小程序。',
        showCancel: false
      })
      return
    }

    wx.cloud.init({
      env: config.cloudEnvId || undefined,
      traceUser: true
    })
  }
})
