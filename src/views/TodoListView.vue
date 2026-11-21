<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useStorageStatus } from '@/composables/useStorageStatus'
import { useVisibleInterval } from '@/composables/useVisibleInterval'
import {
  clearExpiredTodos,
  getTodoStage,
  getTodos,
  removeTodo,
  updateTodo,
  type Todo,
} from '@/utils/todoStorage'

type TodoFilter = 'all' | 'active' | 'completed'

/** The unsaved edit of one todo; while it exists, every other row is locked. */
interface EditDraft {
  id: number
  content: string
  autoDelete: boolean
  /** Set when the edit restarts the deletion clock of a completed todo. */
  autoDeleteStartedAt?: number
}

const filters: { value: TodoFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'active', label: '未完成' },
  { value: 'completed', label: '已完成' },
]
const todos = ref<Todo[]>([])
const filter = ref<TodoFilter>('all')
const storage = useStorageStatus()
const { loading, saving } = storage
const loadError = computed(() =>
  storage.loadFailed.value ? '无法读取或清理本地待办，请检查浏览器是否允许本地存储后重试。' : '',
)
const busy = computed(() => loading.value || saving.value)
const operationError = ref('')
const editing = ref<EditDraft | null>(null)
const now = ref(Date.now())
const editingTodo = computed(() => todos.value.find((item) => item.id === editing.value?.id))
/** The stage the edited todo would be in if the edit were saved as it stands. */
const editStage = computed(() => {
  const todo = editingTodo.value
  const edit = editing.value
  if (!todo || !edit) return null
  return getTodoStage(
    {
      completedAt: todo.completedAt,
      autoDelete: edit.autoDelete,
      autoDeleteStartedAt: edit.autoDeleteStartedAt ?? todo.autoDeleteStartedAt,
    },
    now.value,
  )
})
const deletionCountdown = computed(() => {
  const stage = editStage.value
  if (!stage || stage.stage === 'kept') return ''
  if (stage.stage === 'active') return editing.value?.autoDelete ? '完成后 7 天删除' : ''
  if (stage.stage === 'expired') return '下次打开或刷新时删除'

  const seconds = Math.ceil((stage.deleteAt - now.value) / 1000)
  const days = Math.floor(seconds / 86400)
  const time = [
    Math.floor((seconds % 86400) / 3600),
    Math.floor((seconds % 3600) / 60),
    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
  return `${days > 0 ? `${days} 天 ` : ''}${time} 后删除`
})
const activeCount = computed(() => todos.value.filter((todo) => todo.completedAt === 0).length)
const todoGroups = computed(() => {
  const groups = new Map<string, Todo[]>()
  for (const todo of todos.value) {
    if (filter.value === 'active' && todo.completedAt > 0) continue
    if (filter.value === 'completed' && todo.completedAt === 0) continue

    const created = new Date(todo.createdAt)
    const date = [
      created.getFullYear(),
      String(created.getMonth() + 1).padStart(2, '0'),
      String(created.getDate()).padStart(2, '0'),
    ].join('-')
    const group = groups.get(date)
    if (group) group.push(todo)
    else groups.set(date, [todo])
  }
  return Array.from(groups, ([date, todos]) => ({ date, todos })).sort((a, b) =>
    b.date.localeCompare(a.date),
  )
})
const emptyMessage = computed(() => {
  if (filter.value === 'active') return '没有未完成的待办。'
  if (filter.value === 'completed') return '还没有已完成的待办。'
  return '还没有待办，去新增第一条吧。'
})

const loadTodos = () =>
  storage.load(async () => {
    await clearExpiredTodos()
    todos.value = await getTodos()
  })

const mutateTodo = async (action: () => Promise<void>, errorMessage: string) => {
  if (!storage.ready.value) return false

  operationError.value = ''
  const outcome = await storage.save(action)
  if (outcome === 'failed') operationError.value = errorMessage
  return outcome === 'saved'
}

const replaceTodo = (updated: Todo) => {
  todos.value = todos.value.map((todo) => (todo.id === updated.id ? updated : todo))
}

const toggleTodo = async (todo: Todo, event: Event) => {
  // Keep the checkbox in its persisted state until the write commits.
  const checkbox = event.target as HTMLInputElement
  checkbox.checked = todo.completedAt > 0
  await mutateTodo(async () => {
    replaceTodo(await updateTodo(todo.id, { completedAt: todo.completedAt > 0 ? 0 : Date.now() }))
  }, '完成状态保存失败，请重试。')
}

const deleteTodo = async (todo: Todo) => {
  await mutateTodo(async () => {
    await removeTodo(todo.id)
    todos.value = todos.value.filter((item) => item.id !== todo.id)
  }, '待办删除失败，请重试。')
}

const startEditing = async (todo: Todo) => {
  editing.value = { id: todo.id, content: todo.content, autoDelete: todo.autoDelete }
  now.value = Date.now()
  operationError.value = ''
  await nextTick()
  document.getElementById('todo-edit-input')?.focus()
}

const finishEditing = async () => {
  const id = editing.value?.id
  editing.value = null
  operationError.value = ''
  await nextTick()
  if (id !== undefined) document.getElementById(`todo-edit-${id}`)?.focus()
}

const toggleEditAutoDelete = (todo: Todo, event: Event) => {
  const edit = editing.value
  if (!edit) return
  edit.autoDelete = (event.target as HTMLInputElement).checked
  now.value = Date.now()
  edit.autoDeleteStartedAt = edit.autoDelete && todo.completedAt > 0 ? now.value : undefined
}

const saveEdit = async (todo: Todo) => {
  const edit = editing.value
  if (!edit) return
  if (!edit.content.trim()) {
    operationError.value = '待办内容不能为空。'
    return
  }

  const saved = await mutateTodo(async () => {
    replaceTodo(
      await updateTodo(todo.id, {
        content: edit.content,
        autoDelete: edit.autoDelete,
        ...(edit.autoDeleteStartedAt !== undefined
          ? { autoDeleteStartedAt: edit.autoDeleteStartedAt }
          : {}),
      }),
    )
  }, '待办修改保存失败，编辑内容已保留，请重试。')
  if (saved) await finishEditing()
}

// The countdown is the only thing that needs a clock, and only while it is running.
useVisibleInterval(
  () => {
    now.value = Date.now()
  },
  1000,
  () => editStage.value?.stage === 'expiring',
)

onMounted(() => {
  void loadTodos()
})
</script>

<template>
  <main class="tool-page todo-page">
    <header class="page-heading">
      <p class="eyebrow">TODO</p>
      <h1>我的待办</h1>
      <nav class="todo-nav" aria-label="待办导航">
        <RouterLink to="/todo/list">我的待办</RouterLink>
        <RouterLink to="/todo/add">新增待办</RouterLink>
      </nav>
    </header>

    <section class="todo-list-section" aria-labelledby="todo-list-heading" :aria-busy="busy">
      <div class="list-toolbar">
        <div class="list-heading">
          <h2 id="todo-list-heading">我的待办</h2>
          <span v-if="!loading && !loadError" class="todo-count">
            {{ activeCount }} 条未完成 · 共 {{ todos.length }} 条
          </span>
        </div>
        <div class="filters" role="group" aria-label="筛选待办">
          <button
            v-for="option in filters"
            :key="option.value"
            type="button"
            :aria-pressed="filter === option.value"
            :disabled="busy || editing !== null"
            @click="filter = option.value"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <div v-if="loadError" class="storage-error card">
        <p class="error-message" role="alert">{{ loadError }}</p>
        <button type="button" class="button" :disabled="busy" @click="loadTodos">重试加载</button>
      </div>
      <p v-else-if="loading" class="empty-state card" role="status">正在加载待办…</p>
      <template v-else>
        <p v-if="operationError" class="error-message" role="alert">{{ operationError }}</p>
        <div v-if="todoGroups.length">
          <section
            v-for="group in todoGroups"
            :key="group.date"
            class="todo-group"
            :aria-labelledby="`todo-date-${group.date}`"
          >
            <h3 :id="`todo-date-${group.date}`">{{ group.date }}</h3>
            <ul class="todo-list">
              <li
                v-for="todo in group.todos"
                :key="todo.id"
                class="todo-item card"
                :class="{ 'is-completed': todo.completedAt > 0 }"
              >
                <input
                  :id="`todo-complete-${todo.id}`"
                  type="checkbox"
                  class="todo-checkbox"
                  :checked="todo.completedAt > 0"
                  :disabled="busy || editing !== null"
                  :aria-label="`${todo.completedAt > 0 ? '恢复' : '完成'}待办：${todo.content}`"
                  @change="toggleTodo(todo, $event)"
                />
                <form
                  v-if="editing?.id === todo.id"
                  class="todo-editor"
                  aria-label="修改待办内容"
                  @submit.prevent="saveEdit(todo)"
                >
                  <label for="todo-edit-input" class="edit-label">编辑待办</label>
                  <textarea
                    id="todo-edit-input"
                    v-model="editing.content"
                    rows="5"
                    :disabled="saving"
                  ></textarea>
                  <div class="retention-settings">
                    <label class="retention-option">
                      <input
                        type="checkbox"
                        :checked="editing.autoDelete"
                        :disabled="saving"
                        :aria-label="`自动删除：${todo.content}`"
                        :aria-describedby="
                          editing.autoDelete ? 'todo-deletion-countdown' : undefined
                        "
                        @change="toggleEditAutoDelete(todo, $event)"
                      />
                      自动删除
                    </label>
                    <span
                      v-if="editing.autoDelete"
                      id="todo-deletion-countdown"
                      class="deletion-countdown"
                      >{{ deletionCountdown }}</span
                    >
                  </div>
                  <div class="edit-actions">
                    <button
                      type="submit"
                      class="button primary-button"
                      :disabled="saving || !editing.content.trim()"
                    >
                      保存修改
                    </button>
                    <button type="button" class="button" :disabled="saving" @click="finishEditing">
                      取消
                    </button>
                  </div>
                </form>
                <template v-else>
                  <label :for="`todo-complete-${todo.id}`" class="todo-content">{{
                    todo.content
                  }}</label>
                  <div class="todo-actions">
                    <button
                      :id="`todo-edit-${todo.id}`"
                      type="button"
                      class="text-button"
                      :disabled="busy || editing !== null"
                      :aria-label="`编辑待办：${todo.content}`"
                      @click="startEditing(todo)"
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      class="text-button delete-button"
                      :disabled="busy || editing !== null"
                      :aria-label="`删除待办：${todo.content}`"
                      @click="deleteTodo(todo)"
                    >
                      删除
                    </button>
                  </div>
                </template>
              </li>
            </ul>
          </section>
        </div>
        <p v-else class="empty-state card">{{ emptyMessage }}</p>
      </template>
    </section>
  </main>
</template>

<style scoped src="@/assets/todo.css"></style>
