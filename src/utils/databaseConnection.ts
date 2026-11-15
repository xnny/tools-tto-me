import { openDB, type DBSchema, type IDBPDatabase, type OpenDBCallbacks } from 'idb'

type ConnectionState<Schema extends DBSchema> =
  | { status: 'closed' }
  | { status: 'opening'; database: Promise<IDBPDatabase<Schema>> }
  | { status: 'open'; database: Promise<IDBPDatabase<Schema>> }

/**
 * Share one IndexedDB connection per database and reopen it on demand.
 *
 *   closed ──first use──▶ opening ──▶ open
 *     ▲                      │          │
 *     └──────open failed─────┘          │
 *     └──blocking (another tab upgrades) or terminated──┘
 *
 * Every transition back to closed checks that it still concerns the current
 * connection, so a late event from an old one cannot discard its replacement.
 */
export function createDatabaseConnection<Schema extends DBSchema>(
  name: string,
  version: number,
  upgrade: NonNullable<OpenDBCallbacks<Schema>['upgrade']>,
): () => Promise<IDBPDatabase<Schema>> {
  let state: ConnectionState<Schema> = { status: 'closed' }

  return () => {
    if (state.status !== 'closed') return state.database

    const isCurrent = () => state.status !== 'closed' && state.database === database
    const release = () => {
      if (isCurrent()) state = { status: 'closed' }
    }

    const database: Promise<IDBPDatabase<Schema>> = openDB<Schema>(name, version, {
      upgrade,
      blocking() {
        void database.then((connection) => connection.close())
        release()
      },
      terminated: release,
    })

    state = { status: 'opening', database }
    database.then(() => {
      if (isCurrent()) state = { status: 'open', database }
    }, release)

    return database
  }
}
