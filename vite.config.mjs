import { defineConfig } from 'vite'
import fs from 'node:fs'
import path from 'node:path'
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@orb': path.resolve(
        !process.env.VITE_LOCK_AGENT &&
          process.env.VITE_CLEAN_ORB !== '1' &&
          fs.existsSync('../agent-web/src/jc/components/GrokOrb.jsx')
          ? '../agent-web/src/jc/components/GrokOrb.jsx'
          : 'src/clean-orb.jsx',
      ),
    },
  },
  build: { sourcemap: false },
})
