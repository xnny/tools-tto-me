import { onBeforeUnmount } from 'vue'

/** Tell async continuations whether their component has already been torn down. */
export function useDisposed(): () => boolean {
  let disposed = false
  onBeforeUnmount(() => {
    disposed = true
  })
  return () => disposed
}
