import { expect, test } from "nsh/test";
import { splitNodeTextBody, joinNodeTextBody } from "./code-style.js";

test("splitNodeTextBody 与 joinNodeTextBody 严格互逆：保留换行、空行、frontmatter 与正文前导换行", () => {
  const fm = "---\nfontSize: 19\n---";
  const bodies = ["", "第一行", "第一行\n第二行", "第一行\n\n\n第三行", "\n前导换行正文", "尾换行\n", "\n\n双前导", "a\nb\nc\n\n"];
  for (const body of bodies) {
    for (const raw of [body, fm + "\n\n" + body]) {
      const split = splitNodeTextBody(raw);
      const rejoined = joinNodeTextBody(split.frontmatter, split.body);
      expect(split.body).toBe(body);
      expect(rejoined).toBe(raw);
    }
  }
});