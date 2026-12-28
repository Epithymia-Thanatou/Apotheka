import type { Item, AnimeFormat, AnimeSeason, AiringStatus, AgeRating, PublicationStatus } from '../types'

export type Kind = 'anime' | 'manga'

export interface KitsuImage {
  tiny?: string
  small?: string
  medium?: string
  large?: string
  original?: string
}

export interface KitsuAttrs {
  canonicalTitle?: string
  titles?: Record<string, string | null>
  abbreviatedTitles?: string[] | null
  synopsis?: string
  description?: string
  startDate?: string | null
  endDate?: string | null
  posterImage?: KitsuImage | null
  coverImage?: KitsuImage | null
  ageRating?: string | null
  averageRating?: string | null
  status?: string
  episodeCount?: number | null
  episodeLength?: number | null
  showType?: string
  chapterCount?: number | null
  volumeCount?: number | null
  mangaType?: string
}

export interface KitsuHit {
  id: string
  type: Kind
  attributes: KitsuAttrs
}

const ANIME_FORMAT_MAP: Record<string, AnimeFormat> = {
  TV: 'tv', movie: 'movie', OVA: 'ova', ONA: 'ona', special: 'special', music: 'music',
}
const AIRING_STATUS_MAP: Record<string, AiringStatus> = {
  current: 'airing', finished: 'finished', tba: 'not_yet_aired',
  unreleased: 'not_yet_aired', upcoming: 'not_yet_aired',
}
const KITSU_AGE_MAP: Record<string, AgeRating> = {
  G: 'e', PG: 'e10', R: 't', R18: 'm',
}
const KITSU_PUB_MAP: Record<string, PublicationStatus> = {
  current: 'publishing',
  finished: 'finished',
  tba: 'not_yet_released',
  unreleased: 'not_yet_released',
  upcoming: 'not_yet_released',
}

function seasonOfMonth(month: number): AnimeSeason | undefined {
  if (month >= 1 && month <= 3) return 'winter'
  if (month >= 4 && month <= 6) return 'spring'
  if (month >= 7 && month <= 9) return 'summer'
  if (month >= 10 && month <= 12) return 'fall'
  return undefined
}

export function pickTitle(a: KitsuAttrs): string {
  if (a.canonicalTitle) return a.canonicalTitle
  const t = a.titles
  if (!t) return ''
  return t.en || t.en_jp || t.ja_jp || Object.values(t).find(Boolean) || ''
}

function collectAlts(a: KitsuAttrs, primary: string): string[] {
  const set = new Set<string>()
  if (a.titles) for (const v of Object.values(a.titles)) if (v && v !== primary) set.add(v)
  for (const alt of a.abbreviatedTitles ?? []) if (alt && alt !== primary) set.add(alt)
  return Array.from(set)
}

export function hitToPatch(kind: Kind, h: KitsuHit): Partial<Item> {
  const a = h.attributes
  const title = pickTitle(a)
  const alts = collectAlts(a, title)
  const description = a.synopsis || a.description
  const startDate = a.startDate || undefined
  const patch: Partial<Item> = {
    title,
    alternativeTitles: alts.length ? alts : undefined,
    releaseDate: startDate,
    airedFrom: startDate,
    airedTo: a.endDate || undefined,
  }
  if (startDate) {
    const [y, m] = startDate.split('-')
    if (y) patch.seasonYear = y
    if (m) patch.season = seasonOfMonth(parseInt(m, 10))
  }
  if (a.ageRating && KITSU_AGE_MAP[a.ageRating]) patch.ageRating = KITSU_AGE_MAP[a.ageRating]
  if (kind === 'anime') {
    patch.animeDescription = description
    patch.animeFormat = a.showType ? ANIME_FORMAT_MAP[a.showType] : undefined
    patch.airingStatus = a.status ? AIRING_STATUS_MAP[a.status] : undefined
    patch.totalEpisodes = a.episodeCount ? String(a.episodeCount) : undefined
    patch.episodeDuration = a.episodeLength ? String(a.episodeLength) : undefined
  } else {
    patch.mangaDescription = description
    patch.totalChapters = a.chapterCount ? String(a.chapterCount) : undefined
    patch.totalVolumes = a.volumeCount ? String(a.volumeCount) : undefined
    if (a.status && KITSU_PUB_MAP[a.status]) patch.pubStatus = KITSU_PUB_MAP[a.status]
  }
  return patch
}
