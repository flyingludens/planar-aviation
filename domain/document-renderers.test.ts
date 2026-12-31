import { expect, test } from "nsh/test";
import {
  CODE_FORMAT_LATEX,
  CODE_FORMAT_MARKDOWN,
  getDocumentRenderer,
  highlightLatexTags,
  highlightMarkdownTags,
  latexToRenderMarkdown,
  listDocumentRenderers,
  normalizeCodeFormat,
  normalizeTokenSpans,
  registerDocumentRenderer,
  syntaxToneClass,
} from "./document-renderers.js";
import { normalizeBook } from "./book.js";

function assertNonOverlapping(spans: Array<{ start: number; end: number }>) {
  for (let i = 1; i < spans.length; i++) expect(spans[i].start).toBeGreaterThanOrEqual(spans[i - 1].end);
}

test("渲染器注册表：默认 markdown，支持切换 latex 与后续注册覆盖，未知格式回落默认", () => {
  expect(normalizeCodeFormat(undefined)).toBe("markdown");
  expect(normalizeCodeFormat("markdown")).toBe("markdown");
  expect(normalizeCodeFormat("latex")).toBe("latex");
  expect(normalizeCodeFormat("未知")).toBe("markdown");
  const md = getDocumentRenderer("markdown");
  expect(md.label).toBe("Markdown");
  expect(getDocumentRenderer("不存在的格式").id).toBe("markdown");
  const ids = listDocumentRenderers().map((r) => r.id);
  expect(ids.includes("markdown") && ids.includes("latex")).toBe(true);

  // 后续换渲染器扩展点：替换 latex 实现立即生效。
  registerDocumentRenderer({ id: "latex", label: "自定义LaTeX", highlight: () => [], toRenderMarkdown: (s: string) => "CUSTOM:" + s });
  expect(getDocumentRenderer("latex").toRenderMarkdown("x")).toBe("CUSTOM:x");
  expect(() => registerDocumentRenderer({} as any)).toThrow();
});

test("Markdown 标签高亮：识别标题号、强调定界符、行内代码、围栏代码、链接、HTML 标签，区间互不重叠", () => {
  const src = "# 标题\n\n正文 **重点** 与 `code` 和 <div class=\"x\">标签</div> 以及 [链接](https://a.com)\n\n> 引用\n\n- 项\n```js\nconst a = 1;\n```";
  const spans = highlightMarkdownTags(src);
  assertNonOverlapping(spans);
  const tones = spans.map((s) => s.tone);
  for (const t of ["heading", "emph", "code", "tag", "link", "quote", "list", "fence", "fence-block"]) expect(tones).toContain(t);
  const tagSpan = spans.find((s) => s.tone === "tag")!;
  expect(src.slice(tagSpan.start, tagSpan.end)).toBe("<div class=\"x\">");
  // 样式类存在且随日夜不同。
  expect(syntaxToneClass("heading", true)).not.toBe(syntaxToneClass("heading", false));
  expect(syntaxToneClass("未知色调", true)).toContain("bg-[");
});

test("LaTeX 高亮与桥接：命令/环境/数学/注释标签识别，LaTeX 代码可桥接为 Markdown 渲染输入", () => {
  const src = "\\section{引言}\n正文 $E=mc^2$ \\textbf{加粗} % 注释\n\\begin{itemize}\n\\item 第一项\n\\end{itemize}\n$$x^2$$";
  const spans = highlightLatexTags(src);
  assertNonOverlapping(spans);
  const tones = spans.map((s) => s.tone);
  for (const t of ["command", "math", "comment", "env"]) expect(tones).toContain(t);
  expect(spans.some((s) => src.slice(s.start, s.end) === "\\section")).toBe(true);
  expect(spans.some((s) => src.slice(s.start, s.end) === "\\begin{itemize}")).toBe(true);

  const bridged = latexToRenderMarkdown("\\section{引言}\n\\textbf{重点} 与 \\emph{强调}\n\\begin{itemize}\n\\item 甲\n\\item 乙\n\\end{itemize}\n\\begin{equation}x^2\\end{equation}");
  expect(bridged).toContain("## 引言");
  expect(bridged).toContain("**重点**");
  expect(bridged).toContain("*强调*");
  expect(bridged).toContain("- 甲");
  expect(bridged).toContain("$$");
  expect(CODE_FORMAT_LATEX).toBe("latex");
  expect(CODE_FORMAT_MARKDOWN).toBe("markdown");
});

test("normalizeTokenSpans 去重叠且排序；normalizeBook 保留 codeFormat 默认 markdown 且存取往返不丢", () => {
  const norm = normalizeTokenSpans([{ start: 5, end: 10, tone: "b" }, { start: 0, end: 6, tone: "a" }, { start: 20, end: 10, tone: "bad" }]);
  expect(norm).toEqual([{ start: 0, end: 6, tone: "a" }, { start: 6, end: 10, tone: "b" }]);
  const def = normalizeBook({ nodes: [{ id: "c1", text: "无格式字段" }] });
  expect(def.nodes[0].codeFormat).toBe("markdown");
  const tex = normalizeBook({ nodes: [{ id: "c1", text: "\\section{A}", codeFormat: "latex" }] });
  expect(tex.nodes[0].codeFormat).toBe("latex");
  expect(normalizeBook(JSON.parse(JSON.stringify(tex))).nodes[0].codeFormat).toBe("latex");
});
