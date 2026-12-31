/** 外围控件（查找胶囊等）对编辑器聚焦与选区跳转的最小依赖接口：由富文本会话适配实现。 */
export interface EditorSelectionHandle {
  focus(): void;
  setSelection(start: number, end?: number): void;
}

/** 写作页富文本编辑器的共享句柄：目录/查找等外围控件通过它聚焦并按纯文本 UTF-16 下标设置选区。 */
export const editorRef: { node: EditorSelectionHandle | null } = { node: null };