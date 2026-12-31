/** 玻璃动效与主题交叉淡化：分层缓动令牌、模糊层与透明度层解耦、连点切换收敛、reduced motion。 */
import { expect, open, test } from "nsh/test";
import { Easing } from "nsh";
import { join } from "path";
import { randomUUID } from "crypto";
import { createBook, readBook, writeBook } from "../data/store.js";
import { ensureDir, removePath } from "../data/io.js";
import {
  DURATION_GLASS_FADE,
  DURATION_GLASS_FLOAT,
  DURATION_GLASS_SHEET_EXIT,
  EASE_GLASS_STANDARD,
} from "../components/ui-tokens";

const defaultLibraryOf = (home: string): string => join(home, ".dsh", "storywriting", "library");

async function seedBook(home: string): Promise<string> {
  const libDir = defaultLibraryOf(home);
  await ensureDir(libDir);
  const created = await createBook(libDir, "玻璃动效测试书");
  const first = await readBook(libDir, created.folder);
  await writeBook(libDir, {
    ...first.book,
    nodes: [{ id: "c1", title: "第一章", level: "chapter", text: "玻璃质感正文。" }],
    author: "测",
  } as any, { expectedToken: first.token, folder: created.folder, expectedBoardToken: first.boardToken });
  return created.folder;
}

async function openWriteBook(home: string, folder: string, opts?: { light?: boolean; reducedMotion?: boolean }) {
  const app = await open("../../App.tsx", {
    width: 1280, height: 860, platform: "macos",
    reducedMotion: opts?.reducedMotion === true,
    storage: {
      "dsh.storywriting.welcomeSeen": "1",
      ...(opts?.light ? { "dsh.storywriting.appearance": "light" } : {}),
    },
    modules: { os: { homedir: home } },
  });
  await app.waitFor("id:shelfPage");
  await app.press(`id:shelfBook-${folder}`);
  await app.waitFor("id:renderedLayerView");
  return app;
}

const boxOf = (app: any, id: string) => {
  const l = app.layout(id);
  expect(l).not.toBeNull();
  return { x: l.x, y: l.y, width: l.width, height: l.height };
};

test("玻璃分层缓动曲线：adaption 缓出曲线、透明度短于位移、退场短于进场", () => {
  expect(EASE_GLASS_STANDARD).toBe("cubic-bezier(0.22, 1, 0.36, 1)");
  expect(DURATION_GLASS_FADE).toBe(220);
  expect(DURATION_GLASS_FLOAT).toBe(300);
  expect(DURATION_GLASS_SHEET_EXIT).toBe(180);
  expect(DURATION_GLASS_FADE).toBeLessThan(DURATION_GLASS_FLOAT);
  expect(DURATION_GLASS_SHEET_EXIT).toBeLessThan(DURATION_GLASS_FLOAT);
  const samples = Easing.sample(Easing.bezier(0.22, 1, 0.36, 1), 21);
  const linear = Easing.sample(Easing.linear, 21);
  expect(samples[0]).toBeCloseTo(0, 4);
  expect(samples[samples.length - 1]).toBeCloseTo(1, 4);
  for (let i = 1; i < samples.length; i++) expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1]);
  // 减速曲线特征：前段进度明显领先线性插值（不硬切、不猛冲），后半段提前进入收尾。
  expect(samples[4]).toBeGreaterThan(linear[4] + 0.3);
  expect(samples[10]).toBeGreaterThan(0.9);
});

test("玻璃调查板：圆角描边与柔影留在内层面板、外层动画包裹透明无描边，尺寸位置一致", async () => {
  const home = join("/tmp", `nsh-glass-layer-${randomUUID()}`);
  try {
    const folder = await seedBook(home);
    const app = await openWriteBook(home, folder, { light: true });
    await app.press("id:writeBoardOpen");
    await app.waitFor("id:boardDialog");
    const inner = app.viewStyle("id:boardDialog")!;
    const outer = app.viewStyle("id:boardDialogMotion")!;
    // 内层玻璃面板保留圆角与柔影；原生灰框宽度为 0，由唯一渐变描边层画边。
    const outerBox = boxOf(app, "id:boardDialogMotion");
    const innerBox = boxOf(app, "id:boardDialog");
    expect(inner.cornerRadii).toEqual([16, 16, 16, 16]);
    expect(inner.borderWidths).toEqual([1, 1, 1, 1]);
    expect((inner.boxShadow ?? []).length).toBeGreaterThan(0);
    expect(outer.cornerRadii ?? null).toBeNull();
    expect(outer.borderWidths ?? null).toBeNull();
    expect(String(inner.backgroundColor ?? "").toLowerCase()).not.toBe("#ffffffff");
    expect(innerBox).toEqual(outerBox);
    expect(outer.opacity).toBe(1);
  } finally {
    await removePath(home, { recursive: true, force: true });
  }
});

test("主题交叉淡化：内部定时器重叠切换时只有最后一次目标配色真正提交，不乱闪中间色", async () => {
  const app = await open("../../App.tsx", {
    width: 640, height: 480, platform: "macos", clock: {},
    host: { params: { fixture: "glass-motion" } },
    storage: { "dsh.storywriting.welcomeSeen": "1" },
  });
  await app.waitFor("id:fxRapidRace");
  await app.press("id:fxRapidRace");
  await app.wait(700);
  // light(0ms) → dark(40ms) → light(80ms) 三次重叠请求：前两次都未淡出完成就被取消，只应提交一次浅色。
  expect(app.texts("id:fxCommits")[0]).toBe("#fafafa");
  expect(app.texts("id:fxMode")[0]).toBe("light");
  expect(app.storage()["dsh.storywriting.appearance"]).toBe("light");
});

test("reduced motion：setAppearanceMode 返回时新配色已同步生效，不走延迟淡出", async () => {
  const app = await open("../../App.tsx", {
    width: 640, height: 480, platform: "macos", clock: {}, reducedMotion: true,
    host: { params: { fixture: "glass-motion" } },
    storage: { "dsh.storywriting.welcomeSeen": "1" },
  });
  await app.waitFor("id:fxSyncProbe");
  await app.press("id:fxSyncProbe");
  expect(app.texts("id:fxImmediateBg")[0]).toBe("#fafafa");
  expect(app.texts("id:fxMode")[0]).toBe("light");
});
