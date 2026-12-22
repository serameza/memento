// Compares locales/*.json with the code and with English, the reference:
//   node scripts/check-locales.mjs           lists the problems, and fails when there are any
//   node scripts/check-locales.mjs --prune   also deletes the keys that nothing uses
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const LOCALES = 'locales'
const SOURCES = ['app', 'components', 'context', 'hooks', 'lib', 'types']
/** Read as a block by lib/publish/article-labels.ts. */
const WHOLE_SECTIONS = ['publicArticle.']
const PLURAL = /_(zero|one|two|few|many|other)$/
const prune = process.argv.includes('--prune')

function flatten(node, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object') flatten(value, path, out)
    else out.set(path, value)
  }
  return out
}

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : []
  })
}

function removeKey(node, [head, ...rest]) {
  if (rest.length === 0) delete node[head]
  else if (node[head]) {
    removeKey(node[head], rest)
    if (Object.keys(node[head]).length === 0) delete node[head]
  }
}

/** Arabic, Polish and Russian have more plural forms than English. */
const inEnglish = (key) =>
  english.has(key) || (PLURAL.test(key) && english.has(key.replace(PLURAL, '_other')))

const placeholders = (text) => (String(text).match(/\{\w+\}/g) ?? []).sort().join()

const code = SOURCES.flatMap(sourceFiles).map((path) => ({
  path,
  text: readFileSync(path, 'utf8'),
}))
const english = flatten(JSON.parse(readFileSync(join(LOCALES, 'en.json'), 'utf8')))

// A key counts as used when it is written in full somewhere, or can be built from a template:
// `agents.status.${status}`, or `${base}.title` in a file that holds the string 'agents.help'.
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const literals = new Set()
const patterns = new Set()
const unknown = []
for (const { path, text } of code) {
  const dotted = [...text.matchAll(/['"`]([A-Za-z][\w-]*(?:\.[\w-]+)*\.?)['"`]/g)].map(
    ([, key]) => key,
  )
  dotted.filter((key) => key.includes('.')).forEach((key) => literals.add(key))
  dotted.filter((key) => key.endsWith('.')).forEach((key) => patterns.add(`${escape(key)}[\\w.-]+`))
  for (const [, template] of text.matchAll(/`([\w.${-][^`\s]*\$?\{[^`\n]*)`/g)) {
    const [head, ...rest] = template.split(/\$\{[^}]*\}/)
    const tail = rest.map((part) => `[\\w.-]+${escape(part)}`).join('')
    if (/^[A-Za-z][\w-]*\./.test(head)) patterns.add(escape(head) + tail)
    else if (!head && /^[\w.-]*$/.test(rest.join(''))) {
      const suffix = tail.slice('[\\w.-]+'.length)
      dotted
        .filter(
          (key) => key.includes('.') && [...english.keys()].some((full) => full.startsWith(key)),
        )
        .forEach((key) => patterns.add(escape(key) + suffix))
    }
  }
  for (const [, key] of text.matchAll(/\bt\(\s*['"]([\w-]+(?:\.[\w-]+)+)['"]/g)) {
    if (!english.has(key)) unknown.push(`${key} (${path})`)
  }
  // countLabel(t, 'x.accounts', n) reads x.accountsOne or x.accountsOther.
  for (const [, base] of text.matchAll(/\bcountLabel\(\s*t,\s*'([\w.-]+)'/g)) {
    for (const key of [`${base}One`, `${base}Other`])
      if (!english.has(key)) unknown.push(`${key} (${path})`)
  }
}
const built = new RegExp(`^(?:${[...patterns].join('|')})$`)
const isUsed = (key) => {
  if (WHOLE_SECTIONS.some((section) => key.startsWith(section))) return true
  return [key, key.replace(PLURAL, ''), key.replace(/(Zero|One|Other)$/, '')].some(
    (name) => literals.has(name) || built.test(name),
  )
}
const unused = [...english.keys()].filter((key) => !isUsed(key))

const problems = []
const report = (title, keys) => {
  if (keys.length) problems.push(`${title}: ${keys.length}\n  ${keys.join('\n  ')}`)
}

report('Used in the code, missing from en.json', unknown)
report('Not used in the code', prune ? [] : unused)

for (const file of readdirSync(LOCALES).filter((name) => name.endsWith('.json'))) {
  const path = join(LOCALES, file)
  const content = JSON.parse(readFileSync(path, 'utf8'))
  let keys = flatten(content)
  if (prune) {
    for (const key of keys.keys())
      if (!inEnglish(key) || !isUsed(key)) removeKey(content, key.split('.'))
    writeFileSync(path, `${JSON.stringify(content, null, 2)}\n`)
    keys = flatten(content)
  }
  const expected = [...english.keys()].filter((key) => !prune || isUsed(key))
  report(
    `${file}, missing`,
    // Japanese, Korean and Chinese have no singular form.
    expected.filter(
      (key) => !keys.has(key) && !(PLURAL.test(key) && keys.has(key.replace(PLURAL, '_other'))),
    ),
  )
  report(
    `${file}, not in en.json`,
    [...keys.keys()].filter((key) => !inEnglish(key)),
  )
  report(
    `${file}, placeholders that differ from English`,
    expected.filter(
      // "One note" may be written without its number.
      (key) =>
        keys.has(key) &&
        !PLURAL.test(key) &&
        placeholders(keys.get(key)) !== placeholders(english.get(key)),
    ),
  )
}

if (problems.length) {
  console.error(problems.join('\n\n'))
  process.exit(1)
}
console.log('Locales are complete.')
