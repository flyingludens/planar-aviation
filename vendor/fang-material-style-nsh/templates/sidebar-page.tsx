/**
 * FdSidebarPage — 左侧导航栏 + 右侧详情页框架模板（设置窗口 / 桌面多页面应用）。
 *
 * 骨架：FdShell → 横向主行（FdSidebar 固定 200 + 右列 flex-1）→ 右列内固定详情头
 * （FdAppbar：标题缺省取 activeId 对应项 label，右侧 headerActions + 可选关闭钮）→
 * 详情滚动区（Scroll，gutter 内距）→ 可选整页底部 FdStatusbar → overlays。
 * 与 FdMasterDetailPage 的区别：这里是「导航切整页」的无框详情；那是「列表选一条看详情」的双栏框。
 */
import type { JSX } from "nsh";
import { Image, Scroll, View } from "nsh";
import { FdAppbar } from "../components/appbar";
import { FdButton } from "../components/button";
import { FdShell } from "../components/shell";
import { FdSidebar, type FdSidebarItem } from "../components/sidebar";
import { FdStatusbar } from "../components/statusbar";
import { classNames } from "../components/class-names";
import xIcon from "../components/icons/x.svg";
import { subTestID } from "./sub-test-id";

export interface FdSidebarPageProps {
  /** 列表选项。 */
  items: FdSidebarItem[];
  /** 当前激活项的 id。 */
  activeId?: string;
  /** 选择项变化回调，载荷为单个对象。 */
  onSelect?: (event: { value: string }) => void;
  /** 侧栏顶部品牌或分组说明。 */
  brand?: string;
  /** 右侧详情头标题；不传时自动取当前选中项 label。 */
  title?: string;
  /** 顶栏右侧动作组。 */
  headerActions?: JSX.Element;
  /** 传入后在详情头右上角画关闭按钮（适合隐藏了系统红绿灯的设置窗）。 */
  onClose?: () => void;
  /** 关闭按钮的无障碍文案。 */
  closeLabel?: string;
  /** 左端让位距离，供窗口控制按钮占位。 */
  insetLeft?: number;
  /** 右端让位距离，供窗口控制按钮占位。 */
  insetRight?: number;
  /** 状态条左段内容。 */
  statusLeading?: JSX.Element | string;
  /** 状态条中段内容。 */
  statusCenter?: JSX.Element | string;
  /** 状态条右段内容。 */
  statusTrailing?: JSX.Element | string;
  /** 弹层挂载位。 */
  overlays?: JSX.Element;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdSidebarPage(props: FdSidebarPageProps): JSX.Element {
  const resolvedTitle = (): string | undefined => {
    if (props.title !== undefined) return props.title;
    for (const item of props.items) {
      if (item.id === props.activeId) return item.label;
    }
    return undefined;
  };
  const hasStatusbar = (): boolean =>
    props.statusLeading !== undefined || props.statusCenter !== undefined || props.statusTrailing !== undefined;
  return (
    <FdShell testID={props.testID} class={props.class}>
      <View class="flex-1 min-h-0 flex-row min-w-0">
        <FdSidebar
          testID={subTestID(props.testID, "Sidebar")}
          items={props.items}
          activeId={props.activeId}
          onSelect={props.onSelect}
          brand={props.brand}
        />
        <View testID={subTestID(props.testID, "Detail")} class="flex-1 min-w-0 min-h-0 flex-col bg-fd-color-background">
          <FdAppbar
            testID={subTestID(props.testID, "Appbar")}
            title={resolvedTitle()}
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
          <Scroll testID={subTestID(props.testID, "Body")} class="flex-1 min-h-0">
            <View class="flex-col gap-(--fd-space-12) px-(--fd-detail-gutter) py-(--fd-space-12) min-w-0">
              {props.children}
            </View>
          </Scroll>
        </View>
      </View>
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

