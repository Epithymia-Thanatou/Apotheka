import type { Item } from '../types'
import { getAnimeStatus, getBookStatus, getGameStatus, getMangaStatus, getSeriesStatus } from '../types'

export function statusOf(it: Item): string {
  if (it.gameStatus) return getGameStatus(it.gameStatus).label
  if (it.watchStatus) return getAnimeStatus(it.watchStatus).label
  if (it.seriesStatus) return getSeriesStatus(it.seriesStatus).label
  if (it.mangaStatus) return getMangaStatus(it.mangaStatus).label
  if (it.bookStatus) return getBookStatus(it.bookStatus).label
  return ''
}

export const peopleOf = (it: Item) => [...new Set([
  ...(it.authors ?? []), ...(it.directors ?? []), ...(it.devs ?? []), ...(it.studios ?? []),
  ...(it.artist ? [it.artist] : []),
].map((p) => p.trim()).filter(Boolean))]

export const reviewOf = (it: Item) => it.gameReview ?? it.movieReview ?? it.seriesReview ?? it.animeReview ?? it.mangaReview ?? it.bookReview ?? it.vnReview ?? it.musicReview
