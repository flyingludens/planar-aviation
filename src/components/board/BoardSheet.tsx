/**
 * 调查板外壳：覆盖在编辑器上方的双栏面板（无标题栏、无右上角 ✕，对齐原版 .st-mosaic-sheet）。
 *
 * 左侧是当前书签的页面，详情页打开时作为贴左抽屉覆盖在页面之上（底层画廊不卸载）；右侧是 8 个书签竖列，
 * 每个书签是单行横排文字（不换行）。点背板空白处关闭，Escape 按「先关删除确认、再关详情页、最后关调查板」分层关闭。
 *
 * 动效（玻璃分层曲线 cubic-bezier(0.22, 1, 0.36, 1)，透明度与位移分层时长）：
 * - 外壳进场：opacity 220ms 0 → 1，translateY(-16px) → 0 与 scale 0.985 → 1 300ms；
 *   透明度动画挂在外层包裹上，模糊玻璃层自身不逐帧改透明度，避免模糊重捕闪烁。
 * - 外壳退场：180ms 加速曲线退场后卸载；主题切换导致的窗口内重挂不重播外壳进场（由全局交叉淡化接管）。
 * - reduced motion：进出场直接落终态、退场立即卸载。
 */
import type { JSX } from "nsh";
import { View, Overlay, keymap, signal, effect, untracked, cleanup, Animated, AnimatedValue, Easing, reduceMotion } from "nsh";
import {
  INK_HAIR,
  SHADOW_MOSAIC_SHEET,
  SHADOW_MOSAIC_SHEET_LIGHT,
  EASE_EMPHASIZED_ACCELERATE,
  DURATION_GLASS_FADE,
  DURATION_GLASS_FLOAT,
  DURATION_GLASS_SHEET_EXIT,
  BOARD_GLASS_SCALE_FROM,
  BOARD_GLASS_EXIT_LIFT,
  DURATION_BOARD_EXIT,
  BOARD_LIFT_SHEET,
  isLightPalette,
} from "../ui-tokens";
import { ConfirmDialog } from "../ConfirmDialog";
import { GradientRingImage } from "../GradientRingImage";
import { DARK_PANEL_BORDER } from "../ui-tokens";
import { hasOpenAppDialog } from "../app-dialog";
import { RelationsPage } from "./RelationsPage";
import { CardGallery } from "./CardGallery";
import { ProposalsPage } from "./ProposalsPage";
import { OverviewPage } from "./OverviewPage";
import { VersionsPage } from "./VersionsPage";
import { WritingStylesPage } from "./WritingStylesPage";
import { EntityDetailPage } from "./EntityDetailPage";
import { NewCardButton, NewCardHost } from "./NewCardDialog";
import { BoardPageHeader } from "./BoardPageHeader";
import { BoardTabButton } from "./BoardTabButton";
import {
  BOARD_CARD_TOP,
  BOARD_INSET,
  BOARD_DOCK_CLEARANCE,
  BOARD_SHEET_BG,
  BOARD_SHEET_EDGE,
  BOARD_TAB_RAIL_W,
  TAB_BOOKMARK_EXPANDED_W,
  TAB_BOOKMARK_POP,
  TAB_RAIL_PAD_Y,
} from "./board-layout";
import { panelTab, setPanelTab, closePanel, panel, paletteEpoch } from "../../store/ui";
import { removeBoardEntity } from "../../store/book";
import { boardProposal, boardDecisions, stopPolishIfRunning } from "../../store/ai";

/** 书签表：顺序与原版 tabs.js 的 MOSAIC_TABS 一致。 */
const BOARD_TABS: { key: string; label: string }[] = [
  { key: "relations", label: "关系" },
  { key: "world", label: "世界" },
  { key: "cast", label: "角色" },
  { key: "items", label: "物品" },
  { key: "proposals", label: "提案" },
  { key: "overview", label: "概览" },
  { key: "versions", label: "版本" },
  { key: "writingStyle", label: "风格" },
];

const EASE_GLASS_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_GLASS_EXIT = Easing.bezier(0.4, 0, 1, 1);
let lastSheetPaletteEpoch = -1;

