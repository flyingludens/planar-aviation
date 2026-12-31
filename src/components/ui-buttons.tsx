/**
 * 面板统一按钮体系：数值与交互态全部对齐原版 src/client/shared/styles.js 的按钮规则。
 *
 * 为什么收在一处：nsh/base 的 Button 是零外观容器（不给默认底色、不给悬停态），裸用会丢掉
 * 全部悬停、按下与禁用反馈。这里按原版变体给出确定的常态/悬停/按下/禁用/选中五态与过渡，
 * 并支持 <AppButton>（默认 28 高紧凑胶囊钮）、<IconButton>（28 正圆图标钮）、
 * <TitleBarButton>（顶栏 28 高 14 图标胶囊钮）与 <MenuList>（三点菜单浮层）。
 */
import { Image, Text, View, signal, token } from "nsh";
import type { AccessibilityRole, AccessibilityState, JSX, StyleProp, TextStyle, ViewStyle } from "nsh";
import { Button, Popover, Tooltip } from "nsh/base";
import {
  ACCENT,
  ACCENT_ACTIVE,
  ACCENT_HOVER,
  BORDER_DIVIDER,
  BORDER_POPOVER,
  ERROR,
  FILL_ACTIVE,
  FILL_DISABLED,
  FILL_HOVER,
  FILL_SELECTED,
  FOCUS_INK,
  FOCUS_RING_W,
  FONT_MD,
  FONT_SM,
  INK_DISABLED,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  LH_LG,
  LH_MD,
  LH_SM,
  LH_XL,
  MENU_MIN_W,
  ON_ACCENT,
  RADIUS_PILL,
  RADIUS_SM,
  SHADOW_MENU,
  SPACE_3,
  SPACE_4,
  SPACE_2,
  STATE_TRANSITION,
  SURFACE,
  SURFACE_HIGH,
  SURFACE_POPOVER,
} from "./ui-tokens";

export type TooltipSide = "top" | "bottom" | "left" | "right";

/** 桌面悬浮提示：nsh/base 的 Tooltip 只接 JSX 子节点，纯字符串会告警且不显示。 */
export function tipNode(tip: string | undefined, side: TooltipSide): JSX.Element | undefined {
  if (tip === undefined || tip === "") return undefined;
  return (
    <Tooltip
      delay={300}
      placement={side}
      offset={6}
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
      <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{tip}</Text>
    </Tooltip>
  );
}

export interface AppButtonProps {
  /** 测试定位标识。 */
  testID?: string;
  /** 无障碍名称。 */
  accessibilityLabel?: string;
  /** 视觉变体。 */
  variant?: "text" | "filled" | "outlined" | "tonal" | "danger";
  /** 高度：默认 36（--st-btn-height），对话框按钮传 40，欢迎页主按钮传 48。 */
  height?: number;
  /** 组件配置字段。 */
  paddingHorizontal?: number;
  /** 组件配置字段。 */
  fontSize?: number;
  /** 组件配置字段。 */
  lineHeight?: number;
  /** 组件配置字段。 */
  fontWeight?: number | string;
  /** 内容横向对齐：默认居中；带快捷键的按钮传 "start" 统一左对齐。 */
  contentAlign?: "center" | "start";
  /** 子内容容器最小宽（对应原版 md-text-button 内容区 min-width:40）。 */
  contentMinWidth?: number;
  /** 组件配置字段。 */
  textColor?: string;
  /** 组件配置字段。 */
  backgroundColor?: string;
  /** 组件配置字段。 */
  borderColor?: string;
  /** 组件配置字段。 */
  borderWidth?: number;
  /** 是否选中。 */
  selected?: boolean;
  /** 是否禁用。 */
  disabled?: boolean;
  /** 忙碌状态。 */
  busy?: boolean;
  /** 组件配置字段。 */
  expanded?: boolean;
  /** 组件配置字段。 */
  hasPopup?: boolean;
  /** 组件配置字段。 */
  role?: AccessibilityRole;
  /** 无障碍状态。 */
  accessibilityState?: AccessibilityState;
  /** 组件配置字段。 */
  gap?: number;
  /** 组件配置字段。 */
  tooltip?: string;
  /** 组件配置字段。 */
  tooltipPlacement?: TooltipSide;
  /** 附加布局类名。 */
  class?: string;
  /** 组件配置字段。 */
  style?: StyleProp<ViewStyle>;
  /** 组件配置字段。 */
  hoverStyle?: StyleProp<ViewStyle>;
  /** 组件配置字段。 */
  activeStyle?: StyleProp<ViewStyle>;
  /** 组件配置字段。 */
  focusVisibleStyle?: StyleProp<ViewStyle>;
  /** 点按回调。 */
  onPress?: () => void;
  /** 内容。 */
  children?: JSX.Element | string | number | (JSX.Element | string | number)[];
}

