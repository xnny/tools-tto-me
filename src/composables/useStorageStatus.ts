import { computed, ref } from 'vue'
import { useDisposed } from './useDisposed'

/**
 * Lifecycle of a view backed by local storage. Exactly one status holds at a time:
 *
 *   loading ──ok──▶ ready ◀──done/failed── saving
 *      │              │                       ▲
 *      └─fail─▶ load-failed                   │
 *                 │   └───────save()──────────┘ (only from ready)
 *                 └─load()─▶ loading
 */
export type StorageStatus = 'loading' | 'ready' | 'load-failed' | 'saving'

export type SaveOutcome = 'saved' | 'failed' | 'busy'

export function useStorageStatus() {
  const status = ref<StorageStatus>('loading')
  const disposed = useDisposed()

  /** Run the initial read or a retry. Refused while a write is in flight. */
  const load = async (task: () => Promise<void>): Promise<void> => {
    if (status.value === 'saving') return
    status.value = 'loading'
    try {
      await task()
      if (!disposed()) status.value = 'ready'
    } catch {
      if (!disposed()) status.value = 'load-failed'
    }
  }

  /** Run one write. Only a ready store accepts writes, so they never overlap. */
  const save = async (task: () => Promise<void>): Promise<SaveOutcome> => {
    if (status.value !== 'ready') return 'busy'
    status.value = 'saving'
    try {
      await task()
      return 'saved'
    } catch {
      return 'failed'
    } finally {
      if (!disposed()) status.value = 'ready'
    }
  }

  return {
    status,
    loading: computed(() => status.value === 'loading'),
    saving: computed(() => status.value === 'saving'),
    loadFailed: computed(() => status.value === 'load-failed'),
    ready: computed(() => status.value === 'ready'),
    disposed,
    load,
    save,
  }
}
