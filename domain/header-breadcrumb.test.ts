import { expect, test } from "nsh/test";
import { headerBreadcrumbItems } from "./header-breadcrumb.js";

test("标题栏面包屑：内容区标题可见时只显示上一级，滚出视口后用圆点接当前标题", () => {
  const p = [{ id: "v1", title: "第一卷" }, { id: "c2", title: "第二章 暗线" }];
  expect(headerBreadcrumbItems(p, "雨夜旧城", true)).toEqual([{ id: "v1", title: "第一卷", current: false }]);
  expect(headerBreadcrumbItems(p, "雨夜旧城", false)).toEqual([
    { id: "v1", title: "第一卷", current: false },
    { id: "c2", title: "第二章 暗线", current: true },
  ]);
});

test("顶级条目上一级为书名：选了第一卷可见时显示书名，滚出后显示书名与第一卷", () => {
  const p1 = [{ id: "v1", title: "第一卷" }];
  expect(headerBreadcrumbItems(p1, "精细度测试书", true)).toEqual([{ id: "__book__", title: "精细度测试书", current: false }]);
  expect(headerBreadcrumbItems(p1, "精细度测试书", false)).toEqual([
    { id: "__book__", title: "精细度测试书", current: false },
    { id: "v1", title: "第一卷", current: true },
  ]);
  expect(headerBreadcrumbItems([], "书名", true)).toEqual([{ id: "__book__", title: "书名", current: false }]);
});