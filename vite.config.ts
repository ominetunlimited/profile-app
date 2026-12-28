import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig(({ isSsrBuild, mode }) => ({
  // The build-time renderer only draws signed-out pages and never calls the server, but the Supabase client refuses to
  // load without an address. CI builds have none, so give the renderer (never the browser bundle) placeholders.
  define:
    isSsrBuild && !loadEnv(mode, process.cwd()).VITE_SUPABASE_URL
      ? {
          'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://prerender.invalid'),
          'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('prerender'),
        }
      : {},
  // The build-time renderer is one self-contained file; vendor chunking applies to the browser build only.
  ssr: { noExternal: true },
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // §29.1 RENDERING_REQUIREMENTS's code_splitting_at_route_and_component_level.
    // The build's own warning flagged one 769KB bundle; splitting vendor code
    // from app code so the vendor chunk (which changes far less often) caches
    // independently across deploys, rather than a route-by-route React.lazy
    // conversion across ~150 screens, which risks far more for a build this
    // size still iterating on route registration itself.
    rollupOptions: {
      output: {
        // Vendor libraries are split by package so they cache independently across deploys: they change far less
        // often than app code. Screens are already split per route with React.lazy (§29.1).
        manualChunks(id: string) {
          if (isSsrBuild) return undefined
          if (!id.includes('node_modules')) return undefined
          if (id.includes('framer-motion')) return 'framer-motion'
          if (id.includes('@supabase')) return 'supabase'
          if (id.includes('@hugeicons')) return 'icons'
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|@remix-run|scheduler)\//.test(id)) return 'react'
          return undefined
        },
      },
    },
  },
}))
