/**
 * 规范输入框：所有页面输入统一走这层薄封装，内部唯一实现组件库 FdTextField。
 * - 外观只由组件库令牌决定：filled（默认，淡填充）/ outlined（描边），单层边框、单层聚焦环；
 * - 调用方只传值、事件、无障碍名与布局宽度，不再在调用点传高度、内距、底色、圆角等覆盖样式；
 * - 单行默认紧凑高度（fd-control-height），多行默认字段高度（fd-field-height）随内容增高。
 */
import type { JSX, StyleProp, ViewStyle } from "nsh";
import { View } from "nsh";
import { FdTextField } from "fang-material-style-nsh";
import type { FdTextFieldVariant } from "fang-material-style-nsh";

export interface AppInputProps {
  /** 当前值。 */
  value: string;
  /** 值变化回调。 */
  onChange?: (event: { value: string }) => void;
  /** 单行回车提交。 */
  onSubmit?: (event: { value: string }) => void;
  /** 按键回调。 */
  onKeyPress?: (event: { key: string }) => void;
  /** 测试定位标识。 */
  testID?: string;
  /** 无障碍名称。 */
  accessibilityLabel?: string;
  /** 占位文案。 */
  placeholder?: string;
  /** 是否多行。 */
  multiline?: boolean;
  /** 是否禁用。 */
  disabled?: boolean;
  /** 是否只读。 */
  readOnly?: boolean;
  /** 是否自动聚焦。 */
  autoFocus?: boolean;
  /** 聚焦时全选。 */
  selectTextOnFocus?: boolean;
  /** 密码输入。 */
  password?: boolean;
  /** 错误态：只换那一层边框/内环为错误色。 */
  invalid?: boolean;
  /** 形态：filled（默认淡填充）/ outlined（单圈描边）。 */
  variant?: FdTextFieldVariant;
  /** 紧凑高度；单行默认 true，多行默认 false。 */
  compact?: boolean;
  /** 附加布局类名（仅布局）。 */
  class?: string;
  /** 外层布局样式（宽高约束由布局容器给）。 */
  style?: StyleProp<ViewStyle>;
}

export function AppInput(props: AppInputProps): JSX.Element {
  const field = (
    <FdTextField
      testID={props.testID}
      value={props.value}
      onChange={({ value }) => props.onChange?.({ value })}
      onSubmit={({ value }) => props.onSubmit?.({ value })}
      onKeyPress={({ key }) => props.onKeyPress?.({ key })}
      accessibilityLabel={props.accessibilityLabel}
      placeholder={props.placeholder}
      multiline={props.multiline}
      disabled={props.disabled}
      readOnly={props.readOnly}
      autoFocus={props.autoFocus}
      selectTextOnFocus={props.selectTextOnFocus}
      password={props.password}
      invalid={props.invalid}
      variant={props.variant ?? "filled"}
      compact={props.compact ?? (props.multiline !== true)}
      class={props.class}
    />
  );
  return props.style === undefined ? field : <View style={props.style}>{field}</View>;
}
