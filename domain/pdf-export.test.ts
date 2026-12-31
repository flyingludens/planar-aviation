import { expect, test } from "nsh/test";
import { readBytesFile } from "../src/data/io.js";
import { buildPdfFromMarkdown } from "./pdf-export.js";
import { parseSfnt } from "./ttf-subset.js";

async function loadFont(): Promise<Uint8Array> {
  const buf = await readBytesFile("/System/Library/Fonts/STHeiti Light.ttc");
  if (!buf) throw new Error("测试环境缺少 STHeiti 字体");
  return new Uint8Array((buf as any).buffer, (buf as any).byteOffset, (buf as any).byteLength);
}

test("纯 JS PDF 导出：内嵌 TrueType 子集字体、ToUnicode 映射、xref 偏移逐条指向真实对象头", async () => {
  const fontBytes = await loadFont();
  const font = parseSfnt(fontBytes);
  expect(font.unitsPerEm > 0).toBe(true);

  const md = "# 第一章 长街灯影\n\n## 雨夜\n\n中文测试：路边的梧桐叶打着旋落在石阶前，脚步声在窄巷里回荡。English 1234。";
  const pdf = buildPdfFromMarkdown(md, fontBytes);
  const text = new TextDecoder("latin1").decode(pdf);
  expect(text.startsWith("%PDF-1.4\n")).toBe(true);
  expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
  expect(text).toContain("/FontFile2");
  expect(text).toContain("/Subtype /Type0");
  expect(text).toContain("/ToUnicode");
  expect(text).toContain("<4E2D>"); // 「中」 U+4E2D
  expect(text).toContain("q 1 1 1 rg 0 0 595.28 841.89 re f Q");

  const sx = text.lastIndexOf("startxref");
  const xrefPos = Number(text.slice(sx + 9).trim().split(/\r|\n/)[0]);
  expect(text.slice(xrefPos, xrefPos + 4)).toBe("xref");
  const xrefLines = text.slice(xrefPos).split(/\r\n|\n/);
  expect(xrefLines[1].startsWith("0 ")).toBe(true);
  const total = Number(xrefLines[1].split(" ")[1]);
  expect(total).toBeGreaterThan(8);
  expect(xrefLines[2].startsWith("0000000000 65535 f")).toBe(true);
  for (let id = 1; id < total; id += 1) {
    const line = xrefLines[2 + id];
    const off = Number(line.slice(0, 10));
    expect(line.trim().split(/\s+/)).toEqual([String(off).padStart(10, "0"), "00000", "n"]);
    expect(text.slice(off, off + 30).startsWith(id + " 0 obj\n")).toBe(true);
  }
});

test("PDF 长文跨页分页且句读逗号不落到下一行开头", async () => {
  const fontBytes = await loadFont();
  const para = "雨沿着屋檐落下来，青石板上的水光一寸寸亮起来，远处的钟声隔着河面传过来，带着潮湿的凉意。";
  const md = Array.from({ length: 90 }, (_, i) => "第" + (i + 1) + "段：" + para).join("\n\n");
  const pdf = buildPdfFromMarkdown(md, fontBytes);
  const text = new TextDecoder("latin1").decode(pdf);
  const pagesMatch = /\/Type \/Pages \/Kids \[[^\]]+\] \/Count (\d+) >>/.exec(text);
  expect(pagesMatch).not.toBe(null);
  expect(Number(pagesMatch![1])).toBeGreaterThan(1);
  // 直接检查子集映射：每一个换行后新起文本对象的 hex 串，其首字符对应的 Unicode 都不是逗号/句号等禁首字符。
  const { subsetTrueTypeFont } = await import("./ttf-subset.js");
  const cps = new Set<number>();
  for (const ch of md) cps.add(ch.codePointAt(0) ?? 0);
  const sub = subsetTrueTypeFont(fontBytes, cps);
  const ban = new Set(["，", "。", "、", "；", "：", "？", "！", "）", "】"]);
  const btMatches = [...text.matchAll(/<([0-9A-F]+)> Tj ET/g)];
  expect(btMatches.length).toBeGreaterThan(50);
  for (const m of btMatches) {
    const hex = m[1] ?? "";
    const firstGid = parseInt(hex.slice(0, 4), 16);
    const cp = sub.gidToChar[firstGid];
    if (typeof cp !== "number") continue;
    expect(ban.has(String.fromCodePoint(cp))).toBe(false);
  }
});
