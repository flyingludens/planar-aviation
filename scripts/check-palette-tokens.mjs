import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// 防「模块加载时冻结调色板颜色」守卫：凡是随日夜切换改值的 export let 颜色令牌，只允许在函数/组件内每次渲染现读，
// 不允许写进模块顶层 const 对象或 glyphUri 常量（切换日夜后不会重新计算，就会出现白字落白底、白图标落白底）。
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tokenFiles = [
  "src/components/ui-tokens.ts",
  "src/components/dialog-layout.ts",
  "src/components/board/board-layout.ts",
  "src/components/shelf-layout.ts",
];
const colorSubstrs = ["INK", "BG", "BORDER", "FILL", "ACCENT", "SURFACE", "EDGE", "HAIR", "BACKDROP", "CANVAS_DOT", "SHELF_", "WALL", "SPINE", "COVER", "ROW_", "NOTE_", "CTX_", "DIALOG_"];
const dynamicTokens = new Set();

for (const rel of tokenFiles) {
  const text = fs.readFileSync(path.join(root, rel), "utf8");
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line.startsWith("export let ")) continue;
    const rest = line.slice("export let ".length);
    const eqIdx = rest.indexOf("=");
    if (eqIdx < 0) continue;
    const name = rest.slice(0, eqIdx).split(":")[0].trim();
    const rhs = rest.slice(eqIdx + 1).trim();
    const isStringVal = rhs.startsWith('"') || rhs.startsWith("'") || rhs.startsWith("`");
    if (!isStringVal) continue;
    if (rhs.includes("#") || rhs.includes("rgb") || colorSubstrs.some((s) => name.includes(s))) dynamicTokens.add(name);
  }
}

if (dynamicTokens.size < 40) {
  console.error("动态颜色令牌数量异常（" + dynamicTokens.size + "），请检查令牌文件 export let 解析规则是否过时");
  process.exit(1);
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if ((entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) && !entry.name.includes(".test.")) out.push(full);
  }
  return out;
}

const files = [...walk(path.join(root, "src")), ...walk(path.join(root, "ui")), path.join(root, "App.tsx")];
const violations = [];
for (const full of files) {
  const rel = path.relative(root, full);
  const lines = fs.readFileSync(full, "utf8").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith("const ") || !line.includes("=")) continue;
    const stmtLines = [line];
    let j = i;
    while (!stmtLines[stmtLines.length - 1].trimEnd().endsWith(";") && j + 1 < lines.length && j - i < 60) {
      j += 1;
      stmtLines.push(lines[j]);
    }
    i = j;
    const stmt = stmtLines.join("\n");
    const afterEq = line.slice(line.indexOf("=") + 1).trim();
    if (afterEq.startsWith("(") || stmt.includes("=>") || afterEq.startsWith("function")) continue;
    const namePart = line.slice("const ".length, line.indexOf("=")).split(":")[0].trim();
    if (namePart.endsWith("_SNAPSHOT") || namePart.endsWith("_OVERRIDES") || namePart.endsWith("_LOCAL") || namePart === "SAVED_STYLE") continue;
    const words = stmt.split(/[^A-Za-z0-9_$]/);
    const captured = [...dynamicTokens].filter((t) => words.includes(t));
    if (captured.length > 0) {
      violations.push(rel + ":" + (i - stmtLines.length + 2) + " 模块常量 " + namePart + " 冻结了动态颜色令牌 " + captured.join(", ") + "（请改为函数内每次渲染现取）");
    }
  }
}

if (violations.length > 0) {
  console.error("发现模块级冻结调色板颜色：" + "\n" + violations.join("\n"));
  process.exit(1);
}
console.log("✓ 防冻结检查通过：扫描 " + files.length + " 个源码文件，未在模块常量中冻结 " + dynamicTokens.size + " 个动态颜色令牌");
