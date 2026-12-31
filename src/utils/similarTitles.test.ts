import { describe, expect, it } from 'vitest'
import { TitleIndex, genericNames, titleKeys } from './similarTitles'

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
  it('does not match on a subtitle, a franchise name or one shared alternative name', () => {
    expect(near('Fate/Stay Night [Unlimited Blade Works]', "Fate/Stay Night [Heaven's Feel]")).toBe(false)
    const items = ['Prisma Illya', 'FoxTail', 'Turas Realta'].map((title) => ({ title, alternativeTitles: ['Fate'] }))
    expect(genericNames(items).has('fate')).toBe(true)
    const index = new TitleIndex()
    index.add(titleKeys({ title: 'Melty Blood', alternativeTitles: ['メルティブラッド'] }))
    expect(index.search(titleKeys({ title: 'Melty Blood X', alternativeTitles: ['メルティブラッド'] })).size).toBe(0)
  })
  it('keeps sequels and different titles apart', () => {
    expect(near('Tokyo Ghoul', 'Tokyo Ghoul 2')).toBe(false)
    expect(near('Prisma Illya 2wei!', 'Prisma Illya 3rei!!')).toBe(false)
    expect(near('Epic of Remnant: Shinjuku', 'Epic of Remnant: Agartha')).toBe(false)
    expect(near('Final Fantasy VII', 'Final Fantasy VIII')).toBe(false)
    expect(near('Naruto', 'Boruto')).toBe(false)
    expect(near('나 혼자만 레벨업', '전지적 독자 시점')).toBe(false)
  })
})
