import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { useStorageStatus } from '../composables/useStorageStatus'

enableAutoUnmount(afterEach)

function setup() {
  let storage!: ReturnType<typeof useStorageStatus>
  const wrapper = mount(
    defineComponent({
      setup() {
        storage = useStorageStatus()
        return () => null
      },
    }),
  )
  return { storage, wrapper }
}

const deferred = () => {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('storage status', () => {
  it('starts loading and becomes ready or load-failed', async () => {
    const { storage } = setup()
    expect(storage.status.value).toBe('loading')

    await storage.load(async () => {
      throw new Error('blocked')
    })
    expect(storage.status.value).toBe('load-failed')

    const retry = deferred()
    const loading = storage.load(() => retry.promise)
    expect(storage.status.value).toBe('loading')
    retry.resolve()
    await loading
    expect(storage.status.value).toBe('ready')
  })

  it('accepts a write only when ready and never overlaps writes', async () => {
    const { storage } = setup()
    expect(await storage.save(async () => {})).toBe('busy')
    await storage.load(async () => {})

    const write = deferred()
    const saving = storage.save(() => write.promise)
    expect(storage.status.value).toBe('saving')
    expect(await storage.save(async () => {})).toBe('busy')

    let reloaded = false
    await storage.load(async () => {
      reloaded = true
    })
    expect(reloaded).toBe(false)
    expect(storage.status.value).toBe('saving')

    write.resolve()
    expect(await saving).toBe('saved')
    expect(storage.status.value).toBe('ready')
  })

  it('returns to ready after a failed write', async () => {
    const { storage } = setup()
    await storage.load(async () => {})
    expect(
      await storage.save(async () => {
        throw new Error('full')
      }),
    ).toBe('failed')
    expect(storage.status.value).toBe('ready')
  })

  it('leaves the status alone once the component is gone', async () => {
    const { storage, wrapper } = setup()
    const pending = deferred()
    const loading = storage.load(() => pending.promise)
    wrapper.unmount()
    pending.resolve()
    await loading
    await flushPromises()
    expect(storage.disposed()).toBe(true)
    expect(storage.status.value).toBe('loading')
  })
})
