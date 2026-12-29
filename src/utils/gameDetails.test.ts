import { describe, expect, it } from 'vitest'
import type { AnyItem } from '../types'
import { findGameDetails } from './gameDetails'

const item = (title: string) => ({ id: '1', categoryId: 'videojuegos', title, createdAt: 0 }) as AnyItem
const reply = async () => ({ ok: true, data: [
  { id: 1, name: 'Resident Evil 4', first_release_date: 1105401600 },
  { id: 2, name: 'Resident Evil 4', first_release_date: 1679616000 },
  { id: 3, name: 'Hades' },
] })

describe('game details', () => {
  it('matches a single exact title', async () => {
    expect((await findGameDetails(item('Hades'), {}, reply)).match?.sources).toEqual(['IGDB'])
  })
  it('asks when two games share a name', async () => {
    expect((await findGameDetails(item('Resident Evil 4'), {}, reply)).match?.options).toHaveLength(2)
  })
  it('uses a year in the title to choose', async () => {
    expect((await findGameDetails(item('Resident Evil 4 (2023)'), {}, reply)).match?.options).toBeUndefined()
  })
})