export function BoardSheet(props: { onClose?: () => void }): JSX.Element {
  const detailId = signal<string | null>(null);
  const detailClosing = signal(false);
  const detailSession = signal(0);
  const dooming = signal<any | null>(null);

  const boardMounted = signal(panel() === "board");
  const overlayBlocksPointer = signal(false);
  const op = new AnimatedValue(1);
  const ty = new AnimatedValue(0);
  const sc = new AnimatedValue(1);

  let exitTimer: ReturnType<typeof setTimeout> | null = null;
  let detailTimer: ReturnType<typeof setTimeout> | null = null;

  const clearExitTimer = () => {
    if (exitTimer !== null) {
      clearTimeout(exitTimer);
      exitTimer = null;
    }
  };
  const clearDetailTimer = () => {
    if (detailTimer !== null) {
      clearTimeout(detailTimer);
      detailTimer = null;
    }
  };

  const finishExitNow = () => {
    clearExitTimer();
    untracked(() => {
      clearDetailTimer();
      detailId.set(null);
      detailClosing.set(false);
      dooming.set(null);
    });
    boardMounted.set(false);
    overlayBlocksPointer.set(false);
  };

  const playEnter = () => {
    void op.stop();
    void ty.stop();
    void sc.stop();
    if (reduceMotion()) {
      op.set(1);
      ty.set(0);
      sc.set(1);
      overlayBlocksPointer.set(false);
      return;
    }
    op.set(0);
    ty.set(-BOARD_LIFT_SHEET);
    sc.set(BOARD_GLASS_SCALE_FROM);
    void Animated.parallel([
      Animated.timing(op, { toValue: 1, duration: DURATION_GLASS_FADE, easing: EASE_GLASS_OUT }),
      Animated.timing(ty, { toValue: 0, duration: DURATION_GLASS_FLOAT, easing: EASE_GLASS_OUT }),
      Animated.timing(sc, { toValue: 1, duration: DURATION_GLASS_FLOAT, easing: EASE_GLASS_OUT }),
    ], { stopTogether: false }).start();
  };

  const playExit = () => {
    void op.stop();
    void ty.stop();
    void sc.stop();
    overlayBlocksPointer.set(true);
    clearExitTimer();
    if (reduceMotion()) {
      finishExitNow();
      return;
    }
    void Animated.parallel([
      Animated.timing(op, { toValue: 0, duration: DURATION_GLASS_SHEET_EXIT, easing: EASE_GLASS_EXIT }),
      Animated.timing(ty, { toValue: BOARD_GLASS_EXIT_LIFT, duration: DURATION_GLASS_SHEET_EXIT, easing: EASE_GLASS_EXIT }),
      Animated.timing(sc, { toValue: BOARD_GLASS_SCALE_FROM, duration: DURATION_GLASS_SHEET_EXIT, easing: EASE_GLASS_EXIT }),
    ], { stopTogether: false }).start();
    exitTimer = setTimeout(() => {
      exitTimer = null;
      finishExitNow();
    }, DURATION_GLASS_SHEET_EXIT);
  };

  const closeBoard = () => {
    if (typeof props.onClose === "function") props.onClose();
    else closePanel();
  };

  // 监听顶栏「调查板」开关：打开立即挂载并播进场，关闭播 150ms 退场后卸载（测试 waitUntil 等 !boardDialog 立即返回）。
  let wasOpen = panel() === "board";
  effect(() => {
    const isOpen = panel() === "board";
    untracked(() => {
      if (isOpen && !wasOpen) {
        clearExitTimer();
        clearDetailTimer();
        detailId.set(null);
        detailClosing.set(false);
        overlayBlocksPointer.set(false);
        boardMounted.set(true);
        playEnter();
      } else if (!isOpen && wasOpen) {
        playExit();
      }
      wasOpen = isOpen;
    });
  });

  const mountEpoch = paletteEpoch();
  const remountedForPalette = lastSheetPaletteEpoch !== -1 && lastSheetPaletteEpoch !== mountEpoch;
  lastSheetPaletteEpoch = mountEpoch;
  untracked(() => {
    if (boardMounted()) {
      if (remountedForPalette) {
        op.set(1);
        ty.set(0);
        sc.set(1);
      } else {
        playEnter();
      }
    }
  });

  cleanup(() => {
    clearExitTimer();
    clearDetailTimer();
    void op.stop();
    void ty.stop();
    void sc.stop();
  });

  const openDetail = (entity: any) => {
    const id = String(entity?.id ?? "");
    if (id === "") return;
    clearDetailTimer();
    detailClosing.set(false);
    detailId.set(id);
    detailSession.update((s) => s + 1);
  };

  const closeDetailImmediate = () => {
    clearDetailTimer();
    detailClosing.set(false);
    detailId.set(null);
  };

  const requestCloseDetail = () => {
    if (detailId() === null || detailClosing()) return;
    detailClosing.set(true);
    clearDetailTimer();
    detailTimer = setTimeout(() => {
      detailTimer = null;
      detailId.set(null);
      detailClosing.set(false);
    }, reduceMotion() ? 0 : DURATION_BOARD_EXIT);
  };

  // 只在调查板打开时绑定 Escape（后于底层编辑器注册、输入框聚焦时也生效）；关闭后解绑，
  // 避免常驻空绑定吞掉编辑器的查找/提案/问答 Escape。
  effect(() => {
    if (panel() !== "board") return;
    return keymap.bind("escape", () => {
      if (stopPolishIfRunning()) return;
      if (hasOpenAppDialog()) return;
      if (dooming() !== null) {
        dooming.set(null);
        return;
      }
      if (detailId() !== null) {
        requestCloseDetail();
        return;
      }
      closeBoard();
    }, { when: "always" });
  });

  const pickTab = (key: string) => {
    closeDetailImmediate();
    setPanelTab(key);
  };

  const pendingCount = () =>
    (boardProposal()?.changes ?? []).filter((change: any, index: number) => {
      const verdict = boardDecisions()[index];
      return verdict === undefined || verdict === "undecided";
    }).length;

  const confirmRemove = () => {
    const target = dooming();
    dooming.set(null);
    if (target === null) return;
    const targetId = String(target?.id ?? "");
    removeBoardEntity(targetId);
    if (detailId() === targetId) closeDetailImmediate();
  };

  return (
    <>
      <If when={boardMounted()}>
        <Overlay
          testID="boardOverlay"
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            width: "100%",
            height: "100%",
            zIndex: 45,
            pointerEvents: overlayBlocksPointer() ? "none" : "box-none",
          }}
        >
          <View
            testID="boardBackdrop"
            role="button"
            accessibilityLabel="关闭调查板"
            onPress={closeBoard}
            style={{
              position: "absolute",
              left: 0,
              top: BOARD_CARD_TOP,
              right: 0,
              bottom: BOARD_DOCK_CLEARANCE,
              backgroundColor: "transparent",
            }}
          />


          <View
            testID="boardTabRail"
            style={{
              position: "absolute",
              right: BOARD_INSET + BOARD_TAB_RAIL_W - TAB_BOOKMARK_EXPANDED_W + TAB_BOOKMARK_POP,
              top: BOARD_CARD_TOP + TAB_RAIL_PAD_Y,
              bottom: BOARD_DOCK_CLEARANCE + TAB_RAIL_PAD_Y,
              width: TAB_BOOKMARK_EXPANDED_W,
              flexDirection: "column",
              alignItems: "flex-start",
              justifyContent: "center",
              gap: 10,
              opacity: op,
              transform: [{ translateY: ty }],
              pointerEvents: overlayBlocksPointer() ? "none" : "auto",
            }}
          >
            <Each of={BOARD_TABS} key={(tab: any) => tab.key}>
              {(tab: any) => (
                <BoardTabButton
                  tabKey={String(tab().key)}
                  label={String(tab().label)}
                  active={() => panelTab() === tab().key}
                  badge={tab().key === "relations" ? pendingCount : undefined}
                  onPick={pickTab}
                />
              )}
            </Each>
          </View>

          <View
            testID="boardDialogMotion"
            style={{
              position: "absolute",
              left: BOARD_INSET + BOARD_TAB_RAIL_W,
              top: BOARD_CARD_TOP,
              right: BOARD_INSET + BOARD_TAB_RAIL_W,
              bottom: BOARD_DOCK_CLEARANCE,
              opacity: op,
              transform: [{ translateY: ty }, { scale: sc }],
            }}
          >
          <View
            testID="boardDialog"
            style={{
              width: "100%",
              height: "100%",
              backgroundColor: isLightPalette() ? BOARD_SHEET_BG : "#000000",
              backdropFilter: isLightPalette() ? "blur(20px)" : "none",
              borderWidth: 1,
              borderColor: isLightPalette() ? "transparent" : DARK_PANEL_BORDER,
              borderRadius: 16,
              boxShadow: isLightPalette() ? SHADOW_MOSAIC_SHEET_LIGHT : SHADOW_MOSAIC_SHEET,
              overflow: "hidden",
              flexDirection: "row",
            }}
          >
            <View
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 0,
                flexDirection: "column",
                paddingTop: 12,
                paddingBottom: 12,
                paddingLeft: 16,
                paddingRight: 16,
              }}
            >
              <If when={panelTab() === "relations"}>
                <RelationsPage onInspect={openDetail} onDelete={(entity: any) => dooming.set(entity)} />
              </If>
              <If when={panelTab() === "world"}>
                <View style={{ flex: 1, minHeight: 0, minWidth: 0, flexDirection: "column" }}>
                  <BoardPageHeader title="世界" actions={<NewCardButton defaultKind="place" onCreated={openDetail} />} />
                  <CardGallery mode="world" onInspect={openDetail} onDelete={(entity: any) => dooming.set(entity)} />
                </View>
              </If>
              <If when={panelTab() === "cast"}>
                <View style={{ flex: 1, minHeight: 0, minWidth: 0, flexDirection: "column" }}>
                  <BoardPageHeader title="角色" actions={<NewCardButton defaultKind="character" onCreated={openDetail} />} />
                  <CardGallery mode="cast" onInspect={openDetail} onDelete={(entity: any) => dooming.set(entity)} />
                </View>
              </If>
              <If when={panelTab() === "items"}>
                <View style={{ flex: 1, minHeight: 0, minWidth: 0, flexDirection: "column" }}>
                  <BoardPageHeader title="物品" actions={<NewCardButton defaultKind="item" onCreated={openDetail} />} />
                  <CardGallery mode="items" onInspect={openDetail} onDelete={(entity: any) => dooming.set(entity)} />
                </View>
              </If>
              <If when={panelTab() === "proposals"}>
                <ProposalsPage />
              </If>
              <If when={panelTab() === "overview"}>
                <OverviewPage />
              </If>
              <If when={panelTab() === "versions"}>
                <VersionsPage />
              </If>
              <If when={panelTab() === "writingStyle"}>
                <WritingStylesPage />
              </If>
            </View>

            

            {/* 详情抽屉挂在 boardDialog 直接子级：贴调查板左缘浮出，盖在书签轨左缘与当前页之上。 */}
            <Each
              of={detailId() === null ? [] : [{ id: detailId() as string, s: detailSession() }]}
              key={(d: any) => d.s}
            >
              {(d: any) => (
                <EntityDetailPage
                  entityId={String(d().id)}
                  closing={detailClosing()}
                  onClose={requestCloseDetail}
                />
              )}
            </Each>
          </View>
          <If when={isLightPalette()}><GradientRingImage testID="boardDialogGradRing" radii={[16, 16, 16, 16]} /></If>
          </View>
        </Overlay>
      </If>

      <NewCardHost />

      <If when={dooming() !== null}>
        <ConfirmDialog
          testID="deleteCardDialog"
          open={true}
          title={`删除「${dooming()?.name ?? ""}」？`}
          confirmLabel="删除"
          cancelLabel="取消"
          onConfirm={confirmRemove}
          onCancel={() => dooming.set(null)}
        />
      </If>
    </>
  );
}

export default BoardSheet;
