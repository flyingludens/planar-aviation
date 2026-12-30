/**
 * 组件层唯一的类名拼接入口：空串、false、null 与 undefined 一律丢掉，不留多余空格。
 * 类名单词只来自 nsh/theme.json 的令牌（--fd-* / --radius-* / --text-*）与
 * Tailwind 自带的布局/状态类，不写第二个值。
 */
export function classNames(...parts: (string | false | null | undefined)[]): string {
  return parts.filter((part): part is string => typeof part === "string" && part !== "").join(" ")
}
