/**
 * 推理档位轴回归（组件级，经 App.tsx 启动参数挂载夹具）：
 * - 三个档位（默认/低/高）等宽、圆点 9×9 且同一条水平线；
 * - 每档是 radio，选中态随点击迁移，圆点用强调色；
 * - 悬停铺 #2b2b2d 安静底色，移出恢复透明，且悬停不改变布局。
 */
import { expect, open, test } from "nsh/test";

const HOVER_HEX = "#2b2b2dff";
const ACCENT_HEX = "#c3272bff";

const isTransparent = (color: unknown): boolean =>
  color === undefined || color === null || color === "" || color === "transparent" || color === "#00000000";

test("档位轴：等分几何、radio 选中迁移、悬停底色与移出恢复且不改布局", async () => {
  const app = await open("../../App.tsx", { width: 400, height: 200, platform: "macos", host: { params: { fixture: "model-effort" } } });
  try {
    await app.waitFor("id:probeEffort-stop-default");
    await app.waitFor("id:probeEffort-stop-low");
    await app.waitFor("id:probeEffort-stop-high");

    const ids = ["default", "low", "high"];
    const boxOf = (id: string) => {
      const box = app.layout(`id:${id}`);
      expect(box).not.toBeNull();
      return box!;
    };
    const bgOf = (id: string) => app.viewStyle(`id:${id}`)!.backgroundColor;
    const a11yOf = (id: string) => {
      const node = app.accessibility(`id:${id}`);
      expect(node).not.toBeNull();
      return node!;
    };
    const stops = ids.map((id) => boxOf(`probeEffort-stop-${id}`));
    // 根宽 340、左右各 20 内距 → 内容 300，三档各 100。
    for (const box of stops) {
      expect(Math.abs(box.width - 100)).toBeLessThan(0.6);
      expect(box.height).toBe(32);
    }
    expect(Math.abs(stops[0].y - stops[1].y)).toBeLessThan(0.01);
    expect(Math.abs(stops[1].y - stops[2].y)).toBeLessThan(0.01);

    for (const id of ids) {
      const dot = boxOf(`probeEffort-dot-${id}`);
      expect(dot.width).toBe(9);
      expect(dot.height).toBe(9);
    }
    // 圆点中心在同一水平线上。
    const dotY = ids.map((id) => boxOf(`probeEffort-dot-${id}`).y);
    expect(Math.abs(dotY[0] - dotY[1])).toBeLessThan(0.6);
    expect(Math.abs(dotY[1] - dotY[2])).toBeLessThan(0.6);

    // 初始选中「默认」。
    expect(a11yOf("probeEffort-stop-default").role).toBe("radio");
    expect(a11yOf("probeEffort-stop-default").checked).toBe("true");
    expect(a11yOf("probeEffort-stop-low").checked).toBe("false");
    expect(bgOf("probeEffort-dot-default")).toBe(ACCENT_HEX);

    // 点击「低」：选中态与强调圆点一起迁移。
    await app.press("id:probeEffort-stop-low");
    await app.waitUntil(() => a11yOf("probeEffort-stop-low")?.checked === "true");
    expect(a11yOf("probeEffort-stop-default").checked).toBe("false");
    expect(a11yOf("probeEffort-stop-high").checked).toBe("false");
    expect(bgOf("probeEffort-dot-low")).toBe(ACCENT_HEX);
    expect(bgOf("probeEffort-dot-default")).not.toBe(ACCENT_HEX);

    // 悬停：不高亮已选中的「低」→ 找未选中的「高」做悬停观察更干净。
    await app.hover("id:probeEffort-stop-default");
    await app.wait(260);
    expect(isTransparent(bgOf("probeEffort-stop-high"))).toBe(true);
    const before = boxOf("probeEffort-stop-high");

    await app.hover("id:probeEffort-stop-high");
    await app.wait(260);
    expect(bgOf("probeEffort-stop-high")).toBe(HOVER_HEX);
    const during = boxOf("probeEffort-stop-high");
    expect(Math.abs(during.x - before.x)).toBeLessThan(0.01);
    expect(Math.abs(during.y - before.y)).toBeLessThan(0.01);
    expect(during.width).toBe(before.width);
    expect(during.height).toBe(before.height);

    await app.hover("id:probeEffort-stop-default");
    await app.wait(260);
    expect(isTransparent(bgOf("probeEffort-stop-high"))).toBe(true);

    // 切回默认：传空 id，选中态回到第一档。
    await app.press("id:probeEffort-stop-default");
    await app.waitUntil(() => a11yOf("probeEffort-stop-default")?.checked === "true");
    expect(a11yOf("probeEffort-stop-low").checked).toBe("false");
    expect(bgOf("probeEffort-dot-default")).toBe(ACCENT_HEX);
  } finally {
    await app.dispose();
  }
});
