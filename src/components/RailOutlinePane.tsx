/**
 * 主窗口左侧目录侧边栏（原版 core.js leftPane + rail-tools.js RailTools + outline.js TreeNav）。
 * 经典 Electron 侧边栏结构：全高常驻侧栏，顶部一行给系统红绿灯 + 右侧折叠按钮，主内容区随折叠让位；
 * 展开时由本组件渲染侧栏，收起时 WritePage 在主标题栏左侧放回展开按钮。
 * 侧栏内部：上半滚动区（新建章节 + 目录树）+ 下半工具列表（开始页面/书架/打开目录/上下文/保存/导出/设置/检查更新/关于）。
 */
import type { JSX } from "nsh";
import { Image, Scroll, Text, View, signal, token } from "nsh";
import { Button } from "nsh/base";
import { notify } from "../store/base";
import { openPanel, openShelf, openStart, openSettingsPage, railOpen, railSidebarWidth, selectBookRoot, toggleRail } from "../store/ui";
import { exportFromRail, saveNow, manualSave, saveBookAsCopy } from "../store/save";
import { addChildNode, addNode, book, openDirectory, pickDirectory, removeNode, renameNode, saving } from "../store/book";
import { runInlineUpdateCheck, pressInlineUpdateAction, inlineUpdateStatus, inlineUpdateInfo, inlineUpdatePercent } from "../store/update";
import { ConfirmDialog } from "./ConfirmDialog";
import { RailNodeRow, nodeDisplayTitle, type TreeRow } from "./RailNodeRow";
import { RailBookRow } from "./RailBookRow";
import { RailBookAuthor } from "./RailBookAuthor";
import { IconButton } from "./ui-buttons";
import {
  GLYPH_CONTEXT,
  GLYPH_EXPORT,
  GLYPH_FOLDER,
  GLYPH_INFO,
  GLYPH_PANEL_LEFT,
  GLYPH_SAVE,
  GLYPH_SAVE_AS,
  GLYPH_SETTINGS,
  GLYPH_SHELF,
  GLYPH_START,
  GLYPH_UPDATE,
  glyphUri,
} from "./chrome-glyphs";
import {
  RAIL_BODY_PAD_X,
  RAIL_BODY_PB,
  RAIL_BOOK_AUTHOR_H,
  RAIL_BOOK_ROW_H,
  RAIL_MENU_PAD,
  RAIL_ROWS_GAP,
  RAIL_SCROLL_PAD,
  RAIL_TOOL_DISABLED_ICON_OPACITY,
  RAIL_TOOL_FONT,
  RAIL_TOOL_GAP,
  RAIL_TOOL_H,
  RAIL_TOOL_ICON,
  RAIL_TOOL_LH,
  RAIL_TOOL_PAD,
  RAIL_TOOL_RADIUS,
  RAIL_TOOL_WEIGHT,
  RAIL_TOOLS_GAP,
} from "./rail-layout";
import { BORDER_DIVIDER } from "./ui-tokens";
import { ACCENT_TINT, ACCENT_TINT_STRONG, UI_FONT } from "./ui-tokens";
import { inlineUpdateRowModel } from "../../domain/update-inline.js";
import { findNode, treeStructureKey } from "../../domain/tree.js";
import { railBlueprintHatchDataUri } from "./rail-blueprint";
import {
  BRAND_TITLE_FONT,
  BRAND_TITLE_LH,
  MONOSPACE_FONT,
  RAIL_BLUEPRINT_RULE_LIGHT,
  RAIL_BLUEPRINT_SPEC_FONT,
  RAIL_BLUEPRINT_SPEC_INK_LIGHT,
  isLightPalette,
} from "./ui-tokens";
import {
  ACCENT,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  LH_MD,
  LH_SM,
  ON_ACCENT,
  SPACE_3,
  TOPBAR_PAD_RIGHT,
} from "./ui-tokens";

interface RemoveCounts {
  containers: number;
  leaves: number;
  chars: number;
}

