/**
 * FdPanelPage — 标准面板 / 工作台页面框架模板。
 *
 * 直接引用生成的骨架：FdShell → FdAppbar（标题/leading/右侧 actions）→ 可选 FdToolbar →
 * 主区（默认带 gutter 内距的 Scroll；scroll=false 或 edgeToEdge=true 给舞台/画布）→
 * 可选固定 dock → 可选 FdStatusbar（任一 status* 非空时挂载）→ 可选 overlays（弹层与 FdMessage）。
 * 只有主区滚动，顶栏、工具条、dock、状态条全部固定。
 */
import type { JSX } from "nsh";
import { Scroll, View } from "nsh";
import { FdAppbar } from "../components/appbar";
import { FdShell } from "../components/shell";
import { FdStatusbar } from "../components/statusbar";
import { FdToolbar } from "../components/toolbar";
import { classNames } from "../components/class-names";
import { subTestID } from "./sub-test-id";

export interface FdPanelPageProps {
  /** 标题文案。 */
  title?: string;
  /** 行首控件或内容。 */
  leading?: JSX.Element;
  /** 顶栏右侧动作组。 */
  actions?: JSX.Element;
  /** 左端让位距离，供窗口控制按钮占位。 */
  insetLeft?: number;
  /** 右端让位距离，供窗口控制按钮占位。 */
  insetRight?: number;
  /** 工具条内容（放进模板自带的 FdToolbar）。 */
  toolbar?: JSX.Element;
  /** 工具条右侧动作组。 */
  toolbarActions?: JSX.Element;
  /** 主区是否包 Scroll；默认 true。iframe/画布/自滚列表传 false。 */
  scroll?: boolean;
  /** 去掉主区内距（舞台贴边用），可与 scroll=false 同用。 */
  edgeToEdge?: boolean;
  /** 正文与状态条之间的固定槽（如底部 AI 工作卡 dock）。 */
  dock?: JSX.Element;
  /** 状态条左段内容。 */
  statusLeading?: JSX.Element | string;
  /** 状态条中段内容。 */
  statusCenter?: JSX.Element | string;
  /** 状态条右段内容。 */
  statusTrailing?: JSX.Element | string;
  /** 弹层与浮层消息挂载位（在根壳末尾、不占文档流）。 */
  overlays?: JSX.Element;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdPanelPage(props: FdPanelPageProps): JSX.Element {
  const hasStatusbar = (): boolean =>
    props.statusLeading !== undefined || props.statusCenter !== undefined || props.statusTrailing !== undefined;
  const hasToolbar = (): boolean => props.toolbar !== undefined || props.toolbarActions !== undefined;
  const innerClass = (): string => classNames(
    "flex-col gap-(--fd-space-12) min-w-0",
    props.edgeToEdge === true ? "" : "p-(--fd-detail-gutter)",
  );
  return (
    <FdShell testID={props.testID} class={props.class}>
      <FdAppbar
        testID={subTestID(props.testID, "Appbar")}
        title={props.title}
        leading={props.leading}
        insetLeft={props.insetLeft}
        insetRight={props.insetRight}
      >
        {props.actions}
      </FdAppbar>
      {hasToolbar()
        ? (
            <FdToolbar testID={subTestID(props.testID, "Toolbar")} actions={props.toolbarActions}>
              {props.toolbar}
            </FdToolbar>
          )
        : null}
      {props.scroll === false
        ? (
            <View testID={subTestID(props.testID, "Body")} class={classNames("flex-1 min-h-0 overflow-hidden", innerClass())}>
              {props.children}
            </View>
          )
        : (
            <Scroll testID={subTestID(props.testID, "Body")} class="flex-1 min-h-0">
              <View class={innerClass()}>{props.children}</View>
            </Scroll>
          )}
      {props.dock !== undefined ? <View class="flex-none min-w-0">{props.dock}</View> : null}
      {hasStatusbar()
        ? (
            <FdStatusbar
              testID={subTestID(props.testID, "Statusbar")}
              leading={props.statusLeading}
              center={props.statusCenter}
              trailing={props.statusTrailing}
            />
          )
        : null}
      {props.overlays}
    </FdShell>
  );
}
