import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openDB, type DBSchema, type OpenDBCallbacks } from 'idb'
import { createDatabaseConnection } from '../utils/databaseConnection'

vi.mock('idb', () => ({ openDB: vi.fn<typeof openDB>() }))

type Callbacks = OpenDBCallbacks<DBSchema>
const fakeDatabase = () => ({ close: vi.fn<() => void>() })
const callbacksOf = (call: number) => vi.mocked(openDB).mock.calls[call]?.[2] as Callbacks
const blocking = (call: number) =>
  callbacksOf(call).blocking?.(1, 2, new Event('versionchange') as IDBVersionChangeEvent)

beforeEach(() => {
  vi.mocked(openDB).mockReset()
})

describe('shared database connection', () => {
  it('opens once and reuses the connection', async () => {
    const database = fakeDatabase()
    vi.mocked(openDB).mockResolvedValue(database as never)
    const connect = createDatabaseConnection('db', 1, () => {})

    expect(await connect()).toBe(database)
    expect(await connect()).toBe(database)
    expect(openDB).toHaveBeenCalledTimes(1)
  })

  it('reopens after a failed open', async () => {
    const database = fakeDatabase()
    vi.mocked(openDB).mockRejectedValueOnce(new Error('blocked'))
    vi.mocked(openDB).mockResolvedValueOnce(database as never)
    const connect = createDatabaseConnection('db', 1, () => {})

    await expect(connect()).rejects.toThrow('blocked')
    expect(await connect()).toBe(database)
    expect(openDB).toHaveBeenCalledTimes(2)
  })

  it('closes and reopens when another tab needs to upgrade', async () => {
    const first = fakeDatabase()
    const second = fakeDatabase()
    vi.mocked(openDB).mockResolvedValueOnce(first as never)
    vi.mocked(openDB).mockResolvedValueOnce(second as never)
    const connect = createDatabaseConnection('db', 1, () => {})

    await connect()
    blocking(0)
    await Promise.resolve()
    expect(first.close).toHaveBeenCalledTimes(1)
    expect(await connect()).toBe(second)
  })

  it('reopens after the browser terminates the connection', async () => {
    vi.mocked(openDB).mockResolvedValue(fakeDatabase() as never)
    const connect = createDatabaseConnection('db', 1, () => {})

    await connect()
    callbacksOf(0).terminated?.()
    await connect()
    expect(openDB).toHaveBeenCalledTimes(2)
  })

  it('ignores late events from a connection that was already replaced', async () => {
    const second = fakeDatabase()
    vi.mocked(openDB).mockResolvedValueOnce(fakeDatabase() as never)
    vi.mocked(openDB).mockResolvedValueOnce(second as never)
    const connect = createDatabaseConnection('db', 1, () => {})

    await connect()
    callbacksOf(0).terminated?.()
    await connect()
    callbacksOf(0).terminated?.()
    blocking(0)
    expect(await connect()).toBe(second)
    expect(second.close).not.toHaveBeenCalled()
    expect(openDB).toHaveBeenCalledTimes(2)
  })
})
