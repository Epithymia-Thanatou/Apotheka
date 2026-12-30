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
    if (category === 'videojuegos' || category === 'visual_novels') return { ...item, detailsQueued: true } as AnyItem
    if (category !== 'manga' && !OLD_COMIC_CATEGORIES.has(category)) return item
    const type = OLD_COMIC_CATEGORIES.has(category) ? { comicType: category } : {}
    return { ...item, ...type, categoryId: 'manga', detailsQueued: true } as AnyItem
  })
}

export const lacksDetails = (i: AnyItem) =>
  (i.categoryId === 'manga' && (!i.cover || !(i as { pubStatus?: string }).pubStatus)) ||
  (i.categoryId === 'videojuegos' && (!i.cover || !i.releaseDate)) ||
  (i.categoryId === 'visual_novels' && (!i.cover || !i.releaseDate))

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

export function crossReference(
  title: string, lists: Candidate[][], type?: string, knownId?: string,
  extraNames: string[] = [], chosen?: { index: number; candidate: Candidate },
) {
  const picked: (Candidate | null)[] = lists.map((list, i) => pickExact(list, [title, ...extraNames], type, i === 0 ? knownId : undefined))
  if (chosen) picked[chosen.index] = chosen.candidate
  const lead = chosen?.candidate ?? picked.find(Boolean)
  if (!lead) return []
  const leadType = type ?? lead.type
  const names = [title, ...extraNames, ...lead.names.filter((n): n is string => !!n)]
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

const MU = SOURCES.length
const SOURCE_NAMES = [...SOURCES.map((s) => s.name), 'MangaUpdates']
const MU_TYPES: Record<string, ComicType> = { manga: 'manga', manhwa: 'manhwa', manhua: 'manhua' }
const MAX_OPTIONS = 3

export interface MuHitFull { id: number; title?: string; hit?: string; type?: string; year?: string; image?: string | null }

interface MuDetail {
  title?: string
  associated?: { title?: string }[] | null
  type?: string
  year?: string
  status?: string | null
  completed?: boolean | null
  description?: string | null
  authors?: { name?: string; type?: string }[] | null
  genres?: { genre?: string }[] | null
  image?: { url?: { original?: string } } | null
}

export interface MatchOption { id: number; title: string; type?: string; year?: string; coverUrl?: string }

const comicHits = (hits: MuHitFull[], type?: string) => hits.filter((h) => {
  const t = (h.type ?? '').toLowerCase()
  if (t === 'novel' || t === 'artbook' || t === 'doujinshi') return false
  return !type || !MU_TYPES[t] || MU_TYPES[t] === type
})

const muCandidate = (h: MuHitFull): Candidate => ({
  id: String(h.id),
  names: [h.title, h.hit],
  type: MU_TYPES[(h.type ?? '').toLowerCase()],
  patch: { title: h.title, releaseDate: undefined } as Partial<AnyItem>,
  coverUrl: h.image ?? undefined,
})

function muStatus(d: MuDetail) {
  if (d.completed) return 'finished'
  const text = (d.status ?? '').toLowerCase()
  if (text.includes('hiatus')) return 'hiatus'
  if (text.includes('cancel') || text.includes('discontinu')) return 'cancelled'
  return text ? 'publishing' : undefined
}

function muDetailed(base: Candidate, d: MuDetail): Candidate {
  const alts = (d.associated ?? []).map((a) => a.title).filter((n): n is string => !!n)
  const named = (role: string) => (d.authors ?? []).filter((a) => a.type === role).map((a) => a.name).filter((n): n is string => !!n)
  const patch = {
    title: d.title,
    alternativeTitles: alts,
    mangaDescription: d.description?.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim(),
    pubStatus: muStatus(d),
    authors: named('Author'),
    mangaArtists: named('Artist'),
    genres: (d.genres ?? []).map((g) => g.genre).filter((g): g is string => !!g),
    releaseDate: d.year && /^\d{4}/.test(d.year) ? d.year.slice(0, 4) : undefined,
  }
  return {
    ...base,
    names: [...base.names, d.title, ...alts],
    type: base.type ?? MU_TYPES[(d.type ?? '').toLowerCase()],
    patch: patch as unknown as Partial<AnyItem>,
    coverUrl: d.image?.url?.original ?? base.coverUrl,
  }
}

export async function findComicDetails(
  item: AnyItem,
  invoke: Invoke = (channel, ...args) => window.ipcRenderer.invoke(channel, ...args),
  chosenId?: number,
): Promise<{ failed: boolean; match?: AnyItem['detailsMatch'] }> {
  let errors = 0
  const call = async <T,>(channel: string, ...args: unknown[]): Promise<T | null> => {
    try {
      const r = await invoke(channel, ...args) as { ok: boolean; data?: T }
      if (r?.ok) return r.data ?? null
    } catch {
      errors++
      return null
    }
    errors++
    return null
  }
  const searchSource = async (i: number, term: string) => {
    const source = SOURCES[i]
    const hits = await call<unknown[]>(source.channel, term, ...source.args)
    return (hits ?? []).map((hit) => source.read(hit as never)).filter((c): c is Candidate => !!c)
  }

  const cur = item as { mangadexId?: string; comicType?: string; notes?: string }
  const knownId = cur.mangadexId ?? cur.notes?.match(/mangadex\.org\/title\/([0-9a-f-]{36})/)?.[1]
  const [lists, muHits] = await Promise.all([
    Promise.all(SOURCES.map((_, i) => searchSource(i, item.title))),
    call<MuHitFull[]>('mangaupdates:search', item.title),
  ])
  const hits = comicHits(muHits ?? [], cur.comicType)
  lists.push(hits.map(muCandidate))

  const picked = chosenId
    ? hits.find((h) => h.id === chosenId)
    : undefined
  const exact = pickExact(lists[MU], [item.title], cur.comicType)
  const muId = chosenId ?? (exact ? Number(exact.id) : undefined)
  let chosen: { index: number; candidate: Candidate } | undefined
  let extraNames: string[] = []
  if (muId) {
    const detail = await call<MuDetail>('mangaupdates:series', muId)
    const base = picked ? muCandidate(picked) : exact ?? { names: [], patch: {} }
    if (detail) {
      const full = muDetailed(base, detail)
      chosen = { index: MU, candidate: full }
      extraNames = full.names.filter((n): n is string => !!n)
      if (detail.title && norm(detail.title) !== norm(item.title)) {
        await Promise.all(SOURCES.map(async (_, i) => {
          if (!pickExact(lists[i], [item.title, ...extraNames], full.type)) lists[i] = await searchSource(i, detail.title!)
        }))
      }
    } else if (chosenId) {
      return { failed: true }
    }
  }

  const found = crossReference(item.title, lists, cur.comicType, knownId, extraNames, chosenId ? chosen : undefined)
    .map((f) => (chosen && f.index === MU ? chosen : f))
  if (!found.length) {
    const options: MatchOption[] = hits.slice(0, MAX_OPTIONS).map((h) => ({
      id: h.id, title: h.title ?? h.hit ?? '', type: h.type, year: h.year, coverUrl: h.image ?? undefined,
    }))
    if (options.length) return { failed: false, match: { patch: {}, options } }
    return { failed: errors > 1 }
  }
  const patch = mergePatches(found.map((f) => f.candidate)) as Partial<AnyItem>
  const coverUrl = item.cover ? undefined : found.find((f) => f.candidate.coverUrl)?.candidate.coverUrl
  if (!coverUrl && Object.keys(fillEmpty(item, patch)).every((k) => k === 'alternativeTitles')) return { failed: errors > 1 }
  const sources = found.map((f) => SOURCE_NAMES[f.index])
  return { failed: false, match: { patch: patch as Record<string, unknown>, coverUrl, sources } }
}
