import { expect, test } from "nsh/test";
import { formatBytes, progressPercent, compareVersions, isAbortError, describeUpdateError } from "./update-utils.js";

test("字节格式化与未知总量百分比", () => {
  expect(formatBytes(0)).toBe("");
  expect(formatBytes(512)).toBe("512 B");
  expect(formatBytes(2048)).toBe("2.0 KB");
  expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  expect(progressPercent(25, 100)).toBe(25);
  expect(progressPercent(300, 100)).toBe(100);
  expect(progressPercent(10, null)).toBe(null);
  expect(progressPercent(10, 0)).toBe(null);
});

test("语义化版本比较支持 v 前缀、预发布与构建元数据", () => {
  expect(compareVersions("0.1.0", "0.2.0")).toBe(-1);
  expect(compareVersions("v1.2.0", "1.2.0")).toBe(0);
  expect(compareVersions("1.2.0-beta.1", "1.2.0")).toBe(-1);
  expect(compareVersions("1.2.0-beta.2", "1.2.0-beta.10")).toBe(-1);
  expect(compareVersions("1.2.0+build5", "1.2.0")).toBe(0);
});

test("取消错误识别与原生错误码中文指引", () => {
  expect(isAbortError(Object.assign(new Error("x"), { name: "AbortError" }))).toBe(true);
  expect(isAbortError(new Error("network"))).toBe(false);
  expect(describeUpdateError(Object.assign(new Error("p"), { code: "ERR_NSH_UPDATE_PERMISSION_REQUIRED" }))).toContain("安装权限");
  expect(describeUpdateError(new Error("HTTP 503"), "download")).toBe("HTTP 503");
  expect(describeUpdateError(null, "download")).toContain("下载更新失败");
});
