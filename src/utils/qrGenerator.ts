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
