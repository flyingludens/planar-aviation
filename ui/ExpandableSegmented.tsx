/**
 * 可展开分段胶囊：收起时与普通图标按钮一致（28×28、透明无边框）；
 * 点击后横向展开为纯黑 segmented，选中项撑开显示图标与文字，其余选项保持图标。
 * 展开/收起使用带过冲回弹的粘滞缓动，模拟水滴拉伸与回收；失焦延时自动收回；支持减少动态效果。
 */
import type { JSX } from "nsh";
import { Image, Text, View, cleanup, reduceMotion, signal, untracked, effect } from "nsh";
import { Button } from "nsh/base";
import { activeExpandable, clearExpandable, requestExpandable } from "./expandable-coordinator";
import { glyphUri } from "../src/components/chrome-glyphs";
import { tipNode } from "../src/components/ui-buttons";
import {
  CAPSULE_EXPANDED_BG,
  FILL_ACTIVE,
  FILL_HOVER,
  FILL_SELECTED,
  FILL_SELECTED_HOVER,
  FONT_MD,
  INK_PRIMARY,
  LH_SM,
  STATE_TRANSITION,
} from "../src/components/ui-tokens";

export interface ExpandableSegmentedOption {
  value: string;
  label: string;
  glyph: string;
  glyphColor?: string;
  labelColor?: string;
  testID?: string;
}

export interface ExpandableSegmentedProps {
  testID?: string;
  accessibilityLabel: string;
  value: string;
  options: readonly ExpandableSegmentedOption[];
  onChange: (value: string) => void;
  collapsedWidth?: number;
  autoCollapseMs?: number;
}

const OPTION_W = 24;
const OPTION_GAP = 2;
const PAD = 2;
const STEP = OPTION_W + OPTION_GAP;
const HEIGHT = 28;
const COLLAPSED_ICON_PAD = 5;
const EXPANDED_ICON_PAD = 8;
const EXPAND_MS = 280;
const COLLAPSE_MS = 210;
const DEFAULT_COLLAPSE_MS = 600;
const IDLE_COLLAPSE_MS = 1600;
export const COLLAPSE_STYLE_RESET_MS = 100;

/** 收起两阶段时长：先用 styleResetMs 取消选中底色/文字淡出，再执行 collapseMs 宽度收回（reduceMotion 全部归零直接到位）。 */
/** 收起终点横向位移：使选中图标左缘精确落在静态收起按钮的居中位置，消除展开收尾到收起切换时的跳动。 */
export function collapsedShiftForIndex(indexFromTop: number, collapsedWidth: number): number {
  const targetIconLeft = (collapsedWidth - 14) / 2;
  return targetIconLeft - (2 + indexFromTop * (24 + 2) + 5);
}

export function collapsedIconOffsetInButton(): number {
  return 2 + (24 - 14) / 2;
}

/** 选中项按钮宽度：精确覆盖「左内距8 + 图标14 + 间距4 + 文字宽 + 右内距8」，按字符实际宽度估字宽，避免右侧留出大段空白。 */
export function expandableLabelWidth(label: string): number {
  const BASE = 34; // 8 + 14 + 4 + 8
  let textW = 0;
  for (const ch of Array.from(String(label ?? ''))) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 0x2e80 || (cp >= 0xff00 && cp <= 0xffef)) textW += 13;
    else if ((cp >= 65 && cp <= 90) || (cp >= 97 && cp <= 122) || (cp >= 48 && cp <= 57)) textW += 7.5;
    else if (ch === ' ') textW += 4;
    else textW += 6.5;
  }
  return Math.max(OPTION_W, Math.ceil(BASE + textW));
}

export function collapsePhaseDurations(reduced: boolean = reduceMotion()): { styleResetMs: number; collapseMs: number } {
  return { styleResetMs: reduced ? 0 : COLLAPSE_STYLE_RESET_MS, collapseMs: reduced ? 0 : COLLAPSE_MS };
}

