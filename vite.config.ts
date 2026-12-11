import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { IncomingMessage } from 'node:http'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const readBody = (req: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })

/**
 * `npm run dev` serves the lab server (api/lab.ts) at /api/lab too, so VITE_AI_PROVIDER=proxy
 * can be tried locally exactly like on Vercel. Key: GEMINI_API_KEY (falls back to VITE_GEMINI_API_KEY locally).
 */
function devApi(): Plugin {
  return {
    name: 'dev-safe-ai-server',
    configureServer(server) {
      server.middlewares.use('/api/lab', async (req, res) => {
        try {
          const mod = await server.ssrLoadModule('/api/lab.ts')
          const fileEnv = loadEnv(server.config.mode, process.cwd(), '')
          const env = { ...fileEnv, ...process.env, GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? fileEnv.GEMINI_API_KEY ?? fileEnv.VITE_GEMINI_API_KEY }
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
          const body = req.method === 'POST' ? new Uint8Array(await readBody(req)) : undefined
          const request = new Request(`http://localhost${req.originalUrl ?? req.url}`, { method: req.method, headers, body })
          const response: Response = await mod.handleLab(request, env)
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch {
          res.statusCode = 500
          res.end('{"error":"dev server error"}')
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Safety: a published site must never contain an API key (VITE_* values end up in the browser).
  if (process.env.VERCEL && (env.VITE_GEMINI_API_KEY || env.VITE_OPENAI_API_KEY)) {
    throw new Error('Remove VITE_GEMINI_API_KEY / VITE_OPENAI_API_KEY from Vercel – use GEMINI_API_KEY (server only) + VITE_AI_PROVIDER=proxy.')
  }
  if (Object.keys(env).some((k) => k.startsWith('VITE_') && /SERVICE_ROLE|SECRET|TELEGRAM/i.test(k))) {
    throw new Error('Server secrets must not start with VITE_ (they would be sent to the browser).')
  }
  return {
    plugins: [react(), tailwindcss(), devApi()],
    // The E2E build (npm run e2e → dist-e2e) and its reports must not reload the open dev page.
    server: { watch: { ignored: ['**/dist-e2e/**', '**/test-results/**', '**/playwright-report/**'] } },
    build: {
      rolldownOptions: {
        output: {
          // Big libraries in their own files (cached separately, each under the size warning).
          codeSplitting: {
            groups: [
              { name: 'vendor-supabase', test: /node_modules[\\/]@supabase/ },
              { name: 'vendor-motion', test: /node_modules[\\/](framer-motion|motion-dom|motion-utils)/ },
              { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            ],
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'api/_tests/**/*.test.ts'],
      passWithNoTests: true,
      // The UI tests (big tile grids in jsdom) take ~1 s alone but several times that when the whole suite runs in
      // parallel – the default 5 s limit failed one now and then. A real hang still fails, just later.
      testTimeout: 15_000,
      // Never let a real .env.local key reach unit tests: no live API calls, no cost.
      env: {
        VITE_AI_PROVIDER: '',
        VITE_GEMINI_API_KEY: '',
        VITE_OPENAI_API_KEY: '',
      },
    },
  }
})
