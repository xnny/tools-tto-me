<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useStorageStatus } from '@/composables/useStorageStatus'
import { errorOf, failure, idle, notice, noticeOf, type Feedback } from '@/utils/feedback'
import { parseTodoInput } from '@/utils/todoParser'
import { addTodos, clearExpiredTodos } from '@/utils/todoStorage'

const DRAFT_KEY = 'tto-tools-todo-draft'
const DRAFT_SAVE_FAILED = '草稿保存失败，请检查浏览器是否允许本地存储。仍可尝试添加待办。'
const DRAFT_UNREADABLE = '无法读取本地草稿，仍可输入并添加待办。'
const inputExample = [
  '买牛奶',
  '```',
  '准备周报',
  '  整理本周进展',
  '  列出下周计划',
  '```',
  '回复邮件',
].join('\n')

/**
 * How the stored draft relates to the input:
 *
 *   idle / restored / unreadable ──edit──▶ pending ──write ok──▶ saved (idle when emptied)
 *                                            ▲  │
 *                                            │  └──write fails──▶ save-failed
 *                                            └────────edit────────────┘
 *
 * A pending draft is written after one idle second, or at once when the input
 * is emptied, the page is hidden or left, or the todos are submitted. A failed
 * write stays unwritten and is tried again on the same occasions.
 */
type DraftState =
  | { status: 'idle' }
  | { status: 'restored' }
  | { status: 'unreadable' }
  /** `problem` keeps the last unresolved error on show until a write succeeds. */
  | { status: 'pending'; problem: string }
  | { status: 'saved' }
  | { status: 'save-failed' }

const inputValue = ref('')
const storage = useStorageStatus()
const { loading, saving, ready } = storage
const loadError = computed(() =>
  storage.loadFailed.value ? '无法读取或清理本地待办，请检查浏览器是否允许本地存储后重试。' : '',
)

const submitState = ref<Feedback>(idle)
const addError = computed(() => errorOf(submitState.value))
const successMessage = computed(() => noticeOf(submitState.value))

const draft = ref<DraftState>({ status: 'idle' })
const draftStatus = computed(() => {
  switch (draft.value.status) {
    case 'restored':
      return '已恢复本地草稿。'
    case 'pending':
      return '等待保存草稿…'
    case 'saved':
      return '草稿已保存到本地。'
    default:
      return ''
  }
})
const draftError = computed(() => {
  switch (draft.value.status) {
    case 'unreadable':
      return DRAFT_UNREADABLE
    case 'save-failed':
      return DRAFT_SAVE_FAILED
    case 'pending':
      return draft.value.problem
    default:
      return ''
  }
})
let draftTimer: ReturnType<typeof setTimeout> | undefined

const markDraftPending = () => {
  draft.value = { status: 'pending', problem: draftError.value }
}

/** Write an unwritten draft now; a draft already in step with storage is left alone. */
const saveDraft = () => {
  clearTimeout(draftTimer)
  if (draft.value.status !== 'pending' && draft.value.status !== 'save-failed') return

  try {
    if (inputValue.value) localStorage.setItem(DRAFT_KEY, inputValue.value)
    else localStorage.removeItem(DRAFT_KEY)
    draft.value = { status: inputValue.value ? 'saved' : 'idle' }
  } catch {
    draft.value = { status: 'save-failed' }
  }
}

const handleInput = () => {
  submitState.value = idle
  markDraftPending()
  clearTimeout(draftTimer)
  if (inputValue.value) draftTimer = setTimeout(saveDraft, 1000)
  else saveDraft()
}

const initializeStorage = () => storage.load(clearExpiredTodos)

const submitTodos = async () => {
  if (!ready.value) return

  submitState.value = idle
  saveDraft()
  const result = parseTodoInput(inputValue.value)
  if (result.error || result.items.length === 0) {
    submitState.value = failure(result.error ?? '请输入至少一条非空待办。')
    return
  }

  const outcome = await storage.save(async () => {
    const added = await addTodos(result.items)
    inputValue.value = ''
    markDraftPending()
    saveDraft()
    submitState.value = notice(`已添加 ${added.length} 条待办。`)
  })
  if (outcome === 'failed') submitState.value = failure('待办保存失败，输入已保留，请重试。')
}

const handleKeydown = (event: KeyboardEvent) => {
  if (
    event.key === 'Enter' &&
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.isComposing
  ) {
    event.preventDefault()
    void submitTodos()
  }
}

const saveHiddenDraft = () => {
  if (document.visibilityState === 'hidden') saveDraft()
}

onMounted(() => {
  try {
    inputValue.value = localStorage.getItem(DRAFT_KEY) ?? ''
    if (inputValue.value) draft.value = { status: 'restored' }
  } catch {
    draft.value = { status: 'unreadable' }
  }
  window.addEventListener('pagehide', saveDraft)
  document.addEventListener('visibilitychange', saveHiddenDraft)
  void initializeStorage()
})

onBeforeUnmount(() => {
  saveDraft()
  window.removeEventListener('pagehide', saveDraft)
  document.removeEventListener('visibilitychange', saveHiddenDraft)
})
</script>

<template>
  <main class="tool-page todo-page">
    <header class="page-heading">
      <p class="eyebrow">TODO</p>
      <h1>待办事项</h1>
      <nav class="todo-nav" aria-label="待办导航">
        <RouterLink to="/todo/list">我的待办</RouterLink>
        <RouterLink to="/todo/add">新增待办</RouterLink>
      </nav>
    </header>

    <div v-if="loadError" class="storage-error card">
      <p class="error-message" role="alert">{{ loadError }}</p>
      <button type="button" class="button" :disabled="loading" @click="initializeStorage">
        重试加载
      </button>
    </div>

    <form class="composer card" aria-label="添加待办" @submit.prevent="submitTodos">
      <label for="todo-input" class="section-title">新增待办</label>
      <textarea
        id="todo-input"
        v-model="inputValue"
        rows="12"
        :placeholder="inputExample"
        :disabled="saving"
        :aria-invalid="Boolean(addError)"
        :aria-describedby="addError ? 'todo-add-error' : undefined"
        @input="handleInput"
        @keydown="handleKeydown"
      ></textarea>
      <p class="draft-status" role="status">{{ draftStatus }}</p>
      <p v-if="draftError" class="error-message" role="alert">{{ draftError }}</p>
      <p v-if="addError" id="todo-add-error" class="error-message" role="alert">{{ addError }}</p>
      <div class="composer-footer">
        <div>
          <p class="save-message" role="status">{{ successMessage }}</p>
          <RouterLink v-if="successMessage" to="/todo/list">查看我的待办 →</RouterLink>
        </div>
        <button
          type="submit"
          class="button primary-button"
          :disabled="!ready || !inputValue.trim()"
        >
          添加待办
        </button>
      </div>
    </form>
  </main>
</template>

<style scoped src="@/assets/todo.css"></style>
