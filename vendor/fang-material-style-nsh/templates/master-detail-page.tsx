/**
 * FdMasterDetailPage — 主从双栏页面框架模板（列表选一条，右/左看详情）。
 *
 * side="left"（默认）：左定宽窄栏（FdSplit 左列 220，可带固定 listHeader 如搜索框）+ 右带框详情；
 * side="right"：左弹性主内容（detail 槽）+ 右侧定宽检查栏（list 槽，宽 fd-split-list-width），
 * 覆盖阅读器右侧关键词/属性栏与监控概览栏结构。外页不滚，窄栏与详情各自滚动。
 */
import type { JSX } from "nsh";
import { View } from "nsh";
import { FdAppbar } from "../components/appbar";
import { FdShell } from "../components/shell";
import { FdSplit } from "../components/split";
import { FdStatusbar } from "../components/statusbar";
import { FdToolbar } from "../components/toolbar";
import { classNames } from "../components/class-names";
import { subTestID } from "./sub-test-id";

export type FdMasterDetailSide = "left" | "right";

export interface FdMasterDetailPageProps {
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
  /** 工具条内容（如筛选 Chip 行、分段控件）；模板统一包进 FdToolbar。 */
  toolbar?: JSX.Element;
  /** 工具条右侧动作组。 */
  toolbarActions?: JSX.Element;
  /** 窄栏顶部固定头（搜索框、计数行）；不随窄栏列表滚动。 */
  listHeader?: JSX.Element;
  /** 窄栏内容（list）：side=left 时在左，side=right 时在右检查栏。 */
  list: JSX.Element;
  /** 主详情内容（detail）。 */
  detail: JSX.Element;
  /** 抽屉贴靠的边。 */
  side?: FdMasterDetailSide;
  /** 窄栏（列表/检查栏）容器 testID。 */
  listTestID?: string;
  /** 主详情容器 testID。 */
  detailTestID?: string;
  /** 状态条左段内容。 */
  statusLeading?: JSX.Element | string;
  /** 状态条中段内容。 */
  statusCenter?: JSX.Element | string;
  /** 状态条右段内容。 */
  statusTrailing?: JSX.Element | string;
  /** 弹层挂载位。 */
  overlays?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdMasterDetailPage(props: FdMasterDetailPageProps): JSX.Element {
  const side = (): FdMasterDetailSide => props.side ?? "left";
  const hasStatusbar = (): boolean =>
    props.statusLeading !== undefined || props.statusCenter !== undefined || props.statusTrailing !== undefined;
  const hasToolbar = (): boolean => props.toolbar !== undefined || props.toolbarActions !== undefined;
  const narrowBody = (): JSX.Element => (
    <View class="flex-1 min-h-0 flex-col min-w-0">{props.list}</View>
  );
  const narrowWithHeader = (): JSX.Element => (
    <View class="flex-1 min-h-0 flex-col min-w-0">
      {props.listHeader !== undefined ? <View class="flex-none min-w-0">{props.listHeader}</View> : null}
      {narrowBody()}
    </View>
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
      {side() === "left"
        ? (
            <View class="flex-1 min-h-0 flex-col px-(--fd-detail-gutter) py-(--fd-space-12) min-w-0">
              <FdSplit
                testID={subTestID(props.testID, "Split")}
                listTestID={props.listTestID}
                detailTestID={props.detailTestID}
                list={props.listHeader !== undefined ? narrowWithHeader() : narrowBody()}
                detail={props.detail}
              />
            </View>
          )
        : (
            <View class="flex-1 min-h-0 flex-row gap-(--fd-space-12) px-(--fd-detail-gutter) py-(--fd-space-12) min-w-0">
              <View testID={props.detailTestID} class="flex-1 min-w-0 min-h-0 flex-col overflow-hidden">
                {props.detail}
              </View>
              <View
                testID={props.listTestID}
                class={classNames(
                  "w-(--fd-split-list-width) flex-none min-h-0 flex-col overflow-hidden rounded-(--fd-radius-sm) border-(length:--fd-hairline) border-fd-border-ink bg-fd-color-surface-container",
                )}
              >
                {narrowWithHeader()}
              </View>
            </View>
          )}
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
