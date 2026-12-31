/**
 * 编辑器通用文本快捷键绑定（单处定义，显示层与编码层共用）：
 * - 撤回 Mod-z，重做 Shift-Mod-z 与 Mod-y（Mod 在 macOS 为 ⌘，其它桌面平台为 Ctrl）；
 * - 全选 Mod-a（与 baseKeymap 并存兜底）。
 * 剪切/复制/粘贴由编辑器原生剪贴板事件处理，不占用键位绑定。
 */
import { keymap, redo, selectAll, undo, type RichPluginSpec } from "nsh/base";

export function undoRedoKeymap(): RichPluginSpec {
  return keymap({
    "Mod-z": undo(),
    "Shift-Mod-z": redo(),
    "Mod-y": redo(),
    "Mod-a": selectAll(),
  });
}