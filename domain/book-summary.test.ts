/** 轻量书架摘要必须与 normalizeBook 的章节计数/标题/id 规则一致。 */
import { expect, test } from "nsh/test";
import { normalizeBook, summarizeBookForShelf } from "./book.js";

function expected(raw: any) {
  const b = normalizeBook(raw);
  return { title: b.title, total: b.chapters.length, finals: b.chapters.filter((c: any) => (c.text ?? "") !== "").length };
}
function check(raw: any) {
  const got = summarizeBookForShelf(raw);
  const exp = expected(raw);
  expect({ title: got.title, total: got.total, finals: got.finals }).toEqual(exp);
  expect(typeof got.id).toBe("string");
  expect(got.id.length > 0).toBe(true);
}

test("summarizeBookForShelf 与 normalizeBook 对普通树、旧扁平章节、嵌套、段落文本和畸形子节点一致", () => {
  check({ id: "b1", title: "普通", nodes: [{ id: "v", title: "卷", children: [
    { id: "c1", title: "一", text: "有字" }, { id: "c2", title: "二", text: "" },
  ] }] });
  check({ id: "b2", title: "旧扁平", chapters: [{ id: "c1", text: "正文" }, { id: "c2", text: "" }] });
  check({ id: "b3", title: "深嵌套", nodes: [{ id: "a", children: [{ id: "b", children: [{ id: "c", text: "深层" }] }] }, { id: "d", text: "" }] });
  check({ id: "b4", title: "段落文本", nodes: [{ id: "c1", paragraphs: [{ text: "第一段" }, { text: "" }] }, { id: "c2", paragraphs: [{ text: "" }] }] });
  check({ id: "b5", title: "空容器与畸形子项", nodes: [{ id: "v", children: [null, 3, "x"] }, { id: "v2", children: [{ id: "c", text: "字" }] }] });
  check({ id: "b6", title: "数组子节点", nodes: [{ id: "v", children: [[{ id: "hidden" }], { id: "c", text: "字" }] }] });
  check({ id: "b7", nodes: [] });
  check(123);
});