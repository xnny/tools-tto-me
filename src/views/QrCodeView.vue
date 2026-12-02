<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { createTextQr, readQrImage, startQrCamera } from '@/utils/qrGenerator'

const text = ref('')
const imageUrl = shallowRef('')
const errorMessage = shallowRef('')
const scanning = shallowRef(false)
const scanNotice = shallowRef('')
const scanError = shallowRef('')
const dragging = shallowRef(false)
const cameraOpen = shallowRef(false)
const cameraStarting = shallowRef(false)
const cameraVideo = shallowRef<HTMLVideoElement | null>(null)
let latestRequest = 0
let latestScan = 0
let cameraSession = 0
let stopCamera: (() => void) | null = null

// Slow encodes can finish out of order, so only the latest request may update the preview.
watch(text, async (value) => {
  const request = ++latestRequest
  if (!value) {
    imageUrl.value = ''
    errorMessage.value = ''
    return
  }
  try {
    const url = await createTextQr(value)
    if (request !== latestRequest) return
    imageUrl.value = url
    errorMessage.value = ''
  } catch (error) {
    if (request !== latestRequest) return
    imageUrl.value = ''
    errorMessage.value = error instanceof Error ? error.message : '无法生成二维码。'
  }
})

// Decoding fills the text box; the watcher above then redraws the QR code from it.
const processImageFile = async (file: File) => {
  const scan = ++latestScan
  scanning.value = true
  scanNotice.value = ''
  scanError.value = ''
  try {
    const decoded = await readQrImage(file)
    if (scan !== latestScan) return
    if (!decoded) throw new Error('二维码内容为空。')
    text.value = decoded
    scanNotice.value = '已识别二维码，内容已填入左侧文本框。'
  } catch (error) {
    if (scan !== latestScan) return
    scanError.value =
      error instanceof Error ? error.message : '二维码识别失败，请换一张清晰的图片。'
  } finally {
    if (scan === latestScan) scanning.value = false
  }
}

const closeCamera = () => {
  // Invalidate any start still in flight so it releases the camera as soon as it resolves.
  cameraSession++
  stopCamera?.()
  stopCamera = null
  cameraOpen.value = false
  cameraStarting.value = false
}

const openCamera = async () => {
  if (cameraOpen.value) return
  const session = ++cameraSession
  scanNotice.value = ''
  scanError.value = ''
  cameraOpen.value = true
  cameraStarting.value = true
  // The <video> only exists once the camera panel has rendered.
  await nextTick()
  const video = cameraVideo.value
  if (!video) return
  // The panel opens below the fold on short screens; bring it into view.
  video.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  try {
    const stop = await startQrCamera(video, (decoded) => {
      if (session !== cameraSession) return
      text.value = decoded
      scanNotice.value = '已识别二维码，内容已填入左侧文本框。'
      closeCamera()
    })
    if (session !== cameraSession) {
      stop()
      return
    }
    stopCamera = stop
    cameraStarting.value = false
  } catch (error) {
    if (session !== cameraSession) return
    closeCamera()
    scanError.value = error instanceof Error ? error.message : '无法打开摄像头，请检查设备后重试。'
  }
}

const readSelectedImage = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) await processImageFile(file)
}

const onDragLeave = (event: DragEvent) => {
  const currentTarget = event.currentTarget as HTMLElement | null
  const relatedTarget = event.relatedTarget as Node | null
  if (!currentTarget || !relatedTarget || !currentTarget.contains(relatedTarget)) {
    dragging.value = false
  }
}

const onDropImage = (event: DragEvent) => {
  dragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) void processImageFile(file)
}

const extractClipboardFile = (clipboardData: DataTransfer | null): File | undefined => {
  if (!clipboardData) return undefined
  for (const item of Array.from(clipboardData.items ?? [])) {
    if (item.kind === 'file') {
      const file = item.getAsFile()
      if (file) return file
    }
  }
  return clipboardData.files?.[0]
}

// Pasted text goes to the textarea as usual; only clipboard files are treated as QR images.
const onDocumentPaste = (event: ClipboardEvent) => {
  if (event.defaultPrevented) return
  const file = extractClipboardFile(event.clipboardData)
  if (!file) return
  event.preventDefault()
  void processImageFile(file)
}

onMounted(() => document.addEventListener('paste', onDocumentPaste))
onBeforeUnmount(() => {
  document.removeEventListener('paste', onDocumentPaste)
  // Abandon any encode or decode still in flight, and release the camera.
  latestRequest++
  latestScan++
  closeCamera()
})
</script>

