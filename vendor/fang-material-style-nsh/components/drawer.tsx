/**
 * FdDrawer — 侧边抽屉（web 的 <fd-drawer> 的 NSH 版）。
 * 用 nsh/base 的 Sheet（原生侧滑 + 背板），本库只给它外观与方向。
 *
 * web 的面板：宽 fd-settings-content-width、surface-container（card）底、
 * 标题 title-medium (16/24 500)、头部内距 fd-space-16 / fd-space-8、右侧圆形关闭钮、
 * 贴哪条边圆角落在对侧两个角；`side` 决定 right / left / top / bottom，top 与 bottom
 * 通栏、按内容高（上限 88%），left 与 right 满高。
 */
import type { JSX } from "nsh";
import { Image, Text, View, token } from "nsh";
import { Sheet } from "nsh/base";
import { FdButton } from "./button";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";
import xIcon from "./icons/x.svg";
export type FdDrawerSide = "right" | "left" | "top" | "bottom";

export interface FdDrawerProps {
  /** 是否打开弹层。 */
  open?: boolean;
  /** 标题文案。 */
  title?: string;
  /** 贴哪条边：right（默认）/ left / top / bottom。 */
  side?: FdDrawerSide;
  /** 关闭按钮的无障碍文案；默认“关闭”。 */
  closeLabel?: string;
  /** 关闭动作回调。 */
  onClose?: () => void;
  /** 受控开关变化回调；Escape 或遮罩关闭时回报 { open: false }。 */
  onOpenChange?: (event: { open: boolean }) => void;
  /** 底部固定动作行（右对齐、不随正文滚动），与 FdDialog.actions 对齐。 */
  actions?: JSX.Element;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdDrawer(props: FdDrawerProps): JSX.Element {
  const side = (): FdDrawerSide => props.side ?? "right"
  const horizontal = (): boolean => {
    const s = side()
    return s === "left" || s === "right"
  }
  const popupClass = (): string => classNames(
    horizontal()
      ? "w-(--fd-settings-content-width)"
      : "w-full max-h-full",
    "flex-col bg-transparent",
    props.class,
  )
  const cardClass = (): string => {
    const s = side()
    const shape = s === "right"
      ? "rounded-tl-(--fd-radius-md) rounded-bl-(--fd-radius-md) border-l-(length:--fd-hairline) border-t-(length:--fd-hairline) border-l-fd-border-ink border-t-fd-border-ink"
      : s === "left"
        ? "rounded-tr-(--fd-radius-md) rounded-br-(--fd-radius-md) border-r-(length:--fd-hairline) border-t-(length:--fd-hairline) border-r-fd-border-ink border-t-fd-border-ink"
        : s === "top"
          ? "rounded-bl-(--fd-radius-md) rounded-br-(--fd-radius-md) border-b-(length:--fd-hairline) border-b-fd-border-ink"
          : "rounded-tl-(--fd-radius-md) rounded-tr-(--fd-radius-md) border-t-(length:--fd-hairline) border-t-fd-border-ink"
    return classNames(
      "flex-col mt-(--fd-titlebar-height) bg-fd-color-surface-container overflow-hidden",
      horizontal() ? "flex-1 min-h-0" : "",
      shape,
    )
  }

  return (
    <Sheet
      open={props.open}
      side={side()}
      testID={props.testID}
      accessibilityLabel={props.title}
      popupClass={popupClass()}
      onOpenChange={(event) => { props.onOpenChange?.({ open: event.open }); if (!event.open) props.onClose?.() }}
    >
      <View class={classNames("flex-col", horizontal() ? "flex-1 min-h-0" : "")}>
        <View class={cardClass()}>
          {props.title !== undefined
            ? (
                <View class="flex-none flex-row items-center gap-(--fd-space-8) px-(--fd-space-12) pt-(--fd-space-12) pb-(--fd-space-8) min-w-0">
                  <Text style={{ fontWeight: token("fd-type-label-weight") }} class="flex-1 min-w-0 truncate text-(length:--fd-type-label) leading-(--fd-type-label-line-height) tracking-(--fd-type-label-tracking) text-fd-color-on-surface">
                    {props.title}
                  </Text>
                  <FdButton
                    variant="text"
                    icon={<Image src={xIcon} accessibilityElementsHidden class="size-(--fd-icon-md) tint-fd-color-on-surface-variant" />}
                    accessibilityLabel={props.closeLabel ?? "关闭"}
                    onPress={props.onClose}
                  />
                </View>
              )
            : null}
          <View class="flex-1 min-h-0 flex-col gap-(--fd-space-12) px-(--fd-space-12) pb-(--fd-space-12)">
            {props.children}
          </View>
          {props.actions !== undefined
            ? (
                <View class="flex-none flex-row items-center justify-end gap-(--fd-space-8) px-(--fd-space-12) pb-(--fd-space-12) min-w-0">
                  {props.actions}
                </View>
              )
            : null}
        </View>
      </View>
    </Sheet>
  )
}
