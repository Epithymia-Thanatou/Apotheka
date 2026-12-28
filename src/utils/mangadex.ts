import type { Item, MangaSource, PublicationStatus, AgeRating, Demographic } from '../types'

interface MdLocalized { [locale: string]: string }
interface MdTagAttrs { name: MdLocalized; group?: string }
interface MdTag { id: string; type: 'tag'; attributes: MdTagAttrs }
interface MdRelBase { id: string; type: string }
export interface MdCoverRel  extends MdRelBase { type: 'cover_art'; attributes?: { fileName: string } }
export interface MdAuthorRel extends MdRelBase { type: 'author';    attributes?: { name: string } }
interface MdArtistRel extends MdRelBase { type: 'artist';    attributes?: { name: string } }
type MdRel = MdCoverRel | MdAuthorRel | MdArtistRel | MdRelBase

export interface MdMangaAttrs {
  title?: MdLocalized
  altTitles?: MdLocalized[]
  description?: MdLocalized
  originalLanguage?: string
  status?: 'ongoing' | 'completed' | 'hiatus' | 'cancelled'
  year?: number | null
  contentRating?: string
  publicationDemographic?: string | null
  tags?: MdTag[]
  lastVolume?: string | null
  lastChapter?: string | null
}
export interface MdManga {
  id: string
  type: 'manga'
  attributes: MdMangaAttrs
  relationships?: MdRel[]
}

export interface MdCoverEntry {
  id: string
  attributes?: { fileName?: string; volume?: string; locale?: string }
}

export function pickLocalized(m?: MdLocalized): string | undefined {
  if (!m) return undefined
  return m.en || m['ja-ro'] || m.ja || m.ko || m.zh || m['zh-hk'] || Object.values(m).find(Boolean)
}

function collectAltTitles(a: MdMangaAttrs, primary?: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const push = (s?: string) => {
    if (!s) return
    if (s === primary) return
    if (seen.has(s)) return
    seen.add(s); out.push(s)
  }
  if (a.title) for (const v of Object.values(a.title)) push(v)
  for (const alt of a.altTitles ?? []) for (const v of Object.values(alt)) push(v)
  return out
}

const STATUS_MAP: Record<NonNullable<MdMangaAttrs['status']>, PublicationStatus> = {
  ongoing: 'publishing',
  completed: 'finished',
  hiatus: 'hiatus',
  cancelled: 'cancelled',
}

const SOURCE_LABEL: Record<string, MangaSource> = {
  ja: 'original', ko: 'original', zh: 'original', 'zh-hk': 'original',
}
const CONTENT_RATING_MAP: Record<string, AgeRating> = {
  safe: 'e',
  suggestive: 't',
  erotica: 'm',
  pornographic: 'ao',
}
const DEMOGRAPHIC_MAP: Record<string, Demographic> = {
  shounen: 'shonen',
  shoujo:  'shojo',
  seinen:  'seinen',
  josei:   'josei',
}

export function originLabel(lang?: string): string {
  if (!lang) return 'unknown'
  if (lang === 'ja') return 'manga (JP)'
  if (lang === 'ko') return 'manhwa (KR)'
  if (lang === 'zh' || lang === 'zh-hk') return 'manhua (CN)'
  return lang.toUpperCase()
}

export function coverUrlFor(m: MdManga, size: 256 | 512 = 512): string | null {
  const cover = m.relationships?.find((r) => r.type === 'cover_art') as MdCoverRel | undefined
  const fileName = cover?.attributes?.fileName
  if (!fileName) return null
  return `https://uploads.mangadex.org/covers/${m.id}/${fileName}.${size}.jpg`
}

export function mangaToPatch(m: MdManga): Partial<Item> {
  const a = m.attributes
  const title = pickLocalized(a.title) || ''
  const alts = collectAltTitles(a, title)
  const authors = m.relationships?.filter((r): r is MdAuthorRel => r.type === 'author').map((r) => r.attributes?.name).filter(Boolean) as string[]
  const artists = m.relationships?.filter((r): r is MdArtistRel => r.type === 'artist').map((r) => r.attributes?.name).filter(Boolean) as string[]
  const genres = a.tags?.filter((t) => t.attributes.group === 'genre').map((t) => pickLocalized(t.attributes.name)).filter(Boolean) as string[]
  const themes = a.tags?.filter((t) => t.attributes.group === 'theme').map((t) => pickLocalized(t.attributes.name)).filter(Boolean) as string[]

  return {
    title,
    alternativeTitles: alts.length ? alts : undefined,
    mangaDescription: pickLocalized(a.description),
    releaseYear: a.year ? String(a.year) : undefined,
    authors: authors.length ? Array.from(new Set(authors)) : undefined,
    mangaArtists: artists.length ? Array.from(new Set(artists)) : undefined,
    genres: (genres && genres.length ? genres : themes) || undefined,
    tags: themes.length && genres.length ? themes : undefined,
    totalChapters: a.lastChapter || undefined,
    totalVolumes: a.lastVolume || undefined,
    pubStatus: a.status ? STATUS_MAP[a.status] : undefined,
    mangaSource: a.originalLanguage ? (SOURCE_LABEL[a.originalLanguage] ?? undefined) : undefined,
    ageRating: a.contentRating ? CONTENT_RATING_MAP[a.contentRating] : undefined,
    demographic: a.publicationDemographic ? (DEMOGRAPHIC_MAP[a.publicationDemographic] ?? undefined) : undefined,
    mangadexId: m.id,
  }
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '')

const TYPE_BY_LANGUAGE: Record<string, 'manga' | 'manhwa' | 'manhua'> = { ja: 'manga', ko: 'manhwa', zh: 'manhua', 'zh-hk': 'manhua' }

export const comicTypeOf = (m: MdManga) => TYPE_BY_LANGUAGE[m.attributes.originalLanguage ?? '']

export function exactMangaDexMatch(hits: MdManga[], title: string, knownId?: string, type?: string): MdManga | null {
  if (knownId) return hits.find((h) => h.id === knownId) ?? null
  const want = norm(title)
  if (!want) return null
  let found = hits.filter((h) => [h.attributes.title ?? {}, ...(h.attributes.altTitles ?? [])]
    .some((names) => Object.values(names).some((n) => norm(n) === want)))
  if (found.length > 1 && type) found = found.filter((h) => comicTypeOf(h) === type)
  return found.length === 1 ? found[0] : null
}
