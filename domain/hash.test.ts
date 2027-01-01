/** hashText：原生与纯 JS 都必须给出标准 SHA-256 结果，且非字符串输入按 String() 处理。 */
import { expect, test } from "nsh/test";
import { hashText } from "./hash.js";

test("hashText 输出标准 SHA-256 向量（空串、abc、中文、非字符串）", () => {
  expect(hashText("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  expect(hashText("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  expect(hashText("雨落在旧城")).toBe((globalThis as any).crypto.createHash("sha256").update("雨落在旧城").digest("hex"));
  expect(hashText(undefined)).toBe(hashText(""));
  expect(hashText(123)).toBe(hashText("123"));
});