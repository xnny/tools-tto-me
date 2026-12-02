import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import QrCodeView from '../views/QrCodeView.vue'
import { createTextQr, readQrImage, startQrCamera } from '../utils/qrGenerator'

vi.mock('../utils/qrGenerator', () => ({
  createTextQr: vi.fn<typeof createTextQr>(),
  readQrImage: vi.fn<typeof readQrImage>(),
  startQrCamera: vi.fn<typeof startQrCamera>(),
}))

enableAutoUnmount(afterEach)

const imageFile = () => new File(['x'], 'qr.png', { type: 'image/png' })

const pasteFile = (file: File) => {
  const event = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', {
    value: { items: [{ kind: 'file', getAsFile: () => file }], files: [file] },
  })
  document.dispatchEvent(event)
  return event
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(createTextQr).mockImplementation(
    async (text) => `data:image/png;base64,${btoa(encodeURIComponent(text))}`,
  )
})

describe('QrCodeView', () => {
  it('generates a QR code from text and clears it when the text is emptied', async () => {
    const wrapper = mount(QrCodeView)
    await wrapper.get('#qr-input').setValue('hello')
    await flushPromises()

    expect(createTextQr).toHaveBeenLastCalledWith('hello')
    expect(wrapper.find('.qr-preview img').exists()).toBe(true)
    expect(wrapper.find('.download-link').exists()).toBe(true)

    await wrapper.get('#qr-input').setValue('')
    await flushPromises()
    expect(wrapper.find('.qr-preview img').exists()).toBe(false)
  })

  it('decodes a selected image into the text box and redraws the QR code', async () => {
    vi.mocked(readQrImage).mockResolvedValue('https://example.com')
    const wrapper = mount(QrCodeView)
    const input = wrapper.get<HTMLInputElement>('#qr-file')
    const file = imageFile()
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()

    expect(readQrImage).toHaveBeenCalledExactlyOnceWith(file)
    expect(wrapper.get<HTMLTextAreaElement>('#qr-input').element.value).toBe('https://example.com')
    expect(createTextQr).toHaveBeenLastCalledWith('https://example.com')
    expect(wrapper.text()).toContain('已识别二维码')
  })

  it('decodes dropped and pasted images', async () => {
    vi.mocked(readQrImage).mockResolvedValueOnce('dropped').mockResolvedValueOnce('pasted')
    const wrapper = mount(QrCodeView)

    const dropped = imageFile()
    await wrapper.get('.qr-dropzone').trigger('drop', { dataTransfer: { files: [dropped] } })
    await flushPromises()
    expect(readQrImage).toHaveBeenLastCalledWith(dropped)
    expect(wrapper.get<HTMLTextAreaElement>('#qr-input').element.value).toBe('dropped')

    const pasted = imageFile()
    expect(pasteFile(pasted).defaultPrevented).toBe(true)
    await flushPromises()
    expect(readQrImage).toHaveBeenLastCalledWith(pasted)
    expect(wrapper.get<HTMLTextAreaElement>('#qr-input').element.value).toBe('pasted')
  })

  it('shows decode failures without touching the existing text', async () => {
    vi.mocked(readQrImage).mockRejectedValue(new Error('未找到可识别的二维码。'))
    const wrapper = mount(QrCodeView)
    await wrapper.get('#qr-input').setValue('keep me')
    pasteFile(imageFile())
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('未找到可识别的二维码。')
    expect(wrapper.get<HTMLTextAreaElement>('#qr-input').element.value).toBe('keep me')
  })

  it('ignores a decode that was superseded by a newer one', async () => {
    let resolveFirst: (value: string) => void = () => {}
    vi.mocked(readQrImage)
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce('second')
    const wrapper = mount(QrCodeView)

    pasteFile(imageFile())
    pasteFile(imageFile())
    await flushPromises()
    resolveFirst('first')
    await flushPromises()

    expect(wrapper.get<HTMLTextAreaElement>('#qr-input').element.value).toBe('second')
  })

  describe('camera scanning', () => {
    const openCamera = async (wrapper: ReturnType<typeof mount>) => {
      await wrapper.get('.camera-button').trigger('click')
      await flushPromises()
    }

    it('fills the text box with a scanned code and releases the camera', async () => {
      const stop = vi.fn<() => void>()
      let onDecode: (data: string) => void = () => {}
      vi.mocked(startQrCamera).mockImplementation(async (_video, callback) => {
        onDecode = callback
        return stop
      })
      const wrapper = mount(QrCodeView)
      await openCamera(wrapper)

      expect(startQrCamera).toHaveBeenCalledExactlyOnceWith(
        expect.any(HTMLVideoElement),
        expect.any(Function),
      )
      expect(wrapper.find('video').exists()).toBe(true)
      expect(wrapper.get('.camera-button').text()).toBe('停止扫描')

      onDecode('https://example.com')
      await flushPromises()

      expect(wrapper.get<HTMLTextAreaElement>('#qr-input').element.value).toBe(
        'https://example.com',
      )
      expect(createTextQr).toHaveBeenLastCalledWith('https://example.com')
      expect(wrapper.text()).toContain('已识别二维码')
      expect(stop).toHaveBeenCalledOnce()
      expect(wrapper.find('video').exists()).toBe(false)
    })

    it('stops the camera when the user clicks stop', async () => {
      const stop = vi.fn<() => void>()
      vi.mocked(startQrCamera).mockResolvedValue(stop)
      const wrapper = mount(QrCodeView)
      await openCamera(wrapper)

      await wrapper.get('.camera-button').trigger('click')
      expect(stop).toHaveBeenCalledOnce()
      expect(wrapper.find('video').exists()).toBe(false)
      expect(wrapper.get('.camera-button').text()).toBe('使用摄像头扫描')
    })

    it('shows camera errors and closes the camera panel', async () => {
      vi.mocked(startQrCamera).mockRejectedValue(new Error('摄像头权限被拒绝。'))
      const wrapper = mount(QrCodeView)
      await wrapper.get('#qr-input').setValue('keep me')
      await openCamera(wrapper)

      expect(wrapper.get('[role="alert"]').text()).toBe('摄像头权限被拒绝。')
      expect(wrapper.find('video').exists()).toBe(false)
      expect(wrapper.get<HTMLTextAreaElement>('#qr-input').element.value).toBe('keep me')
    })

    it('releases a camera that finished starting after the user already stopped', async () => {
      const stop = vi.fn<() => void>()
      let resolveStart: (stop: () => void) => void = () => {}
      vi.mocked(startQrCamera).mockReturnValue(new Promise((resolve) => (resolveStart = resolve)))
      const wrapper = mount(QrCodeView)
      await openCamera(wrapper)

      await wrapper.get('.camera-button').trigger('click')
      resolveStart(stop)
      await flushPromises()

      expect(stop).toHaveBeenCalledOnce()
      expect(wrapper.find('video').exists()).toBe(false)
    })

    it('releases the camera when the page is left', async () => {
      const stop = vi.fn<() => void>()
      vi.mocked(startQrCamera).mockResolvedValue(stop)
      const wrapper = mount(QrCodeView)
      await openCamera(wrapper)

      wrapper.unmount()
      expect(stop).toHaveBeenCalledOnce()
    })
  })

  it('leaves plain text pastes to the browser', () => {
    mount(QrCodeView)
    const event = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: { items: [], files: [] } })
    document.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
    expect(readQrImage).not.toHaveBeenCalled()
  })
})
