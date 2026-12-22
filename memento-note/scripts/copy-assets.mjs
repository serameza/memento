// Copies the fonts and styles that pages load by address from node_modules to public/vendor, so
// that a browser never asks Google Fonts or a CDN for them. Runs before `dev` and `build`.
import { cp, mkdir, readdir, rm } from 'node:fs/promises'
import path from 'node:path'

const modules = path.resolve('node_modules')
const target = path.resolve('public/vendor')

await rm(target, { recursive: true, force: true })

// Formulas of slides and of the PDF export.
await mkdir(path.join(target, 'katex'), { recursive: true })
await cp(path.join(modules, 'katex/dist/katex.min.css'), path.join(target, 'katex/katex.min.css'))
await cp(path.join(modules, 'katex/dist/fonts'), path.join(target, 'katex/fonts'), {
  recursive: true,
})

// Hand-drawn fonts of the canvas.
await cp(
  path.join(modules, '@excalidraw/excalidraw/dist/prod/fonts'),
  path.join(target, 'excalidraw/fonts'),
  { recursive: true },
)

// Fonts of the slides: upright, variable weight.
for (const font of ['inter', 'literata']) {
  const from = path.join(modules, '@fontsource-variable', font)
  const to = path.join(target, 'fonts', font)
  await mkdir(path.join(to, 'files'), { recursive: true })
  await cp(path.join(from, 'wght.css'), path.join(to, 'wght.css'))
  await cp(path.join(from, 'LICENSE'), path.join(to, 'LICENSE'))
  for (const file of await readdir(path.join(from, 'files'))) {
    if (!file.endsWith('-wght-normal.woff2')) continue
    await cp(path.join(from, 'files', file), path.join(to, 'files', file))
  }
}
