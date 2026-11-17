<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import { createTextQr } from '@/utils/qrGenerator'

const text = ref('')
const imageUrl = shallowRef('')
const errorMessage = shallowRef('')
let latestRequest = 0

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
</script>

<template>
  <main class="qr-page">
    <div class="page-heading">
      <p class="eyebrow">QR CODE</p>
      <h1>二维码生成</h1>
    </div>

    <section class="qr-card" aria-label="生成二维码">
      <div class="pane">
        <label class="pane-label" for="qr-input">文本内容</label>
        <textarea
          id="qr-input"
          v-model="text"
          rows="10"
          spellcheck="false"
          placeholder="输入文字或链接，自动生成二维码"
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
      </div>
    </section>
  </main>
</template>

<style scoped>
.qr-page {
  max-width: 1000px;
  margin: 0 auto;
  padding: 58px 24px 72px;
}

.page-heading {
  margin-bottom: 28px;
}

.eyebrow {
  margin: 0 0 8px;
  color: #d9822b;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.18em;
}

h1 {
  margin: 0;
  color: var(--color-text);
  font-size: 32px;
  line-height: 1.2;
}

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

.download-link {
  align-self: center;
  padding: 8px 18px;
  border-radius: 8px;
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: 14px;
  text-decoration: none;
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
