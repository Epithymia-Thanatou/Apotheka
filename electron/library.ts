import fs from 'node:fs/promises'
import path from 'node:path'
import { dataDir } from './paths'

// Same names as category_filename and TOP_SLICES in src-tauri/src/paths.rs.
const ITEM_FILES = ['games', 'music', 'movies', 'series', 'anime', 'donghua', 'manga', 'manhwa', 'manhua', 'comics_west',
  'light_novels', 'books', 'visual_novels', 'board_games', 'figures', 'tcg_cards']
const SLICES = ['collections', 'artists', 'settings', 'customOrders', 'arcadeGames', 'gachaGames', 'smartLists', 'playlists', 'tierLists', 'deletions']

/** Undefined for a missing file. A damaged file is an error, so it is never mistaken for an empty one. */
async function read(name: string): Promise<unknown> {
  try {
    return JSON.parse(await fs.readFile(path.join(dataDir, `${name}.json`), 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw new Error(`Could not read ${name}.json: ${(error as Error).message}`)
  }
}

export async function loadLibrary() {
  await fs.access(dataDir)
  const items: unknown[] = []
  for (const name of ITEM_FILES) {
    const list = await read(name)
    if (Array.isArray(list)) items.push(...list)
  }
  const out: Record<string, unknown> = { items }
  for (const key of SLICES) {
    const value = await read(key)
    if (value !== undefined) out[key] = value
  }
  return out
}
