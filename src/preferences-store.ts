/**
 * 本机界面偏好的统一读写入口（走 NSH Storage 键值存储，落盘到应用数据目录 storage.json）。
 * 分工：磁盘 settings.json 管模型/服务商/书库路径；这里管外观、字号、快捷键、自动保存间隔、欢迎页与画布视角。
 * key 字符串保持历史值不变，老用户的 storage.json 和测试预置的 storage fixture 无需迁移即可继续生效。
 */
import { Storage } from "nsh";

export const PREF_KEYS = {
  welcomeSeen: "dsh.storywriting.welcomeSeen",
  lastBook: "dsh.storywriting.lastBook",
  autoSaveMs: "planar.autoSaveMs",
  cardStyle: "planar.cardStyle",
  typography: "dsh.storywriting.typography",
  chords: "dsh.storywriting.chords",
  mosaicViewport: "dsh.storywriting.mosaicViewport",
  appearance: "dsh.storywriting.appearance",
} as const;

export function readPref(key: string): Promise<string | null> {
  return Storage.getItem(key).catch(() => null);
}

export function writePref(key: string, value: string): void {
  void Storage.setItem(key, value).catch(() => {});
}

export function removePref(key: string): void {
  void Storage.removeItem(key).catch(() => {});
}

/** 读取 JSON 型偏好：空值或非法 JSON 静默跳过，保留调用方默认值。 */
export function readPrefJson(key: string, apply: (parsed: any) => void): void {
  void readPref(key).then((raw) => {
    if (raw === null || raw.trim() === "") return;
    try { apply(JSON.parse(raw)); } catch { /* 非法 JSON 保持默认 */ }
  });
}