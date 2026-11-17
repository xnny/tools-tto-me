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
