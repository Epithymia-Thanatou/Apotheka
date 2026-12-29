const SEQUEL = /^(\d+|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii)$/

export function normalizeTitle(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s*[([{][^)\]}]*[)\]}]\s*$/, '')
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(the|a|an) /, '')
}

function levenshtein(a: string, b: string, limit: number): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  let curr = new Array<number>(b.length + 1).fill(0)
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    let low = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
      if (curr[j] < low) low = curr[j]
    }
    if (low > limit) return low
    ;[prev, curr] = [curr, prev]
  }
  return prev[b.length]
}

const numbers = (s: string) => s.split(' ').filter((w) => SEQUEL.test(w)).join(' ')

/** 0 for the same title once normalized, up to 0.2 for a near match, null if different. Takes normalized titles. */
export function titleDistance(a: string, b: string): number | null {
  if (!a || !b) return null
  if (a === b || a.replace(/ /g, '') === b.replace(/ /g, '')) return 0
  const max = Math.max(a.length, b.length)
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) / max > 0.2) return null
  if (numbers(a) !== numbers(b)) return null
  const ratio = levenshtein(a, b, max * 0.2) / max
  return ratio <= 0.2 ? ratio : null
}

interface Titled { title: string; alternativeTitles?: string[] }

export function titleKeys(item: Titled): string[] {
  return [...new Set([item.title, ...(item.alternativeTitles ?? [])].map(normalizeTitle).filter(Boolean))]
}

const compact = (s: string) => s.replace(/ /g, '')

function bigrams(s: string): string[] {
  const out = new Set<string>()
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2))
  return [...out]
}

/** Finds similar items without comparing every title against every other. */
export class TitleIndex {
  private keys: string[] = []
  private owners: number[] = []
  private exact = new Map<string, number[]>()
  private grams = new Map<string, number[]>()
  private shared: number[] = []
  private size = 0

  /** Returns the new item's number, counting from 0. */
  add(keys: string[]): number {
    const owner = this.size++
    for (const key of keys) {
      const id = this.keys.push(key) - 1
      this.owners.push(owner)
      this.shared.push(0)
      push(this.exact, compact(key), owner)
      for (const g of bigrams(key)) push(this.grams, g, id)
    }
    return owner
  }

  /** Item number to best distance, for every item similar to these titles. */
  search(keys: string[]): Map<number, number> {
    const found = new Map<number, number>()
    for (const key of keys) {
      for (const owner of this.exact.get(compact(key)) ?? []) found.set(owner, 0)
      if (key.length < 5) continue
      const grams = bigrams(key)
      const touched: number[] = []
      for (const g of grams) {
        for (const id of this.grams.get(g) ?? []) {
          if (this.shared[id]++ === 0) touched.push(id)
        }
      }
      // One edit changes at most two bigrams, so a near match must share the rest.
      const needed = Math.max(1, grams.length - 2 * Math.floor(key.length * 0.25))
      for (const id of touched) {
        const length = this.keys[id].length
        if (this.shared[id] >= needed && Math.abs(length - key.length) <= 0.2 * Math.max(length, key.length)) {
          const d = titleDistance(key, this.keys[id])
          const owner = this.owners[id]
          if (d !== null && d < (found.get(owner) ?? Infinity)) found.set(owner, d)
        }
        this.shared[id] = 0
      }
    }
    return found
  }
}

function push(map: Map<string, number[]>, key: string, value: number) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}
