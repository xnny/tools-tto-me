/** Encode text into a PNG data URL locally, without a remote QR service. */
export const createTextQr = async (text: string): Promise<string> => {
  try {
    const { default: QRCode } = await import('qrcode')
    return await QRCode.toDataURL(text, {
      type: 'image/png',
      errorCorrectionLevel: 'M',
      margin: 4,
      scale: 8,
    })
  } catch {
    throw new Error('内容过长，无法生成二维码，请缩短后重试。')
  }
}

const cameraErrorMessage = (error: unknown): string => {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return '摄像头权限被拒绝，请在浏览器地址栏中允许访问摄像头后重试。'
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return '摄像头无法使用，可能正被其他应用占用。'
  }
  if (
    name === 'NotFoundError' ||
    name === 'OverconstrainedError' ||
    error === 'Camera not found.'
  ) {
    return '未检测到可用的摄像头。'
  }
  return '无法打开摄像头，请检查设备后重试。'
}

/**
 * Start scanning QR codes from the camera into `video`. Frames are decoded locally and never
 * leave the browser. Resolves with a function that stops the scan and releases the camera.
 */
export const startQrCamera = async (
  video: HTMLVideoElement,
  onDecode: (data: string) => void,
): Promise<() => void> => {
  // getUserMedia only exists in secure contexts (HTTPS or localhost).
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('当前环境不支持调用摄像头，请使用 HTTPS 或 localhost 访问本页。')
  }

  const { default: QrScanner } = await import('qr-scanner')
  if (!(await QrScanner.hasCamera())) throw new Error('未检测到可用的摄像头。')

  const scanner = new QrScanner(
    video,
    (result) => {
      if (result.data) onDecode(result.data)
    },
    {
      preferredCamera: 'environment',
      returnDetailedScanResult: true,
      highlightScanRegion: true,
      highlightCodeOutline: true,
      maxScansPerSecond: 15,
    },
  )
  try {
    await scanner.start()
  } catch (error) {
    scanner.destroy()
    throw new Error(cameraErrorMessage(error))
  }
  return () => scanner.destroy()
}

/** Decode a local image only; its contents never leave the browser. */
export const readQrImage = async (file: File): Promise<string> => {
  const supportedType = /^image\/(png|jpeg|webp)$/i.test(file.type)
  const supportedExtension = !file.type && /\.(png|jpe?g|webp)$/i.test(file.name)
  if (!supportedType && !supportedExtension) {
    throw new Error('请选择 PNG、JPEG 或 WebP 格式的二维码截图。')
  }

  try {
    const { default: QrScanner } = await import('qr-scanner')
    const result = await QrScanner.scanImage(file, { returnDetailedScanResult: true })
    return result.data
  } catch (error) {
    if (error === 'No QR code found') {
      throw new Error('未找到可识别的二维码，请上传清晰且包含完整二维码的截图。')
    }
    throw new Error('无法读取二维码截图，请检查图片是否完整后重试。')
  }
}
