import { app, net, protocol } from 'electron'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { assetsDir } from './paths'

export function registerSchemes() {
  protocol.registerSchemesAsPrivileged(['app', 'omnio-asset', 'omnio-thumb'].map((scheme) => (
    { scheme, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } })))
}

/** The file for a request, or null if it would fall outside `base`. */
function fileIn(base: string, url: URL): string | null {
  try {
    const file = path.join(base, decodeURIComponent(url.pathname))
    return file.startsWith(base + path.sep) ? file : null
  } catch {
    return null
  }
}

const serve = (file: string) => net.fetch(pathToFileURL(file).toString())
const notFound = () => new Response('Not found', { status: 404 })

/** Resized once and kept in Electron's own cache folder, not in the library. */
async function thumbnail(file: string, width: number): Promise<string> {
  const { mtimeMs } = await fs.stat(file)
  const dir = path.join(app.getPath('userData'), 'thumbs')
  const out = path.join(dir, `${createHash('sha1').update(`${file}:${mtimeMs}:${width}`).digest('hex')}.webp`)
  try {
    await fs.access(out)
  } catch {
    await fs.mkdir(dir, { recursive: true })
    const temp = `${out}.${process.pid}.${Math.random().toString(36).slice(2)}`
    await sharp(file).resize({ width, withoutEnlargement: true }).webp({ quality: 85 }).toFile(temp)
    await fs.rename(temp, out)
  }
  return out
}

export function handleProtocols(distDir: string) {
  protocol.handle('app', (request) => {
    const url = new URL(request.url)
    if (url.pathname === '/') url.pathname = '/index.html'
    const file = fileIn(distDir, url)
    return file ? serve(file) : notFound()
  })
  protocol.handle('omnio-asset', (request) => {
    const file = fileIn(assetsDir, new URL(request.url))
    return file ? serve(file).catch(notFound) : notFound()
  })
  protocol.handle('omnio-thumb', async (request) => {
    const url = new URL(request.url)
    const file = fileIn(assetsDir, url)
    if (!file) return notFound()
    const width = Math.min(Math.max(Number(url.searchParams.get('w')) || 480, 64), 1600)
    // Formats sharp cannot read are served as they are.
    return serve(await thumbnail(file, width).catch(() => file)).catch(notFound)
  })
}
