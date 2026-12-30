/**
 * 外缘单层空心渐变描边环（日间专用）：原生 SVG fill="none" stroke="url(#g)" + objectBoundingBox 渐变。
 * 以紧贴 <Image> 的零描边包裹层实测宽高作为 viewBox 并设 objectFit: "fill"，保证画布与图像框 1:1。
 * <Each key> 按「宽×高+圆角组合+调色板」作 key：尺寸、圆角或日夜色标变化时整枚重建 <Image>，
 * 避免原生 <Image> 原地换 data URI 导致的局部断线（如右栏收起圆角变化时右上角断线）。
 */
import type { JSX } from "nsh";
import { Image, signal, View } from "nsh";
import { glassBorderStops, isLightPalette } from "./ui-tokens";
import { svgUri } from "./canvas-svgs";

export type RingRadii = [number, number, number, number];

function rectPath(w: number, h: number, radii: RingRadii, inset: number): string {
  const x0 = inset, y0 = inset, x1 = w - inset, y1 = h - inset;
  const maxR = Math.max(0, Math.min(w, h) / 2 - inset);
  const r = radii.map((v) => Math.max(0, Math.min(v - inset, maxR)));
  const f = (n: number) => String(Math.round(n * 100) / 100);
  const parts: string[] = ["M" + f(x0 + r[0]) + " " + f(y0), "L" + f(x1 - r[1]) + " " + f(y0)];
  if (r[1] > 0.01) parts.push("A" + f(r[1]) + " " + f(r[1]) + " 0 0 1 " + f(x1) + " " + f(y0 + r[1]));
  parts.push("L" + f(x1) + " " + f(y1 - r[2]));
  if (r[2] > 0.01) parts.push("A" + f(r[2]) + " " + f(r[2]) + " 0 0 1 " + f(x1 - r[2]) + " " + f(y1));
  parts.push("L" + f(x0 + r[3]) + " " + f(y1));
  if (r[3] > 0.01) parts.push("A" + f(r[3]) + " " + f(r[3]) + " 0 0 1 " + f(x0) + " " + f(y1 - r[3]));
  parts.push("L" + f(x0) + " " + f(y0 + r[0]));
  if (r[0] > 0.01) parts.push("A" + f(r[0]) + " " + f(r[0]) + " 0 0 1 " + f(x0 + r[0]) + " " + f(y0));
  parts.push("Z");
  return parts.join(" ");
}

export function ringBorderSvg(w: number, h: number, radii: RingRadii): string {
  const [s0, s1, s2] = glassBorderStops();
  const sw = 1.2;
  const allSame = radii[0] === radii[1] && radii[1] === radii[2] && radii[2] === radii[3];
  const body = allSame
    ? '<rect x="' + (sw / 2) + '" y="' + (sw / 2) + '" width="' + (w - sw) + '" height="' + (h - sw) + '" rx="' + Math.max(0, radii[0] - sw / 2) + '" fill="none" stroke="url(#g)" stroke-width="' + sw + '"/>'
    : '<path d="' + rectPath(w, h, radii, sw / 2) + '" fill="none" stroke="url(#g)" stroke-width="' + sw + '" stroke-linejoin="round"/>';
  const defs = '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + s0 + '"/><stop offset="0.5" stop-color="' + s1 + '"/><stop offset="1" stop-color="' + s2 + '"/></linearGradient></defs>';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '">' + defs + body + '</svg>';
}

function RingInner(props: { radii: RingRadii }): JSX.Element {
  const bw = signal(0);
  const bh = signal(0);
  const keyOf = (): string => {
    if (bw() < 2 || bh() < 2) return "";
    return bw() + "x" + bh() + "-" + props.radii.join(",") + "-" + (isLightPalette() ? "l" : "d");
  };
  return (
    <View
      style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
      onLayout={(e) => {
        const w = e.bounds.size.width;
        const h = e.bounds.size.height;
        if (w >= 2 && Math.abs(bw() - w) > 0.01) bw.set(w);
        if (h >= 2 && Math.abs(bh() - h) > 0.01) bh.set(h);
      }}
    >
      <Each
        of={keyOf() === "" ? [] : [{ k: keyOf(), w: bw(), h: bh(), r: props.radii }]}
        key={(it: any) => String(it.k)}
      >
        {(it: any) => (
          <Image
            src={svgUri(ringBorderSvg(Number(it().w), Number(it().h), it().r as RingRadii))}
            style={{ position: "absolute", left: 0, top: 0, width: Number(it().w), height: Number(it().h), objectFit: "fill" }}
          />
        )}
      </Each>
    </View>
  );
}

export function GradientRingImage(props: {
  testID?: string;
  radii: RingRadii;
  insetOffset?: number;
}): JSX.Element {
  const off = (): number => props.insetOffset ?? 0;
  return (
    <View
      testID={props.testID}
      style={{
        position: "absolute",
        left: -off(), top: -off(), right: -off(), bottom: -off(),
        pointerEvents: "none",
        zIndex: 60,
      }}
    >
      <RingInner radii={props.radii} />
    </View>
  );
}
