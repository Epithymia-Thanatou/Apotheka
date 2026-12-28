import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import type { AnyItem } from '../types'
import { localizeItem, remoteImages } from '../utils/localImages'
import { assetBasename } from '../utils/files'
import { t } from '../i18n'

interface Options {
  loaded: boolean
  items: AnyItem[]
  setItems: Dispatch<SetStateAction<AnyItem[]>>
  skipHistoryRef: MutableRefObject<boolean>
  setToast: (msg: string) => void
}

const BATCH = 10

export function useLocalImages({ loaded, items, setItems, skipHistoryRef, setToast }: Options) {
  const itemsRef = useRef(items)
  itemsRef.current = items
  const running = useRef(false)
  const tried = useRef(new Set<string>())

  useEffect(() => {
    if (!loaded || running.current) return
    const next = () => itemsRef.current.flatMap((item) =>
      remoteImages(item).filter((i) => !tried.current.has(i.url)).map((i) => ({ ...i, item })))
    if (!next().length) return
    running.current = true
    void (async () => {
      let saved = new Map<string, string>()
      let failed = 0
      const flush = () => {
        if (!saved.size) return
        const done = saved
        saved = new Map()
        const apply = (i: AnyItem) => (remoteImages(i).some((r) => done.has(r.url)) ? localizeItem(i, done) : i)
        itemsRef.current = itemsRef.current.map(apply)
        skipHistoryRef.current = true
        setItems((prev) => prev.map(apply))
      }
      try {
        for (let queue = next(); queue.length; queue = next()) {
          for (const { url, kind, item } of queue.slice(0, BATCH)) {
            if (tried.current.has(url)) continue
            tried.current.add(url)
            const r = await window.ipcRenderer.invoke('image:download', url, item.categoryId, kind, assetBasename(item.title, kind))
              .catch(() => null) as { ok: boolean; path?: string } | null
            if (r?.ok && r.path) saved.set(url, r.path)
            else failed++
          }
          flush()
        }
        if (failed) setToast(t('Pictures that could not be saved locally: {failed}. They will be retried next time.', { failed }))
      } finally {
        flush()
        running.current = false
      }
    })()
  }, [loaded, items, setItems, skipHistoryRef, setToast])
}
