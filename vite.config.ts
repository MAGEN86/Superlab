import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    passWithNoTests: true,
    // Never let a real .env.local key reach unit tests: no live API calls, no cost.
    env: {
      VITE_AI_PROVIDER: '',
      VITE_GEMINI_API_KEY: '',
      VITE_OPENAI_API_KEY: '',
    },
  },
})
