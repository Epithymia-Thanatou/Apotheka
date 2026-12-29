import { describe, expect, it } from 'vitest'
import { TitleIndex, titleKeys } from './similarTitles'

const near = (a: string, b: string) => {
  const index = new TitleIndex()
  index.add(titleKeys({ title: a }))
  return index.search(titleKeys({ title: b })).size > 0
}

describe('similar titles', () => {
  it('finds close duplicates', () => {
    expect(near('The Beginning After the End', 'Beginning After The End')).toBe(true)
    expect(near('Spider-Man', 'Spiderman')).toBe(true)
    expect(near('Pokémon Adventures', 'Pokemon Adventure')).toBe(true)
    expect(near('Solo Leveling', 'Solo Leveling (Official)')).toBe(true)
  })
  it('keeps sequels and different titles apart', () => {
    expect(near('Tokyo Ghoul', 'Tokyo Ghoul 2')).toBe(false)
    expect(near('Final Fantasy VII', 'Final Fantasy VIII')).toBe(false)
    expect(near('Naruto', 'Boruto')).toBe(false)
    expect(near('나 혼자만 레벨업', '전지적 독자 시점')).toBe(false)
  })
})
