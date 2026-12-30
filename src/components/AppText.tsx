/**
 * 统一文字组件：把四档字阶的四件套和主题色收在一处，页面里只写 AppText。
 * 每个分支都用字面量类名，保证 nsh 的静态扫描与运行时解析都能识别。
 */
import type { JSX } from "nsh";
import { Text, token } from "nsh";

export type AppTextSize = "caption" | "body" | "label" | "title";
export type AppTextTone = "surface" | "variant" | "error" | "positive" | "primary" | "on-primary";

const SIZE_CLASS: Record<AppTextSize, string> = {
  caption: "text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking)",
  body: "text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking)",
  label: "text-(length:--fd-type-label) leading-(--fd-type-label-line-height) tracking-(--fd-type-label-tracking)",
  title: "text-(length:--fd-type-title) leading-(--fd-type-title-line-height) tracking-(--fd-type-title-tracking)",
};

const TONE_CLASS: Record<AppTextTone, string> = {
  surface: "text-fd-color-on-surface",
  variant: "text-fd-color-on-surface-variant",
  error: "text-fd-color-on-surface",
  positive: "text-fd-color-on-surface",
  primary: "text-fd-color-on-surface",
  "on-primary": "text-fd-color-on-primary",
};

export interface AppTextProps {
  /** 尺寸档位。 */
  size?: AppTextSize;
  /** 语义色调。 */
  tone?: AppTextTone;
  /** 附加布局类名。 */
  class?: string;
  /** 内容。 */
  children?: JSX.Element | string;
}

export function AppText(props: AppTextProps): JSX.Element {
  const size = (): AppTextSize => props.size ?? "body";
  const tone = (): AppTextTone => props.tone ?? "surface";
  const weight = (): number => Number(token((`fd-type-${size()}-weight`) as any));
  return (
    <Text
      style={{ fontWeight: weight() }}
      class={`${SIZE_CLASS[size()]} ${TONE_CLASS[tone()]}${props.class === undefined ? "" : ` ${props.class}`}`}
    >
      {props.children}
    </Text>
  );
}
