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
const SELECTED_BASE = 44;
const LABEL_CHAR_W = 13;
const COLLAPSED_ICON_PAD = 5;
const EXPANDED_ICON_PAD = 8;
const EXPAND_MS = 280;
const COLLAPSE_MS = 210;
const DEFAULT_COLLAPSE_MS = 600;
const IDLE_COLLAPSE_MS = 1600;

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
    return option === undefined ? OPTION_W : SELECTED_BASE + LABEL_CHAR_W * Array.from(option.label).length;
  };
  const expandedWidthFor = (value: string): number =>
    PAD * 2 + labelWidthFor(value) + Math.max(0, props.options.length - 1) * OPTION_W + Math.max(0, props.options.length - 1) * OPTION_GAP;
  const collapsedShiftFor = (value: string): number => -selectedIndexFor(value) * STEP;

  const open = signal(false);
  const collapsing = signal(false);
  const width = signal(collapsedWidth);
  const shift = signal(collapsedShiftFor(props.value));
  const iconPad = signal(COLLAPSED_ICON_PAD);
  let widthTimer: ReturnType<typeof setInterval> | null = null;
  let collapseTimer: ReturnType<typeof setTimeout> | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let hasFocus = false;
  let hovered = false;
  let ignoreBlurUntil = 0;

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
    animateTo(collapsedWidth, collapsedShiftFor(props.value), COLLAPSE_MS, 0.65, COLLAPSED_ICON_PAD, () => {
      collapsing.set(false);
      open.set(false);
      width.set(collapsedWidth);
      shift.set(collapsedShiftFor(props.value));
      iconPad.set(COLLAPSED_ICON_PAD);
    });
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
    if (open()) return;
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
    void current;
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
        backgroundColor: open() ? CAPSULE_EXPANDED_BG : "transparent",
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
              marginLeft: PAD,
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
              const o = option();
              const selected = (): boolean => o.value === props.value;
              return (
                <Button
                  testID={o.testID}
                  accessibilityLabel={o.label}
                  tooltip={tipNode(o.label, "bottom")}
                  selected={selected()}
                  onPress={() => pick(o.value)}
                  style={{
                    width: selected() ? labelWidthFor(o.value) : OPTION_W,
                    height: OPTION_W,
                    paddingLeft: selected() ? iconPad() : 0,
                    paddingRight: selected() ? 8 : 0,
                    gap: 4,
                    borderWidth: 0,
                    borderRadius: 999,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    cursor: "pointer",
                    overflow: "hidden",
                    backgroundColor: selected() ? FILL_SELECTED : "transparent",
                    ...STATE_TRANSITION,
                  }}
                  hoverStyle={{ backgroundColor: selected() ? FILL_SELECTED_HOVER : FILL_HOVER }}
                  activeStyle={{ backgroundColor: FILL_ACTIVE }}
                >
                  <Image
                    accessibilityElementsHidden
                    src={glyphUri(o.glyph, INK_PRIMARY, 1.6)}
                    style={{ width: 14, height: 14, flexShrink: 0 }}
                  />
                  <If when={selected()}>
                    <Text
                      style={{
                        fontSize: FONT_MD,
                        lineHeight: LH_SM,
                        fontWeight: 400,
                        color: INK_PRIMARY,
                        numberOfLines: 1,
                        flexShrink: 0,
                      }}
                    >
                      {o.label}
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
