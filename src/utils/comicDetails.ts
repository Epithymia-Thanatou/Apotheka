import type { AnyItem } from '../types'
import { fillEmpty } from './autoFill'
import { comicTypeOf, coverUrlFor, exactMangaDexMatch, mangaToPatch, type MdManga } from './mangadex'

const OLD_COMIC_CATEGORIES = new Set(['manhwa', 'manhua'])

export function queueImported(before: AnyItem[], after: AnyItem[]): AnyItem[] {
  const known = new Set(before.map((i) => i.id))
  return after.map((item) => {
    if (known.has(item.id)) return item
    const category = item.categoryId as string
    if (category !== 'manga' && !OLD_COMIC_CATEGORIES.has(category)) return item
    const type = OLD_COMIC_CATEGORIES.has(category) ? { comicType: category } : {}
    return { ...item, ...type, categoryId: 'manga', detailsQueued: true } as AnyItem
  })
}

export const lacksDetails = (i: AnyItem) =>
  i.categoryId === 'manga' && (!i.cover || !(i as { pubStatus?: string }).pubStatus)

export async function findComicDetails(item: AnyItem): Promise<{ failed: boolean; match?: AnyItem['detailsMatch'] }> {
  const r = await window.ipcRenderer.invoke('mangadex:search', item.title) as { ok: boolean; data?: unknown }
  if (!r?.ok) return { failed: true }
  const cur = item as { mangadexId?: string; comicType?: string; notes?: string }
  const id = cur.mangadexId ?? cur.notes?.match(/mangadex\.org\/title\/([0-9a-f-]{36})/)?.[1]
  const m = exactMangaDexMatch((r.data ?? []) as MdManga[], item.title, id, cur.comicType)
  if (!m) return { failed: false }
  const patch = { ...mangaToPatch(m), comicType: comicTypeOf(m) } as Partial<AnyItem>
  const coverUrl = item.cover ? undefined : coverUrlFor(m) ?? undefined
  if (!coverUrl && Object.keys(fillEmpty(item, patch)).every((k) => k === 'alternativeTitles')) return { failed: false }
  return { failed: false, match: { patch: patch as Record<string, unknown>, coverUrl } }
}
