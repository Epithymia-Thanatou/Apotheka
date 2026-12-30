import type { AnyItem } from '../types'
import { titleMatches } from './autoFill'
import { findComicDetails } from './comicDetails'
import { gameToPatch, IMG, type Game } from './igdb'
import { findVnDetails } from './vnDetails'

export interface IgdbKeys { igdbId?: string; igdbSecret?: string }

type Invoke = (channel: string, ...args: unknown[]) => Promise<unknown>
type Result = { failed: boolean; match?: AnyItem['detailsMatch'] }

const MAX_OPTIONS = 5

export const hasIgdbKeys = (k: IgdbKeys) =>
  (k.igdbId ?? '').trim().length > 8 && (k.igdbSecret ?? '').trim().length > 8

const yearOf = (g: Game) => g.first_release_date ? String(new Date(g.first_release_date * 1000).getUTCFullYear()) : undefined
const coverOf = (g: Game) => g.cover?.image_id ? IMG(g.cover.image_id, 't_cover_big') : undefined

export async function findGameDetails(
  item: AnyItem,
  keys: IgdbKeys,
  invoke: Invoke = (channel, ...args) => window.ipcRenderer.invoke(channel, ...args),
  chosenId?: number,
): Promise<Result> {
  const clean = item.title.replace(/[™®©]/g, '')
  const term = clean.replace(/\s*\((19|20)\d\d\)\s*$/, '').trim()
  const wantedYear = clean.match(/\(((19|20)\d\d)\)\s*$/)?.[1] ?? (item.releaseDate ?? item.releaseYear)?.slice(0, 4)
  const r = await invoke('igdb:search', keys.igdbId, keys.igdbSecret, term) as { ok: boolean; data?: Game[] }
  if (!r?.ok) return { failed: true }
  const hits = r.data ?? []

  let exact = hits.filter((g) => titleMatches(term, [g.name, ...(g.alternative_names ?? []).map((a) => a.name)]))
  if (wantedYear && exact.some((g) => yearOf(g) === wantedYear)) exact = exact.filter((g) => yearOf(g) === wantedYear)
  // Two games with one name (an original and its remake) are left for you to pick.
  const chosen = chosenId ? hits.find((g) => g.id === chosenId) : exact.length === 1 ? exact[0] : undefined

  if (chosen) {
    const art = chosen.artworks?.[0]?.image_id ?? chosen.screenshots?.[0]?.image_id
    return {
      failed: false,
      match: {
        patch: gameToPatch(chosen) as Record<string, unknown>,
        coverUrl: coverOf(chosen),
        bannerUrl: art ? IMG(art, 't_1080p') : undefined,
        sources: ['IGDB'],
      },
    }
  }
  const options = (exact.length ? exact : hits).slice(0, MAX_OPTIONS)
    .map((g) => ({ id: g.id, title: g.name, year: yearOf(g), coverUrl: coverOf(g) }))
  return { failed: false, match: options.length ? { patch: {}, options } : undefined }
}

export function findDetails(item: AnyItem, keys: IgdbKeys, chosenId?: number): Promise<Result> {
  if (item.categoryId === 'visual_novels') return findVnDetails(item, undefined, chosenId)
  return item.categoryId === 'videojuegos'
    ? findGameDetails(item, keys, undefined, chosenId)
    : findComicDetails(item, undefined, chosenId)
}
