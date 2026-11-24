import type { SourceReference } from './source'

export type NotesLayer = 'L1' | 'L2' | 'L3' | 'L4' | 'chat'
export type GenerateLayer = Exclude<NotesLayer, 'chat'>

export interface NoteTarget {
  readonly chapter_idx?: number
  readonly paragraph_index?: number
  readonly fingerprint?: string
  readonly term?: string
  readonly message_id?: string
}

export interface NoteLocator {
  readonly layer: NotesLayer
  readonly target: NoteTarget
}

export function paragraphTarget(reference: SourceReference): NoteTarget {
  return {
    chapter_idx: reference.chapterIndex,
    paragraph_index: reference.paragraphIndex,
    fingerprint: reference.fingerprint,
  }
}

export function sameNote(a: NoteLocator, b: NoteLocator): boolean {
  return a.layer === b.layer && a.target.chapter_idx === b.target.chapter_idx &&
    a.target.paragraph_index === b.target.paragraph_index && a.target.term === b.target.term &&
    a.target.message_id === b.target.message_id
}
