import { useEffect, useState } from 'react'
import type { AnyItem } from '../types'
import { findDetails, hasIgdbKeys, type IgdbKeys } from '../utils/gameDetails'
import { fillEmpty } from '../utils/autoFill'
import { assetBasename, downloadImageAsset } from '../utils/files'
import { t } from '../i18n'

interface Props {
  item: AnyItem
  keys: IgdbKeys
  onApply: (patch: Partial<AnyItem>, coverPath?: string, bannerPath?: string) => void
  onClose: () => void
}

type Result = Awaited<ReturnType<typeof findDetails>>

export function ComicAutoFill({ item, keys, onApply, onClose }: Props) {
  const [igdb] = useState(keys)
  const [start] = useState(item)
  const [result, setResult] = useState<Result | null>(null)
  const needsKeys = item.categoryId === 'videojuegos' && !hasIgdbKeys(igdb)
  const [busy, setBusy] = useState(!needsKeys)

  useEffect(() => {
    let live = true
    if (needsKeys) return
    void findDetails(start, igdb)
      .catch((): Result => ({ failed: true }))
      .then((r) => { if (live) { setResult(r); setBusy(false) } })
    return () => { live = false }
  }, [start, igdb, needsKeys])

  const apply = async (match: NonNullable<Result['match']>) => {
    setBusy(true)
    const cover = match.coverUrl && !start.cover
      ? await downloadImageAsset(match.coverUrl, start.categoryId, 'cover', assetBasename(start.title, 'cover'))
      : null
    const banner = match.bannerUrl && !start.bannerImage
      ? await downloadImageAsset(match.bannerUrl, start.categoryId, 'banner', assetBasename(start.title, 'banner'))
      : null
    onApply(fillEmpty(start, match.patch as Partial<AnyItem>), cover ?? undefined, banner ?? undefined)
    onClose()
  }
  const choose = async (id: number) => {
    setBusy(true)
    const r = await findDetails(start, igdb, id).catch((): Result => ({ failed: true }))
    if (r.match && !r.match.options) await apply(r.match)
    else { setResult(r); setBusy(false) }
  }
  const match = result?.match

  return (
    <div className="modal-overlay">
      <div className="modal-panel details-review" role="dialog" aria-modal="true" aria-label={t('Auto fill')}>
        <div className="modal-header">
          <h2>{t('Auto fill')}: {start.title}</h2>
          <button type="button" className="secondary-btn" onClick={onClose}>{t('Close')}</button>
        </div>
        <div className="modal-body">
          {busy && <p>{t('Looking up details…')}</p>}
          {needsKeys && <p>{t('Add your IGDB keys in Settings, under Integrations.')}</p>}
          {!needsKeys && !busy && !match && <p>{result?.failed ? t('Could not reach the sources. Try again later.') : t('Nothing new found.')}</p>}
          {!busy && match && !match.options && (
            <>
              <p>{[match.patch.title, match.patch.comicType, match.patch.pubStatus, match.patch.releaseDate].filter(Boolean).join(' · ')}</p>
              <p>{t('Found on: {sources}', { sources: (match.sources ?? []).join(', ') })}</p>
              <button type="button" className="secondary-btn" onClick={() => void apply(match)}>{t('Fill empty fields')}</button>
            </>
          )}
          {!busy && match?.options?.map((o) => (
            <div key={o.id} className="details-row details-option">
              <span />
              <div>{[o.title, o.type, o.year].filter(Boolean).join(' · ')}</div>
              <button type="button" className="secondary-btn" onClick={() => void choose(o.id)}>{t('Use this')}</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
