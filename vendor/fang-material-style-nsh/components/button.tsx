/**
 * FdButton — Native Shell 版的 Material 按钮。
 *
 * web/ 的 md-*-button 是 Lit 自定义元素，在 NSH 里没有 DOM，不能直接用。
 * 这里用 nsh/base 的 Button（press 语义、键盘与可访问性由它负责）加本库的
 * 令牌样式重画四种 MD 版式：filled / tonal / outlined / text。
 *
 * 几何全读 layout 令牌：高 fd-button-height（compact 取 fd-control-height）、胶囊圆角 radius-full、
 * 文字 label-large 字阶（14/20）、左右内距按版式取
 * fd-button-padding-horizontal-*（带图标时用 fd-button-with-icon-*）。
 *
 * 按钮文字颜色与选中态不使用主题色（primary 红）作为文字色：
 * - text / outlined 的文字由主题色改为白墨 fd-color-on-surface（纯白），叠中性状态层 fd-state-hover / fd-state-pressed；
 * - 原本文字就不是主题色的版式（filled 用 on-primary 白字、tonal 用 on-secondary-container 浅字）保持原样不动。
 */
import type { JSX, ViewStyle } from "nsh";
import { Text, token } from "nsh";
import { Button } from "nsh/base";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";

export type FdButtonVariant = "filled" | "tonal" | "outlined" | "text";

const CONTAINER: Record<FdButtonVariant, string> = {
  filled: "bg-fd-color-primary text-fd-color-on-primary",
  tonal: "bg-fd-color-secondary-container text-fd-color-on-secondary-container",
  outlined: "border-(length:--fd-focus-ring-width) border-fd-color-outline bg-transparent text-fd-color-on-surface selected:border-transparent selected:bg-fd-color-secondary-container selected:text-fd-color-on-secondary-container",
  text: "bg-transparent text-fd-color-on-surface",
};

/** "#rrggbb" 前景按 alpha 叠到 "#rrggbb" 底色上的实色结果（MD 状态层是纯 alpha 叠底，无混合模式）。 */
function blendOver(baseHex: string, layerHex: string, alpha: number): string {
  const parse = (h: string): [number, number, number] => [
    Number.parseInt(h.slice(1, 3), 16),
    Number.parseInt(h.slice(3, 5), 16),
    Number.parseInt(h.slice(5, 7), 16),
  ]
  const b = parse(baseHex)
  const l = parse(layerHex)
  const ch = (i: number): string => Math.round(b[i] * (1 - alpha) + l[i] * alpha).toString(16).padStart(2, "0")
  return `#${ch(0)}${ch(1)}${ch(2)}`
}

export interface FdButtonProps {
  /** 视觉变体。 */
  variant?: FdButtonVariant;
  /** 是否禁用交互；禁用时拒绝输入且不显示按下效果。 */
  disabled?: boolean;
  /** 是否处于选中状态。 */
  selected?: boolean;
  /** 紧凑高度（工具栏/文件选择器底栏）：高 fd-control-height。 */
  compact?: boolean;
  /** 无 children 时是图标按钮（只读无障碍标签，不做 min-width）。 */
  icon?: JSX.Element;
  /** 组件内容。 */
  children?: JSX.Element | string;
  /** 点按或激活回调。 */
  onPress?: () => void;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
  /** 无障碍名称；纯图标或可见文字不足以说明用途时传入。 */
  accessibilityLabel?: string;
}

export function FdButton(props: FdButtonProps): JSX.Element {
  /*
   * 组件函数只跑一次：凡是从 props 派生的类名都必须放在 JSX 表达式调用的函数里，
   * 由表达式读取 props 时建立依赖；先算成常量会让运行期换 variant / compact 不生效。
   */
  const hasIconOnly = (): boolean => props.icon !== undefined && typeof props.children !== "string" && props.children === undefined
  const classes = (): string => {
    const variant = props.variant ?? "text"
    const iconOnly = hasIconOnly()
    const padding = iconOnly
      ? "w-(--fd-icon-button-width)"
      : variant === "text"
        ? "px-(--fd-button-padding-horizontal-text)"
        : props.icon !== undefined
          ? "gap-(--fd-space-8) pl-(--fd-button-with-icon-padding-horizontal) pr-(--fd-button-with-icon-trailing-horizontal)"
          : "px-(--fd-button-padding-horizontal-filled)"
    return classNames(
      props.compact === true ? "h-(--fd-control-height)" : "h-(--fd-button-height)",
      "flex-row items-center justify-center gap-(--fd-space-8) rounded-(--fd-radius-full) focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
      iconOnly ? "" : "min-w-12",
      padding,
      CONTAINER[variant],
      props.disabled === true
        ? ""
        : variant === "text" || variant === "outlined"
          ? "hover:bg-fd-state-hover active:bg-fd-state-pressed"
          : "",
      props.class,
    )
  }

  const solidOverlay = (): { hoverStyle?: ViewStyle; activeStyle?: ViewStyle } => {
    const variant = props.variant ?? "text"
    if (props.disabled === true || variant === "text" || variant === "outlined") return {}
    const containerKey: "fd-color-primary" | "fd-color-secondary-container" = variant === "filled" ? "fd-color-primary" : "fd-color-secondary-container"
    const layerKey: "fd-color-on-primary" | "fd-color-on-secondary-container" = variant === "filled" ? "fd-color-on-primary" : "fd-color-on-secondary-container"
    const containerColor = String(token(containerKey))
    const layerColor = String(token(layerKey))
    return {
      hoverStyle: { backgroundColor: blendOver(containerColor, layerColor, token("fd-opacity-hover")) },
      activeStyle: { backgroundColor: blendOver(containerColor, layerColor, token("fd-opacity-pressed")) },
    }
  }

  return (
    <Button
      class={classes()}
      style={{ ...FD_STATE_TRANSITION, ...(props.disabled === true ? { opacity: token("fd-opacity-disabled") } : {}) }}
      hoverStyle={solidOverlay().hoverStyle}
      activeStyle={solidOverlay().activeStyle}
      disabled={props.disabled}
      selected={props.selected}
      hitSlop={hasIconOnly() ? { top: props.compact === true ? 9 : 4, bottom: props.compact === true ? 9 : 4, left: props.compact === true ? 9 : 4, right: props.compact === true ? 9 : 4 } : { top: props.compact === true ? 9 : 4, bottom: props.compact === true ? 9 : 4, left: 4, right: 4 }}
      onPress={props.onPress}
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel}
    >
      {props.icon}
      {typeof props.children === "string"
        ? <Text class="text-(length:--fd-type-label) leading-(--fd-type-label-line-height) tracking-(--fd-type-label-tracking)" style={{ fontWeight: token("fd-type-label-weight") }}>{props.children}</Text>
        : props.children}
    </Button>
  )
}
