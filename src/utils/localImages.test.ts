import { describe, it, expect } from 'vitest'
import { localize, remoteImages } from './localImages'

const item = {
  cover: 'https://a.test/c.jpg',
  url: 'https://a.test/page',
  volumes: [{ cover: 'https://a.test/v.jpg' }],
  bannerImage: 'manga/banner/x.jpg',
  detailsMatch: { coverUrl: 'https://a.test/p.jpg' },
}

describe('local images', () => {
  it('finds only remote pictures, not links or pending previews', () => {
    expect(remoteImages(item).map((i) => i.url)).toEqual(['https://a.test/c.jpg', 'https://a.test/v.jpg'])
  })
  it('replaces the saved ones and leaves the rest', () => {
    const out = localize(item, new Map([['https://a.test/c.jpg', 'manga/cover/c.jpg']])) as typeof item
    expect(out.cover).toBe('manga/cover/c.jpg')
    expect(out.volumes[0].cover).toBe('https://a.test/v.jpg')
    expect(out.url).toBe(item.url)
  })
})
