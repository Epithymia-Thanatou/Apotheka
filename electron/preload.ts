import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

type Listener = (event: unknown, ...args: unknown[]) => void
const wrapped = new Map<Listener, (event: IpcRendererEvent, ...args: unknown[]) => void>()

contextBridge.exposeInMainWorld('desktop', { electron: true })
contextBridge.exposeInMainWorld('ipcRenderer', {
  invoke: (channel: string, ...args: unknown[]) => ipcRenderer.invoke('ipc', channel, ...args),
  on: (channel: string, listener: Listener) => {
    const inner = (_event: IpcRendererEvent, ...args: unknown[]) => listener(null, ...args)
    wrapped.set(listener, inner)
    ipcRenderer.on(channel, inner)
  },
  off: (channel: string, listener: Listener) => {
    const inner = wrapped.get(listener)
    if (inner) ipcRenderer.removeListener(channel, inner)
  },
  send: () => {},
})