/** 与原版 src/client/panel/tree-state.js countUnder 完全同口径（walk 含被删节点自身：有子级的节点计入 containers）。 */
function countUnder(node: any): RemoveCounts {
  let leaves = 0;
  let containers = 0;
  let chars = 0;
  const walk = (item: any): void => {
    const children = Array.isArray(item?.children) ? item.children : [];
    if (children.length === 0) {
      leaves += 1;
      chars += String(item?.text ?? "").length;
      return;
    }
    containers += 1;
    for (const child of children) walk(child);
  };
  if (node !== null && node !== undefined) walk(node);
  return { leaves, containers, chars };
}

/**
 * 底部工具行（原版 rail.css.js .st-rail-tool）：40 高、padding 8、圆角 12、gap 8；
 * 图标槽 18×18 落在 (x+8, y+11)，文字落在 (x+34, y+8) 字号 16/24 fw400。
 * 背景悬停/按下走原生 hoverStyle/activeStyle（viewStyle 可读回且禁用态被 disabledStyle 压住）；
 * 禁用只把文字降到 INK_TERTIARY、图标 opacity 降 0.6，不整行降透明度。
 */
function RailToolRow(props: {
  testID: string;
  label: string;
  glyph: string;
  disabled: () => boolean;
  onPress: () => void;
}): JSX.Element {
  const isDisabled = (): boolean => props.disabled();
  return (
    <Button
      testID={props.testID}
      accessibilityLabel={props.label}
      disabled={isDisabled()}
      onPress={() => {
        if (!isDisabled()) props.onPress();
      }}
      class={`h-(--fd-nav-item-height) w-full flex-none flex-row items-center gap-(--fd-space-8) px-(--fd-space-8) rounded-(--fd-radius-sm) min-w-0 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none transition-colors ${isDisabled() ? "bg-transparent" : "bg-transparent hover:bg-fd-state-hover active:bg-fd-state-pressed"}`}
      style={isDisabled() ? { opacity: token("fd-opacity-disabled") } : undefined}
    >
      <View class="flex-none flex-row items-center justify-center size-(--fd-icon-lg)">
        <Image accessibilityElementsHidden src={glyphUri(props.glyph, INK_SECONDARY)} style={{ width: 18, height: 18 }} />
      </View>
      <Text
        style={{ fontWeight: token("fd-nav-font-weight") }}
        class="flex-1 min-w-0 truncate text-(length:--fd-nav-font-size) leading-(--fd-nav-line-height) tracking-(--fd-type-label-tracking) text-fd-color-on-surface"
      >
        {props.label}
      </Text>
    </Button>
  );
}


/** 删除确认弹窗（原版 RemoveNodeOverlay）：放在 <If when={doomed() !== null}> 内，关闭即卸载。 */
function RemoveNodeConfirmDialog(props: {
  doomed: () => any | null;
  onClose: () => void;
  onConfirm: () => void;
}): JSX.Element {
  const target = props.doomed();
  const counts = countUnder(target);
  const title = nodeDisplayTitle(target);
  return (
    <ConfirmDialog
      testID="removeNodeDialog"
      open={true}
      title={`删除「${title}」？`}
      confirmLabel="删除"
      cancelLabel="取消"
      busy={false}
      height={counts.containers > 0 && counts.chars > 0 ? 214 : (counts.containers > 0 || counts.chars > 0 ? 196 : 176)}
      onConfirm={props.onConfirm}
      onCancel={props.onClose}
    >
      <View style={{ flexDirection: "column", gap: SPACE_3, minWidth: 0 }}>
        <If when={counts.containers > 0}>
          <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>{`它会一并删除 ${counts.containers} 个层级容器和 ${counts.leaves} 节正文。`}</Text>
        </If>
        <If when={counts.chars > 0}>
          <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>{`一共 ${counts.chars} 字。`}</Text>
        </If>
        <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>删除后无法撤销。需要保留的话，先存一个快照。</Text>
      </View>
    </ConfirmDialog>
  );
}

