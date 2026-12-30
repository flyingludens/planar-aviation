/**
 * FdField — 记录行：固定宽标签列 + 占满剩余宽度的内容。
 * 标签列只是视觉标签，不给内容控件建立可访问名称；包住的 Input/Select 请传同一个 accessibilityLabel。
 */
import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { classNames } from "./class-names";
export type FdFieldAlign = "start" | "center";

export interface FdFieldProps {
  /** 控件的可见名称与无障碍名称。 */
  label?: string;
  /** 内容下方的提示文字（caption 档）；error 非空时被 error 覆盖。 */
  hint?: string;
  /** 内容下方的错误文字（error 色）；与 hint 共用同一槽位，切换时位置不跳。 */
  error?: string;
  /** start（默认）标签贴顶；center 让标签与单行内容居中对齐。 */
  align?: FdFieldAlign;
  /** 标签列的 testID（无头测试比对标签与内容的对齐用）。 */
  labelTestID?: string;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/**
 * 记录行：固定宽标签列 + 占满剩余宽度的内容。
 * 与 FdRow 的区别是内容吃什么——段落/多行输入/清单要占满剩余宽度，所以走这一件。
 */
export function FdField(props: FdFieldProps): JSX.Element {
  return (
    <View
      testID={props.testID}
      class={classNames(
        "flex-row gap-(--fd-space-12) min-w-0",
        props.align === "center" ? "items-center" : "items-start",
        props.class,
      )}
    >
      <View testID={props.labelTestID} class="flex-none w-(--fd-field-label-width) min-w-0">
        <Text style={{ fontWeight: token("fd-type-body-weight") }} class="truncate text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface">
          {props.label ?? ""}
        </Text>
      </View>
      <View class="flex-1 min-w-0 flex-col gap-(--fd-space-4)">
        {props.children}
        {props.error !== undefined && props.error !== ""
          ? <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface">{props.error}</Text>
          : props.hint !== undefined
            ? <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant">{props.hint}</Text>
            : null}
      </View>
    </View>
  )
}
