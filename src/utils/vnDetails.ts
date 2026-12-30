import type { AnyItem } from '../types'
import { DEVSTATUS_MAP, LENGTH_MAP, pickTags, stripBBCode, toStaff, type VndbVnHit } from '../VndbFetcher'
import { titleMatches } from './autoFill'

type Invoke = (channel: string, ...args: unknown[]) => Promise<unknown>

const MAX_OPTIONS = 5
const numberOf = (h: VndbVnHit) => Number(h.id.slice(1))

function patchFrom(h: VndbVnHit): Record<string, unknown> {
  const released = h.released ?? ''
  return {
    title: h.title,
    vnDescription: stripBBCode(h.description),
    releaseDate: /^\d{4}-\d{2}-\d{2}$/.test(released) ? released : undefined,
    releaseYear: /^\d{4}/.test(released) ? released.slice(0, 4) : undefined,
    devs: h.developers?.map((d) => d.name),
    platforms: h.platforms,
    vnLanguages: h.languages,
    vnOriginalLanguage: h.olang,
    vnAliases: [h.alttitle, ...(h.aliases ?? [])].filter((v) => !!v && v !== h.title),
    vnLength: h.length ? LENGTH_MAP[h.length] : undefined,
    vnDevStatus: h.devstatus !== undefined ? DEVSTATUS_MAP[h.devstatus] : undefined,
    vnCommunityRating: h.rating ? (h.rating / 10).toFixed(2) : undefined,
    vnStaff: toStaff(h),
    tags: pickTags(h),
    vndbId: h.id,
    nsfw: (h.image?.sexual ?? 0) >= 1 || (h.image?.violence ?? 0) >= 2,
  }
}

export async function findVnDetails(
  item: AnyItem,
  invoke: Invoke = (channel, ...args) => window.ipcRenderer.invoke(channel, ...args),
  chosenId?: number,
): Promise<{ failed: boolean; match?: AnyItem['detailsMatch'] }> {
  // A trailing note such as "(otome)" is not part of the name.
  const term = item.title.replace(/\s*\([^)]*\)\s*$/, '').trim()
  const r = await invoke('vndb:search', term) as { ok: boolean; data?: VndbVnHit[] }
  if (!r?.ok) return { failed: true }
  const hits = r.data ?? []
  const exact = hits.filter((h) => titleMatches(term, [h.title, h.alttitle, ...(h.aliases ?? [])]))
  const chosen = chosenId ? hits.find((h) => numberOf(h) === chosenId) : exact.length === 1 ? exact[0] : undefined
  if (chosen) return { failed: false, match: { patch: patchFrom(chosen), coverUrl: chosen.image?.url, sources: ['VNDB'] } }
  const options = (exact.length ? exact : hits).slice(0, MAX_OPTIONS)
    .map((h) => ({ id: numberOf(h), title: h.title, year: h.released?.slice(0, 4), coverUrl: h.image?.url }))
  return { failed: false, match: options.length ? { patch: {}, options } : undefined }
}