// easeOutBack：>1 拉长过冲后回落，<1 压缩回弹，形成水滴粘黏的弹性手感。
const easeOutBack = (t: number, overshoot: number): number => {
  const c1 = overshoot;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
};

export function ExpandableSegmented(props: ExpandableSegmentedProps): JSX.Element {
  const collapsedWidth = props.collapsedWidth ?? HEIGHT;
  const autoCollapseMs = props.autoCollapseMs ?? DEFAULT_COLLAPSE_MS;
  const controlId = props.testID ?? props.accessibilityLabel;

  const selectedIndexFor = (value: string): number => Math.max(0, props.options.findIndex((option) => option.value === value));
  const selectedOption = (): ExpandableSegmentedOption | undefined => props.options.find((option) => option.value === props.value);
  const labelWidthFor = (value: string): number => {
    const option = props.options.find((item) => item.value === value);
    return option === undefined ? OPTION_W : expandableLabelWidth(option.label);
  };
  const expandedWidthFor = (value: string): number =>
    PAD * 2 + labelWidthFor(value) + Math.max(0, props.options.length - 1) * OPTION_W + Math.max(0, props.options.length - 1) * OPTION_GAP;
  const collapsedShiftFor = (value: string): number => collapsedShiftForIndex(selectedIndexFor(value), collapsedWidth);

  const open = signal(false);
  const collapsing = signal(false);
  const width = signal(collapsedWidth);
  const shift = signal(collapsedShiftFor(props.value));
  const iconPad = signal(COLLAPSED_ICON_PAD);
  let widthTimer: ReturnType<typeof setInterval> | null = null;
  let collapseTimer: ReturnType<typeof setTimeout> | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let preCollapseTimer: ReturnType<typeof setTimeout> | null = null;
  let hasFocus = false;
  let hovered = false;
  let ignoreBlurUntil = 0;

  const clearPreCollapseTimer = (): void => {
    if (preCollapseTimer !== null) { clearTimeout(preCollapseTimer); preCollapseTimer = null; }
  };
  const clearWidthTimer = (): void => {
    if (widthTimer !== null) {
      clearInterval(widthTimer);
      widthTimer = null;
    }
  };
  const clearCollapseTimer = (): void => {
    if (collapseTimer !== null) {
      clearTimeout(collapseTimer);
      collapseTimer = null;
    }
  };
  const clearIdleTimer = (): void => {
    if (idleTimer !== null) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };
  cleanup(() => {
    clearWidthTimer();
    clearCollapseTimer();
    clearIdleTimer();
    clearPreCollapseTimer();
  });

  const animateTo = (
    targetWidth: number,
    targetShift: number,
    duration: number,
    overshoot: number,
    targetPad: number,
    done?: () => void,
  ): void => {
    clearWidthTimer();
    const fromWidth = width();
    const fromShift = shift();
    const fromPad = iconPad();
    if (reduceMotion() || (Math.abs(fromWidth - targetWidth) < 0.5 && Math.abs(fromShift - targetShift) < 0.5 && Math.abs(fromPad - targetPad) < 0.05)) {
      width.set(targetWidth);
      shift.set(targetShift);
      iconPad.set(targetPad);
      if (done !== undefined) done();
      return;
    }
    const startedAt = Date.now();
    const tick = (): void => {
      const progress = Math.min(1, (Date.now() - startedAt) / duration);
      const eased = easeOutBack(progress, overshoot);
      width.set(fromWidth + (targetWidth - fromWidth) * eased);
      shift.set(fromShift + (targetShift - fromShift) * eased);
      iconPad.set(fromPad + (targetPad - fromPad) * progress);
      if (progress >= 1) {
        clearWidthTimer();
        width.set(targetWidth);
        shift.set(targetShift);
        iconPad.set(targetPad);
        if (done !== undefined) done();
      }
    };
    widthTimer = setInterval(tick, 16);
    tick();
  };

  const collapse = (): void => {
    if (!open() || collapsing()) return;
    clearExpandable(controlId);
    collapsing.set(true);
    clearCollapseTimer();
    clearIdleTimer();
    clearPreCollapseTimer();
    const durs = collapsePhaseDurations(reduceMotion());
    const startShrink = (): void => {
      preCollapseTimer = null;
      if (!open() || !collapsing()) return;
      animateTo(collapsedWidth, collapsedShiftFor(props.value), durs.collapseMs, 0.65, COLLAPSED_ICON_PAD, () => {
        collapsing.set(false);
        open.set(false);
        width.set(collapsedWidth);
        shift.set(collapsedShiftFor(props.value));
        iconPad.set(COLLAPSED_ICON_PAD);
      });
    };
    if (durs.styleResetMs <= 0) startShrink();
    else preCollapseTimer = setTimeout(startShrink, durs.styleResetMs);
  };

  const scheduleCollapse = (delay: number): void => {
    if (!open() || collapsing() || hovered) return;
    clearCollapseTimer();
    collapseTimer = setTimeout(() => {
      collapseTimer = null;
      if (open() && !collapsing() && !hasFocus && !hovered) collapse();
    }, delay);
  };

  const scheduleIdleCollapse = (): void => {
    clearIdleTimer();
    if (!open() || collapsing() || hasFocus || hovered) return;
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (open() && !collapsing() && !hasFocus && !hovered) collapse();
    }, IDLE_COLLAPSE_MS);
  };

  const expand = (): void => {
    if (open() && !collapsing()) return;
    clearPreCollapseTimer();
    clearWidthTimer();
    requestExpandable(controlId);
    open.set(true);
    collapsing.set(false);
    clearCollapseTimer();
    clearIdleTimer();
    ignoreBlurUntil = Date.now() + 140;
    animateTo(expandedWidthFor(props.value), 0, EXPAND_MS, 1.25, EXPANDED_ICON_PAD);
    scheduleIdleCollapse();
  };

  // 其他可展开控件被打开时，本控件立即收起。
  effect(() => {
    const active = activeExpandable();
    untracked(() => {
      if (open() && active !== controlId && !collapsing()) collapse();
    });
  });

  // 外部对齐值变化：展开时让容器宽度适应新的选中文字长度；收起时选中项换到可见槽位。
  effect(() => {
    const current = props.value;
    // 选项数量动态变化（如新增精细度层级）时也要重算展开宽度，否则新选项会被 overflow:hidden 裁住。
    const optionCount = props.options.length;
    void current;
    void optionCount;
    untracked(() => {
      if (open()) {
        if (!collapsing()) animateTo(expandedWidthFor(current), 0, EXPAND_MS, 1.25, EXPANDED_ICON_PAD);
      } else {
        clearWidthTimer();
        width.set(collapsedWidth);
        shift.set(collapsedShiftFor(current));
      }
    });
  });

  const pick = (value: string): void => {
    if (!open() || collapsing()) return;
    // 再次点击当前选中的选项：主动折叠回单一胶囊。
    if (value === props.value) {
      collapse();
      return;
    }
    props.onChange(value);
    scheduleIdleCollapse();
  };

  return (
    <View
      testID={props.testID}
      role="group"
      accessibilityLabel={props.accessibilityLabel}
      onFocusIn={() => {
        hasFocus = true;
        clearCollapseTimer();
        clearIdleTimer();
      }}
      onFocusOut={() => {
        hasFocus = false;
        if (Date.now() < ignoreBlurUntil) return;
        scheduleCollapse(autoCollapseMs);
      }}
      onMouseEnter={() => {
        hovered = true;
        clearIdleTimer();
        clearCollapseTimer();
      }}
      onMouseLeave={() => {
        hovered = false;
        if (hasFocus) scheduleIdleCollapse();
        else scheduleCollapse(autoCollapseMs);
      }}
      style={{
        width: width(),
        height: HEIGHT,
        flexShrink: 0,
        borderRadius: 999,
        backgroundColor: open() && !collapsing() ? CAPSULE_EXPANDED_BG : "transparent",
        transitionProperty: "background-color",
        transitionDuration: collapsePhaseDurations(reduceMotion()).styleResetMs,
        overflow: "hidden",
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      <If
        when={open()}
        else={(
          <Button
            testID={selectedOption()?.testID}
            accessibilityLabel={props.accessibilityLabel + "：" + (selectedOption()?.label ?? "")}
            tooltip={tipNode(props.accessibilityLabel, "bottom")}
            selected={true}
            onPress={expand}
            style={{
              width: OPTION_W,
              height: OPTION_W,
              marginLeft: (collapsedWidth - OPTION_W) / 2,
              padding: 0,
              borderWidth: 0,
              borderRadius: 999,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              cursor: "pointer",
              backgroundColor: "transparent",
              ...STATE_TRANSITION,
            }}
            hoverStyle={{ backgroundColor: FILL_HOVER }}
            activeStyle={{ backgroundColor: FILL_ACTIVE }}
          >
            <Image
              accessibilityElementsHidden
              src={glyphUri(selectedOption()?.glyph ?? "", INK_PRIMARY, 1.6)}
              style={{ width: 14, height: 14, flexShrink: 0 }}
            />
          </Button>
        )}
      >
        <View
          style={{
            width: expandedWidthFor(props.value),
            height: HEIGHT,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: PAD,
            gap: OPTION_GAP,
            transform: [{ translateX: shift() }],
          }}
        >
          <Each of={props.options} key={(option: ExpandableSegmentedOption) => option.value}>
            {(option: () => ExpandableSegmentedOption) => {
              const o = (): ExpandableSegmentedOption => option();
              const selected = (): boolean => o().value === props.value;
              return (
                <Button
                  testID={o().testID}
                  accessibilityLabel={o().label}
                  tooltip={tipNode(o().label, "bottom")}
                  selected={selected() && !collapsing()}
                  onPress={() => pick(o().value)}
                  style={{
                    width: selected() ? labelWidthFor(o().value) : OPTION_W,
                    height: OPTION_W,
                    paddingLeft: selected() ? iconPad() : 0,
                    paddingRight: selected() ? 8 : 0,
                    gap: 4,
                    borderWidth: 0,
                    borderRadius: 999,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: selected() ? "flex-start" : "center",
                    flexShrink: 0,
                    cursor: "pointer",
                    overflow: "hidden",
                    backgroundColor: selected() && !collapsing() ? FILL_SELECTED : "transparent",
                    ...STATE_TRANSITION,
                    transitionDuration: collapsePhaseDurations(reduceMotion()).styleResetMs,
                  }}
                  hoverStyle={{ backgroundColor: collapsing() ? "transparent" : (selected() ? FILL_SELECTED_HOVER : FILL_HOVER) }}
                  activeStyle={{ backgroundColor: collapsing() ? "transparent" : FILL_ACTIVE }}
                >
                  <Image
                    accessibilityElementsHidden
                    src={glyphUri(o().glyph, o().glyphColor ?? INK_PRIMARY, 1.6)}
                    style={{ width: 14, height: 14, flexShrink: 0 }}
                  />
                  <If when={selected()}>
                    <Text
                      testID={o().testID ? o().testID + "Label" : undefined}
                      style={{
                        fontSize: FONT_MD,
                        lineHeight: LH_SM,
                        fontWeight: 400,
                        color: o().labelColor ?? INK_PRIMARY,
                        opacity: collapsing() ? 0 : 1,
                        transitionProperty: "opacity",
                        transitionDuration: collapsePhaseDurations(reduceMotion()).styleResetMs,
                        numberOfLines: 1,
                        flexShrink: 0,
                      }}
                    >
                      {o().label}
                    </Text>
                  </If>
                </Button>
              );
            }}
          </Each>
        </View>
      </If>
    </View>
  );
}
