import { expect, test } from "nsh/test";
import nshManifest from "../../nsh.json";
import pkgManifest from "../../package.json";
import { APP_VERSION } from "./runtime.js";

test("应用版本号在 APP_VERSION、nsh.json 与 package.json 三处保持一致", () => {
  expect(APP_VERSION).toBe(nshManifest.version);
  expect(pkgManifest.version).toBe(APP_VERSION);
});
