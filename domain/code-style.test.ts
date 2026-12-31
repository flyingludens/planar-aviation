import { expect, test } from "nsh/test";
import { parseCodeTypography } from "./code-style.js";

test("解析代码 frontmatter 真实排版参数：fontSize/lineHeight 数字串与数字均支持，参数块不进正文", () => {
  const src = "# 标题\n\n---\nfontSize: 20\nlineHeight: 2.1\n---\n\n正文第一段";
  const r = parseCodeTypography(src);
  expect(r.fontSize).toBe(20);
  expect(r.lineHeight).toBe(2.1);
  expect(r.body).toBe("# 标题\n\n正文第一段");
  const top = parseCodeTypography("---\nfontSize: \"22\"\n---\n\n正文");
  expect(top.fontSize).toBe(22);
  expect(top.body).toBe("正文");
});

test("坏值忽略与严格键限制：越界/非数字忽略对应字段；散文 --- 分隔线或含其它键不识别为样式", () => {
  const bad = parseCodeTypography("---\nfontSize: -3\nlineHeight: abc\n---\n正文");
  expect(bad.fontSize).toBeUndefined();
  expect(bad.lineHeight).toBeUndefined();
  expect(bad.body).toBe("正文");
  const otherKey = parseCodeTypography("---\nfoo: bar\n---\n正文");
  expect(otherKey.fontSize).toBeUndefined();
  expect(otherKey.body).toContain("---");
  const hr = parseCodeTypography("第一段\n\n---\n\n第二段");
  expect(hr.fontSize).toBeUndefined();
  expect(hr.body).toBe("第一段\n\n---\n\n第二段");
});