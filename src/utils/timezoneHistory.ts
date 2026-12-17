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

/** The offset of the time zone opened most recently, or undefined when there is no record. */
export const getLastUsedTimezone = async (): Promise<number | undefined> => {
  const database = await getDatabase()
  const timezones = await database.getAll('recent-timezones')
  let latest: RecentTimezone | undefined
  for (const timezone of timezones) {
    if (!latest || timezone.lastUsedAt > latest.lastUsedAt) {
      latest = timezone
    }
  }
  return latest?.offsetHours
}

export const formatTimezoneLabel = (hours: number) => {
  if (hours === 0) {
    return 'UTC'
  }
  const sign = hours > 0 ? '+' : '-'
  return `UTC${sign}${Math.abs(hours)}`
}

export const saveRecentTimezone = async (offsetHours: number): Promise<void> => {
  const database = await getDatabase()
  await database.put('recent-timezones', { offsetHours, lastUsedAt: Date.now() })
}

export const removeRecentTimezone = async (offsetHours: number): Promise<void> => {
  const database = await getDatabase()
  await database.delete('recent-timezones', offsetHours)
}
