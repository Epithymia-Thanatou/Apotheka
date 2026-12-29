import { describe, it, expect } from 'vitest'
import type { AnyItem } from '../types'
import { findComicDetails, queueImported } from './comicDetails'
import { exactMangaDexMatch, type MdManga } from './mangadex'

const item = (id: string, categoryId: string) => ({ id, categoryId, title: id }) as unknown as AnyItem
const hit = (id: string, title: string, originalLanguage = 'ko'): MdManga => ({ id, type: 'manga', attributes: { title: { en: title }, originalLanguage } })

describe('queueImported', () => {
  it('queues only newly imported comics and games', () => {
    const old = item('a', 'manga')
    const out = queueImported([old], [old, item('b', 'manhwa'), item('c', 'videojuegos'), item('d', 'libros')])
    expect(out[0].detailsQueued).toBeUndefined()
    expect(out[1]).toMatchObject({ categoryId: 'manga', comicType: 'manhwa', detailsQueued: true })
    expect(out[2]).toMatchObject({ categoryId: 'videojuegos', detailsQueued: true })
    expect(out[3].detailsQueued).toBeUndefined()
  })
})

describe('exactMangaDexMatch', () => {
  it('takes one exact title and leaves ambiguous ones alone', () => {
    expect(exactMangaDexMatch([hit('a', 'Solo'), hit('b', 'Solo: Ragnarok')], 'solo')?.id).toBe('a')
    expect(exactMangaDexMatch([hit('a', 'Twin'), hit('b', 'Twin', 'ja')], 'Twin')).toBeNull()
  })
})

describe('findComicDetails', () => {
  const entry = { id: '1', categoryId: 'manga', title: 'My Title' } as unknown as AnyItem
  const anilist = { id: 5, title: { english: 'My Title' }, countryOfOrigin: 'KR', status: 'FINISHED', synonyms: ['Other Name'], coverImage: { large: 'a.jpg' } }

  it('falls back to another source when MangaDex has nothing', async () => {
    const r = await findComicDetails(entry, async (channel) => ({ ok: true, data: channel === 'anilist:search' ? [anilist] : [] }))
    expect(r.match?.sources).toEqual(['AniList'])
    expect(r.match?.patch).toMatchObject({ comicType: 'manhwa', pubStatus: 'finished' })
    expect(r.match?.coverUrl).toBe('a.jpg')
  })

  it('cross references other sources through known alternative titles', async () => {
    const kitsu = { id: '9', type: 'manga', attributes: { canonicalTitle: 'Other Name', mangaType: 'manhwa', chapterCount: 40 } }
    const r = await findComicDetails(entry, async (channel) => ({ ok: true, data: channel === 'anilist:search' ? [anilist] : channel === 'kitsu:search' ? [kitsu] : [] }))
    expect(r.match?.sources).toEqual(['AniList', 'Kitsu'])
    expect(r.match?.patch).toMatchObject({ totalChapters: '40' })
  })

  it('retries later when several sources are down and nothing matched', async () => {
    const r = await findComicDetails(entry, async () => ({ ok: false }))
    expect(r.failed).toBe(true)
  })
})

describe('MangaUpdates', () => {
  const entry = { id: '1', categoryId: 'manga', title: 'Group Title' } as unknown as AnyItem

  it('uses its alternative names to find the series elsewhere', async () => {
    const dex = { id: 'd', type: 'manga', relationships: [], attributes: { title: { en: 'Official Title' }, originalLanguage: 'ko', tags: [] } }
    const r = await findComicDetails(entry, async (channel, term) => {
      if (channel === 'mangaupdates:search') return { ok: true, data: [{ id: 7, title: 'Official Title', hit: 'Group Title', type: 'Manhwa' }] }
      if (channel === 'mangaupdates:series') return { ok: true, data: { title: 'Official Title', associated: [{ title: 'Group Title' }], completed: true } }
      return { ok: true, data: channel === 'mangadex:search' && term === 'Official Title' ? [dex] : [] }
    })
    expect(r.match?.sources).toEqual(['MangaDex', 'MangaUpdates'])
    expect(r.match?.patch).toMatchObject({ comicType: 'manhwa', pubStatus: 'finished' })
  })

  it('offers close results without applying any', async () => {
    const r = await findComicDetails(entry, async (channel) => ({ ok: true, data: channel === 'mangaupdates:search' ? [{ id: 1, title: 'Group Titles', type: 'Manhwa' }, { id: 2, title: 'Group Tale', type: 'Novel' }] : [] }))
    expect(r.match?.options?.map((o) => o.id)).toEqual([1])
    expect(r.match?.patch).toEqual({})
  })
})
