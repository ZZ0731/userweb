# 国际新闻每日推送小程序

本目录提供一个微信小程序功能模块，用于每天按用户勾选的类型推送国际新闻。

## 功能

- 用户在 `pages/news-settings/index` 勾选新闻类型。
- 用户选择每日推送时间并授权订阅消息。
- `saveNewsPreference` 云函数保存用户偏好到 `news_push_preferences` 集合。
- `pushDailyNews` 云函数每 10 分钟触发一次，命中用户推送时间后发送当天订阅消息。
- Cursor Agent 每天更新 `miniprogram/data/agent-news.json`，并可同步到云数据库 `agent_news_daily` 集合。

## 部署配置

1. 在微信开发者工具中打开仓库根目录。
2. 将 `miniprogram/config.js` 中的 `cloudEnvId` 替换为云开发环境 ID。
3. 将 `subscribeTemplateId` 替换为订阅消息模板 ID。
4. 给 `pushDailyNews` 云函数配置环境变量：
   - `NEWS_SUBSCRIBE_TEMPLATE_ID`: 同一个订阅消息模板 ID。
5. 上传并部署云函数：
   - `cloudfunctions/saveNewsPreference`
   - `cloudfunctions/pushDailyNews`
6. 创建云数据库集合：
   - `news_push_preferences`
   - `agent_news_daily`

## 订阅消息模板字段

默认推送函数使用以下字段：

- `thing1`: 新闻标题
- `thing2`: 新闻类型与条数
- `time3`: 推送日期
- `thing4`: 新闻摘要
- `thing5`: 生成来源

如果实际模板字段不同，请在 `cloudfunctions/pushDailyNews/index.js` 的 `buildTemplateData` 中调整字段名。

## Cursor Agent 每日采集约定

Agent 每天更新 `miniprogram/data/agent-news.json`，字段格式如下：

```json
{
  "date": "2026-06-04",
  "generatedBy": "cursor-agent",
  "publishedAt": "2026-06-04T06:00:00Z",
  "items": [
    {
      "id": "world-diplomacy-20260604-001",
      "type": "world",
      "title": "新闻标题",
      "summary": "一句话摘要",
      "sourceName": "来源名称",
      "sourceUrl": "https://example.com/news",
      "publishedAt": "2026-06-04T02:30:00Z"
    }
  ]
}
```

允许的 `type` 值：

- `world`
- `business`
- `technology`
- `climate`
- `culture`

更新后运行：

```bash
npm run validate:agent-news
```

如需云函数推送最新内容，请把同样结构的数据写入 `agent_news_daily` 集合。
