import type { DBSchema } from 'idb'
import { createDatabaseConnection } from './databaseConnection'

export interface RecentTimezone {
  offsetHours: number
  lastUsedAt: number
}

interface TimezoneHistoryDB extends DBSchema {
  'recent-timezones': {
    key: number
    value: RecentTimezone
  }
}

const getDatabase = createDatabaseConnection<TimezoneHistoryDB>('tto-timezone', 1, (database) => {
  database.createObjectStore('recent-timezones', { keyPath: 'offsetHours' })
})

export const getRecentTimezones = async (): Promise<RecentTimezone[]> => {
  const database = await getDatabase()
  const timezones = await database.getAll('recent-timezones')
  return timezones.sort((a, b) => a.offsetHours - b.offsetHours)
}

export const saveRecentTimezone = async (offsetHours: number): Promise<void> => {
  const database = await getDatabase()
  await database.put('recent-timezones', { offsetHours, lastUsedAt: Date.now() })
}

export const removeRecentTimezone = async (offsetHours: number): Promise<void> => {
  const database = await getDatabase()
  await database.delete('recent-timezones', offsetHours)
}