function labelTextNode(
  text: string | number,
  style: TextStyle,
  disabled: boolean | undefined,
): JSX.Element {
  return (
    <Text
      style={{
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        fontWeight: style.fontWeight,
        color: disabled ? INK_DISABLED : style.color,
        numberOfLines: 1,
        flexShrink: 0,
      }}
    >
      {String(text)}
    </Text>
  );
}

function renderLabel(
  children: JSX.Element | string | number | (JSX.Element | string | number)[] | undefined,
  style: TextStyle,
  disabled: boolean | undefined,
  innerGap = 6,
  contentMinWidth?: number,
  contentAlign: "center" | "start" = "center",
): JSX.Element | undefined {
  if (children === undefined) return undefined;
  if (typeof children === "string" || typeof children === "number") {
    return labelTextNode(children, style, disabled);
  }
  // 混合子节点（如按钮文字 + 键帽 <Text>、图标 + 文案）直接放进 <View> 会让其中的裸字符串不显示并告警，
  // 逐项把字符串/数字包成带按钮字样的 <Text>，元素原样保留。
  if (Array.isArray(children)) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: contentAlign === "start" ? "flex-start" : "center", minWidth: contentMinWidth, gap: innerGap, flexShrink: 0, opacity: disabled ? 0.38 : 1 }}>
        <Each of={children} key="index">
          {(child) => {
            const item = child();
            return typeof item === "string" || typeof item === "number"
              ? labelTextNode(item, style, disabled)
              : item;
          }}
        </Each>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: contentAlign === "start" ? "flex-start" : "center", minWidth: contentMinWidth, gap: innerGap, flexShrink: 0, opacity: disabled ? 0.38 : 1 }}>
      {children}
    </View>
  );
}

