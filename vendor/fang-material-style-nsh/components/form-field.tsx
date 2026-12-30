/**
 * FdFormField — 带标签、提示与错误位的表单域。
 *
 * layout="stacked"（默认）：标签在上、控件占满宽在下，适合弹窗/窄表单；
 * layout="inline"：复用 FdField 的定宽标签列 + 自适应内容列。
 * hint 与 error 共用同一个 caption 文字槽（error 非空时覆盖 hint），两者切换时文字位置与高度不变。
 * 内部控件仍需传自己的 accessibilityLabel（如 FdTextField 传同一个 label 文本）。
 */
import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { FdField } from "./field";
import { classNames } from "./class-names";

export type FdFormFieldLayout = "stacked" | "inline";

export interface FdFormFieldProps {
  /** 控件的可见名称与无障碍名称。 */
  label: string;
  /** 字段标签与控件的排布方式。 */
  layout?: FdFormFieldLayout;
  /** 辅助提示文案。 */
  hint?: string;
  /** 错误提示文案。 */
  error?: string;
  /** 标签元素的测试定位标识。 */
  labelTestID?: string;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdFormField(props: FdFormFieldProps): JSX.Element {
  const message = (): JSX.Element | null => {
    const text = props.error !== undefined && props.error !== "" ? props.error : props.hint;
    if (text === undefined) return null;
    const isError = props.error !== undefined && props.error !== "";
    return (
      <Text
        style={{ fontWeight: token("fd-type-caption-weight") }}
        class={classNames(
          "text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking)",
          isError ? "text-fd-color-on-surface" : "text-fd-color-on-surface-variant",
        )}
      >
        {text}
      </Text>
    );
  };

  if ((props.layout ?? "stacked") === "inline") {
    return (
      <FdField testID={props.testID} label={props.label} labelTestID={props.labelTestID} class={props.class}>
        <View class="w-full flex-col gap-(--fd-space-4)">
          {props.children}
          {message()}
        </View>
      </FdField>
    );
  }

  return (
    <View testID={props.testID} class={classNames("flex-col gap-(--fd-space-4) min-w-0", props.class)}>
      <View testID={props.labelTestID} class="flex-none min-w-0">
        <Text
          style={{ fontWeight: token("fd-type-body-weight") }}
          class="truncate text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface"
        >
          {props.label}
        </Text>
      </View>
      <View class="w-full flex-col min-w-0">{props.children}</View>
      {message()}
    </View>
  );
}
