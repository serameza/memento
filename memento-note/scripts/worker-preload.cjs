/* eslint-disable @typescript-eslint/no-require-imports -- preloaded with `node -r`, which needs CommonJS */
// Next.js provides `server-only` at build time. Outside Next (background worker), map it to an
// empty module so server code that imports it can run.
const Module = require('module')
const path = require('path')

const emptyModule = path.join(__dirname, 'empty-module.cjs')
const resolve = Module._resolveFilename
Module._resolveFilename = function (request, ...rest) {
  if (request === 'server-only') return emptyModule
  return resolve.call(this, request, ...rest)
}
