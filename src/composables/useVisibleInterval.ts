import { onBeforeUnmount, onMounted, watch } from 'vue'

type ClockState =
  | { status: 'unmounted' }
  | { status: 'idle' }
  | { status: 'running'; timer: ReturnType<typeof setInterval> }

/** Keep display-only clocks idle while the page is hidden or no clock is needed. */
export function useVisibleInterval(
  callback: () => void,
  delay: number,
  enabled: () => boolean = () => true,
) {
  let state: ClockState = { status: 'unmounted' }

  const pause = () => {
    if (state.status !== 'running') return
    clearInterval(state.timer)
    state = { status: 'idle' }
  }

  const shouldRun = () =>
    state.status !== 'unmounted' && document.visibilityState === 'visible' && enabled()

  const tick = () => {
    if (shouldRun()) callback()
    else pause()
  }

  const sync = () => {
    pause()
    if (!shouldRun()) return
    // Read the real clock on resume; never replay missed background ticks.
    callback()
    if (shouldRun()) state = { status: 'running', timer: setInterval(tick, delay) }
  }

  watch(enabled, sync)

  onMounted(() => {
    state = { status: 'idle' }
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('focus', sync)
    sync()
  })

  onBeforeUnmount(() => {
    pause()
    state = { status: 'unmounted' }
    document.removeEventListener('visibilitychange', sync)
    window.removeEventListener('focus', sync)
  })
}
