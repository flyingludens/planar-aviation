/**
 * FdDialog — 模态对话框（web 的 <fd-dialog> 的 NSH 版）。
 * 用 nsh/base 的 Dialog（原生模态层、Escape、焦点交给它），本库只给外观与标题行。
 *
 * web 的容器：surface-container-high（popover）底、corner-extra-large 圆角、
 * headline-small 标题、右侧 ✕ 关闭按钮（fd-button-height 圆）。
 * 不传 size 时随内容定宽；actions 是底部右对齐的动作行；fill 让正文吃满对话框高度。
 */
import type { JSX } from "nsh";
import { Image, Text, View, token } from "nsh";
import { Dialog } from "nsh/base";
import { FdButton } from "./button";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";
import xIcon from "./icons/x.svg";
export type FdDialogSize = "medium" | "wide" | "max";

export interface FdDialogProps {
  /** 是否打开弹层。 */
  open?: boolean;
  /** 宽度档（web fd-dialog 的 size）：medium 620 / wide 820 / max 980（--fd-width-*）；不传随内容。 */
  size?: FdDialogSize;
  /** 标题文案。 */
  title?: string;
  /** 关闭按钮的无障碍文案；默认“关闭”。 */
  closeLabel?: string;
  /** 底部动作行（右对齐）；调用方通常放两个 FdButton。 */
  actions?: JSX.Element;
  /** 正文吃满对话框剩余高度（给固定高度的清单/分栏面板用），配合 size 或 class 给出的高度。 */
  fill?: boolean;
  /** 关闭动作回调。 */
  onClose?: () => void;
  /** 受控开关变化回调；Escape 或遮罩关闭时回报 { open: false }。 */
  onOpenChange?: (event: { open: boolean }) => void;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

function dialogWidthClass(size: FdDialogSize | undefined): string {
  if (size === "max") return "w-(--fd-width-980)"
  if (size === "wide") return "w-(--fd-width-820)"
  if (size === "medium") return "w-(--fd-width-620)"
  return ""
}

export function FdDialog(props: FdDialogProps): JSX.Element {
  const popupClass = (): string => classNames(
    dialogWidthClass(props.size),
    props.fill === true ? "h-full min-h-0" : "",
    "flex-col gap-(--fd-space-12) rounded-(--fd-radius-md) bg-fd-color-surface-container-high p-(--fd-space-24)",
    props.class,
  )

  return (
    <Dialog
      open={props.open}
      animation="fade"
      testID={props.testID}
      accessibilityLabel={props.title}
      class={popupClass()}
      style={{ alignSelf: "center", marginTop: "auto", marginBottom: "auto" }}
      onOpenChange={(event) => { props.onOpenChange?.({ open: event.open }); if (!event.open) props.onClose?.() }}
    >
      {props.title !== undefined
        ? (
            <View class="flex-none flex-row items-center gap-(--fd-space-8) min-w-0">
              <Text style={{ fontWeight: token("fd-type-title-weight") }} class="flex-1 min-w-0 truncate text-(length:--fd-type-title) leading-(--fd-type-title-line-height) tracking-(--fd-type-title-tracking) text-fd-color-on-surface">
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
      <View class={classNames("flex-col gap-(--fd-space-12) min-w-0", props.fill === true ? "flex-1 min-h-0" : "")}>
        {props.children}
      </View>
      {props.actions !== undefined
        ? <View class="flex-none flex-row items-center justify-end gap-(--fd-space-8)">{props.actions}</View>
        : null}
    </Dialog>
  )
}
