import { defineConfig } from 'vite'

const inlineStyles = {
  name: 'inline-styles',
  enforce: 'post',
  apply: 'build',
  generateBundle(_, bundle) {
    const page = bundle['index.html']
    for (const [file, asset] of Object.entries(bundle)) {
      if (!file.endsWith('.css')) continue
      const before = page.source
      page.source = before.replace(new RegExp(`<link rel="stylesheet"[^>]*${file}">`), () => `<style>${asset.source}</style>`)
      if (page.source !== before) delete bundle[file]
    }
  },
}

export default defineConfig({
  plugins: [inlineStyles],
  server: { port: 5180, strictPort: true },
  build: { chunkSizeWarningLimit: 1500 },
})
