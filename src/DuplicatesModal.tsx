import { useEffect, useMemo, useState } from 'react'
import type { Item } from './types'
import { assetSrc } from './types'
import { CATEGORIES } from './categories'
import { locale, t } from './i18n'
import { TitleIndex, genericNames, titleKeys } from './utils/similarTitles'

interface Props {
  items: Item[]
  onOpenItem: (item: Item) => void
  onClose: () => void
  ignoredPairs?: string[]
  onIgnoredChange: (change: (keys: string[]) => string[]) => void
}

interface Pair {
  a: Item
  b: Item
  ratio: number
}

/** Works in short slices so the window stays responsive. */
function findDuplicates(items: Item[], onDone: (pairs: Pair[]) => void): () => void {
  const indexes = new Map<string, { index: TitleIndex; items: Item[] }>()
  const pairs: Pair[] = []
  let next = 0
  let timer = 0
  const generic = genericNames(items)
  const step = () => {
    const start = Date.now()
    while (next < items.length && Date.now() - start < 30) {
      const item = items[next++]
      let group = indexes.get(item.categoryId)
      if (!group) indexes.set(item.categoryId, group = { index: new TitleIndex(), items: [] })
      const keys = titleKeys(item, generic)
      for (const [i, ratio] of group.index.search(keys)) pairs.push({ a: group.items[i], b: item, ratio })
      group.index.add(keys)
      group.items.push(item)
    }
    if (next < items.length) timer = window.setTimeout(step, 0)
    else onDone(pairs.sort((x, y) => x.ratio - y.ratio))
  }
  timer = window.setTimeout(step, 0)
  return () => window.clearTimeout(timer)
}

const NOT_DETAILS = new Set(['id', 'categoryId', 'createdAt', 'updatedAt', 'pinnedAt', 'detailsMatch', 'detailsQueued', 'autoFillPending'])

function filledFields(item: Item): number {
  return Object.entries(item).filter(([key, value]) =>
    !NOT_DETAILS.has(key) && value !== undefined && value !== null && value !== '' && value !== false && value !== 0 &&
    !(Array.isArray(value) && value.length === 0)).length
}

const lastChange = (item: Item) => item.updatedAt ?? item.createdAt

export default function DuplicatesModal({ items, onOpenItem, onClose, ignoredPairs, onIgnoredChange }: Props) {
  const ignored = new Set(ignoredPairs)

  const [found, setFound] = useState<Pair[] | null>(null)
  const sections = CATEGORIES.filter((c) => items.some((i) => i.categoryId === c.id))
  const [section, setSection] = useState('')
  const inSection = useMemo(() => items.filter((i) => i.categoryId === section), [items, section])
  useEffect(() => {
    setFound(null)
    if (section) return findDuplicates(inSection, setFound)
  }, [inSection, section])
  const pairs = found ?? []
  const visible = pairs.filter((p) => !ignored.has(pairKey(p)))

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel duplicates-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t('Similar titles')}</h2>
          <button type="button" className="panel-close" onClick={onClose} aria-label={t('Close')}>✕</button>
        </div>
        <div className="modal-body">
          <p className="hint">
            {t('Titles that look close within the same category. Nothing is deleted here — this is a heads-up so you can open both, decide which to keep, and remove the other by hand.')}
          </p>
          <label className="dup-section">
            {t('Section')}
            <select value={section} onChange={(e) => setSection(e.target.value)}>
              <option value="" disabled>{t('Choose a section')}</option>
              {sections.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          {section !== '' && found === null && <p className="hint">{t('Checking titles…')}</p>}
          {found !== null && visible.length === 0 && (
            <p className="hint" style={{ marginTop: 24 }}>
              {pairs.length === 0
                ? t('No suspicious pairs. Your library looks clean.')
                : t('All pairs here are marked as not related.')}
            </p>
          )}
          {pairs.length > visible.length && (
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                const here = new Set(pairs.map(pairKey))
                onIgnoredChange((keys) => keys.filter((k) => !here.has(k)))
              }}
            >
              {t('Show ignored pairs ({n})', { n: pairs.length - visible.length })}
            </button>
          )}
          {visible.map((p) => (
            <DupRow
              key={pairKey(p)}
              pair={p}
              onOpen={(it) => { onOpenItem(it); onClose() }}
              onIgnore={() => onIgnoredChange((keys) => [...keys, pairKey(p)])}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function pairKey(p: Pair): string {
  return p.a.id < p.b.id ? `${p.a.id}::${p.b.id}` : `${p.b.id}::${p.a.id}`
}

function DupRow({ pair, onOpen, onIgnore }: {
  pair: Pair
  onOpen: (item: Item) => void
  onIgnore: () => void
}) {
  const catLabel = CATEGORIES.find((c) => c.id === pair.a.categoryId)?.label ?? pair.a.categoryId
  const pct = Math.round((1 - pair.ratio) * 100)
  return (
    <div className="dup-row">
      <div className="dup-side">
        <button type="button" className="dup-thumb-btn" onClick={() => onOpen(pair.a)}>
          <div className="dup-thumb">
            {assetSrc(pair.a.cover) ? <img src={assetSrc(pair.a.cover)} alt="" /> : <span>{pair.a.title.charAt(0)}</span>}
          </div>
          <div className="dup-title">{pair.a.title}</div>
        </button>
        <DupInfo item={pair.a} other={pair.b} />
      </div>
      <div className="dup-mid">
        <span className="dup-similarity">{pct}%</span>
        <span className="dup-cat">{catLabel}</span>
        <button type="button" className="link-btn" onClick={onIgnore}>{t('Ignore')}</button>
      </div>
      <div className="dup-side">
        <button type="button" className="dup-thumb-btn" onClick={() => onOpen(pair.b)}>
          <div className="dup-thumb">
            {assetSrc(pair.b.cover) ? <img src={assetSrc(pair.b.cover)} alt="" /> : <span>{pair.b.title.charAt(0)}</span>}
          </div>
          <div className="dup-title">{pair.b.title}</div>
        </button>
        <DupInfo item={pair.b} other={pair.a} />
      </div>
    </div>
  )
}

/** The newer and the fuller copy of a pair are highlighted. */
function DupInfo({ item, other }: { item: Item; other: Item }) {
  const date = new Date(lastChange(item)).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })
  const filled = filledFields(item)
  return (
    <div className="dup-info">
      <span className={lastChange(item) > lastChange(other) ? 'dup-best' : undefined}>
        {item.updatedAt ? t('Updated {date}', { date }) : t('Added {date}', { date })}
      </span>
      <span className={filled > filledFields(other) ? 'dup-best' : undefined}>{t('{n} fields filled', { n: filled })}</span>
    </div>
  )
}
