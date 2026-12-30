import type { InputRef } from "nsh";
/** 章节编辑器输入框的共享引用：目录/查找等外围控件通过它聚焦并设置选区。 */
export const editorRef: { node: InputRef | null } = { node: null };
