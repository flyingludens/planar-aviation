/**
 * FdFormWindowPage — 独立表单窗口 / 表单页框架模板。
 *
 * 解决使用方独立表单窗「动作按钮跟着表单一起滚走、动作左右漂移」的问题：
 * 标题栏（FdAppbar 自带窗口拖动）固定 → 表单区唯一 Scroll 滚动 →
 * 底部动作条 flex-none 固定贴底（左 leftActions 辅助动作，右 actions 主/次提交，统一右对齐）。
 */
import type { JSX } from "nsh";
import { Image, Scroll, View } from "nsh";
import { FdAppbar } from "../components/appbar";
import { FdButton } from "../components/button";
import { FdShell } from "../components/shell";
import xIcon from "../components/icons/x.svg";
import { subTestID } from "./sub-test-id";

export interface FdFormWindowPageProps {
  /** 标题文案。 */
  title?: string;
  /** 默认 true；宿主自带原生标题栏时传 false 去掉页内标题栏。 */
  showHeader?: boolean;
  /** 行首控件或内容。 */
  leading?: JSX.Element;
  /** 顶栏右侧动作组。 */
  headerActions?: JSX.Element;
  /** 传入后显示右上角页内关闭钮（隐藏系统红绿灯的窗口用）。 */
  onClose?: () => void;
  /** 关闭按钮的无障碍文案。 */
  closeLabel?: string;
  /** 左端让位距离，供窗口控制按钮占位。 */
  insetLeft?: number;
  /** 右端让位距离，供窗口控制按钮占位。 */
  insetRight?: number;
  /** 底部左侧辅助动作（测试连接、拉取列表等）。 */
  leftActions?: JSX.Element;
  /** 底部右侧提交动作（取消在左、主确认 filled 在最右）。 */
  actions?: JSX.Element;
  /** 弹层挂载位。 */
  overlays?: JSX.Element;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdFormWindowPage(props: FdFormWindowPageProps): JSX.Element {
  const hasFooter = (): boolean => props.leftActions !== undefined || props.actions !== undefined;
  return (
    <FdShell testID={props.testID} class={props.class}>
      {props.showHeader !== false
        ? (
            <FdAppbar
              testID={subTestID(props.testID, "Appbar")}
              title={props.title}
              leading={props.leading}
              insetLeft={props.insetLeft}
              insetRight={props.insetRight}
            >
              {props.headerActions}
              {props.onClose !== undefined
                ? (
                    <FdButton
                      testID={subTestID(props.testID, "Close")}
                      variant="text"
                      icon={<Image src={xIcon} accessibilityElementsHidden class="size-(--fd-icon-md) tint-fd-color-on-surface-variant" />}
                      accessibilityLabel={props.closeLabel ?? "关闭"}
                      onPress={props.onClose}
                    />
                  )
                : null}
            </FdAppbar>
          )
        : null}
      <Scroll testID={subTestID(props.testID, "Body")} class="flex-1 min-h-0">
        <View class="flex-col gap-(--fd-space-12) px-(--fd-window-padding) py-(--fd-detail-gutter) min-w-0">
          {props.children}
        </View>
      </Scroll>
      {hasFooter()
        ? (
            <View
              testID={subTestID(props.testID, "Footer")}
              class="flex-none flex-row items-center gap-(--fd-space-8) px-(--fd-window-padding) pb-(--fd-window-padding) pt-(--fd-space-8) min-w-0"
            >
              {props.leftActions}
              {props.actions !== undefined
                ? <View class="ml-auto flex-none flex-row items-center gap-(--fd-space-8)">{props.actions}</View>
                : null}
            </View>
          )
        : null}
      {props.overlays}
    </FdShell>
  );
}
