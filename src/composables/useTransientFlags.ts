import { onBeforeUnmount, reactive } from 'vue'

/** Flags that lower themselves after a delay, such as "copied" confirmations. */
export function useTransientFlags(duration: number) {
  const raised = reactive(new Set<string>())
  const timers = new Map<string, ReturnType<typeof setTimeout>>()

  const lower = (key: string) => {
    clearTimeout(timers.get(key))
    timers.delete(key)
    raised.delete(key)
  }

  /** Raising a flag again restarts its delay. */
  const raise = (key: string) => {
    lower(key)
    raised.add(key)
    timers.set(
      key,
      setTimeout(() => lower(key), duration),
    )
  }

  const isRaised = (key: string) => raised.has(key)

  onBeforeUnmount(() => {
    for (const key of timers.keys()) lower(key)
  })

  return { raise, lower, isRaised }
}
