/**
 * 写作页（主窗口）：
 * - 左侧：可折叠目录侧边栏；
 * - 中间：圆角主页面，双行标题栏第一行只在左侧栏折叠时淡入书名，右上角只保留历史侧栏切换图标；
 * - 右侧：可拖拽调宽的历史侧栏，展开/收起沿用与左侧栏相同的宽度缓动；
 * - 第二行：调查板、随笔、润色、问答、搜索五个功能按钮整组居中。
 */
import type { JSX } from "nsh";
import { Animated, AnimatedValue, Text, View, cleanup, effect, reduceMotion, signal, untracked } from "nsh";
import { HISTORY_SIDEBAR_MAX_W, HISTORY_SIDEBAR_MIN_W, RAIL_SIDEBAR_MAX_W, RAIL_SIDEBAR_MIN_W } from "../store/base";
import { chordLabelMac, chordsResolved, closePanelIf, editorSelection, historySidebarWidth, openPanel, panel, railOpen, railSidebarWidth, setHistorySidebarWidth, setRailSidebarWidth, toggleRail } from "../store/ui";
import { saveConflict, resolveSaveConflictKeepMine, resolveSaveConflictLoadDisk, saveAs } from "../store/save";
import { book, chapterId, currentChapter, workspaceText, selectedNodeId } from "../store/book";
import { aiBusy, askContinue, askSelection, chat, polishRunning, stopPolish, toggleChatComposer } from "../store/ai";
import {
  GLYPH_NOTES_LINE,
  GLYPH_HISTORY,
  GLYPH_PANEL_LEFT,
  glyphUri,
} from "../components/chrome-glyphs";
import { AboutDialog } from "../components/AboutDialog";
import { ChapterDesk } from "../components/ChapterDesk";
import { contentTitleVisible } from "../store/ui";
import { BOOK_ROOT_NODE_ID } from "../store/book";
import { headerBreadcrumbItems } from "../../domain/header-breadcrumb.js";
import { treeStructureKey } from "../../domain/tree.js";
import { GradientRingImage } from "../components/GradientRingImage";
import { DARK_PANEL_BORDER } from "../components/ui-tokens";
import { ExportDialog } from "../components/ExportDialog";
import { NotesDialog } from "../components/NotesDialog";
import { RailOutlinePane } from "../components/RailOutlinePane";
import { HistorySidebar } from "../components/HistorySidebar";
import { createSidebarMotion } from "../components/sidebar-motion";
import { StatusBarPane } from "../components/StatusBarPane";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { isUpdateRestartPromptOpen, confirmInlineUpdateRestart, dismissInlineUpdateRestart, updateRestartBusy, updateRestartError, inlineUpdateInfo } from "../store/update";
import { ERROR } from "../components/ui-tokens";
import { BoardSheet } from "../components/board/BoardSheet";
import { AppButton, IconButton, TitleBarButton } from "../components/ui-buttons";
import { PlusFrameButton } from "../../ui/PlusFrameButton";
import { AlignmentControl } from "../components/AlignmentControl";
import { FindCapsule } from "../components/FindCapsule";
import { TextSizeControl, ParagraphSpacingControl } from "../components/TypographyControls";
import { DetailLevelControl } from "../components/DetailLevelControl";
import { AppResizablePanel, AppResizablePanelGroup } from "../../ui/ResizableSplit";
import {
  BG_PAGE,
  BORDER_DIVIDER,
  BORDER_EDGE,
  BUTTON_HEIGHT_LG,
  DESK_AI_BUTTON_HEIGHT,
  DESK_HEAD_LABEL_W,
  DESK_SHORTCUT_GAP,
  FONT_LG,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  KBD_H,
  LH_LG,
  LH_SM,
  MONOSPACE_FONT,
  RADIUS_LG,
  SECTION_TITLE_FONT,
  SECTION_TITLE_LH,
  SECTION_TITLE_WEIGHT,
  SIDEBAR_SLIDE_MS,
  SPACE_5,
  TOPBAR_H,
  TOPBAR_MARGIN_BOTTOM,
  TOPBAR_MARGIN_TOP,
  TOPBAR_PAD_RIGHT,
  UI_FONT,
  leadingPad,
  inkOverlayColor,
  isLightPalette,
} from "../components/ui-tokens";

