/**
 * 工作区右侧「精细度层级快速切换」迷你层叠菱形轨（三层图标造型，无数字标识）：
 * 数值层级 1..N 在上，最底下一片是红色标识的「编码层」菱形；固定 z 顺序（上层恒压下层，选中/悬停不改 zIndex）。
 * 选中菱形对称放大 scale 1.24（x/y 位移恒为 0 不抽出）；悬停层控件时多边形沿 translateY 平滑拉开间距方便点选。
 * 点击热区与整片菱形同大同位且同步 translateY 过渡（260ms 缓动，reduceMotion 为 0），看到哪片点哪片。
 */
import type { JSX } from "nsh";
import { Text, Image, View, cleanup, reduceMotion, signal } from "nsh";
import { Tooltip } from "nsh/base";
import { activeDetailDepth, isCodeLayerOpen, maxWorkspaceDetailDepth, openCodeLayer, setActiveDetailDepth, workspaceNode } from "../store";
import { svgUri } from "./canvas-svgs";
import { BORDER_POPOVER, FONT_SM, INK_PRIMARY, LH_SM, RADIUS_SM, SHADOW_MENU, SURFACE_POPOVER, UI_FONT, isLightPalette } from "./ui-tokens";

export const STACK_STEP_Y = 7;
export const STACK_EXPANDED_STEP_Y = 20;
export const STACK_PLATE_H = 12;
export const STACK_PLATE_W = 20;
export const STACK_SPREAD_MS = 260;
export const STACK_SPREAD_DELTA_Y = STACK_EXPANDED_STEP_Y - STACK_STEP_Y;

export function stackStepY(spread: boolean): number {
  return spread ? STACK_EXPANDED_STEP_Y : STACK_STEP_Y;
}

/** 展开/收起时第 idx 片沿纵轴的位移偏移（叠加在静止基准 top 上，用原生 transform 平滑过渡）。 */
export function stackSpreadOffsetY(indexFromTop: number, spread: boolean): number {
  return indexFromTop * (spread ? STACK_SPREAD_DELTA_Y : 0);
}

/** 点击热区与整片菱形图形完全同大同位：整片可见区域都可点击，命中位置与眼睛看到的图形一致。 */
export function stackHitBoxFor(indexFromTop: number, spread: boolean): { top: number; height: number; zIndex: number } {
  return { top: 3 + indexFromTop * stackStepY(spread), height: STACK_PLATE_H, zIndex: stackLayerZIndex(indexFromTop) };
}

export function stackSpreadDuration(reduced: boolean = reduceMotion()): number {
  return reduced ? 0 : STACK_SPREAD_MS;
}

export function stackLayerZIndex(indexFromTop: number): number {
  return 100 - indexFromTop;
}

export function stackPlateMotion(active: boolean, hovered: boolean, reduced: boolean = reduceMotion()): { scale: number; opacity: number; x: number; y: number; duration: number } {
  const duration = reduced ? 0 : STACK_SPREAD_MS;
  if (hovered && active) return { scale: 1.28, opacity: 1, x: 0, y: 0, duration };
  if (hovered) return { scale: 1.14, opacity: 1, x: 0, y: 0, duration };
  if (active) return { scale: 1.24, opacity: 1, x: 0, y: 0, duration };
  return { scale: 1, opacity: 0.9, x: 0, y: 0, duration };
}

export const STACK_MOTION_EASING = "cubic-bezier(0.28, 1.22, 0.52, 1)";

export function stackPlateColors(active: boolean, hovered: boolean, depth: number): { fill: string; stroke: string; strokeWidth: number } {
  const light = isLightPalette();
  if (active) {
    const fills = light ? ["#e2ecf4", "#eae5f3", "#f5ecda"] : ["#263848", "#322d42", "#403527"];
    return { fill: fills[(Math.max(2, depth) - 2) % fills.length], stroke: light ? "#1f2a33" : "#f2f2f3", strokeWidth: 1.35 };
  }
  if (hovered) {
    return { fill: light ? "#eef4f8" : "#222c36", stroke: light ? "#2b3a45" : "#e6e6ea", strokeWidth: 1.25 };
  }
  return {
    fill: light ? "#ffffff" : "#141416",
    stroke: light ? "#3a3f45" : "rgba(242,242,243,0.78)",
    strokeWidth: 1.15,
  };
}