export function AppButton(props: AppButtonProps): JSX.Element {
  const variant = props.variant ?? "text";
  const height = props.height ?? 28;
  const disabled = Boolean(props.disabled);
  const fontSize = props.fontSize ?? (variant === "text" && height >= 40 ? FONT_MD : FONT_MD);
  const lineHeight = props.lineHeight ?? (fontSize === FONT_SM ? LH_SM : LH_MD);
  const fontWeight: number = typeof props.fontWeight === "number" ? props.fontWeight : props.fontWeight === "bold" ? 700 : props.fontWeight === "normal" ? 400 : Number(props.fontWeight) || 400;
  const gap = props.gap ?? 6;

  let baseBg: string = "transparent";
  let hoverBg: string = FILL_HOVER;
  let activeBg: string = FILL_ACTIVE;
  let labelColor: string = props.textColor ?? (variant === "text" ? INK_PRIMARY : ON_ACCENT);
  let borderWidth = props.borderWidth ?? 0;
  let borderColor: string = props.borderColor ?? "transparent";

  if (variant === "filled") {
    baseBg = props.backgroundColor ?? ACCENT;
    hoverBg = ACCENT_HOVER;
    activeBg = ACCENT_ACTIVE;
    labelColor = props.textColor ?? ON_ACCENT;
  } else if (variant === "danger") {
    baseBg = props.backgroundColor ?? ERROR;
    hoverBg = "#fe7676";
    activeBg = "#fd7b7b";
    labelColor = props.textColor ?? ON_ACCENT;
  } else if (variant === "tonal") {
    baseBg = props.backgroundColor ?? FILL_SELECTED;
    hoverBg = FILL_HOVER;
    activeBg = FILL_ACTIVE;
    labelColor = props.textColor ?? INK_PRIMARY;
  } else if (variant === "outlined") {
    baseBg = props.backgroundColor ?? "transparent";
    borderWidth = props.borderWidth ?? 0.5;
    borderColor = props.borderColor ?? BORDER_DIVIDER;
  } else if (props.backgroundColor !== undefined) {
    baseBg = props.backgroundColor;
  }

  const padX = props.paddingHorizontal ?? (variant === "filled" || variant === "danger" ? 12 : 8);
  const hoverOverride = props.hoverStyle ?? { backgroundColor: hoverBg };
  const focusRing = props.focusVisibleStyle ?? { boxShadow: [{ x: 0, y: 0, blur: 0, spread: FOCUS_RING_W, color: FOCUS_INK }] };
  const touchSlop = height < 48 ? { top: Math.ceil((48 - height) / 2), bottom: Math.ceil((48 - height) / 2), left: 0, right: 0 } : undefined;
  const activeOverride = props.activeStyle ?? { backgroundColor: activeBg };

  return (
    <Button
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel}
      class={`focus-visible:outline-2 focus-visible:outline-ring ${props.class ?? ""}`}
      disabled={props.disabled}
      selected={props.selected}
      busy={props.busy}
      expanded={props.expanded}
      hasPopup={props.hasPopup}
      role={props.role}
      accessibilityState={props.accessibilityState}
      onPress={props.onPress}
      hitSlop={touchSlop}
      tooltip={tipNode(props.tooltip, props.tooltipPlacement ?? "bottom")}
      style={[
        {
          height,
          minHeight: height,
          paddingHorizontal: padX,
          paddingVertical: 0,
          borderRadius: RADIUS_PILL,
          borderWidth,
          borderColor,
          backgroundColor: baseBg,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap,
          flexShrink: 0,
          cursor: disabled ? "default" : "pointer",
          ...STATE_TRANSITION,
        },
        props.style,
      ]}
      hoverStyle={hoverOverride}
      activeStyle={activeOverride}
      focusVisibleStyle={focusRing}
      selectedStyle={props.selected ? { backgroundColor: FILL_SELECTED, borderRadius: RADIUS_PILL } : undefined}
      disabledStyle={
        variant === "filled" || variant === "danger" || variant === "tonal"
          ? { backgroundColor: FILL_DISABLED, borderColor: "transparent" }
          : { backgroundColor: "transparent", opacity: 0.6 }
      }
    >
      {renderLabel(
        props.children,
        { fontSize, lineHeight, fontWeight, color: labelColor },
        disabled,
        gap,
        props.contentMinWidth,
        props.contentAlign,
      )}
    </Button>
  );
}

export interface ActionButtonProps {
  testID?: string;
  accessibilityLabel?: string;
  variant?: "text" | "filled" | "tonal" | "outlined";
  height?: number;
  minWidth?: number;
  paddingHorizontal?: number;
  borderRadius?: number;
  disabled?: boolean;
  selected?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children?: JSX.Element | string;
}

function blendButtonHex(base: string, layer: string, alpha: number): string {
  const h = (s: string) => s.replace("#", "").slice(0, 6);
  const b = h(base), l = h(layer);
  const c = (i: number) => Math.round(parseInt(b.slice(i, i + 2), 16) * (1 - alpha) + parseInt(l.slice(i, i + 2), 16) * alpha).toString(16).padStart(2, "0");
  return "#" + c(0) + c(2) + c(4);
}

/**
 * 统一动作按钮：颜色、悬停/按下混色、禁用透明度与 FdButton 完全一致（token 直读），
 * 但所有变体共享同一横内距（默认 12）与最小宽（默认 56）、统一 28 高，消除 text 与 filled 并排时一宽一窄的问题。
 */