const TITLE_SLIDE_OFFSET = 8;
const TITLE_EASE = "easeOut";

function kbd(label: string): JSX.Element {
  return (
    <View
      style={{
        height: KBD_H,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, fontFamily: MONOSPACE_FONT, color: INK_TERTIARY }}>
        {label}
      </Text>
    </View>
  );
}

export function WritePage(): JSX.Element {
  const toggleBoard = (): void => {
    openPanel("board");
  };

  const toggleNotes = (): void => {
    openPanel("notes");
  };

  const polish = (): void => {
    const sel = editorSelection();
    const text = workspaceText();
    if (text.slice(sel.start, sel.end).trim() !== "") void askSelection("");
    else void askContinue();
  };


  const historyOpen = (): boolean => panel() === "answers";
  const toggleHistory = (): void => {
    if (historyOpen()) closePanelIf("answers");
    else openPanel("answers");
  };

  // 右侧历史侧栏与左侧目录侧栏共用同一套宽度缓动，展开宽度取用户拖拽后的偏好。
  const historyMotion = createSidebarMotion(historyOpen, historySidebarWidth);
  const railMotion = createSidebarMotion(railOpen, railSidebarWidth);

  // 主标题书名只在左侧栏折叠时出现：折叠时淡入右移到位，展开时淡出左移并卸载。
  const titleVisible = signal(!railOpen());
  const titleOpacity = new AnimatedValue(railOpen() ? 0 : 1);
  const titleShift = new AnimatedValue(railOpen() ? -TITLE_SLIDE_OFFSET : 0);
  let titleTimer: ReturnType<typeof setTimeout> | null = null;
  const clearTitleTimer = (): void => {
    if (titleTimer !== null) {
      clearTimeout(titleTimer);
      titleTimer = null;
    }
  };
  cleanup(() => {
    clearTitleTimer();
    void titleOpacity.stop();
    void titleShift.stop();
  });
  effect(() => {
    const open = railOpen();
    const reduced = reduceMotion();
    untracked(() => {
      clearTitleTimer();
      if (open) {
        if (!titleVisible()) return;
        if (reduced) {
          void titleOpacity.stop();
          void titleShift.stop();
          titleOpacity.set(0);
          titleShift.set(-TITLE_SLIDE_OFFSET);
          titleVisible.set(false);
          return;
        }
        void Animated.parallel([
          Animated.timing(titleOpacity, { toValue: 0, duration: SIDEBAR_SLIDE_MS, easing: TITLE_EASE }),
          Animated.timing(titleShift, { toValue: -TITLE_SLIDE_OFFSET, duration: SIDEBAR_SLIDE_MS, easing: TITLE_EASE }),
        ]).start();
        titleTimer = setTimeout(() => {
          titleTimer = null;
          titleVisible.set(false);
        }, SIDEBAR_SLIDE_MS);
      } else {
        titleVisible.set(true);
        if (reduced) {
          void titleOpacity.stop();
          void titleShift.stop();
          titleOpacity.set(1);
          titleShift.set(0);
          return;
        }
        titleOpacity.set(0);
        titleShift.set(-TITLE_SLIDE_OFFSET);
        void Animated.parallel([
          Animated.timing(titleOpacity, { toValue: 1, duration: SIDEBAR_SLIDE_MS, easing: TITLE_EASE }),
          Animated.timing(titleShift, { toValue: 0, duration: SIDEBAR_SLIDE_MS, easing: TITLE_EASE }),
        ]).start();
      }
    });
  });

  /** 当前选中标题的完整层级路径（根到当前节点）。 */
  let headerMemoKey = "";
  let headerMemo: { id: string; title: string; current: boolean }[] = [];
  const headerItems = (): { id: string; title: string; current: boolean }[] => {
    const currentBook = book();
    const nodes: any[] = Array.isArray(currentBook?.nodes) ? (currentBook!.nodes as any[]) : [];
    const target = selectedNodeId() || String(chapterId());
    const bookTitle = String(currentBook?.title ?? "");
    const visible = contentTitleVisible();
    // 面包屑只随选中目标、树结构/标题、书名和标题可见状态变化；正文输入时返回同一数组，
    // <Each> 不会重算每一项。
    const key = target + "\u0000" + bookTitle + "\u0000" + (visible ? "1" : "0") + "\u0000" + treeStructureKey(nodes);
    if (key === headerMemoKey) return headerMemo;
    headerMemo = headerBreadcrumbItems(hierarchyPath(), bookTitle, visible) as Array<{ id: string; title: string; current: boolean }>;
    headerMemoKey = key;
    return headerMemo;
  };
  const hierarchyPath = (): { id: string; title: string }[] => {
    const nodes: any[] = Array.isArray(book()?.nodes) ? (book()!.nodes as any[]) : [];
    const target = selectedNodeId() || String(chapterId());
    if (target === BOOK_ROOT_NODE_ID) return [{ id: BOOK_ROOT_NODE_ID, title: String(book()?.title ?? "").trim() || "未命名" }];
    const findPath = (list: any[], trail: { id: string; title: string }[]): { id: string; title: string }[] | null => {
      for (const node of list) {
        if (node === null || typeof node !== "object") continue;
        const item = { id: String(node.id ?? ""), title: String(node.title ?? "").trim() || "未命名" };
        const next = [...trail, item];
        if (target !== "" && item.id === target) return next;
        const children: any[] = Array.isArray(node.children) ? node.children : [];
        if (children.length > 0) {
          const hit = findPath(children, next);
          if (hit !== null) return hit;
        }
      }
      return null;
    };
    const found = target === "" ? null : findPath(nodes, []);
    if (found !== null) return found;
    const chapter = currentChapter();
    if (chapter !== undefined && chapter !== null) {
      return [{ id: String(chapter.id ?? ""), title: String(chapter.title ?? "").trim() || "未命名" }];
    }
    return [];
  };

  return (
    <View
      testID="writePage"
      class="relative h-full flex-1 min-h-0 min-w-0 bg-fd-color-surface-container-low"
      style={{ flexDirection: "row" }}
    >
      <AppResizablePanelGroup
        axis="horizontal"
        class="flex-1 min-w-0 min-h-0"
        handleAccessibilityLabel="调整目录侧栏宽度"
        renderHandle={({ state }) => (
          <View
            style={{
              width: 1,
              height: "100%",
              backgroundColor: state === "idle" ? "transparent" : inkOverlayColor(0.28),
              pointerEvents: "none",
            }}
          />
        )}
      >
        <AppResizablePanel
          size={railMotion.width()}
          minSize={railMotion.width() < RAIL_SIDEBAR_MIN_W ? 0 : RAIL_SIDEBAR_MIN_W}
          maxSize={RAIL_SIDEBAR_MAX_W}
          fixed
          visible={railMotion.mounted()}
          onResize={({ size }) => {
            if (railMotion.animating()) return;
            const next = Math.round(Math.max(RAIL_SIDEBAR_MIN_W, Math.min(RAIL_SIDEBAR_MAX_W, size)));
            railMotion.width.set(next);
            setRailSidebarWidth(next);
          }}
        >
          <RailOutlinePane animating={railMotion.animating} active={railMotion.mounted} />
        </AppResizablePanel>
        <AppResizablePanel class="flex-1 min-w-0 min-h-0">
          <AppResizablePanelGroup
            axis="horizontal"
            class="flex-1 min-w-0 min-h-0"
            handleAccessibilityLabel="调整历史侧栏宽度"
            renderHandle={({ state }) => (
              <View
                style={{
                  width: 1,
                  height: "100%",
                  backgroundColor: state === "idle" ? "transparent" : inkOverlayColor(0.28),
                  pointerEvents: "none",
                }}
              />
            )}
          >
            <AppResizablePanel class="flex-1 min-w-0 min-h-0">
          <View
            testID="writeMainColumn"
            style={{
              flex: 1,
              width: "100%",
              height: "100%",
              minWidth: 0,
              minHeight: 0,
              flexDirection: "column",
              borderTopLeftRadius: RADIUS_LG,
              borderBottomLeftRadius: RADIUS_LG,
              borderTopRightRadius: historyMotion.mounted() ? RADIUS_LG : 0,
              borderBottomRightRadius: historyMotion.mounted() ? RADIUS_LG : 0,
              backgroundColor: BG_PAGE,
              overflow: "hidden",
            }}
          >
            <View
              testID="writeTitlebar"
              desktop={{ windowDrag: true }}
              style={{
                marginTop: TOPBAR_MARGIN_TOP,
                height: TOPBAR_H,
                marginBottom: TOPBAR_MARGIN_BOTTOM,
                paddingBottom: 4,
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 8,
                borderBottomWidth: 0.5,
                borderBottomColor: BORDER_EDGE,
                flexShrink: 0,
              }}
            >
              {/* 第一行：左侧栏折叠时才淡入书名；右上角只留历史侧栏展开/折叠图标。 */}
              <View
                testID="writeTitleRow"
                style={{
                  height: 32,
                  // 第一行左侧始终留出红绿灯净空：折叠时的展开钮/标题与展开时仍在淡出的标题都不会压进交通灯区域。
                  paddingLeft: leadingPad(),
                  paddingRight: TOPBAR_PAD_RIGHT,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  flexShrink: 0,
                }}
              >
                <If when={!railOpen()}>
                  <IconButton
                    testID="writeRailToggle"
                    accessibilityLabel="展开侧边栏"
                    size={28}
                    iconSize={14}
                    icon={glyphUri(GLYPH_PANEL_LEFT, INK_SECONDARY, 1.6)}
                    tooltip="展开侧边栏"
                    onPress={() => toggleRail()}
                  />
                </If>
                <If when={titleVisible()}>
                  <View
                    testID="writeBookTitle"
                    style={{
                      height: 32,
                      justifyContent: "center",
                      minWidth: 0,
                      flexShrink: 1,
                      opacity: titleOpacity,
                      transform: [{ translateX: titleShift }],
                    }}
                  >
                    <If when={headerItems().length > 0} else={<Text style={{ fontFamily: UI_FONT, numberOfLines: 1, fontSize: FONT_LG, lineHeight: LH_LG, fontWeight: SECTION_TITLE_WEIGHT, color: INK_PRIMARY }}>{book()?.title || ""}</Text>}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0, maxWidth: "100%" }}>
                        <Each of={headerItems()} key={(item: any) => String(item.id) + "-" + (item.current ? "c" : "p")}>
                          {(item: any, index: any) => {
                            const isCurrent = (): boolean => Boolean(item().current);
                            return (
                              <>
                                <If when={index() > 0}>
                                  <Text style={{ fontFamily: UI_FONT, fontSize: FONT_LG, lineHeight: LH_LG, fontWeight: 400, color: INK_TERTIARY, flexShrink: 0 }}>·</Text>
                                </If>
                                <Text
                                  testID={isCurrent() ? "writePathCurrent" : "writePathLevel-" + String(index())}
                                  style={{
                                    fontFamily: UI_FONT,
                                    numberOfLines: 1,
                                    textOverflow: isCurrent() ? "clip" : "ellipsis",
                                    fontSize: FONT_LG,
                                    lineHeight: LH_LG,
                                    fontWeight: SECTION_TITLE_WEIGHT,
                                    color: INK_PRIMARY,
                                    flexShrink: isCurrent() ? 0 : 1,
                                    minWidth: 0,
                                  }}
                                >
                                  {item().title}
                                </Text>
                              </>
                            );
                          }}
                        </Each>
                      </View>
                    </If>
                  </View>
                </If>

                <View
                  testID="writeTitleTrailing"
                  style={{ flexDirection: "row", alignItems: "center", gap: 8, marginLeft: "auto", flexShrink: 0 }}
                >
                  <IconButton
                    testID="writeAnswersOpen"
                    accessibilityLabel={historyOpen() ? "收起历史侧栏" : "展开历史侧栏"}
                    tooltip={historyOpen() ? "收起历史侧栏" : "展开历史侧栏"}
                    size={28}
                    iconSize={14}
                    icon={glyphUri(GLYPH_HISTORY, INK_SECONDARY, 1.6)}
                    selected={historyOpen()}
                    onPress={toggleHistory}
                  />
                </View>
              </View>

              {/* 第二行：调查板、随笔、润色、问答、搜索；整组始终在主页面水平居中。 */}
              <View
                testID="writeActionRow"
                style={{
                  height: 28,
                  paddingHorizontal: SPACE_5,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <View testID="writeActionGroup" style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <PlusFrameButton
                    testID="writeBoardOpen"
                    label="调查板"
                    selected={panel() === "board"}
                    onPress={toggleBoard}
                  />
                  {/* 写作页只在有书时挂载；不订阅整本 book()，避免每次正文按键重建这个按钮。 */}
                  <TitleBarButton
                    testID="writeNotesOpen"
                    label="随笔"
                    tooltip="随笔"
                    selected={panel() === "notes"}
                    icon={glyphUri(GLYPH_NOTES_LINE, INK_PRIMARY, 1.6)}
                    onPress={toggleNotes}
                  />
                  <AlignmentControl />
                  <TextSizeControl />
                  <ParagraphSpacingControl />
                  <DetailLevelControl />
                  <AppButton
                    testID="writePolish"
                    accessibilityLabel={polishRunning() ? "停止润色" : "润色"}
                    tooltip={polishRunning() ? "停止润色（Esc）" : "润色（" + chordLabelMac(chordsResolved().ask) + "）"}
                    variant="text"
                    height={DESK_AI_BUTTON_HEIGHT}
                    fontSize={FONT_MD}
                    lineHeight={LH_SM}
                    gap={DESK_SHORTCUT_GAP}
                    contentAlign="start"
                    disabled={aiBusy() && !polishRunning()}
                    onPress={() => {
                      if (polishRunning()) stopPolish();
                      else polish();
                    }}
                  >
                    <View style={{ width: DESK_HEAD_LABEL_W, height: KBD_H, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Text style={{ fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: polishRunning() ? ERROR : INK_PRIMARY }}>{polishRunning() ? "停止" : (aiBusy() ? "…" : "润色")}</Text>
                    </View>
                    {polishRunning() ? kbd("Esc") : kbd(chordLabelMac(chordsResolved().ask))}
                  </AppButton>
                  <AppButton
                    testID="writeChatOpen"
                    accessibilityLabel="问答"
                    tooltip={"问答（" + chordLabelMac(chordsResolved().chat) + "）"}
                    variant="text"
                    height={DESK_AI_BUTTON_HEIGHT}
                    fontSize={FONT_MD}
                    lineHeight={LH_SM}
                    gap={DESK_SHORTCUT_GAP}
                    contentAlign="start"
                    selected={chat().open}
                    onPress={() => toggleChatComposer()}
                  >
                    <View style={{ width: DESK_HEAD_LABEL_W, height: KBD_H, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Text style={{ fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY }}>问答</Text>
                    </View>
                    {kbd(chordLabelMac(chordsResolved().chat))}
                  </AppButton>
                  <FindCapsule />
                </View>
              </View>
            </View>

            <View testID="writeMain" class="relative flex-1 min-h-0 min-w-0 flex-col">
              <ChapterDesk />
              <BoardSheet />
            </View>

            <StatusBarPane />
            <NotesDialog />
            <ConfirmDialog
              testID="updateRestartDialog"
              confirmTestID="updateRestartConfirm"
              cancelTestID="updateRestartLater"
              open={isUpdateRestartPromptOpen()}
              title="重启完成安装"
              message={"新版本 v" + String(inlineUpdateInfo()?.latest ?? "") + " 已下载完成，是否现在重启应用完成安装？"}
              confirmLabel="重启完成安装"
              cancelLabel="稍后重启"
              busy={updateRestartBusy()}
              onConfirm={() => { void confirmInlineUpdateRestart(); }}
              onCancel={() => dismissInlineUpdateRestart()}
            >
              <If when={updateRestartError() !== ""}>
                <Text testID="updateRestartError" style={{ fontFamily: UI_FONT, fontSize: 13, lineHeight: 20, color: ERROR }}>{updateRestartError()}</Text>
              </If>
            </ConfirmDialog>
            <ConfirmDialog
              testID="saveConflictDialog"
              confirmTestID="saveConflictKeepMine"
              cancelTestID="saveConflictLoadDisk"
              open={saveConflict() !== null}
              title="保存冲突：磁盘文件已被修改"
              message="保存时发现磁盘上的这本书已被别处改动。磁盘版本已自动备份到快照，随时可恢复。点「保留我的修改」会用当前屏幕上的内容覆盖保存；点「放弃并载入磁盘稿」会丢弃未保存的本地改动并载入磁盘版本。"
              confirmLabel="保留我的修改"
              cancelLabel="放弃并载入磁盘稿"
              onConfirm={() => { void resolveSaveConflictKeepMine(); }}
              onCancel={() => { void resolveSaveConflictLoadDisk(); }}
            />
            <AboutDialog />
            <If when={Boolean(panel() === "export" || saveAs() !== null)}><ExportDialog /></If>
            <View testID="writeMainFrame" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, borderWidth: isLightPalette() ? 0 : 1, borderColor: DARK_PANEL_BORDER, borderTopLeftRadius: RADIUS_LG, borderBottomLeftRadius: RADIUS_LG, borderTopRightRadius: historyMotion.mounted() ? RADIUS_LG : 0, borderBottomRightRadius: historyMotion.mounted() ? RADIUS_LG : 0, pointerEvents: "none" }} />
            <If when={isLightPalette()}>
              <GradientRingImage
                testID="writeMainGradRing"
                radii={[RADIUS_LG, historyMotion.mounted() ? RADIUS_LG : 0, historyMotion.mounted() ? RADIUS_LG : 0, RADIUS_LG]}
              />
            </If>
          </View>
        </AppResizablePanel>
        <AppResizablePanel
          size={historyMotion.width()}
          minSize={historyMotion.width() < HISTORY_SIDEBAR_MIN_W ? 0 : HISTORY_SIDEBAR_MIN_W}
          maxSize={HISTORY_SIDEBAR_MAX_W}
          fixed
          visible={historyMotion.mounted()}
          onResize={({ size }) => {
            if (historyMotion.animating()) return;
            const next = Math.round(Math.max(HISTORY_SIDEBAR_MIN_W, Math.min(HISTORY_SIDEBAR_MAX_W, size)));
            historyMotion.width.set(next);
            setHistorySidebarWidth(next);
          }}
        >
          <HistorySidebar animating={historyMotion.animating} />
        </AppResizablePanel>
          </AppResizablePanelGroup>
        </AppResizablePanel>
      </AppResizablePanelGroup>
    </View>
  );
}
