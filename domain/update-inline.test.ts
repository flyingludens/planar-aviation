import { expect, test } from "nsh/test";
import { inlineUpdateRowModel } from "./update-inline.js";

test("行内更新子按钮模型：显隐、版本安装提醒、百分比、重启与手动模式", () => {
  expect(inlineUpdateRowModel({ status: "idle" }).visible).toBe(false);
  expect(inlineUpdateRowModel({ status: "checking" }).visible).toBe(false);
  const a = inlineUpdateRowModel({ status: "available", info: { latest: "0.2.0", canInstall: true, kind: "app" } });
  expect(a.visible).toBe(true);
  expect(a.label).toBe("v0.2.0 安装");
  const p = inlineUpdateRowModel({ status: "downloading", info: { latest: "0.2.0" }, percent: 45.4 });
  expect(p.label).toBe("安装 45%");
  expect(p.progressPercent).toBe(45);
  expect(inlineUpdateRowModel({ status: "downloading", percent: null }).label).toBe("安装中…");
  expect(inlineUpdateRowModel({ status: "ready", info: { latest: "0.2.0" } }).label).toBe("v0.2.0 重启");
  const m = inlineUpdateRowModel({ status: "available", info: { latest: "0.3.0", canInstall: false } });
  expect(m.label).toBe("v0.3.0 下载");
  expect(m.mode).toBe("manual");
  // 锚点跟随：单轨整包更新后不再按 kind === "package" 豁免手动下载，只看 canInstall
  expect(inlineUpdateRowModel({ status: "available", info: { latest: "0.3.0", canInstall: false, kind: "package" } }).mode).toBe("manual");
});
