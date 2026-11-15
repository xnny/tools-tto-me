import type { DBSchema } from 'idb'
import { createDatabaseConnection } from './databaseConnection'
import { applyTodoChanges, getTodoStage, type Todo, type TodoChanges } from './todoLifecycle'

export {
  getTodoDeleteAt,
  getTodoStage,
  TODO_RETENTION_MS,
  type Todo,
  type TodoStage,
} from './todoLifecycle'

interface TodoDatabase extends DBSchema {
  todos: {
    key: number
    value: Omit<Todo, 'id'> & { id?: number }
  }
}

const getDatabase = createDatabaseConnection<TodoDatabase>('tto-todos', 1, (database) => {
  database.createObjectStore('todos', { keyPath: 'id', autoIncrement: true })
})

export const getTodos = async (): Promise<Todo[]> => {
  const database = await getDatabase()
  const records = await database.getAll('todos')

  // getAll returns records in primary-key order, preserving insertion order.
  return records.map((record) => {
    if (record.id === undefined) throw new Error('Todo is missing its ID')
    return { ...record, id: record.id }
  })
}

// Called only when a todo page is opened (or its failed initialization is retried).
export const clearExpiredTodos = async (): Promise<void> => {
  const database = await getDatabase()
  const transaction = database.transaction('todos', 'readwrite')
  const now = Date.now()

  await Promise.all([
    transaction.store.getAll().then((records) =>
      Promise.all(
        records
          .filter((todo) => getTodoStage(todo, now).stage === 'expired')
          .map((todo) => {
            if (todo.id === undefined) throw new Error('Todo is missing its ID')
            return transaction.store.delete(todo.id)
          }),
      ),
    ),
    transaction.done,
  ])
}

export const addTodos = async (contents: string[]): Promise<Todo[]> => {
  if (contents.length === 0) return []

  const createdAt = Date.now()
  const records = contents.map((content) => ({
    content,
    createdAt,
    completedAt: 0,
    autoDelete: true,
  }))
  const database = await getDatabase()
  const transaction = database.transaction('todos', 'readwrite')

  // Observe both request errors and the commit; a failed request rolls back the batch.
  const [todos] = await Promise.all([
    Promise.all(
      records.map(async (record) => ({ ...record, id: await transaction.store.add(record) })),
    ),
    transaction.done,
  ])

  return todos
}

export const updateTodo = async (id: number, changes: TodoChanges): Promise<Todo> => {
  const database = await getDatabase()
  const transaction = database.transaction('todos', 'readwrite')
  const [todo] = await Promise.all([
    transaction.store.get(id).then(async (record) => {
      if (!record) throw new Error('Todo no longer exists')
      const updated = { ...applyTodoChanges(record, changes, Date.now()), id }
      await transaction.store.put(updated)
      return updated
    }),
    transaction.done,
  ])

  return todo
}

export const removeTodo = async (id: number): Promise<void> => {
  const database = await getDatabase()
  await database.delete('todos', id)
}
