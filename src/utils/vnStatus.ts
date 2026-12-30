import type { AnyItem, GameStatus } from '../types'

const FROM_VN: Record<string, GameStatus> = {
  plan_to_play: 'backlog', playing: 'playing', paused: 'shelved', completed: 'completed', dropped: 'dropped',
}

/** Visual novels use the same statuses as games; converts items saved with the old VN ones. */
export function toGameStatus<T extends AnyItem>(item: T): T {
  if (item.categoryId !== 'visual_novels' || item.gameStatus) return item
  return { ...item, gameStatus: FROM_VN[item.visualNovelStatus ?? 'plan_to_play'] ?? 'backlog', visualNovelStatus: undefined }
}
