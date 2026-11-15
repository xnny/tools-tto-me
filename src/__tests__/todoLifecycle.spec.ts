import { describe, expect, it } from 'vitest'
import {
  applyTodoChanges,
  getTodoDeleteAt,
  getTodoStage,
  TODO_RETENTION_MS,
  type Todo,
} from '../utils/todoLifecycle'

const completedAt = 1_000_000
type Retention = Pick<Todo, 'completedAt' | 'autoDelete' | 'autoDeleteStartedAt'>
const active: Retention = { completedAt: 0, autoDelete: true }
const expiring: Retention = { completedAt, autoDelete: true, autoDeleteStartedAt: completedAt }
const kept: Retention = { completedAt, autoDelete: false, autoDeleteStartedAt: 0 }

describe('todo stages', () => {
  it('derives each stage from the stored fields', () => {
    const deleteAt = completedAt + TODO_RETENTION_MS
    expect(getTodoStage(active, completedAt)).toEqual({ stage: 'active' })
    expect(getTodoStage({ ...active, autoDelete: false }, completedAt)).toEqual({ stage: 'active' })
    expect(getTodoStage(kept, deleteAt + 1)).toEqual({ stage: 'kept' })
    expect(getTodoStage(expiring, deleteAt - 1)).toEqual({ stage: 'expiring', deleteAt })
    expect(getTodoStage(expiring, deleteAt)).toEqual({ stage: 'expired', deleteAt })
  })

  it('counts older records without a clock start from their completion', () => {
    const legacy: Retention = { completedAt, autoDelete: true }
    expect(getTodoDeleteAt(legacy)).toBe(completedAt + TODO_RETENTION_MS)
    expect(getTodoDeleteAt({ ...legacy, autoDeleteStartedAt: 0 })).toBe(
      completedAt + TODO_RETENTION_MS,
    )
    expect(getTodoDeleteAt(active)).toBe(0)
    expect(getTodoDeleteAt(kept)).toBe(0)
  })
})

describe('todo transitions', () => {
  const now = 5_000_000

  it('starts the clock at completion and stops it when restored', () => {
    const done = applyTodoChanges(active, { completedAt }, now)
    expect(done).toMatchObject({ completedAt, autoDeleteStartedAt: completedAt })
    expect(applyTodoChanges(done, { completedAt: 0 }, now)).toMatchObject({
      completedAt: 0,
      autoDeleteStartedAt: 0,
    })
  })

  it('stops the clock when automatic deletion is switched off', () => {
    expect(applyTodoChanges(expiring, { autoDelete: false }, now)).toEqual(kept)
  })

  it('starts a fresh clock when a kept todo is switched back on', () => {
    expect(applyTodoChanges(kept, { autoDelete: true }, now).autoDeleteStartedAt).toBe(now)
    expect(
      applyTodoChanges(kept, { autoDelete: true, autoDeleteStartedAt: 42 }, now)
        .autoDeleteStartedAt,
    ).toBe(42)
  })

  it('leaves a running clock alone unless the edit restarts it', () => {
    expect(applyTodoChanges(expiring, {}, now).autoDeleteStartedAt).toBe(completedAt)
    expect(applyTodoChanges(expiring, { autoDeleteStartedAt: now }, now).autoDeleteStartedAt).toBe(
      now,
    )
  })

  it('completing a todo with automatic deletion off keeps it', () => {
    const done = applyTodoChanges({ ...active, autoDelete: false }, { completedAt }, now)
    expect(getTodoStage(done, now)).toEqual({ stage: 'kept' })
    expect(done.autoDeleteStartedAt).toBe(0)
  })
})