export function ActionButton(props: ActionButtonProps): JSX.Element {
  const variant = (): string => props.variant ?? "text";
  const bg = (): string => {
    if (variant() === "filled") return String(token("fd-color-primary"));
    if (variant() === "tonal") return FILL_SELECTED;
    return "transparent";
  };
  const labelColor = (): string => (variant() === "filled" ? String(token("fd-color-on-primary")) : INK_PRIMARY);
  return (
    <Button
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel}
      disabled={props.disabled}
      selected={props.selected}
      onPress={props.onPress}
      style={[
        {
          height: props.height ?? 28,
          minHeight: props.height ?? 28,
          minWidth: props.minWidth ?? 56,
          paddingHorizontal: props.paddingHorizontal ?? 12,
          paddingVertical: 0,
          borderRadius: props.borderRadius ?? RADIUS_PILL,
          borderWidth: variant() === "outlined" ? 0.5 : 0,
          borderColor: variant() === "outlined" ? BORDER_DIVIDER : "transparent",
          backgroundColor: bg(),
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          cursor: props.disabled ? "default" : "pointer",
          ...STATE_TRANSITION,
        },
        props.style,
      ]}
      hoverStyle={{ backgroundColor: variant() === "filled"
        ? blendButtonHex(String(token("fd-color-primary")), String(token("fd-color-on-primary")), Number(token("fd-opacity-hover")))
        : String(token("fd-state-hover")) }}
      activeStyle={{ backgroundColor: variant() === "filled"
        ? blendButtonHex(String(token("fd-color-primary")), String(token("fd-color-on-primary")), Number(token("fd-opacity-pressed")))
        : String(token("fd-state-pressed")) }}
      disabledStyle={{ opacity: token("fd-opacity-disabled") }}
    >
      {typeof props.children === "string"
        ? <Text style={{ fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: labelColor(), numberOfLines: 1, flexShrink: 0 }}>{props.children}</Text>
        : props.children}
    </Button>
  );
}

export interface IconButtonProps {
  /** 测试定位标识。 */
  testID?: string;
  /** 无障碍名称。 */
  accessibilityLabel?: string;
  /** 边长：默认 36；紧凑档（查找条等）传 26。 */
  size?: number;
  /** 内部图标边长：默认 14（--st-icon-sm / fd-icon-sm）。 */
  iconSize?: number;
  /** 图片 uri（chrome-glyphs 的 glyphUri）。 */
  icon?: string;
  /** 文字字形（如 "✕"、"+"），与 icon 二选一。 */
  glyph?: string;
  /** 组件配置字段。 */
  glyphSize?: number;
  /** 组件配置字段。 */
  glyphColor?: string;
  /** 组件配置字段。 */
  glyphHoverColor?: string;
  /** 是否选中。 */
  selected?: boolean;
  /** 是否禁用。 */
  disabled?: boolean;
  /** 组件配置字段。 */
  tooltip?: string;
  /** 组件配置字段。 */
  tooltipPlacement?: TooltipSide;
  /** 附加布局类名。 */
  class?: string;
  /** 组件配置字段。 */
  style?: StyleProp<ViewStyle>;
  /** 组件配置字段。 */
  hoverStyle?: StyleProp<ViewStyle>;
  /** 组件配置字段。 */
  activeStyle?: StyleProp<ViewStyle>;
  /** 点按回调。 */
  onPress?: () => void;
}

export function IconButton(props: IconButtonProps): JSX.Element {
  const size = props.size ?? 28;
  const iconSize = props.iconSize ?? 14;
  const disabled = Boolean(props.disabled);
  return (
    <Button
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel}
      class={`focus-visible:outline-2 focus-visible:outline-ring ${props.class ?? ""}`}
      disabled={props.disabled}
      selected={props.selected}
      onPress={props.onPress}
      hitSlop={{ top: Math.ceil(Math.max(0, 48 - size) / 2), bottom: Math.ceil(Math.max(0, 48 - size) / 2), left: Math.ceil(Math.max(0, 48 - size) / 2), right: Math.ceil(Math.max(0, 48 - size) / 2) }}
      tooltip={tipNode(props.tooltip ?? props.accessibilityLabel, props.tooltipPlacement ?? "bottom")}
      focusVisibleStyle={{ boxShadow: [{ x: 0, y: 0, blur: 0, spread: FOCUS_RING_W, color: FOCUS_INK }] }}
      style={[
        {
          width: size,
          height: size,
          minWidth: size,
          minHeight: size,
          padding: 0,
          borderWidth: 0,
          borderRadius: size / 2,
          backgroundColor: "transparent",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          cursor: disabled ? "default" : "pointer",
          ...STATE_TRANSITION,
        },
        props.style,
      ]}
      hoverStyle={props.hoverStyle ?? { backgroundColor: FILL_HOVER }}
      activeStyle={props.activeStyle ?? { backgroundColor: FILL_ACTIVE }}
      selectedStyle={props.selected ? { backgroundColor: FILL_SELECTED } : undefined}
      disabledStyle={{ opacity: 0.38 }}
    >
      {props.icon !== undefined ? (
        <Image accessibilityElementsHidden src={props.icon} style={{ width: iconSize, height: iconSize }} />
      ) : props.glyph !== undefined ? (
        <Text
          style={{
            fontSize: props.glyphSize ?? Math.round(iconSize + 2),
            lineHeight: props.glyphSize ?? Math.round(iconSize + 2),
            fontWeight: 400,
            color: props.glyphColor ?? INK_SECONDARY,
            textAlign: "center",
          }}
        >
          {props.glyph}
        </Text>
      ) : null}
    </Button>
  );
}

