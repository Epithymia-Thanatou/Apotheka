import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import type { AnyItem } from '../types'
import { fillEmpty } from '../utils/autoFill'
import { assetBasename, downloadImageAsset } from '../utils/files'
import { t } from '../i18n'
import { findDetails, type IgdbKeys } from '../utils/gameDetails'
import { imageLinkToDataUrl } from '../utils/webImage'

function Preview({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void imageLinkToDataUrl(url).then((data) => { if (live) setSrc(data) })
    return () => { live = false }
  }, [url])
  return src ? <img src={src} alt="" /> : <span />
}

interface Props {
  items: AnyItem[]
  setItems: Dispatch<SetStateAction<AnyItem[]>>
  remaining: number
  keys: IgdbKeys
}

export function ComicDetailsReview({ items, setItems, remaining, keys }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const matches = items.filter((i) => i.detailsMatch)
  if (!matches.length && !remaining) return null

  const approve = async (item: AnyItem, match = item.detailsMatch!) => {
    const cover = match.coverUrl && !item.cover
      ? await downloadImageAsset(match.coverUrl, item.categoryId, 'cover', assetBasename(item.title, 'cover'))
      : null
    const banner = match.bannerUrl && !item.bannerImage
      ? await downloadImageAsset(match.bannerUrl, item.categoryId, 'banner', assetBasename(item.title, 'banner'))
      : null
    setItems((prev) => prev.map((i) => {
      if (i.id !== item.id) return i
      const next = { ...i, ...fillEmpty(i, match.patch as Partial<AnyItem>), detailsMatch: undefined, updatedAt: Date.now() } as AnyItem
      if (cover && !i.cover) next.cover = cover
      if (banner && !i.bannerImage) next.bannerImage = banner
      return next
    }))
  }
  const run = async (list: AnyItem[]) => {
    setBusy(true)
    try {
      for (const item of list) if (!item.detailsMatch?.options) await approve(item)
    } finally {
      setBusy(false)
    }
  }
  const choose = async (item: AnyItem, id: number) => {
    setBusy(true)
    try {
      const r = await findDetails(item, keys, id)
      if (r.match && !r.match.options) await approve(item, r.match)
    } finally {
      setBusy(false)
    }
  }
  const decline = (ids: Set<string>) =>
    setItems((prev) => prev.map((i) => (ids.has(i.id) ? { ...i, detailsMatch: undefined } as AnyItem : i)))

  return (
    <>
      <button type="button" className="secondary-btn details-notice" onClick={() => setOpen(true)} disabled={!matches.length}>
        {matches.length ? t('Matches to review: {count}', { count: matches.length }) : t('Looking up details: {count} left', { count: remaining })}
      </button>
      {open && matches.length > 0 && (
        <div className="modal-overlay">
          <div className="modal-panel details-review" role="dialog" aria-modal="true" aria-label={t('Review matches')}>
            <div className="modal-header">
              <h2>{t('Review matches')} ({matches.length})</h2>
              <button type="button" className="secondary-btn" onClick={() => setOpen(false)}>{t('Close')}</button>
            </div>
            <div className="modal-body">
              <div className="details-actions">
                <button type="button" className="secondary-btn" disabled={busy} onClick={() => void run(matches)}>{t('Approve all')}</button>
                <button type="button" className="secondary-btn" disabled={busy} onClick={() => decline(new Set(matches.map((i) => i.id)))}>{t('Decline all')}</button>
              </div>
              {matches.slice(0, 50).map((item) => {
                const { patch, coverUrl, sources, options } = item.detailsMatch!
                if (options) {
                  return (
                    <div key={item.id} className="details-uncertain">
                      <div className="details-uncertain-head">
                        <div><strong>{item.title}</strong><div>{t('No exact match. Pick one only if it is the right one.')}</div></div>
                        <button type="button" className="secondary-btn" disabled={busy} onClick={() => decline(new Set([item.id]))}>{t('Decline')}</button>
                      </div>
                      {options.map((o) => (
                        <div key={o.id} className="details-row details-option">
                          {o.coverUrl ? <Preview url={o.coverUrl} /> : <span />}
                          <div>{[o.title, o.type, o.year].filter(Boolean).join(' · ')}</div>
                          <button type="button" className="secondary-btn" disabled={busy} onClick={() => void choose(item, o.id)}>{t('Use this')}</button>
                        </div>
                      ))}
                    </div>
                  )
                }
                return (
                  <div key={item.id} className="details-row">
                    {coverUrl ? <Preview url={coverUrl} /> : <span />}
                    <div>
                      <strong>{item.title}</strong>
                      <div>{[patch.title, patch.comicType, String(patch.releaseDate ?? '').slice(0, 4), patch.pubStatus].filter(Boolean).join(' · ')}</div>
                      {sources && <div>{t('Found on: {sources}', { sources: sources.join(', ') })}</div>}
                    </div>
                    <button type="button" className="secondary-btn" disabled={busy} onClick={() => void run([item])}>{t('Approve')}</button>
                    <button type="button" className="secondary-btn" disabled={busy} onClick={() => decline(new Set([item.id]))}>{t('Decline')}</button>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