export function RailOutlinePane(props: { animating?: () => boolean; active?: () => boolean } = {}): JSX.Element {
  const inlineBtnW = signal(96);
  const collapsedIds = signal<string[]>([]);
  const editingId = signal<string | null>(null);
  const doomed = signal<any | null>(null);
  const directoryCollapsed = signal(false);
  const exportingBusy = signal(false);
  const openingDirBusy = signal(false);
  // 宽度由外层 ResizablePanel 控制：展开/收起动画时保持固定内容宽度，拖拽时跟随实际面板宽度实时重排。
  const liveWidth = signal(0);
  const bpW = signal(0);
  const bpH = signal(0);
  const contentWidth = (): number => {
    if (props.animating !== undefined && props.animating()) return railSidebarWidth();
    const live = liveWidth();
    return live > 0 ? live : railSidebarWidth();
  };

  const toggleFold = (id: string): void => {
    const list = collapsedIds();
    if (list.includes(id)) {
      collapsedIds.set(list.filter((item) => item !== id));
    } else {
      collapsedIds.set([...list, id]);
    }
  };

  // 行结构只由 id/标题/层级/折叠状态决定，与章节正文无关。正文每次按键都会换掉 book 对象，
  // 这里按结构签名复用上一组行对象，所有目录行就不会跟着每个字重算。
  let rowsMemoKey = "";
  let rowsMemo: TreeRow[] = [];
  let rowsMemoValid = false;
  const visibleRows = (): TreeRow[] => {
    const nodes = book()?.nodes ?? [];
    const collapsed = collapsedIds();
    const dirCollapsed = directoryCollapsed();
    const key = treeStructureKey(nodes) + "\u0001" + collapsed.join(",") + "\u0001" + (dirCollapsed ? "1" : "0");
    if (rowsMemoValid && key === rowsMemoKey) return rowsMemo;
    const rows: TreeRow[] = [];
    const walk = (list: any[], depth: number, parentVisible: boolean): void => {
      for (const node of list ?? []) {
        const children = Array.isArray(node?.children) ? node.children : [];
        const folded = collapsed.includes(String(node.id));
        const shown = parentVisible && !dirCollapsed;
        rows.push({
          node,
          depth,
          hasChildren: children.length > 0,
          collapsed: folded,
          visible: shown,
        });
        if (children.length > 0) walk(children, depth + 1, shown && !folded);
      }
    };
    walk(nodes, 1, true);
    rowsMemo = rows;
    rowsMemoKey = key;
    rowsMemoValid = true;
    return rows;
  };

  const beginRename = (id: string): void => {
    editingId.set(id);
  };

  const endRename = (id: string): void => {
    if (editingId() === id) editingId.set(null);
  };

  const commitNodeRename = (id: string, title: string): void => {
    if (title === "") return;
    renameNode(id, title);
  };

  const toggleDirectory = (): void => {
    directoryCollapsed.set(!directoryCollapsed());
  };

  const addRootNode = (): void => {
    directoryCollapsed.set(false);
    addNode("volume");
  };

  const openChosenDirectory = (): void => {
    if (openingDirBusy()) return;
    openingDirBusy.set(true);
    void (async () => {
      try {
        const path = await pickDirectory();
        if (path === null || path === "") return;
        await saveNow();
        const opened = await openDirectory(path);
        if (opened.kind !== "book") {
          openShelf();
        }
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure ?? ""), "error");
      } finally {
        openingDirBusy.set(false);
      }
    })();
  };

  const runSaveFromRail = (): void => {
    void manualSave();
  };

  const runExportFromRail = (): void => {
    if (exportingBusy()) return;
    exportingBusy.set(true);
    void (async () => {
      try {
        await exportFromRail();
      } catch {
        // prepareExport / exportFromRail 已通知或已被上层状态承接
      } finally {
        exportingBusy.set(false);
      }
    })();
  };

  const confirmRemoveNode = (): void => {
    const target = doomed();
    doomed.set(null);
    if (target === null) return;
    removeNode(String(target.id));
  };

  return (
    // 仅当侧栏真正展开（含展开/收起动画期间）才挂载内容；收起后即使 ResizablePanel 保留隐藏槽位，
    // 目录行与工具行的所有响应式绑定也不再跟着每次按键重算。本地折叠状态仍保存在组件闭包里。
    <If when={props.active === undefined ? true : props.active()}>
      <>
        <View
          testID="writeSidebar"
          class="h-full w-full min-w-0 min-h-0 bg-fd-color-surface-container-low"
          onLayout={(e) => {
            const w = e.bounds.size.width;
            if (w > 0 && Math.abs(w - liveWidth()) > 0.25) liveWidth.set(w);
          }}
          style={{
            flexDirection: "column",
            alignItems: "flex-start",
            overflow: "hidden",
          }}
        >
          <View testID="writeSidebarContent" style={{ position: "relative", zIndex: 2, width: contentWidth(), flex: 1, minHeight: 0, flexDirection: "column" }}>
          {/* 顶部一行：与系统红绿灯同一水平线，右侧放折叠钮；整行可拖拽窗口。 */}
          <View
            testID="writeSidebarHeader"
            desktop={{ windowDrag: true }}
            style={{
              marginTop: 10,
              height: 28,
              paddingRight: TOPBAR_PAD_RIGHT,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-end",
              flexShrink: 0,
            }}
          >
            <IconButton
              testID="writeRailToggle"
              accessibilityLabel="收起侧边栏"
              tooltip="收起侧边栏"
              size={28}
              iconSize={14}
              icon={glyphUri(GLYPH_PANEL_LEFT, INK_SECONDARY, 1.6)}
              onPress={() => toggleRail()}
            />
          </View>

          <View
            style={{
              flex: 1,
              minHeight: 0,
              minWidth: 0,
              width: "100%",
              paddingLeft: RAIL_BODY_PAD_X,
              paddingRight: RAIL_BODY_PAD_X,
              paddingBottom: RAIL_BODY_PB,
              flexDirection: "column",
            }}
          >
            <View
              testID="railDrawerBody"
              style={{
                flex: 1,
                minHeight: 0,
                minWidth: 0,
                width: "100%",
                padding: 0,
                gap: 0,
                flexDirection: "column",
              }}
            >
              <Scroll
                testID="railTreeScroll"
                style={{ flex: 1, minHeight: 0, width: "100%" }}
                contentStyle={{ paddingTop: RAIL_SCROLL_PAD, paddingBottom: RAIL_SCROLL_PAD, paddingLeft: 0, paddingRight: RAIL_SCROLL_PAD, flexDirection: "column", alignItems: "stretch" }}
              >
                <View testID="railTreeWrap" style={{ width: "100%", flexDirection: "column", alignItems: "stretch" }}>
                  <RailBookRow
                    title={() => String(book()?.title ?? "")}
                    collapsed={() => directoryCollapsed()}
                    onToggle={toggleDirectory}
                    onAddChild={addRootNode}
                    onOpenBook={() => selectBookRoot()}
                  />
                  <RailBookAuthor author={() => String(book()?.author ?? "")} />
                  <If
                    when={visibleRows().length === 0}
                    else={
                      <View testID="railTreeList" style={{ width: "100%", flexDirection: "column", alignItems: "stretch" }}>
                        <Each of={visibleRows()} key={(entry: TreeRow) => String(entry.node.id)}>
                          {(entry: () => TreeRow) => (
                            <RailNodeRow
                              entry={entry}
                              editingId={() => editingId()}
                              onToggleFold={({ id }) => toggleFold(id)}
                              onStartRename={({ id }) => beginRename(id)}
                              onEndRename={({ id }) => endRename(id)}
                              onRenameNode={commitNodeRename}
                              onRequestRemove={(node) => doomed.set(findNode(book()?.nodes ?? [], String(node?.id ?? "")) ?? node)}
                              onAddChild={(parentId) => {
                                collapsedIds.set(collapsedIds().filter((item) => item !== parentId));
                                addChildNode(parentId);
                              }}
                            />
                          )}
                        </Each>
                      </View>
                    }
                  >
                    <If when={!directoryCollapsed()}>
                      <View testID="railEmpty" style={{ width: "100%", paddingVertical: 8 }}>
                        <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_TERTIARY }}>还没有章节，先新建一章。</Text>
                      </View>
                    </If>
                  </If>
                </View>
              </Scroll>

              <View style={{ position: "relative", flexShrink: 0, width: "100%", paddingTop: RAIL_MENU_PAD, paddingBottom: RAIL_MENU_PAD, paddingLeft: 0, paddingRight: 0, flexDirection: "column" }}>
                <If when={isLightPalette()}>
                  <Text
                    testID="railBlueprintSpecTools"
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      lineHeight: 15,
                      fontFamily: MONOSPACE_FONT,
                      fontSize: RAIL_BLUEPRINT_SPEC_FONT,
                      fontWeight: 400,
                      color: RAIL_BLUEPRINT_SPEC_INK_LIGHT,
                      numberOfLines: 1,
                      pointerEvents: "none",
                    }}
                  >
                    {"text-base text-secondary"}
                  </Text>
                  <View testID="railBlueprintGroupTopLine" style={{ position: "absolute", left: -RAIL_BODY_PAD_X, right: -RAIL_BODY_PAD_X, top: 15, height: 1, backgroundColor: RAIL_BLUEPRINT_RULE_LIGHT, pointerEvents: "none" }} />
                </If>
                <View
                  testID="railTools"
                  accessibilityLabel="全书操作"
                  style={{ position: "relative", width: "100%", flexDirection: "column", gap: RAIL_TOOLS_GAP }}
                >
                  <RailToolRow testID="rail-start" label="开始页面" glyph={GLYPH_START} disabled={() => false} onPress={() => openStart()} />
                  <RailToolRow testID="rail-shelf" label="书架" glyph={GLYPH_SHELF} disabled={() => false} onPress={() => openShelf()} />
                  <RailToolRow testID="rail-open" label="打开目录" glyph={GLYPH_FOLDER} disabled={() => openingDirBusy()} onPress={() => openChosenDirectory()} />
                  <RailToolRow testID="rail-save" label="保存" glyph={GLYPH_SAVE} disabled={() => book() === null || saving()} onPress={() => runSaveFromRail()} />
                  <RailToolRow testID="rail-save-as" label="另存为" glyph={GLYPH_SAVE_AS} disabled={() => book() === null} onPress={() => { void saveBookAsCopy(); }} />
                  <RailToolRow testID="rail-export" label="导出" glyph={GLYPH_EXPORT} disabled={() => book() === null || exportingBusy()} onPress={() => runExportFromRail()} />
                  <RailToolRow testID="rail-settings" label="设置" glyph={GLYPH_SETTINGS} disabled={() => false} onPress={() => openSettingsPage()} />
                  <View testID="railUpdateRow" style={{ flexDirection: "row", alignItems: "center", width: "100%", gap: 4 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <RailToolRow testID="rail-update" label={inlineUpdateStatus() === "checking" ? "检查中…" : "检查更新"} glyph={GLYPH_UPDATE} disabled={() => false} onPress={() => { void runInlineUpdateCheck(); }} />
                    </View>
                    <If when={inlineUpdateRowModel({ status: inlineUpdateStatus(), info: inlineUpdateInfo(), percent: inlineUpdatePercent() }).visible}>
                      <Button
                        testID="rail-update-inline"
                        onLayout={(e: { bounds: { size: { width: number } } }) => { if (e.bounds.size.width > 0) inlineBtnW.set(e.bounds.size.width); }}
                        accessibilityLabel={inlineUpdateRowModel({ status: inlineUpdateStatus(), info: inlineUpdateInfo(), percent: inlineUpdatePercent() }).accessibilityLabel}
                        onPress={() => { void pressInlineUpdateAction(); }}
                        style={{ position: "relative", flexShrink: 0, height: RAIL_TOOL_H, paddingHorizontal: 8, borderRadius: RAIL_TOOL_RADIUS, flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: ACCENT_TINT, borderWidth: 1, borderColor: ACCENT, overflow: "hidden", cursor: "pointer" }}
                        hoverStyle={{ backgroundColor: ACCENT_TINT_STRONG }}
                      >
                        <If when={inlineUpdateRowModel({ status: inlineUpdateStatus(), info: inlineUpdateInfo(), percent: inlineUpdatePercent() }).progressPercent !== null}>
                          <View testID="railUpdateProgressFill" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: Math.max(0, Math.round(inlineBtnW() * (inlineUpdateRowModel({ status: inlineUpdateStatus(), info: inlineUpdateInfo(), percent: inlineUpdatePercent() }).progressPercent ?? 0) / 100)), backgroundColor: ACCENT_TINT_STRONG, pointerEvents: "none" }} />
                        </If>
                        <Text style={{ position: "relative", fontFamily: UI_FONT, fontSize: 12, lineHeight: 18, fontWeight: 400, color: ACCENT, numberOfLines: 1 }}>{inlineUpdateRowModel({ status: inlineUpdateStatus(), info: inlineUpdateInfo(), percent: inlineUpdatePercent() }).label}</Text>
                      </Button>
                    </If>
                  </View>
                  <RailToolRow testID="rail-about" label="关于" glyph={GLYPH_INFO} disabled={() => false} onPress={() => openPanel("about")} />
                  <If when={isLightPalette()}>

                    <View testID="railBlueprintFirstBottomLine" style={{ position: "absolute", left: -RAIL_BODY_PAD_X, right: -RAIL_BODY_PAD_X, top: 32, height: 1, backgroundColor: RAIL_BLUEPRINT_RULE_LIGHT, pointerEvents: "none" }} />
                    <View testID="railBlueprintGroupBottomLine" style={{ position: "absolute", left: -RAIL_BODY_PAD_X, right: -RAIL_BODY_PAD_X, bottom: -1, height: 1, backgroundColor: RAIL_BLUEPRINT_RULE_LIGHT, pointerEvents: "none" }} />
                  </If>
                </View>
              </View>
            </View>
          </View>
          </View>
          <If when={isLightPalette()}>
            <View
              testID="railBlueprintBg"
              onLayout={(e) => {
                const w = e.bounds.size.width;
                const h = e.bounds.size.height;
                if (w > 0 && Math.abs(w - bpW()) > 0.25) bpW.set(w);
                if (h > 0 && Math.abs(h - bpH()) > 0.25) bpH.set(h);
              }}
              style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, zIndex: 1, pointerEvents: "none" }}
            >
              <Each of={bpW() > 0 && bpH() > 0 ? [{ k: bpW() + "x" + bpH(), w: bpW(), h: bpH() }] : []} key={(it: any) => String(it.k)}>
                {(it: any) => (
                  <Image
                    testID="railBlueprintSheet"
                    src={railBlueprintHatchDataUri(Number(it().w), Number(it().h))}
                    style={{ position: "absolute", left: 0, top: 0, width: Number(it().w), height: Number(it().h), objectFit: "fill" }}
                  />
                )}
              </Each>
            </View>
          </If>
          <If when={isLightPalette()}>
            <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, zIndex: 3, pointerEvents: "none" }}>
              <Text
                testID="railBlueprintSpecBook"
                style={{
                  position: "absolute",
                  left: RAIL_BODY_PAD_X,
                  top: 45,
                  lineHeight: 11,
                  fontFamily: MONOSPACE_FONT,
                  fontSize: 10,
                  fontWeight: 400,
                  color: RAIL_BLUEPRINT_SPEC_INK_LIGHT,
                  numberOfLines: 1,
                  pointerEvents: "none",
                }}
              >
                {"serif " + BRAND_TITLE_FONT + "/" + BRAND_TITLE_LH}
              </Text>
              {/* 放在 Scroll 外部绘制，避免被 railTreeScroll overflow:hidden 在 x=18 处左裁断；从侧栏左缘贯穿全宽。 */}
              <View
                testID="railBlueprintTitleBottomLine"
                style={{ position: "absolute", left: 0, right: 0, top: 10 + 28 + RAIL_SCROLL_PAD + RAIL_BOOK_ROW_H - 1, height: 1, backgroundColor: RAIL_BLUEPRINT_RULE_LIGHT, pointerEvents: "none" }}
              />
              <View
                testID="railBlueprintAuthorBottomLine"
                style={{ position: "absolute", left: 0, right: 0, top: 10 + 28 + RAIL_SCROLL_PAD + RAIL_BOOK_ROW_H + RAIL_BOOK_AUTHOR_H, height: 1, backgroundColor: RAIL_BLUEPRINT_RULE_LIGHT, pointerEvents: "none" }}
              />
            </View>
          </If>
        </View>

      <If when={doomed() !== null}>
        <RemoveNodeConfirmDialog
          doomed={() => doomed()}
          onClose={() => doomed.set(null)}
          onConfirm={confirmRemoveNode}
        />
      </If>

      </>
    </If>
  );
}