export function stackCodeLayerColors(active: boolean, hovered: boolean): { fill: string; stroke: string; strokeWidth: number } {
  const light = isLightPalette();
  if (active) return { fill: light ? "#f8c8c3" : "#61201c", stroke: "#d92d20", strokeWidth: 1.6 };
  if (hovered) return { fill: light ? "#fcdad5" : "#4e1a17", stroke: "#d92d20", strokeWidth: 1.45 };
  return { fill: light ? "#fde8e5" : "#3d1714", stroke: light ? "#d93025" : "#f05545", strokeWidth: 1.35 };
}

export function stackPolygonSvg(fill: string, stroke: string, strokeWidth: number): string {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 12"><polygon points="10,1 19,6 10,11 1,6" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + strokeWidth + '" stroke-linejoin="round"/></svg>';
}

export function stackPolygonUri(fill: string, stroke: string, strokeWidth: number): string {
  return svgUri(stackPolygonSvg(fill, stroke, strokeWidth));
}

type StackItem = number | "code";

export function DetailLayerStack(): JSX.Element {
  const hoveredKey = signal<string>("");
  const spreadSignal = signal<boolean>(false);
  const tipOpen = signal<boolean>(false);
  let tipTimer: ReturnType<typeof setTimeout> | null = null;
  let collapseTimer: ReturnType<typeof setTimeout> | null = null;
  const clearTipTimer = (): void => { if (tipTimer !== null) { clearTimeout(tipTimer); tipTimer = null; } };
  const clearCollapseTimer = (): void => {
    if (collapseTimer !== null) { clearTimeout(collapseTimer); collapseTimer = null; }
  };
  const enterStack = (): void => { clearCollapseTimer(); spreadSignal.set(true); };
  const leaveStack = (): void => {
    clearCollapseTimer();
    collapseTimer = setTimeout(() => {
      collapseTimer = null;
      hoveredKey.set("");
      spreadSignal.set(false);
    }, 90);
  };
  cleanup(() => { clearCollapseTimer(); clearTipTimer(); });
  const hoverIndex = (): number => {
    const list = items();
    const idx = list.findIndex((it) => itemId(it) === hoveredKey());
    return idx >= 0 ? idx : 0;
  };
  const hoveredLabel = (): string => {
    const it = items()[hoverIndex()] ?? 1;
    return it === "code" ? "编码层" : "第" + String(it) + "层";
  };
  const onEnterPlate = (id: string): void => {
    enterStack();
    hoveredKey.set(id);
    clearTipTimer();
    // 等 260ms 展开位移落定后再在下方弹出，锚点位置与图形完全对位
    tipTimer = setTimeout(() => { tipTimer = null; tipOpen.set(true); }, 270);
  };
  const onLeavePlate = (): void => {
    hoveredKey.set("");
    tipOpen.set(false);
    clearTipTimer();
    leaveStack();
  };

  const items = (): StackItem[] => {
    const max = Math.max(1, maxWorkspaceDetailDepth());
    const list: StackItem[] = [];
    for (let d = 1; d <= max; d++) list.push(d);
    list.push("code");
    return list;
  };
  const itemId = (it: StackItem): string => (it === "code" ? "code" : String(it));
  const itemActive = (it: StackItem): boolean => (it === "code" ? isCodeLayerOpen() : !isCodeLayerOpen() && activeDetailDepth() === it);
  // 外框高度按静止基准 + 最大展开偏移留出，本身不跳变也不裁切动画中的片。
  const totalH = (): number => (items().length - 1) * STACK_EXPANDED_STEP_Y + STACK_PLATE_H + 6;

  return (
    <If when={workspaceNode() !== undefined}>
      <View
        testID="detailLayerStackOuter"
        style={{
          position: "absolute",
          right: 12,
          top: 0,
          bottom: 0,
          width: 24,
          justifyContent: "center",
          alignItems: "center",
          zIndex: 28,
          pointerEvents: "box-none",
        }}
      >
        <View
          testID="detailLayerStack"
          role="group"
          accessibilityLabel="层级快速切换"
          style={{ position: "relative", width: STACK_PLATE_W, height: totalH(), pointerEvents: "box-none" }}
        >
          <View
            testID="detailStackHoverSensor"
            onMouseEnter={() => enterStack()}
            onMouseLeave={() => leaveStack()}
            style={{ position: "absolute", left: -10, right: -10, top: -12, bottom: -12, zIndex: 1, backgroundColor: "transparent" }}
          />
          <Each of={items()} key={(it: StackItem) => itemId(it)}>
            {(itFn: () => StackItem) => {
              const it = itFn();
              const idx = (): number => items().indexOf(it);
              const id = itemId(it);
              const isCode = (): boolean => it === "code";
              const isActive = (): boolean => itemActive(it);
              const isHovered = (): boolean => hoveredKey() === id;
              const motion = () => stackPlateMotion(isActive(), isHovered());
              const colors = () => (isCode() ? stackCodeLayerColors(isActive(), isHovered()) : stackPlateColors(isActive(), isHovered(), Number(it)));
              const imgKey = () => id + "-" + (isActive() ? 1 : 0) + "-" + (isHovered() ? 1 : 0) + "-" + (isLightPalette() ? "l" : "d");
              return (
                <View
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 3 + idx() * STACK_STEP_Y,
                    width: STACK_PLATE_W,
                    height: STACK_PLATE_H,
                    zIndex: stackLayerZIndex(idx()),
                    pointerEvents: "none",
                  }}
                >
                  <View
                    style={{
                      width: STACK_PLATE_W,
                      height: STACK_PLATE_H,
                      transform: [{ translateY: stackSpreadOffsetY(idx(), spreadSignal()) }, { scale: motion().scale }],
                      opacity: motion().opacity,
                      transitionProperty: "transform, opacity",
                      transitionDuration: stackSpreadDuration(),
                      transitionTimingFunction: STACK_MOTION_EASING,
                      pointerEvents: "none",
                    }}
                  >
                    <Each of={[imgKey()]} key={(k: string) => k}>
                      {() => {
                        const c = colors();
                        return (
                          <Image
                            testID={"detailStackPolyImg-" + id}
                            accessibilityElementsHidden
                            src={stackPolygonUri(c.fill, c.stroke, c.strokeWidth)}
                            style={{ width: STACK_PLATE_W, height: STACK_PLATE_H, objectFit: "fill", pointerEvents: "none" }}
                          />
                        );
                      }}
                    </Each>
                  </View>
                </View>
              );
            }}
          </Each>
          <Each of={items()} key={(it: StackItem) => "hit-" + itemId(it)}>
            {(itFn: () => StackItem) => {
              const it = itFn();
              const idx = (): number => items().indexOf(it);
              const id = itemId(it);
              const label = it === "code" ? "切换到编码层" : "切换到第" + String(it) + "层";
              return (
                <View
                  testID={"detailStackPoly-" + id}
                  role="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: itemActive(it) }}
                  onMouseEnter={() => onEnterPlate(id)}
                  onMouseLeave={() => onLeavePlate()}
                  onPress={() => {
                    if (it === "code") openCodeLayer();
                    else setActiveDetailDepth(Number(it));
                  }}
                  style={{
                    position: "absolute",
                    left: 0,
                    top: stackHitBoxFor(idx(), false).top,
                    width: STACK_PLATE_W,
                    height: stackHitBoxFor(idx(), false).height,
                    transform: [{ translateY: stackSpreadOffsetY(idx(), spreadSignal()) }],
                    transitionProperty: "transform",
                    transitionDuration: stackSpreadDuration(),
                    transitionTimingFunction: STACK_MOTION_EASING,
                    zIndex: stackLayerZIndex(idx()),
                    cursor: "pointer",
                    backgroundColor: "transparent",
                  }}
                />
              );
            }}
          </Each>
          <View
            testID="detailStackTipAnchor"
            style={{
              position: "absolute",
              left: 0,
              top: 3 + hoverIndex() * stackStepY(spreadSignal()),
              width: STACK_PLATE_W,
              height: STACK_PLATE_H,
              zIndex: 500,
              pointerEvents: "none",
            }}
            tooltip={(
              <Tooltip
                testID="detailStackTooltip"
                open={tipOpen() && hoveredKey() !== ""}
                placement="bottom"
                offset={8}
                delay={0}
                style={{
                  backgroundColor: SURFACE_POPOVER,
                  borderRadius: RADIUS_SM,
                  borderWidth: 0.5,
                  borderColor: BORDER_POPOVER,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  boxShadow: SHADOW_MENU,
                }}
              >
                <Text testID="detailStackTipLabel" style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{hoveredLabel()}</Text>
              </Tooltip>
            )}
          />
        </View>
      </View>
    </If>
  );
}