export interface Todo {
  id: number
  content: string
  createdAt: number
  /** 0 while the todo is not completed. */
  completedAt: number
  autoDelete: boolean
  /** When the deletion clock was last started; 0 or absent when it follows completion. */
  autoDeleteStartedAt?: number
}

export const TODO_RETENTION_MS = 7 * 24 * 60 * 60 * 1000

type RetentionFields = Pick<Todo, 'autoDelete' | 'completedAt' | 'autoDeleteStartedAt'>

export type TodoChanges = Partial<
  Pick<Todo, 'content' | 'completedAt' | 'autoDelete' | 'autoDeleteStartedAt'>
>

/**
 * Where a todo is in its life, derived from the stored fields:
 *
 *   active ──complete──▶ expiring ──clock runs out──▶ expired ──page opened──▶ (deleted)
 *     ▲                   │    ▲
 *     └─────restore───────┤    │ automatic deletion switched off / on (restarts the clock)
 *                         ▼    │
 *                          kept
 */
export type TodoStage =
  | { stage: 'active' }
  | { stage: 'kept' }
  | { stage: 'expiring'; deleteAt: number }
  | { stage: 'expired'; deleteAt: number }

export const getTodoStage = (todo: RetentionFields, now: number): TodoStage => {
  if (todo.completedAt === 0) return { stage: 'active' }
  if (!todo.autoDelete) return { stage: 'kept' }
  // Existing records count from completion until automatic deletion is reset.
  const deleteAt = (todo.autoDeleteStartedAt || todo.completedAt) + TODO_RETENTION_MS
  return { stage: deleteAt <= now ? 'expired' : 'expiring', deleteAt }
}

/** When the todo is due for deletion, or 0 when no deletion clock is running. */
export const getTodoDeleteAt = (todo: RetentionFields): number => {
  const stage = getTodoStage(todo, 0)
  return stage.stage === 'expiring' || stage.stage === 'expired' ? stage.deleteAt : 0
}

/** The single transition rule for edits: apply the changes, then settle the deletion clock. */
export const applyTodoChanges = <Record extends RetentionFields>(
  record: Record,
  changes: TodoChanges,
  now: number,
): Record => {
  const updated = { ...record, ...changes }
  const clockRuns = updated.autoDelete && updated.completedAt !== 0

  if (!clockRuns) {
    // Active or kept: no clock.
    updated.autoDeleteStartedAt = 0
  } else if (record.completedAt === 0) {
    // Just completed: the clock follows completion.
    updated.autoDeleteStartedAt = updated.completedAt
  } else if (!record.autoDelete) {
    // Kept todo switched back to automatic deletion: a fresh clock.
    updated.autoDeleteStartedAt = changes.autoDeleteStartedAt ?? now
  }
  // Otherwise the clock was already running; an explicit restart in `changes` stands.
  return updated
}
