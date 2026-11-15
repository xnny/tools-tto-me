import type { DBSchema } from 'idb'
import { createDatabaseConnection } from './databaseConnection'
import { validateTotpConfig, type TotpConfig, type TotpRecord } from './twoFactor'

interface TwoFactorDatabase extends DBSchema {
  records: {
    key: number
    value: Omit<TotpRecord, 'id'> & { id?: number }
  }
}

const getDatabase = createDatabaseConnection<TwoFactorDatabase>('tto-2af', 1, (database) => {
  database.createObjectStore('records', { keyPath: 'id', autoIncrement: true })
})

export const getTwoFactorRecords = async (): Promise<TotpRecord[]> => {
  const database = await getDatabase()
  const records = await database.getAll('records')
  return records
    .map((record) => {
      if (record.id === undefined) throw new Error('Two-factor record is missing its ID')
      return { ...validateTotpConfig(record), id: record.id, createdAt: record.createdAt }
    })
    .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id)
}

export const addTwoFactorRecord = async (config: TotpConfig): Promise<TotpRecord> => {
  const record = { ...validateTotpConfig(config), createdAt: Date.now() }
  const database = await getDatabase()
  const transaction = database.transaction('records', 'readwrite')
  const [id] = await Promise.all([transaction.store.add(record), transaction.done])
  return { ...record, id }
}

export const removeTwoFactorRecord = async (id: number): Promise<void> => {
  const database = await getDatabase()
  await database.delete('records', id)
}
