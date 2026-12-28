import type { AnyItem } from '../types'
import { fillEmpty } from './autoFill'
import { aniListCover, aniListMangaPatch, type AniListMedia } from './anilist'
import { bangumiToPatch, type BangumiSubject } from './bangumi'
import { hitToPatch, type KitsuHit } from './kitsu'
import { comicTypeOf, coverUrlFor, mangaToPatch, type MdManga } from './mangadex'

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

type ComicType = 'manga' | 'manhwa' | 'manhua'
type Invoke = (channel: string, ...args: unknown[]) => Promise<unknown>

export interface Candidate {
  id?: string
  names: (string | null | undefined)[]
  type?: ComicType
  patch: Partial<AnyItem>
  coverUrl?: string
}

const norm = (s?: string | null) => (s ?? '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '')

const TYPE_BY_COUNTRY: Record<string, ComicType> = { JP: 'manga', KR: 'manhwa', CN: 'manhua', TW: 'manhua' }
const KITSU_TYPES: Record<string, ComicType> = { manga: 'manga', manhwa: 'manhwa', manhua: 'manhua' }

const SOURCES: { name: string; channel: string; args: string[]; read: (hit: never) => Candidate | null }[] = [
  {
    name: 'MangaDex', channel: 'mangadex:search', args: [],
    read: (m: MdManga) => ({
      id: m.id,
      names: [m.attributes.title ?? {}, ...(m.attributes.altTitles ?? [])].flatMap((n) => Object.values(n)),
      type: comicTypeOf(m),
      patch: mangaToPatch(m) as Partial<AnyItem>,
      coverUrl: coverUrlFor(m) ?? undefined,
    }),
  },
  {
    name: 'AniList', channel: 'anilist:search', args: ['MANGA'],
    read: (m: AniListMedia) => m.format === 'NOVEL' ? null : ({
      names: [m.title.romaji, m.title.english, m.title.native, ...(m.synonyms ?? [])],
      type: TYPE_BY_COUNTRY[m.countryOfOrigin ?? ''],
      patch: aniListMangaPatch(m) as Partial<AnyItem>,
      coverUrl: aniListCover(m),
    }),
  },
  {
    name: 'Kitsu', channel: 'kitsu:search', args: ['manga'],
    read: (h: KitsuHit) => h.attributes.mangaType === 'novel' ? null : ({
      names: [h.attributes.canonicalTitle, ...Object.values(h.attributes.titles ?? {}), ...(h.attributes.abbreviatedTitles ?? [])],
      type: KITSU_TYPES[h.attributes.mangaType ?? ''],
      patch: hitToPatch('manga', h) as Partial<AnyItem>,
      coverUrl: h.attributes.posterImage?.large || h.attributes.posterImage?.medium,
    }),
  },
  {
    name: 'Bangumi', channel: 'bangumi:search', args: ['manga'],
    read: (b: BangumiSubject) => {
      if (b.platform && b.platform !== '漫画') return null
      const patch = bangumiToPatch(b, 'manga') as Record<string, unknown>
      delete patch.mangaDescription
      delete patch.publisher
      delete patch.magazine
      return {
        names: [b.name, b.name_cn, ...((patch.alternativeTitles as string[] | undefined) ?? [])],
        patch: patch as Partial<AnyItem>,
        coverUrl: b.images?.large || b.images?.common,
      }
    },
  },
]

const yearOf = (c: Candidate) => Number((c.patch as { releaseDate?: string }).releaseDate?.slice(0, 4)) || 0

export function pickExact(candidates: Candidate[], titles: string[], type?: string, knownId?: string): Candidate | null {
  if (knownId) {
    const known = candidates.find((c) => c.id === knownId)
    if (known) return known
  }
  const wanted = new Set(titles.map(norm).filter(Boolean))
  let found = candidates.filter((c) => c.names.some((n) => wanted.has(norm(n))))
  if (type) found = found.filter((c) => !c.type || c.type === type)
  return found.length === 1 ? found[0] : null
}

export function crossReference(title: string, lists: Candidate[][], type?: string, knownId?: string) {
  const picked: (Candidate | null)[] = lists.map((list, i) => pickExact(list, [title], type, i === 0 ? knownId : undefined))
  const lead = picked.find(Boolean)
  if (!lead) return []
  const leadType = type ?? lead.type
  const names = [title, ...lead.names.filter((n): n is string => !!n)]
  return lists.map((list, i) => {
    const c = picked[i] ?? pickExact(list, names, leadType)
    if (!c) return null
    if (leadType && c.type && c.type !== leadType) return null
    if (yearOf(lead) && yearOf(c) && Math.abs(yearOf(lead) - yearOf(c)) > 1) return null
    return { index: i, candidate: c }
  }).filter((x): x is { index: number; candidate: Candidate } => !!x)
}

const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)

export function mergePatches(candidates: Candidate[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const names: string[] = []
  for (const c of candidates) {
    const patch = { ...c.patch, comicType: c.type } as Record<string, unknown>
    for (const [k, v] of Object.entries(patch)) {
      if (!isEmpty(v) && isEmpty(out[k])) out[k] = v
    }
    names.push(...[c.patch.title, ...(c.patch.alternativeTitles ?? [])].filter((n): n is string => !!n))
  }
  out.alternativeTitles = Array.from(new Set(names))
  return out
}

export async function findComicDetails(
  item: AnyItem,
  invoke: Invoke = (channel, ...args) => window.ipcRenderer.invoke(channel, ...args),
): Promise<{ failed: boolean; match?: AnyItem['detailsMatch'] }> {
  let errors = 0
  const lists = await Promise.all(SOURCES.map(async (source) => {
    try {
      const r = await invoke(source.channel, item.title, ...source.args) as { ok: boolean; data?: unknown[] }
      if (!r?.ok) throw new Error(source.name)
      return (r.data ?? []).map((hit) => source.read(hit as never)).filter((c): c is Candidate => !!c)
    } catch {
      errors++
      return []
    }
  }))
  const cur = item as { mangadexId?: string; comicType?: string; notes?: string }
  const id = cur.mangadexId ?? cur.notes?.match(/mangadex\.org\/title\/([0-9a-f-]{36})/)?.[1]
  const found = crossReference(item.title, lists, cur.comicType, id)
  if (!found.length) return { failed: errors > 1 }
  const patch = mergePatches(found.map((f) => f.candidate)) as Partial<AnyItem>
  const coverUrl = item.cover ? undefined : found.find((f) => f.candidate.coverUrl)?.candidate.coverUrl
  if (!coverUrl && Object.keys(fillEmpty(item, patch)).every((k) => k === 'alternativeTitles')) return { failed: errors > 1 }
  const sources = found.map((f) => SOURCES[f.index].name)
  return { failed: false, match: { patch: patch as Record<string, unknown>, coverUrl, sources } }
}