export interface TitleBarButtonProps {
  /** 测试定位标识。 */
  testID?: string;
  /** 可见名称。 */
  label: string;
  /** 组件配置字段。 */
  icon?: string | JSX.Element;
  /** 是否选中。 */
  selected?: boolean;
  /** 组件配置字段。 */
  expanded?: boolean;
  /** 组件配置字段。 */
  tooltip?: string;
  /** 附加布局类名。 */
  class?: string;
  /** 点按回调。 */
  onPress?: () => void;
}

/** 顶栏文字钮：28 高紧凑胶囊、左右内距 6、14×14 图标 + 12/18 字重 500 文案，gap 3。 */
export function TitleBarButton(props: TitleBarButtonProps): JSX.Element {
  return (
    <AppButton
      testID={props.testID}
      accessibilityLabel={props.label}
      variant="text"
      height={28}
      paddingHorizontal={6}
      fontSize={FONT_SM}
      lineHeight={LH_SM}
      fontWeight={400}
      gap={3}
      selected={props.selected}
      expanded={props.expanded ?? props.selected}
      tooltip={props.tooltip}
      class={props.class}
      onPress={props.onPress}
    >
      {props.icon !== undefined ? (typeof props.icon === "string" ? <Image accessibilityElementsHidden src={props.icon} style={{ width: 18, height: 18 }} /> : props.icon) : undefined}
      <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY }}>{props.label}</Text>
    </AppButton>
  );
}

