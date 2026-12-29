import { describe, expect, it } from 'vitest'
import { assetSrc } from './helpers'

describe('assetSrc', () => {
  it('leaves an already resolved address alone', () => {
    const url = 'asset://localhost/%2Fhome%2Fme%2Fassets%2Fcover.webp'
    expect(assetSrc(url)).toBe(url)
  })
})
