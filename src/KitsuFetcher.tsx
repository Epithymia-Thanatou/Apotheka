import type { Item } from './types'
import { hitToPatch, pickTitle, type KitsuHit, type Kind } from './utils/kitsu'
import { FetcherModal, type FetcherResult } from './components/FetcherModal'
import { assetBasename, downloadImageAsset } from './utils/files'
import { t } from './i18n'

interface Props {
  initialQuery: string
  kind: Kind
  categoryId: string
  onApply: (patch: Partial<Item>, coverPath?: string, bannerPath?: string) => void
  onClose: () => void
}

export default function KitsuFetcher({ initialQuery, kind, categoryId, onApply, onClose }: Props) {
  const search = async (q: string): Promise<FetcherResult<KitsuHit>> => {
    const r = await window.ipcRenderer.invoke('kitsu:search', q, kind)
    return r?.ok ? { ok: true, data: r.data as KitsuHit[] } : { ok: false, error: r?.error ?? t('Search failed') }
  }

  const apply = async (h: KitsuHit) => {
    const a = h.attributes
    const title = a.canonicalTitle || a.titles?.en || a.titles?.en_jp || a.titles?.ja_jp || ''
    const coverUrl = a.posterImage?.large || a.posterImage?.medium || a.posterImage?.small
    const bannerUrl = a.coverImage?.large || a.coverImage?.original
    const coverPath = coverUrl
      ? await downloadImageAsset( coverUrl, categoryId, 'cover', assetBasename(title, 'cover')) as string | null
      : null
    const bannerPath = bannerUrl
      ? await downloadImageAsset( bannerUrl, categoryId, 'banner', assetBasename(title, 'banner')) as string | null
      : null

    onApply(hitToPatch(kind, h), coverPath || undefined, bannerPath || undefined)
    onClose()
  }

  return (
    <FetcherModal<KitsuHit>
      title={kind === 'anime' ? t('Kitsu · Anime') : t('Kitsu · Manga')}
      hint={
        <>{t('Free, no API key. Best used as a fallback when AniList / MAL{value} miss a title. Applying overwrites title, alt titles, description, cover, banner, dates, {value2}. Rating, notes, watch/read status and personal history are left alone.', { value: kind === 'manga' ? t(' / MangaDex') : '', value2: kind === 'anime'
          ? t('format, airing status, total episodes and episode duration')
          : t('total chapters and volumes') })}</>
      }
      placeholder={t('Search {kind}…', { kind: kind })}
      initialQuery={initialQuery}
      onSearch={search}
      onApply={apply}
      onClose={onClose}
      renderHit={(h) => {
        const a = h.attributes
        const t = pickTitle(a)
        const y = (a.startDate ?? '').slice(0, 4)
        const sub = [
          a.showType || a.mangaType || null,
          y,
          kind === 'anime'
            ? (a.episodeCount ? `${a.episodeCount} eps` : null)
            : (a.chapterCount ? `${a.chapterCount} ch` : null),
          a.averageRating ? `★ ${(parseFloat(a.averageRating) / 10).toFixed(1)}` : null,
        ].filter(Boolean).join(' · ')
        return {
          key: h.id,
          title: t,
          sub,
          thumbUrl: a.posterImage?.small || a.posterImage?.tiny,
          desc: a.synopsis || a.description,
          alt: [a.canonicalTitle, ...Object.values(a.titles ?? {}), ...(a.abbreviatedTitles ?? [])],
          year: y,
        }
      }}
    />
  )
}
