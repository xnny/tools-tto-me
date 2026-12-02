import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const qrFixture = fileURLToPath(new URL('./fixtures/two-factor-qr.png', import.meta.url))
const noQrFixture = fileURLToPath(new URL('./fixtures/two-factor-no-qr.png', import.meta.url))

test('converts text to a QR code and a QR image back to text', async ({ page }) => {
  await page.goto('/qrcode')
  const input = page.locator('#qr-input')
  const preview = page.getByRole('img', { name: '生成的二维码' })

  await input.fill('https://example.com/?q=你好')
  await expect(preview).toBeVisible()
  const generated = await preview.getAttribute('src')
  expect(generated).toMatch(/^data:image\/png/)

  // Round trip: feed the generated image back through the decoder.
  const png = Buffer.from(generated!.split(',')[1]!, 'base64')
  await input.fill('')
  await expect(preview).toBeHidden()
  await page
    .locator('#qr-file')
    .setInputFiles({ name: 'qr.png', mimeType: 'image/png', buffer: png })
  await expect(input).toHaveValue('https://example.com/?q=你好')
  await expect(preview).toBeVisible()
})

test('decodes a QR screenshot and reports images without a QR code', async ({ page }) => {
  await page.goto('/qrcode')
  await page.locator('#qr-file').setInputFiles(qrFixture)
  await expect(page.locator('#qr-input')).toHaveValue(/^otpauth:\/\//)

  await page.locator('#qr-file').setInputFiles(noQrFixture)
  await expect(page.getByRole('alert')).toContainText('未找到可识别的二维码')
  await expect(page.locator('#qr-input')).toHaveValue(/^otpauth:\/\//)
})
