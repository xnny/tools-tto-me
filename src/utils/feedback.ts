/** One line of feedback: nothing, a confirmation, or an error, never two at once. */
export type Feedback =
  { status: 'idle' } | { status: 'notice'; message: string } | { status: 'error'; message: string }

export const idle = { status: 'idle' } as const
export const notice = (message: string) => ({ status: 'notice', message }) as const
export const failure = (message: string) => ({ status: 'error', message }) as const

export const noticeOf = (state: { status: string; message?: string }) =>
  state.status === 'notice' ? (state.message ?? '') : ''
export const errorOf = (state: { status: string; message?: string }) =>
  state.status === 'error' ? (state.message ?? '') : ''
