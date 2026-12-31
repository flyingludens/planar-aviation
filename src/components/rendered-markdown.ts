/**
 * 渲染层辅助（纯函数 + 最近一次结果缓存，不持有组件状态）：
 * 把渲染器输出的 Markdown 交给 TextView 解析，得到渲染后纯文本（供查找高亮区间与源码锚点映射使用）。
 */
import { TextView } from "nsh/base";
import { getDocumentRenderer, normalizeCodeFormat } from "../../domain/document-renderers.js";

export const TEXTVIEW_MARKDOWN_OPTIONS = { math: true, html: true };

/** 渲染层当前挂载时注册的标题定位桥：供左侧标题横条轨在统一 Markdown 渲染视图中定位章节标题。 */
export const workspaceHeadingReveal: { current: ((nodeId: string) => void) | null } = { current: null };

export function renderMarkdownInput(source: string, codeFormat: string): string {
  return getDocumentRenderer(normalizeCodeFormat(codeFormat)).toRenderMarkdown(String(source ?? ""));
}

let cachedInput = "";
let cachedPlain = "";

export function renderedPlainTextFromMarkdown(mdInput: string): string {
  if (mdInput === cachedInput) return cachedPlain;
  const doc = TextView.parse(mdInput, TEXTVIEW_MARKDOWN_OPTIONS as any);
  const plain = TextView.plainText(doc);
  cachedInput = mdInput;
  cachedPlain = plain;
  return plain;
}

export function renderedPlainText(source: string, codeFormat: string): string {
  return renderedPlainTextFromMarkdown(renderMarkdownInput(source, codeFormat));
}

/** 把渲染后纯文本里选中的一段文字映射回源码区间：多处出现时取离渲染纯文本起点最近的一处。 */
export function mapRenderedSelectionToSource(source: string, selectedText: string, plainStart?: number | null): { anchorStart: number; anchorEnd: number } | null {
  const sel = String(selectedText ?? "");
  const src = String(source ?? "");
  if (sel.trim() === "" || src === "") return null;
  let idx = src.indexOf(sel);
  if (idx < 0) return null;
  if (plainStart !== undefined && plainStart !== null && Number.isFinite(plainStart)) {
    let best = idx;
    let bestDist = Math.abs(idx - Number(plainStart));
    while (idx !== -1) {
      const d = Math.abs(idx - Number(plainStart));
      if (d < bestDist) { best = idx; bestDist = d; }
      idx = src.indexOf(sel, idx + 1);
    }
    return { anchorStart: best, anchorEnd: best + sel.length };
  }
  return { anchorStart: idx, anchorEnd: idx + sel.length };
}