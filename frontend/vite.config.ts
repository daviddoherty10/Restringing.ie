import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import posthog from '@posthog/rollup-plugin'

const release = process.env.VITE_RELEASE

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), {
    name: 'restringing-release',
    apply: 'build',
    transformIndexHtml() {
      if (release && /^[a-f0-9]{40}$/.test(release)) {
        return [{ tag: 'meta', attrs: { name: 'restringing-release', content: release }, injectTo: 'head' }]
      }
    },
  }, ...(process.env.POSTHOG_API_KEY && process.env.POSTHOG_PROJECT_ID && process.env.POSTHOG_HOST ? [posthog({
    personalApiKey: process.env.POSTHOG_API_KEY,
    projectId: process.env.POSTHOG_PROJECT_ID,
    host: process.env.POSTHOG_HOST,
    sourcemaps: { enabled: true, releaseName: 'restringing-ie-web', releaseVersion: process.env.VITE_RELEASE, deleteAfterUpload: true },
  })] : [])],
})
