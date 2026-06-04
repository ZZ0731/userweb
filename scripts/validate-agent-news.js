const fs = require('fs')
const path = require('path')

const allowedTypes = new Set(['world', 'business', 'technology', 'climate', 'culture'])
const defaultFile = path.join(__dirname, '..', 'miniprogram', 'data', 'agent-news.json')
const file = process.argv[2] ? path.resolve(process.argv[2]) : defaultFile

function fail(message) {
  console.error(`agent-news validation failed: ${message}`)
  process.exit(1)
}

function assertString(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    fail(`${field} must be a non-empty string`)
  }
}

function assertDateLike(value, field) {
  assertString(value, field)
  if (Number.isNaN(new Date(value).getTime())) {
    fail(`${field} must be parseable as a date`)
  }
}

function assertUrl(value, field) {
  assertString(value, field)
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol)) {
      fail(`${field} must use http or https`)
    }
  } catch (error) {
    fail(`${field} must be a valid URL`)
  }
}

if (!fs.existsSync(file)) {
  fail(`file not found: ${file}`)
}

let feed
try {
  feed = JSON.parse(fs.readFileSync(file, 'utf8'))
} catch (error) {
  fail(`invalid JSON: ${error.message}`)
}

assertString(feed.date, 'date')
assertDateLike(feed.publishedAt, 'publishedAt')

if (!Array.isArray(feed.items) || !feed.items.length) {
  fail('items must be a non-empty array')
}

const ids = new Set()
feed.items.forEach((item, index) => {
  const prefix = `items[${index}]`
  assertString(item.id, `${prefix}.id`)
  if (ids.has(item.id)) {
    fail(`${prefix}.id must be unique`)
  }
  ids.add(item.id)

  if (!allowedTypes.has(item.type)) {
    fail(`${prefix}.type must be one of: ${Array.from(allowedTypes).join(', ')}`)
  }

  assertString(item.title, `${prefix}.title`)
  assertString(item.summary, `${prefix}.summary`)
  assertString(item.sourceName, `${prefix}.sourceName`)
  assertUrl(item.sourceUrl, `${prefix}.sourceUrl`)
  assertDateLike(item.publishedAt, `${prefix}.publishedAt`)
})

console.log(`agent-news validation passed: ${feed.items.length} items`)
