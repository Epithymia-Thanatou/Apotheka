import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import type { AnyItem } from '../types'
import { findDetails, hasIgdbKeys, type IgdbKeys } from '../utils/gameDetails'
import { t } from '../i18n'

interface Options {
  loaded: boolean
  items: AnyItem[]
  setItems: Dispatch<SetStateAction<AnyItem[]>>
  skipHistoryRef: MutableRefObject<boolean>
  setToast: (msg: string) => void
  keys: IgdbKeys
}

const GAP_MS = 2500
const MAX_FAILURES = 5

export function useComicDetails({ loaded, items, setItems, skipHistoryRef, setToast, keys }: Options) {
  const keysRef = useRef(keys)
  keysRef.current = keys
  const itemsRef = useRef(items)
  itemsRef.current = items
  const running = useRef(false)
  const failed = useRef(new Set<string>())
  const [remaining, setRemaining] = useState(0)
  const waiting = (i: AnyItem) => !!i.detailsQueued && !failed.current.has(i.id) &&
    (i.categoryId !== 'videojuegos' || hasIgdbKeys(keysRef.current))
  const queued = items.filter(waiting).length

  useEffect(() => {
    if (!loaded || !queued || running.current) return
    running.current = true
    void (async () => {
      let failures = 0
      let found = 0
      try {
        while (failures < MAX_FAILURES) {
          const item = itemsRef.current.find(waiting)
          if (!item) break
          setRemaining(itemsRef.current.filter(waiting).length)
          const r = await findDetails(item, keysRef.current).catch(() => ({ failed: true, match: undefined }))
          if (r.failed) {
            failures++
            failed.current.add(item.id)
          } else {
            failures = 0
            if (r.match) found++
            const done = (i: AnyItem) => (i.id === item.id ? { ...i, detailsQueued: undefined, detailsMatch: r.match } as AnyItem : i)
            itemsRef.current = itemsRef.current.map(done)
            skipHistoryRef.current = true
            setItems((prev) => prev.map(done))
          }
          await new Promise((res) => setTimeout(res, GAP_MS))
        }
        setToast(failures >= MAX_FAILURES
          ? t('Looking up details stopped after repeated errors. Restart to try again.')
          : t('Finished looking up. Matches to review: {found}', { found }))
      } finally {
        running.current = false
        setRemaining(0)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, queued > 0])

  return { remaining }
}
