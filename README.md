# userweb

> A Vue.js project

## WeChat Mini Program: Daily International News Push

The mini program implementation lives in `miniprogram/`, with cloud functions in `cloudfunctions/`.

- Users can choose international news categories and a daily push time.
- `saveNewsPreference` stores each user's push preferences.
- `pushDailyNews` runs on a timer and sends WeChat subscribe messages with Cursor Agent curated news.
- Cursor Agent updates `miniprogram/data/agent-news.json`; run `npm run validate:agent-news` after updates.

See `miniprogram/README.md` for deployment details.

## Build Setup

``` bash
# install dependencies
npm install

# serve with hot reload at localhost:8080
npm run dev

# build for production with minification
npm run build

# build for production and view the bundle analyzer report
npm run build --report
```

For a detailed explanation on how things work, check out the [guide](http://vuejs-templates.github.io/webpack/) and [docs for vue-loader](http://vuejs.github.io/vue-loader).
