import type { AnyItem } from '../types'

const IMAGE_KEY = /^(cover|cover\d|coverimage|bannerimage\d?|banner|logoimage|logo|photo|icon|iconlocked|art|poster|image|thumbnail|altcovers|screenshots)$/i
const REMOTE = /^https?:\/\//i

export const kindOf = (key: string) => (/banner/i.test(key) ? 'banner' : /logo/i.test(key) ? 'logo' : 'cover')

export function remoteImages(value: unknown, key = '', out: { url: string; kind: string }[] = []) {
  if (typeof value === 'string') {
    if (IMAGE_KEY.test(key) && REMOTE.test(value)) out.push({ url: value, kind: kindOf(key) })
  } else if (Array.isArray(value)) {
    for (const v of value) remoteImages(v, key, out)
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) if (k !== 'detailsMatch') remoteImages(v, k, out)
  }
  return out
}

export function localize(value: unknown, saved: Map<string, string>, key = ''): unknown {
  if (typeof value === 'string') return IMAGE_KEY.test(key) ? saved.get(value) ?? value : value
  if (Array.isArray(value)) return value.map((v) => localize(v, saved, key))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'detailsMatch' ? v : localize(v, saved, k)]))
  }
  return value
}

export const localizeItem = (item: AnyItem, saved: Map<string, string>) => localize(item, saved) as AnyItem
