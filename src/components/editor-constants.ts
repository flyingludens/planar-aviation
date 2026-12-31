/**
 * 写作屏共用的原版文案常量与纯计算函数。
 * 中文值全部取自 src/client/shared/locale.js 的 ZH 字典实测结果。
 */

export const LEVEL_FALLBACK: Record<string, string> = {
  volume: "未命名卷",
  chapter: "未命名章",
  section: "未命名节",
};

export const PART_LABELS: Record<string, string> = {
  writingStyle: "行文规范",
  bookMeta: "书名与体裁",
  chapterList: "章节清单",
  globalSummary: "全书梗概",
  settingCards: "设定卡",
  boardDigest: "板面清单",
  suspectFacts: "可疑事实",
  chapterCast: "本章人物",
  chapterRelations: "本章关系",
  chapterSummary: "本章梗概",
  otherSummaries: "其他章梗概",
  previousChapterText: "上一章原文",
  nextChapterText: "下一章原文",
  caretWindows: "光标窗口",
  chapterText: "本章正文",
  toolHints: "工具指引",
};

export const ROLE_LABELS: Record<string, string> = {
  continue: "续写",
  suggest: "修改",
  mosaic: "调查板",
  chat: "对话",
};

export const SCAN_KIND_LABELS: Record<string, string> = {
  grammar: "语法",
  punctuation: "标点",
  wording: "用词",
  repeat: "重复",
  consistency: "前后不一",
};

/** 原版 logic.js:141-145 clockTime。 */
export function clockTime(at: number): string {
  const value = Number(at);
  if (!Number.isFinite(value) || value <= 0) return "";
  const d = new Date(value);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 上次保存时间精确到秒：手动保存后同一分钟内也能看到时间变化。 */
export function clockTimeSeconds(at: number): string {
  const value = Number(at);
  if (!Number.isFinite(value) || value <= 0) return "";
  const d = new Date(value);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** 原版 logic.js:488-490 timeOf。 */
export function timeOf(at: any): string {
  return Number.isFinite(at) ? new Date(Number(at)).toLocaleString() : "";
}

/** 原版 model-display.js presetModelName / presetLabel。 */
export function presetLabelOf(selection: any): string {
  if (selection?.provider === "agnes" && typeof selection.model === "string") {
    return `preset-${String(selection.model ?? "").replace(/^agnes-/, "")}`;
  }
  if (selection?.provider === "agnes" && (typeof selection?.model !== "string" || selection.model === "")) {
    return "内置模型";
  }
  if (typeof selection?.model === "string" && selection.model !== "") return selection.model;
  return "跟随会话";
}

export interface StatusModelRow {
  role: string;
  model: string;
  label: string;
}

/** 原版 status.js:165-174 rows 与 distinct。 */
export function statusModelRows(roleModels: any): StatusModelRow[] {
  if (roleModels === null || roleModels === undefined) return [];
  return ["continue", "suggest", "mosaic", "chat"]
    .map((role) => {
      const selection = roleModels[role] ?? {};
      return { role, model: typeof selection.model === "string" ? selection.model : "", label: presetLabelOf(selection) };
    })
    .filter((row) => row.model !== "");
}

export function distinctModelLabels(roleModels: any): string[] {
  return [...new Set(statusModelRows(roleModels).map((row) => row.label))];
}

/** 原版 status.js:32-36 modelTextOf。 */
export function modelButtonText(roleModels: any): string {
  const distinct = distinctModelLabels(roleModels);
  if (distinct.length === 0) return "跟随会话";
  if (distinct.length === 1) return distinct[0];
  return `${distinct[0]} …`;
}

/** 原版 logic.js:153-170 findMatches（大小写不敏感，上限 2000 条）。 */
export function findMatches(text: string, query: string): { start: number; end: number }[] {
  if (typeof text !== "string" || typeof query !== "string" || query === "") return [];
  const haystack = text.toLowerCase();
  const needle = query.toLowerCase();
  const hits: { start: number; end: number }[] = [];
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) break;
    hits.push({ start: at, end: at + needle.length });
    from = at + needle.length;
    if (hits.length >= 2000) break;
  }
  return hits;
}
