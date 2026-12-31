import os from 'node:os'
import path from 'node:path'

/** While porting, Electron works on a copy of the Tauri data folder, never the original. */
export const dataRoot = path.resolve(process.env.APOTHEKA_DATA_DIR ?? path.join(os.homedir(), '.local/share/com.omnio.app-electron'))
export const dataDir = path.join(dataRoot, 'data')
export const assetsDir = path.join(dataRoot, 'assets')
