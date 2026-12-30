/**
 * FdTextField — web/fd-components 行内输入框的 NSH 版。
 *
 * NSH 的 Input 是系统编辑器（UITextView / NSTextView / Win32 RichEdit），输入法与选择是系统的。
 * web 的 FdTextField：行内输入框，淡填充（surface-container-high）、radius-small、
 * 高 fd-field-height、左右 fd-space-8、body-medium、占位符 on-surface-variant；
 * 多行时高度随内容，内距 fd-space-8。
 * 边框只有一圈（不叠第二层 outline 或 ring）：outlined 平时用 outline 灰描边，聚焦只换描边色为
 * on-surface、错误只换为 error；filled 平时无描边，聚焦/错误只画一圈 ring-inset。
 * 焦点提示只由这唯一一圈承担，不再叠 focus-visible:outline，避免两层边框嵌套。
 */
import type { InputStyle, JSX, KeyboardType } from "nsh";
import { token } from "nsh";
import { Input } from "nsh/base";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";
export type FdTextFieldVariant = "filled" | "outlined";

export interface FdTextFieldProps {
  /** 当前受控值。 */
  value: string;
  /** 值变化回调，载荷为单个对象。 */
  onChange?: (event: { value: string }) => void;
  /** 单行回车提交；携带当前值，由调用方决定「提交」做什么。 */
  onSubmit?: (event: { value: string }) => void;
  /** 输入框报上来的按键（Backspace / Enter / 字符）。 */
  onKeyPress?: (event: { key: string }) => void;
  /** 无值或空输入时显示的占位文字。 */
  placeholder?: string;
  /** 是否启用多行输入。 */
  multiline?: boolean;
  /** 是否禁用交互；禁用时拒绝输入且不显示按下效果。 */
  disabled?: boolean;
  /** 是否只读；只读仍可聚焦，禁用则拒绝交互。 */
  readOnly?: boolean;
  /** 挂载后是否自动获取焦点。 */
  autoFocus?: boolean;
  /** 获得焦点时全选内容（给「接受默认建议名」这类命名行用）。 */
  selectTextOnFocus?: boolean;
  /** 最大输入长度。 */
  maxLength?: number;
  /** 密码输入：字符隐藏成圆点。 */
  password?: boolean;
  /** 系统键盘类型。 */
  keyboardType?: KeyboardType;
  /** 出错态：画一圈错误色描边，不接管值也不阻止输入。 */
  invalid?: boolean;
  /** filled（默认）：无边框淡填充；outlined：描边 + 最底层容器底，给对话框里的字段用。 */
  variant?: FdTextFieldVariant;
  /** 紧凑高度：取 fd-control-height，用于工具栏/文件选择器的搜索与命名行。 */
  compact?: boolean;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
  /** 无障碍名称；纯图标或可见文字不足以说明用途时传入。 */
  accessibilityLabel?: string;
}

export function FdTextField(props: FdTextFieldProps): JSX.Element {
  const classes = (): string => {
    const sized = props.compact === true
      ? props.multiline === true
        ? "min-h-(--fd-control-height) p-(--fd-space-8)"
        : "h-(--fd-control-height) px-(--fd-space-8)"
      : props.multiline === true
        ? "min-h-(--fd-field-height) p-(--fd-space-8)"
        : "h-(--fd-field-height) px-(--fd-space-8)"
    const outlined = props.variant === "outlined"
    // outlined 本身有描边：只换这圈描边的颜色（白聚焦 / 红错误），绝不叠 ring 阴影形成两层框。
    // filled 本身无描边：只画一层 ring-inset 内环（白聚焦 / 红错误），无第二圈框且不占布局高度。
    const tone = outlined
      ? "border-(length:--fd-hairline) border-fd-color-outline bg-fd-color-surface-container-lowest"
      : "bg-fd-color-surface-container-high"
    const stateLine = outlined
      ? (props.invalid === true ? "border-fd-color-error" : "focus-visible:border-fd-color-on-surface")
      : (props.invalid === true
          ? "ring-inset ring-(length:--fd-focus-ring-width) ring-fd-color-error"
          : "focus-visible:ring-inset focus-visible:ring-(length:--fd-focus-ring-width) focus-visible:ring-fd-color-on-surface")
    return classNames(
      "rounded-(--fd-radius-sm) text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface placeholder:text-fd-color-on-surface-variant transition-colors motion-reduce:transition-none",
      tone,
      stateLine,
      sized,
      props.class,
    )
  }

  const inputStyle = (): InputStyle => ({
    ...FD_STATE_TRANSITION,
    fontWeight: token("fd-type-body-weight"),
    ...(props.disabled === true ? { opacity: token("fd-opacity-disabled") } : {}),
  })

  return (
    <Input
      value={props.value}
      onChange={(event) => props.onChange?.({ value: event.value })}
      onSubmit={(event) => props.onSubmit?.({ value: event.text })}
      onKeyPress={(event) => props.onKeyPress?.({ key: event.key })}
      placeholder={props.placeholder}
      multiline={props.multiline}
      disabled={props.disabled}
      readonly={props.readOnly}
      autoFocus={props.autoFocus}
      selectTextOnFocus={props.selectTextOnFocus}
      maxLength={props.maxLength}
      masked={props.password}
      keyboardType={props.keyboardType}
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel}
      hitSlop={props.compact === true ? { top: 9, bottom: 9, left: 0, right: 0 } : undefined}
      style={inputStyle()}
      class={classes()}
    />
  )
}