export interface MenuAction {
  label: string;
  testID?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

/** 原版三点菜单触发钮内的三颗竖排圆点（每颗 2×2，间距 2，总高 10）。 */
export function DotsGlyph(props: { color?: string }): JSX.Element {
  const dot: ViewStyle = {
    width: 2,
    height: 2,
    borderRadius: RADIUS_PILL,
    backgroundColor: props.color ?? INK_TERTIARY,
  };
  return (
    <View style={{ width: 2, height: 10, alignItems: "center", justifyContent: "space-between", flexDirection: "column" }}>
      <View style={dot} />
      <View style={dot} />
      <View style={dot} />
    </View>
  );
}

export interface ActionMenuProps {
  /** 触发钮 testID（测试先点它再点菜单项，与原版交互一致）。 */
  triggerTestID?: string;
  /** 组件配置字段。 */
  triggerLabel: string;
  /** 是否打开。 */
  open: boolean;
  /** 开关状态变化回调。 */
  onOpenChange: (event: { open: boolean }) => void;
  /** 触发钮常态透明度（书卡上常态 0、悬停卡片或菜单打开时 1）。 */
  triggerOpacity?: number;
  /** 触发钮外层定位样式（如 absolute top:8 right:8 zIndex:3）。 */
  style?: StyleProp<ViewStyle>;
  /** 组件配置字段。 */
  items: MenuAction[];
}

/**
 * 原版 ActionMenu（src/client/shared/menu.js + cards.css.js）：
 * 20×20 正圆触发钮（三颗 2px 竖点，常态灰 #8e8e93、悬停提亮为 #f2f2f3、不加底填充）；
 * 用 nsh/base 的 Popover 承载（画在根层不被卡片 overflow:hidden 裁切，自带外点/Escape 关闭），
 * 菜单面板 minWidth 120、padding 8、圆角 12、底 #232324；菜单项 padding 8px 12px、圆角 8、
 * 字号 13/20，普通项悬停 #2b2b2d，危险项常态 #ff6b6b 字、悬停 #ff6b6b 底 + #f2f2f3 字。
 */
export function ActionMenu(props: ActionMenuProps): JSX.Element {
  const triggerHover = signal(false);
  const expanded = (): boolean => props.open || triggerHover();
  return (
    <View style={props.style}>
      <Popover
        open={props.open}
        onOpenChange={(e: { open: boolean }) => props.onOpenChange({ open: e.open })}
        placement="bottom"
        align="end"
        offset={4}
        closeOnEscape
        closeOnPressOutside
        popupStyle={{
          minWidth: MENU_MIN_W,
          padding: SPACE_3,
          borderRadius: 12,
          backgroundColor: SURFACE_HIGH,
          boxShadow: SHADOW_MENU,
        }}
        trigger={
          <Button
            testID={props.triggerTestID}
            accessibilityLabel={props.triggerLabel}
            onMouseEnter={() => triggerHover.set(true)}
            onMouseLeave={() => triggerHover.set(false)}
            style={{
              width: 20,
              height: 20,
              minWidth: 20,
              minHeight: 20,
              padding: 0,
              borderWidth: 0,
              borderColor: "transparent",
              borderRadius: RADIUS_PILL,
              backgroundColor: expanded() ? FILL_HOVER : "transparent",
              alignItems: "center",
              justifyContent: "center",
              opacity: expanded() ? 1 : (props.triggerOpacity ?? 1),
              cursor: "pointer",
              ...STATE_TRANSITION,
            }}
            hoverStyle={{ backgroundColor: FILL_HOVER }}
            activeStyle={{ backgroundColor: FILL_ACTIVE }}
          >
            <DotsGlyph color={expanded() ? INK_PRIMARY : INK_TERTIARY} />
          </Button>
        }
      >
        <View style={{ flexDirection: "column", alignItems: "stretch", gap: 0 }}>
          <Each of={props.items} key="index">
            {(item) => <MenuRow item={item()} onClose={() => props.onOpenChange({ open: false })} />}
          </Each>
        </View>
      </Popover>
    </View>
  );
}

/** 菜单行独立维护悬停信号：危险项悬停时文字随原版从 #ff6b6b 切为亮墨白 #f2f2f3。 */
function MenuRow(props: { item: MenuAction; onClose: () => void }): JSX.Element {
  const hovered = signal(false);
  const item = props.item;
  return (
    <Button
      testID={item.testID}
      disabled={item.disabled}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      onPress={() => {
        props.onClose();
        item.onSelect();
      }}
      style={{
        width: "100%",
        paddingVertical: SPACE_2,
        paddingHorizontal: SPACE_3,
        borderRadius: RADIUS_SM,
        borderWidth: 0,
        backgroundColor: "transparent",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-start",
        cursor: item.disabled ? "default" : "pointer",
        ...STATE_TRANSITION,
      }}
      hoverStyle={item.danger ? { backgroundColor: ERROR } : { backgroundColor: FILL_HOVER }}
      activeStyle={item.danger ? { backgroundColor: ERROR } : { backgroundColor: FILL_ACTIVE }}
      disabledStyle={{ opacity: 0.38 }}
    >
      <Text
        style={{
          fontSize: FONT_MD,
          lineHeight: LH_MD,
          color: INK_PRIMARY,
        }}
      >
        {item.label}
      </Text>
    </Button>
  );
}

export interface AppInputStyleOptions {
  height?: number;
  multiline?: boolean;
  backgroundColor?: string;
  borderRadius?: number;
}

/** 原版 .st-input：底 #171719、圆角 8、padding 4px 8px、字 13/20、聚焦 2px 外圈（不改 border 宽，不位移）。 */
export function inputStyle(opts?: AppInputStyleOptions): { style: TextStyle; focusStyle: ViewStyle } {
  return {
    style: {
      backgroundColor: opts?.backgroundColor ?? SURFACE,
      color: INK_PRIMARY,
      borderWidth: 0,
      borderRadius: opts?.borderRadius ?? RADIUS_SM,
      paddingVertical: opts?.multiline ? SPACE_3 : SPACE_2,
      paddingHorizontal: opts?.multiline ? SPACE_4 : SPACE_3,
      fontSize: FONT_MD,
      lineHeight: LH_MD,
      ...(opts?.height !== undefined ? { height: opts.height, minHeight: opts.height } : {}),
      ...STATE_TRANSITION,
    },
    focusStyle: {
      boxShadow: [{ x: 0, y: 0, blur: 0, spread: FOCUS_RING_W, color: FOCUS_INK }],
    },
  };
}
