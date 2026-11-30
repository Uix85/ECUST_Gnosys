// 职责：定义来源引用、章节段落坐标和引用载荷，统一来源链接格式。
export interface Position {  // 注：定义 Position 的类型约束
  readonly chapterIndex: number  // 注：提供字段「章节索引」
  readonly paragraphIndex: number  // 注：提供字段「段落索引」
}  // 注：结束当前语法块、列表或调用

export interface SourceReference extends Position {  // 注：定义 SourceReference 的类型约束
  readonly fingerprint: string  // 注：提供字段「段落指纹」
  readonly quote: string  // 注：提供字段「原文摘引」
}  // 注：结束当前语法块、列表或调用

export interface ParagraphReference extends SourceReference {  // 注：定义 ParagraphReference 的类型约束
  readonly kind: 'selection'  // 注：提供字段「kind」
  readonly label: string  // 注：提供字段「标签」
  readonly valid?: boolean  // 注：声明可缺省字段「有效性」
}  // 注：结束当前语法块、列表或调用

export interface OutlineReference extends Position {  // 注：定义 OutlineReference 的类型约束
  readonly kind: 'node'  // 注：提供字段「kind」
  readonly nodeId: string  // 注：提供字段「nodeId」
  readonly fingerprint: string  // 注：提供字段「段落指纹」
  readonly label: string  // 注：提供字段「标签」
  readonly valid?: boolean  // 注：声明可缺省字段「有效性」
}  // 注：结束当前语法块、列表或调用

export type ReadingReference = ParagraphReference | OutlineReference  // 注：定义 ReadingReference 的类型约束

export function referencePayload(ref: ReadingReference) {  // 注：按引用类型构造 Server 接受的载荷
  if (ref.kind === 'selection') return sourcePayload(ref)  // 注：条件满足时提前返回，跳过后续操作
  return { node_id: ref.nodeId, fingerprint: ref.fingerprint }  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

export function sourcePayload(ref: SourceReference) {  // 注：把前端来源定位转换为 Server 的字段命名
  return {  // 注：返回对外结果对象
    chapter_idx: ref.chapterIndex,  // 注：提供字段「chapter_idx」
    paragraph_index: ref.paragraphIndex,  // 注：提供字段「段落索引」
    fingerprint: ref.fingerprint,  // 注：提供字段「段落指纹」
    quote: ref.quote,  // 注：提供字段「原文摘引」
  }  // 注：结束当前语法块、列表或调用
}  // 注：结束当前语法块、列表或调用

export function positionFromHash(hash: string, fallbackChapter: number): Position {  // 注：声明负责positionFromHash的函数
  const match = /^#source=(\d+):(\d+)$/.exec(hash)  // 注：初始化「匹配」
  if (match) {  // 注：依据此条件决定是否执行相关操作
    const chapterIndex = Number(match[1])  // 注：初始化「章节索引」
    const paragraphIndex = Number(match[2])  // 注：初始化「段落索引」
    if (Number.isSafeInteger(chapterIndex) && Number.isSafeInteger(paragraphIndex)) {  // 注：依据此条件决定是否执行相关操作
      return { chapterIndex, paragraphIndex }  // 注：返回当前计算的结果
    }  // 注：结束当前语法块、列表或调用
  }  // 注：结束当前语法块、列表或调用
  return { chapterIndex: fallbackChapter, paragraphIndex: 0 }  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用

export function positionHash({ chapterIndex, paragraphIndex }: Position): string {  // 注：声明负责positionHash的函数
  return `#source=${chapterIndex}:${paragraphIndex}`  // 注：返回当前计算的结果
}  // 注：结束当前语法块、列表或调用
