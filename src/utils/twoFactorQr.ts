import { TOTP } from 'otpauth'
import { readQrImage } from './qrGenerator'
import { validateTotpConfig, type TotpConfig } from './twoFactor'

/** Encode the complete provisioning URI locally, without a remote QR service. */
export const createTwoFactorQr = async (config: TotpConfig): Promise<string> => {
  const normalized = validateTotpConfig(config)
  // Colons separate issuer and account in standard provisioning URIs, including
  // URL-encoded colons. Keep these names intact in storage and JSON export.
  if (normalized.issuer.includes(':') || normalized.label.includes(':')) {
    throw new Error('账号或服务名称含冒号，无法生成标准账号二维码；可通过 JSON 导出保留完整信息。')
  }

  try {
    const { default: QRCode } = await import('qrcode')
    return await QRCode.toDataURL(new TOTP(normalized).toString(), {
      type: 'image/png',
      errorCorrectionLevel: 'M',
      margin: 4,
      scale: 6,
    })
  } catch {
    throw new Error('无法生成二维码，请重试；账号信息过长时可使用 JSON 导出。')
  }
}

export const readTwoFactorQr = readQrImage
