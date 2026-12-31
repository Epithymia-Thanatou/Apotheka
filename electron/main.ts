import { app, BrowserWindow, ipcMain, shell } from 'electron'
import path from 'node:path'
import { loadLibrary } from './library'
import { dataRoot } from './paths'
import { handleProtocols, registerSchemes } from './protocols'

const devUrl = process.env.VITE_DEV_URL
const home = devUrl ?? 'app://app/'

// Channel names are those in src/utils/ipc-tauri-map.ts. Add one here as it is ported.
const handlers: Record<string, (...args: unknown[]) => unknown> = {
  'data:load': loadLibrary,
}

registerSchemes()

app.whenReady().then(() => {
  handleProtocols(path.join(__dirname, '..', 'dist'))
  ipcMain.handle('ipc', (event, channel: string, ...args: unknown[]) => {
    if (!event.senderFrame?.url.startsWith(home)) throw new Error('Refused')
    if (!Object.hasOwn(handlers, channel)) throw new Error(`Not available yet in Electron: ${channel}`)
    return handlers[channel](...args)
  })
  console.log(`Library folder: ${dataRoot}`)

  const win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 600, title: 'Apotheka', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true },
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => { if (!url.startsWith(home)) event.preventDefault() })
  void win.loadURL(home)
})

app.on('window-all-closed', () => app.quit())
