import type { Item, MangaVolume } from './types'
import { coverUrlFor, mangaToPatch, originLabel, pickLocalized, type MdAuthorRel, type MdCoverEntry, type MdManga } from './utils/mangadex'
import { FetcherModal, type FetcherResult } from './components/FetcherModal'
import { assetBasename, downloadImageAsset } from './utils/files'
import { t } from './i18n'

interface Props {
  initialQuery: string
  categoryId: string
  onApply: (patch: Partial<Item>, coverPath?: string, bannerPath?: string) => void
  onClose: () => void
}

export default function MangaDexFetcher({ initialQuery, categoryId, onApply, onClose }: Props) {
  const search = async (q: string): Promise<FetcherResult<MdManga>> => {
    const r = await window.ipcRenderer.invoke('mangadex:search', q)
    return r?.ok ? { ok: true, data: r.data as MdManga[] } : { ok: false, error: r?.error ?? t('Search failed') }
  }

  const apply = async (m: MdManga) => {
    const title = pickLocalized(m.attributes.title) || ''
    const url = coverUrlFor(m, 512)
    const coverPath = url
      ? await downloadImageAsset( url, categoryId, 'cover', assetBasename(title, 'cover')) as string | null
      : null

    const covers = await window.ipcRenderer.invoke('mangadex:covers', m.id) as { ok: boolean; data?: MdCoverEntry[] }
    let volumeCovers: MangaVolume[] = []
    if (covers?.ok && Array.isArray(covers.data)) {
      const tagged = covers.data.filter((c) => c.attributes?.volume && c.attributes?.fileName)
      const seen = new Set<string>()
      const unique: MdCoverEntry[] = []
      for (const c of tagged) {
        const vol = c.attributes!.volume!
        if (seen.has(vol)) continue
        seen.add(vol); unique.push(c)
      }
      const downloads = await Promise.all(unique.map(async (c): Promise<MangaVolume | null> => {
        const vol = c.attributes!.volume!
        const file = c.attributes!.fileName!
        const coverUrl = `https://uploads.mangadex.org/covers/${m.id}/${file}.512.jpg`
        const rel = await downloadImageAsset( coverUrl, categoryId, 'volume', assetBasename(title, 'volume', vol)) as string | null
        return rel ? { id: crypto.randomUUID() as string, number: vol, cover: rel } : null
      }))
      volumeCovers = downloads.filter((v): v is MangaVolume => v !== null)
    }
    const patch = mangaToPatch(m)
    if (volumeCovers.length > 0) patch.volumeCovers = volumeCovers
    onApply(patch, coverPath || undefined, undefined)
    onClose()
  }

  return (
    <FetcherModal<MdManga>
      title={t('MangaDex')}
      hint={
        <>{t('Free, no API key. Applying overwrites title, alternative titles, description, release year, authors, artists, genres, total chapters/volumes, publication status, cover and per-volume covers (each volume that MangaDex has art for lands in the gallery). Rating, reading status, notes and personal history are left alone. Each hit is labelled by origin (JP / KR / CN) so you can spot manga vs manhwa vs manhua at a glance.')}</>
      }
      placeholder={t('Search title, e.g. \'chainsaw man\' or \'solo leveling\'…')}
      initialQuery={initialQuery}
      onSearch={search}
      onApply={apply}
      onClose={onClose}
      renderHit={(m) => {
        const a = m.attributes
        const title = pickLocalized(a.title) || '(untitled)'
        const authors = m.relationships?.filter((r): r is MdAuthorRel => r.type === 'author').map((r) => r.attributes?.name).filter(Boolean).slice(0, 2)
        const sub = [
          originLabel(a.originalLanguage),
          a.year,
          a.status,
          authors?.join(' · ') || null,
        ].filter(Boolean).join(' · ')
        return {
          key: m.id,
          title,
          sub,
          thumbUrl: coverUrlFor(m, 256) ?? undefined,
          desc: pickLocalized(a.description),
          alt: [...Object.values(a.title ?? {}), ...(a.altTitles ?? []).flatMap((x) => Object.values(x))],
          year: a.year,
        }
      }}
    />
  )
}
