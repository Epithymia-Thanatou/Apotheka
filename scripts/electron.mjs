/* global process */
// `dev` runs Vite with live reload; `start` runs the built interface.
import { spawn } from 'node:child_process'
import { build } from 'esbuild'
import electron from 'electron'
import { createServer } from 'vite'

await build({
  entryPoints: ['electron/main.ts', 'electron/preload.ts'], outdir: 'dist-electron', outExtension: { '.js': '.cjs' },
  bundle: true, platform: 'node', format: 'cjs', external: ['electron', 'sharp'],
})
const env = { ...process.env }
let server
if (process.argv[2] === 'dev') {
  server = await createServer()
  await server.listen()
  env.VITE_DEV_URL = server.resolvedUrls.local[0]
}
spawn(electron, ['dist-electron/main.cjs'], { stdio: 'inherit', env }).on('exit', async (code) => {
  await server?.close()
  process.exit(code ?? 0)
})