<template>
  <main class="tool-page qr-page">
    <div class="page-heading">
      <p class="eyebrow">QR CODE</p>
      <h1>二维码</h1>
    </div>

    <section class="qr-card" aria-label="文本与二维码互转">
      <div class="pane">
        <label class="pane-label" for="qr-input">文本内容</label>
        <textarea
          id="qr-input"
          v-model="text"
          rows="10"
          spellcheck="false"
          placeholder="输入或粘贴文字、链接，自动生成二维码；也可粘贴二维码图片识别为文本"
        ></textarea>
      </div>
      <div class="pane pane-result">
        <span class="pane-label">二维码</span>
        <div class="qr-preview">
          <img v-if="imageUrl" :src="imageUrl" alt="生成的二维码" />
          <p v-else-if="errorMessage" class="qr-error" role="alert">{{ errorMessage }}</p>
          <p v-else class="qr-placeholder">输入内容后在此预览</p>
        </div>
        <a v-if="imageUrl" class="download-link" :href="imageUrl" download="qrcode.png">
          下载 PNG
        </a>

        <div
          class="qr-dropzone"
          :class="{ dragging, disabled: scanning }"
          tabindex="0"
          role="region"
          aria-label="二维码图片识别区域"
          @dragenter.prevent="dragging = true"
          @dragover.prevent="dragging = true"
          @dragleave.prevent="onDragLeave"
          @drop.prevent="onDropImage"
        >
          <input
            id="qr-file"
            class="sr-only-file"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            :disabled="scanning"
            aria-label="二维码图片"
            @change="readSelectedImage"
          />
          <p class="dropzone-title">拖拽二维码图片到此处，或直接粘贴剪贴板图片</p>
          <p class="dropzone-hint">支持 PNG、JPEG、WebP，识别结果将填入左侧文本框</p>
          <div class="dropzone-actions">
            <label for="qr-file" class="dropzone-button" :class="{ disabled: scanning }">
              选择二维码图片
            </label>
            <button
              v-if="!cameraOpen"
              type="button"
              class="dropzone-button camera-button"
              :disabled="scanning"
              @click="openCamera"
            >
              使用摄像头扫描
            </button>
            <button v-else type="button" class="dropzone-button camera-button" @click="closeCamera">
              停止扫描
            </button>
          </div>
          <div v-if="cameraOpen" class="camera-view">
            <video ref="cameraVideo" class="camera-video" muted playsinline></video>
            <p v-if="cameraStarting" class="camera-status" role="status">正在打开摄像头…</p>
          </div>
          <p v-if="cameraOpen && !cameraStarting" class="dropzone-hint">
            将二维码对准画面，识别在本地完成，不会上传
          </p>
        </div>
        <p v-if="scanning" class="scan-message" role="status">正在识别二维码…</p>
        <p v-else-if="scanError" class="qr-error" role="alert">{{ scanError }}</p>
        <p v-else-if="scanNotice" class="scan-message" role="status">{{ scanNotice }}</p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.qr-card {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

.pane {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px 22px;
}

.pane-result {
  border-left: 1px solid #edf1f6;
}

.pane-label {
  color: var(--color-text-muted);
  font-size: 12px;
}

textarea {
  flex: 1;
  width: 100%;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: 14px;
  resize: vertical;
  box-sizing: border-box;
}

.qr-preview {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}

.qr-preview img {
  width: 100%;
  max-width: 280px;
  image-rendering: pixelated;
}

.qr-placeholder {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 14px;
}

.qr-error {
  margin: 0;
  color: #d64545;
  font-size: 14px;
}

.scan-message {
  margin: 0;
  color: var(--color-text-soft);
  font-size: 13px;
}

.download-link {
  align-self: center;
  padding: 8px 18px;
  border-radius: 8px;
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: 14px;
  text-decoration: none;
}

.qr-dropzone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 18px 16px;
  border: 1.5px dashed var(--color-border);
  border-radius: 10px;
  background: #fbfcfe;
  text-align: center;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.qr-dropzone:hover:not(.disabled),
.qr-dropzone.dragging {
  border-color: var(--color-primary);
  background: var(--color-primary-soft);
}

.qr-dropzone.disabled {
  opacity: 0.55;
}

.sr-only-file {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.dropzone-title {
  margin: 0;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 500;
}

.dropzone-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 12px;
}

.dropzone-button {
  display: inline-block;
  margin-top: 4px;
  padding: 7px 16px;
  border-radius: 8px;
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: 14px;
  cursor: pointer;
}

.dropzone-button.disabled {
  opacity: 0.55;
  pointer-events: none;
}

.dropzone-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.camera-button {
  border: 0;
  font-family: inherit;
}

.camera-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.camera-view {
  position: relative;
  width: 100%;
  max-width: 320px;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: 10px;
  background: #0b0f17;
}

.camera-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.camera-status {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  color: #fff;
  font-size: 13px;
}

@media (max-width: 720px) {
  .qr-card {
    grid-template-columns: 1fr;
  }

  .pane-result {
    border-top: 1px solid #edf1f6;
    border-left: 0;
  }
}
</style>
