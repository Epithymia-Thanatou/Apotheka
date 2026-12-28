import { describe, it, expect } from 'vitest'
import type { AnyItem } from '../types'
import { queueImported } from './comicDetails'
import { exactMangaDexMatch, type MdManga } from './mangadex'

const item = (id: string, categoryId: string) => ({ id, categoryId, title: id }) as unknown as AnyItem
const hit = (id: string, title: string, originalLanguage = 'ko'): MdManga => ({ id, type: 'manga', attributes: { title: { en: title }, originalLanguage } })

describe('queueImported', () => {
  it('queues only newly imported comics', () => {
    const old = item('a', 'manga')
    const out = queueImported([old], [old, item('b', 'manhwa'), item('c', 'videojuegos')])
    expect(out[0].detailsQueued).toBeUndefined()
    expect(out[1]).toMatchObject({ categoryId: 'manga', comicType: 'manhwa', detailsQueued: true })
    expect(out[2].detailsQueued).toBeUndefined()
  })
})

describe('exactMangaDexMatch', () => {
  it('takes one exact title and leaves ambiguous ones alone', () => {
    expect(exactMangaDexMatch([hit('a', 'Solo'), hit('b', 'Solo: Ragnarok')], 'solo')?.id).toBe('a')
    expect(exactMangaDexMatch([hit('a', 'Twin'), hit('b', 'Twin', 'ja')], 'Twin')).toBeNull()
  })
})
