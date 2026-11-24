import { computed, onScopeDispose, readonly, ref, shallowRef } from 'vue'
import { sameNote, type NoteLocator } from '../../entities/notes'
import { HttpError } from '../../shared/api/http'
import { downloadMarkdown } from '../../shared/content/download'
import { notesApi, type NoteSnapshot } from './notesApi'

export function useNotes(bookId: string, notify: (message: string) => void) {
  const api = notesApi(bookId)
  const note = shallowRef<NoteSnapshot>()
  const draft = ref('')
  const editing = ref(false)
  const saving = ref(false)
  const status = ref('')
  const listVersion = ref(0)
  const dirty = computed(() => !!note.value && draft.value !== note.value.content)
  let reading: AbortController | undefined
  let opening = false
  let disposed = false

  async function open(locator: NoteLocator, background = false): Promise<boolean> {
    if (disposed || (background && (opening || editing.value || saving.value))) return false
    if (!background && dirty.value && !confirm('笔记有未保存修改。确定放弃这些修改吗？')) return false
    reading?.abort()
    const controller = new AbortController()
    reading = controller
    opening = !background
    const draftAtStart = draft.value
    try {
      const snapshot = await api.read(locator, controller.signal)
      if (controller.signal.aborted || draft.value !== draftAtStart ||
          (background && (editing.value || saving.value))) return false
      note.value = snapshot
      draft.value = snapshot.content
      editing.value = false
      status.value = ''
      return true
    } catch (cause) {
      if (!controller.signal.aborted) notify(cause instanceof Error ? cause.message : '读取笔记失败')
      return false
    } finally {
      if (reading === controller) {
        reading = undefined
        opening = false
      }
    }
  }

  function edit() {
    if (note.value) editing.value = true
  }

  function update(text: string) {
    if (!editing.value) return
    draft.value = text
    status.value = dirty.value ? '未保存' : ''
  }

  function cancel() {
    if (!note.value || (dirty.value && !confirm('放弃未保存的修改？'))) return
    draft.value = note.value.content
    editing.value = false
    status.value = ''
  }

  async function save(): Promise<NoteSnapshot | undefined> {
    const baseline = note.value
    if (!baseline || saving.value) return
    const content = draft.value
    saving.value = true
    try {
      const saved = await api.save(baseline, content)
      if (disposed) return
      listVersion.value++
      if (note.value === baseline) {
        note.value = saved
        if (draft.value === content) {
          draft.value = saved.content
          editing.value = false
        }
        status.value = dirty.value ? '未保存' : '已保存'
      }
      notify('笔记已保存')
      return saved
    } catch (cause) {
      if (!disposed && note.value === baseline) {
        if (cause instanceof HttpError && cause.status === 409) {
          status.value = '保存冲突 · 输入已保留'
          downloadMarkdown(draft.value, '冲突笔记备份.md')
        }
        notify(cause instanceof Error ? cause.message : '保存笔记失败')
      }
    } finally {
      saving.value = false
    }
  }

  function refresh(locator?: NoteLocator) {
    listVersion.value++
    if (!note.value || (locator && !sameNote(note.value, locator))) return
    if (dirty.value || editing.value) {
      status.value = '笔记有更新 · 输入已保留'
      return
    }
    void open(note.value, true)
  }

  function beforeUnload(event: BeforeUnloadEvent) {
    if (!dirty.value) return
    event.preventDefault()
    event.returnValue = ''
  }
  window.addEventListener('beforeunload', beforeUnload)
  onScopeDispose(() => {
    disposed = true
    reading?.abort()
    window.removeEventListener('beforeunload', beforeUnload)
  })

  return {
    note: readonly(note), draft: readonly(draft), editing: readonly(editing), saving: readonly(saving),
    status: readonly(status), listVersion: readonly(listVersion), dirty, open, edit, update, cancel, save, refresh,
  }
}

export type NotesController = ReturnType<typeof useNotes>
