/** ChapterDesk 动态快捷键注册：在 effect/onFocus 中调用并返回解绑函数，避免在渲染回调里创建不可回收的监听。 */
import { keymap } from "nsh";
import type { ChordShape } from "../store/base";
import { chordToKeystroke } from "../store/ui";

const registerKeyBinding = keymap.bind.bind(keymap) as (
  keystroke: string,
  handler: () => void,
  options?: { when?: "always" | "notEditing"; forFocus?: boolean; overFocused?: boolean | "pointer"; passThrough?: boolean },
) => () => void;

export interface ChapterChordCallbacks {
  review: () => void;
  critique: () => void;
  ask: () => void;
  chat: () => void;
}

export function bindChapterShortcuts(chords: Record<string, ChordShape>, callbacks: ChapterChordCallbacks): () => void {
  const disposers: Array<() => void> = [];
  const bind = (keystroke: string, handler: () => void): void => {
    try {
      disposers.push(registerKeyBinding(keystroke, handler, { when: "always", overFocused: true }));
    } catch { /* 平台保留快捷键不可绑定 */ }
  };
  const review = chordToKeystroke(chords.review);
  if (review !== null) bind(review, callbacks.review);
  const critique = chordToKeystroke(chords.critique);
  if (critique !== null) bind(critique, callbacks.critique);
  const ask = chordToKeystroke(chords.ask);
  if (ask !== null) bind(ask, callbacks.ask);
  const chat = chordToKeystroke(chords.chat);
  if (chat !== null) bind(chat, callbacks.chat);
  return () => { for (const dispose of disposers) dispose(); };
}

/** 仅在有待采纳的续写提案时绑定 Enter 采纳；平时不绑定，保证多行输入框正常换行。 */
export function bindEditorEnter(handler: () => void): () => void {
  return registerKeyBinding("enter", handler, { when: "always", overFocused: true });
}
