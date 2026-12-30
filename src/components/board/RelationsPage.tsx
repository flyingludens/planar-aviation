/**
 * 关系网页：聚焦/视角选择、检查本章与梳理、内存提案逐条审查与软木点画布。
 *
 * 布局与原版 board.css.js .st-mosaic-board 一致：标题行（40 高、下距 8）固定在上，提案审查区紧贴标题下方固定可见；
 * 检查/梳理/写入的错误与提示统一走底部发丝线思考位（不在这里重复画）。画布吃剩余高度，连线与点阵按画布实测宽高 1:1 绘制。
 * 卡片悬停右上角 ⋯ 菜单的「删除」交由外层统一弹 deleteCardDialog 确认后再删。
 */
import type {
  GestureResponderEvent,
  JSX,
  MouseEvent as NshMouseEvent,
  PanEvent,
  PinchEvent as NshPinchEvent,
  WheelEvent as NshWheelEvent,
} from "nsh";
import { dotGridUri } from "../canvas-svgs";
import { View, Scroll, Image, Text, keymap, signal, cleanup, AnimatedValue, effect, untracked } from "nsh";
import { FdButton, FdSelect } from "fang-material-style-nsh";
import { ActionMenu } from "../ui-buttons";
import { CANVAS_PLATE_BG, CANVAS_POPOVER_BG, cardHoverBorderGradient, cardHoverShadow , isLightPalette } from "../ui-tokens";
import { AppInput } from "../app-input";
import {
  ACCENT,
  ERROR,
  INK_PRIMARY,
  UI_FONT,
  INK_SECONDARY,
  INK_TERTIARY,
  POSITIVE,
  STATE_TRANSITION,
} from "../ui-tokens";
import { NewCardButton } from "./NewCardDialog";
import { createBoardSpotMotion, type SpotPoint } from "./board-spot-motion";
import { BoardPageHeader } from "./BoardPageHeader";
import { PIN_URI, ARROW_URI, ARROW_SELECTED_URI } from "../canvas-svgs";
import {
  boardSpots,
  computeEdgeSpecs,
  resolveDisplacement,
  snapToGrid,
  treeSpots,
  panBoardViewport,
  scaleBoardViewport,
  hiddenDashBars,
  BOARD_THREAD_COLOR,
  BOARD_THREAD_SELECTED_COLOR,
  BOARD_THREAD_W,
  BOARD_THREAD_PICKED_W,
  zoomBoardViewport,
  BOARD_CANVAS_W,
  BOARD_CANVAS_H,
  BOARD_DRAG_THRESHOLD,
  BOARD_ZOOM_MIN,
  BOARD_ZOOM_MAX,
  BOARD_WORLD_W,
  BOARD_WORLD_H,
  BOARD_DOT_STEP,
  BOARD_DOT_COLOR,
  BOARD_WALL_BG,
  CARD_W,
  CARD_H,
  PIN_Y,
  PIN_SIZE,
  CANVAS_CARD_BG,
  CANVAS_CARD_EDGE,
  CANVAS_CARD_RADIUS,
  CANVAS_INITIAL_COLOR,
  type Box,
} from "./board-layout";
import {
  OP_LABELS,
  SOURCE_LABELS,
  kindLabelOf,
  nameOfEntity,
  timeOf,
} from "./board-shared";
import {
  book,
  boardProposal,
  boardDecisions,
  boardBusy,
  setBoardDecision,
  applyBoardProposalDecision,
  runMosaicCheck,
  runMosaicRelate,
  notify,
  readPortrait,
  removeBoardEntity,
  updateMosaic,
  boardViewport,
  setBoardViewport,
  boardFocusId,
  setBoardFocusId,
  boardViewKind,
  setBoardViewKind,
  flushBoardViewSave,
} from "../../store";

export function RelationsPage(props: {
  onInspect: (entity: any) => void;
  onDelete?: (entity: any) => void;
}): JSX.Element {
  const focusId = boardFocusId;
  const viewKind = boardViewKind;
  const canvasW = signal(BOARD_CANVAS_W);
  const canvasH = signal(BOARD_CANVAS_H);
  const nameEdits = signal<Record<number, string>>({});
  const portraitUris = signal<Record<string, string>>({});
  const hoveredCard = signal<string>("");
  const menuOpen = signal<string>("");
  const pickedEdge = signal<string>("");
  /** 每张卡的平滑显示位置信号（在卡片 Each 所有者作用域内创建），卡片、图钉与连线共用。 */
  const spotMotions = new Map<string, () => SpotPoint>();
  /** 拖拽中的卡片与位移；松手前只改显示，松手才写书。 */
  const drag = signal<{ id: string; startX: number; startY: number; dx: number; dy: number; moved: boolean } | null>(null);
  /** 画布视角（平移与缩放）：只改观察位置不写书稿，按原版持久化到 mosaicViewport 存储。 */
  const viewport = boardViewport;
  const panning = signal(false);
  const panStart = signal<{ x: number; y: number; startX: number; startY: number } | null>(null);
  /** 拖完后的松手还会补发一次点击；这一标记只吞掉紧随其后的那一次。 */
  const suppressPress = signal("");

  const entities = () => book()?.mosaic?.entities ?? [];
  const edges = () => book()?.mosaic?.edges ?? [];
  const chapterTitleOf = (id: string) => (book()?.chapters ?? []).find((chapter: any) => chapter?.id === id)?.title ?? "";

  const drawnIds = () => {
    const focus = focusId();
    if (focus === "") return new Set(entities().map((row: any) => row?.id));
    const ids = new Set<string>([focus]);
    for (const edge of edges()) {
      if (edge?.retired === true) continue;
      if (String(edge?.from) === focus) ids.add(String(edge?.to));
      if (String(edge?.to) === focus) ids.add(String(edge?.from));
    }
    return ids;
  };

  const visibleEntities = () =>
    entities().filter((entity: any) => {
      if (!drawnIds().has(entity?.id)) return false;
      if (viewKind() === "character" && entity?.kind !== "character") return false;
      if (viewKind() === "card" && entity?.kind === "character") return false;
      return true;
    });

  const visibleEdges = () => {
    const drawn = new Set(visibleEntities().map((row: any) => row?.id));
    return edges().filter((edge: any) => edge?.retired !== true && drawn.has(edge?.from) && drawn.has(edge?.to));
  };

  effect(() => {
    const list = visibleEntities().map((card: any) => `${card?.id}:${card?.portrait ?? ""}`).join("|");
    untracked(() => {
      if (list === "") return;
      for (const card of visibleEntities()) {
        const id = String(card?.id);
        const path = String(card?.portrait ?? "");
        if (path === "") continue;
        if (portraitUris()[id] !== undefined) continue;
        void readPortrait(path).then((uri: string) => {
          portraitUris.update((prev) => (prev[id] !== undefined ? prev : { ...prev, [id]: uri }));
        }).catch(() => {});
      }
    });
  });

  const runCheck = () => {
    void (async () => {
      try {
        const result = await runMosaicCheck();
        if (result.notice !== "") notify(result.notice, result.ok ? "info" : "error");
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure ?? "检查失败"), "error");
      }
    })();
  };

  const runRelate = () => {
    void (async () => {
      try {
        const result = await runMosaicRelate();
        if (result.notice !== "") notify(result.notice, result.ok ? "info" : "error");
      } catch (failure) {
        notify(failure instanceof Error ? failure.message : String(failure ?? "梳理失败"), "error");
      }
    })();
  };

  const proposal = () => boardProposal();
  const decisions = () => boardDecisions();

  const setChangeName = (index: number, value: string) => {
    nameEdits.update((prev) => ({ ...prev, [index]: value }));
  };

  const apply = () => {
    void (async () => {
      const current = proposal();
      if (current === null || current === undefined) return;
      const selected = (current.changes ?? [])
        .map((change: any, index: number) => ({ ...change, name: nameEdits()[index] ?? change?.name }))
        .filter((change: any, index: number) => decisions()[index] === "accepted");
      const result = await applyBoardProposalDecision(selected, current);
      void result;
    })().catch(() => {});
  };

  const opName = (op: string) => OP_LABELS[op] ?? op;

  const detailOf = (change: any): string => {
    const edgesList = edges();
    const nameOf = (id: string) => nameOfEntity(entities(), String(id ?? ""));
    switch (change?.op) {
      case "entity.upsert":
        return [kindLabelOf(change?.kind), change?.summary, change?.description]
          .filter((part: any) => typeof part === "string" && part !== "")
          .join("：");
      case "edge.upsert": {
        const newKind = change?.truth?.kind ?? "";
        const edge = edgesList.find((row: any) => row?.from === change?.from && row?.to === change?.to)
          ?? (change?.edgeId !== undefined && change?.edgeId !== null
            ? edgesList.find((row: any) => row?.id === change?.edgeId)
            : undefined);
        return edge === undefined
          ? `${nameOf(String(change?.from ?? ""))} — ${nameOf(String(change?.to ?? ""))}：${newKind}`
          : `${nameOf(String(change?.from ?? ""))} — ${nameOf(String(change?.to ?? ""))}：${edge?.truth?.kind ?? ""} → ${newKind}`;
      }
      case "belief.add":
        return `${nameOf(String(change?.holderId ?? ""))}：${change?.kind}${change?.note ? `（${change.note}）` : ""}`;
      case "status.add":
      case "status.remove":
        return `${nameOf(String(change?.entityId ?? ""))}：${change?.label ?? ""}`;
      case "edge.retire":
        return change?.reason ?? "";
      default:
        return JSON.stringify(change);
    }
  };

  const proposalMeta = () => {
    const current = proposal();
    if (current === null || current === undefined) return "";
    return [
      SOURCE_LABELS[String(current.source ?? "")] ?? String(current.source ?? ""),
      chapterTitleOf(String(current.sourceChapterId ?? "")),
      timeOf(current.at),
    ].filter((part) => part !== "").join(" · ");
  };

  const hasChangeLeft = () => (proposal()?.changes ?? []).some((change: any, index: number) => decisions()[index] !== "accepted");
  const hasAccepted = () => (proposal()?.changes ?? []).some((change: any, index: number) => decisions()[index] === "accepted");

  const visibleList = (): any[] => visibleEntities();
  /** 存储位（没有 layout 的卡分配空位），与聚焦时的树形显示位分开。落位要写回这里。 */
  const storedSpots = (): Map<string, { x: number; y: number }> => boardSpots(entities()) as Map<string, { x: number; y: number }>;
  const restingSpots = (): Map<string, { x: number; y: number }> => {
    const stored = storedSpots();
    const tree = treeSpots(focusId(), entities(), edges());
    const out = new Map<string, { x: number; y: number }>();
    for (const entity of entities()) {
      const id = String(entity?.id ?? "");
      const at = (focusId() !== "" ? tree.get(id) : undefined) ?? stored.get(id) ?? { x: 24, y: 24 };
      out.set(id, snapToGrid(at.x, at.y));
    }
    return out;
  };
  const landingOf = (): { x: number; y: number } | null => {
    const live = drag();
    if (live === null || !live.moved) return null;
    const base = storedSpots().get(live.id) ?? { x: 24, y: 24 };
    return snapToGrid(base.x + live.dx, base.y + live.dy);
  };
  /** 让位的预览与松手写入共用，保证落点一致。 */
  const displacedSpots = (): Map<string, { x: number; y: number }> => {
    const live = drag();
    const landing = landingOf();
    if (live === null || landing === null) return new Map();
    return resolveDisplacement({ entities: entities(), claimantId: live.id, landing, resting: restingSpots() });
  };
  const liveSpotOf = (id: string): { x: number; y: number } => {
    const resting = restingSpots().get(id) ?? { x: 24, y: 24 };
    const pushed = displacedSpots().get(id);
    const base = pushed ?? resting;
    const live = drag();
    if (live === null || live.id !== id) return base;
    return { x: base.x + live.dx, y: base.y + live.dy };
  };
  /** 画面实际绘制的位置：被挤开的卡走短缓动滑向新格，正在拖的卡直接跟手；连线与图钉读同一位置不脱节。 */
  const renderedSpotOf = (id: string): SpotPoint => {
    const motion = spotMotions.get(id);
    return motion !== undefined ? motion() : liveSpotOf(id);
  };
  const cardBoxes = (): Box[] => visibleList().map((e: any) => {
    const sp = renderedSpotOf(String(e.id));
    return { id: String(e.id), x: sp.x, y: sp.y, w: CARD_W, h: CARD_H };
  });
  const rawEdges = () => visibleEdges().map((e: any) => {
    const from = renderedSpotOf(String(e.from));
    const to = renderedSpotOf(String(e.to));
    return {
      key: String(e.id),
      fromId: String(e.from),
      toId: String(e.to),
      start: { x: from.x + CARD_W / 2, y: from.y + PIN_Y },
      end: { x: to.x + CARD_W / 2, y: to.y + PIN_Y },
      label: String(e?.truth?.kind ?? "") || "未命名",
    };
  });
  const edgeSpecs = () => computeEdgeSpecs(rawEdges(), cardBoxes());
  cleanup(flushBoardViewSave);

  // 持久化恢复的聚焦对象若已不在当前书里，退回「全部」而不是留下空画布。
  effect(() => {
    const f = focusId();
    const list = entities();
    if (f !== "" && !list.some((row: any) => String(row?.id ?? "") === f)) untracked(() => setBoardFocusId(""));
  });

  effect(() => {
    focusId();
    viewKind();
    untracked(() => { pickedEdge.set(""); drag.set(null); });
  });

  const finishDrag = (id: string, dx: number, dy: number, cancelled: boolean): void => {
    drag.set(null);
    if (cancelled || Math.hypot(dx, dy) <= BOARD_DRAG_THRESHOLD) return;
    suppressPress.set(id);
    const base = storedSpots().get(id) ?? { x: 24, y: 24 };
    const landing = snapToGrid(base.x + dx, base.y + dy);
    const shoved = resolveDisplacement({ entities: entities(), claimantId: id, landing, resting: restingSpots() });
    const mosaic = book()?.mosaic;
    if (mosaic === null || mosaic === undefined || !Array.isArray(mosaic.entities)) return;
    pickedEdge.set("");
    updateMosaic({
      ...mosaic,
      entities: mosaic.entities.map((entity: any) => {
        const entityId = String(entity?.id ?? "");
        if (entityId === id) return { ...entity, layout: landing };
        const spot = shoved.get(entityId);
        return spot === undefined ? entity : { ...entity, layout: spot };
      }),
    });
  };

  /** 拖动中的卡片按表面坐标移动；鼠标按下期间没有移动事件，触摸通道同时覆盖鼠标拖拽。 */
  const moveCardTo = (pageX: number, pageY: number): void => {
    const live = drag();
    if (live === null) return;
    const zoom = viewport().zoom;
    const dx = (pageX - live.startX) / zoom;
    const dy = (pageY - live.startY) / zoom;
    const moved = live.moved || Math.hypot(dx, dy) * zoom > BOARD_DRAG_THRESHOLD;
    drag.set({ ...live, dx, dy, moved });
  };

  const onCardMouseMove = (e: NshMouseEvent): void => {
    if (e.pressedButton !== "left") return;
    moveCardTo(e.pagePosition.x, e.pagePosition.y);
  };

  const onCanvasPanStart = (e: PanEvent): void => {
    if (drag() !== null) return;
    const vp = viewport();
    panStart.set({ x: vp.x, y: vp.y, startX: e.origin.x, startY: e.origin.y });
    panning.set(true);
  };

  const moveCanvasTo = (pageX: number, pageY: number): void => {
    const pan = panStart();
    if (pan === null) return;
    const vp = viewport();
    setBoardViewport({ ...vp, x: pan.x + pageX - pan.startX, y: pan.y + pageY - pan.startY });
  };

  const onCanvasMouseMove = (e: NshMouseEvent): void => {
    if (e.pressedButton !== "left") return;
    moveCanvasTo(e.pagePosition.x, e.pagePosition.y);
  };

  const onCanvasPanEnd = (e: PanEvent): void => {
    const pan = panStart();
    panStart.set(null);
    panning.set(false);
    if (pan === null || e.cancelled) return;
    const vp = viewport();
    // PanEvent 缺失时（有些后端只报结束），用终点位移补齐。
    if (vp.x === pan.x && vp.y === pan.y) {
      setBoardViewport({ ...vp, x: pan.x + e.translation.x, y: pan.y + e.translation.y });
    }
  };

  const onCanvasWheel = (e: NshWheelEvent): void => {
    const perUnit = e.deltaMode === "lines" ? 16 : 1;
    const dx = e.delta.x * perUnit;
    const dy = e.delta.y * perUnit;
    const vp = viewport();
    if (!e.modifiers.control && !e.modifiers.platform) {
      setBoardViewport(panBoardViewport(vp, dx, dy));
      return;
    }
    setBoardViewport(zoomBoardViewport({ viewport: vp, pointerX: e.position.x, pointerY: e.position.y, deltaY: dy }));
  };

  // 以画布内一点为锚按倍数缩放：pinch 传 1 + e.delta，按钮与键盘快捷键传固定步进，复位缩放传 1/vp.zoom。
  const applyScaleFactor = (factor: number, px?: number, py?: number): void => {
    const vp = viewport();
    setBoardViewport(scaleBoardViewport({
      viewport: vp,
      pointerX: px ?? canvasW() / 2,
      pointerY: py ?? canvasH() / 2,
      factor: Math.max(0.05, factor),
    }));
  };

  // macOS/Linux 原生后端的触控板捏合走 onPinch（不转成 Ctrl+滚轮），这里以手指位置为锚缩放。
  const onCanvasPinch = (e: NshPinchEvent): void => {
    if (e.phase === "end" || e.delta === 0) return;
    applyScaleFactor(1 + e.delta, e.position.x, e.position.y);
  };

  keymap.bind("mod+plus", () => applyScaleFactor(1.2), { when: "always" });
  keymap.bind("mod+minus", () => applyScaleFactor(1 / 1.2), { when: "always" });
  keymap.bind("mod+0", () => applyScaleFactor(1 / viewport().zoom), { when: "always" });

  const edgeDetail = (): JSX.Element | null => {
    const edge = edges().find((row: any) => String(row?.id ?? "") === pickedEdge());
    if (edge === undefined) return null;
    const nameOf = (id: string): string => nameOfEntity(entities(), id);
    const truth = edge.truth ?? {};
    const beliefs = Array.isArray(edge.beliefs) ? edge.beliefs : [];
    const note = String(truth.note ?? "");
    return (
      <View
        testID="boardEdgeDetail"
        style={{
          position: "absolute",
          right: 16,
          top: 16,
          width: 280,
          padding: 12,
          gap: 6,
          borderRadius: 10,
          borderWidth: 0.5,
          borderColor: CANVAS_CARD_EDGE,
          backgroundColor: CANVAS_POPOVER_BG,
          zIndex: 20,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 13, lineHeight: 20, fontWeight: 400, color: INK_PRIMARY }}>
            {`${nameOf(String(edge.from ?? ""))} → ${nameOf(String(edge.to ?? ""))}`}
          </Text>
          <FdButton
            testID="boardEdgeClose"
            variant="text"
            compact
            accessibilityLabel="关闭关系详情"
            onPress={() => pickedEdge.set("")}
          >
            关闭
          </FdButton>
        </View>
        <Text style={{ fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>
          {String(truth.kind ?? "") || "未命名关系"}
        </Text>
        <If when={note !== ""}>
          <Text style={{ fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>{note}</Text>
        </If>
        <If when={beliefs.length > 0}>
          <Text style={{ fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>
            {`相信这条关系的人：${beliefs.map((belief: any) => nameOf(String(belief?.holderId ?? ""))).join("、")}`}
          </Text>
        </If>
      </View>
    );
  };

  return (
    <View testID="relationsPage" style={{ flex: 1, minHeight: 0, minWidth: 0, flexDirection: "column" }}>
      <BoardPageHeader
        title="关系"
        actions={
          <>
            <View style={{ width: 182, height: 28, flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <Text testID="relationsFocusLabel" style={{ fontFamily: UI_FONT, numberOfLines: 1, width: 32, flexShrink: 0, fontSize: 13, lineHeight: 18, fontWeight: 400, color: INK_PRIMARY }}>聚焦</Text>
              <View style={{ width: 142, height: 28, minWidth: 0, justifyContent: "center" }}>
                <FdSelect
                  testID="mosaic-focus-select"
                  label="聚焦"
                  variant="filled"
                  placeholder="全部"
                  value={focusId()}
                  onChange={({ value }) => setBoardFocusId(value ?? "")}
                  options={[{ value: "", label: "全部" }, ...entities().map((row: any) => ({ value: String(row?.id ?? ""), label: String(row?.name ?? "") }))]}
                />
              </View>
            </View>
            <View style={{ width: 182, height: 28, flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <Text testID="relationsViewLabel" style={{ fontFamily: UI_FONT, numberOfLines: 1, width: 32, flexShrink: 0, fontSize: 13, lineHeight: 18, fontWeight: 400, color: INK_PRIMARY }}>视角</Text>
              <View style={{ width: 142, height: 28, minWidth: 0, justifyContent: "center" }}>
                <FdSelect
                  testID="mosaic-view-select"
                  label="视角"
                  variant="filled"
                  value={viewKind()}
                  onChange={({ value }) => setBoardViewKind(value ?? "character")}
                  options={[
                    { value: "all", label: "全部" },
                    { value: "character", label: "人物" },
                    { value: "card", label: "物品与设定" },
                  ]}
                />
              </View>
            </View>
            <FdButton
              testID="mosaic-check"
              variant="text"
              compact
              disabled={boardBusy()}
              onPress={runCheck}
            >
              检查本章
            </FdButton>
            <FdButton
              testID="mosaic-relate"
              variant="text"
              compact
              disabled={boardBusy()}
              onPress={runRelate}
            >
              梳理
            </FdButton>
            <NewCardButton defaultKind="character" onCreated={(entity: any) => props.onInspect(entity)} />
          </>
        }
      />

      <If when={proposal() !== null && proposal() !== undefined}>
        <View
          style={{
            flexDirection: "column",
            gap: 8,
            flexShrink: 0,
            maxHeight: 250,
            marginBottom: 8,
            minWidth: 0,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, height: 32, flexShrink: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0, flex: 1 }}>
              <Text style={{ numberOfLines: 1, fontSize: 13, lineHeight: 18, fontWeight: 400, color: INK_PRIMARY, flexShrink: 0 }}>本章提案</Text>
              <Text style={{ numberOfLines: 1, fontSize: 12, lineHeight: 18, color: INK_TERTIARY, flexShrink: 1 }}>{proposalMeta()}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <If when={hasChangeLeft()}>
                <FdButton
                  testID="proposal-accept-all"
                  variant="text"
                  compact
                  onPress={() => {
                    const total = (proposal()?.changes ?? []).length;
                    for (let i = 0; i < total; i += 1) setBoardDecision(i, "accepted");
                  }}
                >
                  全部采纳
                </FdButton>
              </If>
              <If when={hasAccepted()}>
                <FdButton testID="proposal-apply" variant="filled" compact disabled={boardBusy()} onPress={apply}>
                  写入
                </FdButton>
              </If>
            </View>
          </View>

          <Scroll testID="proposalReviewScroll" style={{ flexShrink: 1, minHeight: 0, maxHeight: 206 }}>
            <View style={{ flexDirection: "column", gap: 8, minWidth: 0 }}>
              <Each of={proposal()?.changes ?? []} key={(change: any) => JSON.stringify(change)}>
                {(change: any, index: any) => {
                  const verdict = (): string => decisions()[index()] ?? "undecided";
                  return (
                    <View
                      testID="mosaic-proposal-card"
                      style={{
                        flexDirection: "column",
                        gap: 4,
                        borderRadius: 10,
                        borderWidth: 0.5,
                        borderColor: verdict() === "accepted" ? ACCENT : CANVAS_CARD_EDGE,
                        backgroundColor: CANVAS_CARD_BG,
                        padding: 8,
                        minWidth: 0,
                        opacity: verdict() === "rejected" ? 0.55 : 1,
                        ...STATE_TRANSITION,
                      }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
                        <Text style={{ numberOfLines: 1, fontSize: 13, lineHeight: 18, fontWeight: 400, color: INK_PRIMARY, flexShrink: 0 }}>
                          {opName(String(change().op ?? ""))}
                        </Text>
                        <If when={verdict() === "accepted"}>
                          <Text style={{ fontSize: 12, lineHeight: 18, color: INK_PRIMARY, flexShrink: 0 }}>已采纳</Text>
                        </If>
                        <If when={verdict() === "rejected"}>
                          <Text style={{ fontSize: 12, lineHeight: 18, color: INK_PRIMARY, flexShrink: 0 }}>已驳回</Text>
                        </If>
                        <View style={{ flex: 1, minWidth: 4 }} />
                        <FdButton
                          testID={`proposal-accept-${index()}`}
                          variant="text"
                          compact
                          accessibilityLabel="采纳"
                          onPress={() => setBoardDecision(index(), verdict() === "accepted" ? "undecided" : "accepted")}
                        >
                          采纳
                        </FdButton>
                        <FdButton
                          testID={`proposal-reject-${index()}`}
                          variant="text"
                          compact
                          accessibilityLabel="驳回"
                          onPress={() => setBoardDecision(index(), verdict() === "rejected" ? "undecided" : "rejected")}
                        >
                          驳回
                        </FdButton>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ numberOfLines: 1, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>{detailOf(change())}</Text>
                        </View>
                        <If when={change().op === "entity.upsert"}>
                          <View style={{ width: 260, flexShrink: 0 }}>
                            <AppInput
                              testID={`proposal-name-${index()}`}
                              value={nameEdits()[index()] ?? String(change().name ?? "")}
                              onChange={({ value }) => setChangeName(index(), value)}
                            />
                          </View>
                        </If>
                      </View>
                    </View>
                  );
                }}
              </Each>
            </View>
          </Scroll>
        </View>
      </If>

      {/* 画布：空白处拖动或双指滚动平移，触控板捏合、Ctrl/⌘+滚轮或 ⌘±/⌘0 缩放；视角持久化恢复，卡片拖动松手才写盘。 */}
      <View
        testID="boardCanvas"
        role="group"
        accessibilityLabel="关系画布"
        accessibilityValue={{ text: `${Math.round(viewport().zoom * 100)}%` }}
        onLayout={(e: { bounds: { size: { width: number; height: number } } }) => {
          const w = Math.round(e.bounds.size.width);
          const h = Math.round(e.bounds.size.height);
          if (w > 0 && canvasW() !== w) canvasW.set(w);
          if (h > 0 && canvasH() !== h) canvasH.set(h);
        }}
        onPanStart={onCanvasPanStart}
        onPanEnd={onCanvasPanEnd}
        onMouseMove={onCanvasMouseMove}
        onTouchMove={(e: GestureResponderEvent) => moveCanvasTo(e.pageX, e.pageY)}
        onWheel={onCanvasWheel}
        onPinch={onCanvasPinch}
        onPress={() => { pickedEdge.set(""); }}
        style={{
          position: "relative",
          flex: 1,
          minHeight: 0,
          width: "100%",
          backgroundColor: BOARD_WALL_BG,
          overflow: "hidden",
          cursor: panning() ? "grabbing" : "grab",
        }}
      >
        <Image accessibilityElementsHidden
          testID="boardDots"
          src={dotGridUri({
            width: canvasW(),
            height: canvasH(),
            step: BOARD_DOT_STEP * viewport().zoom,
            color: BOARD_DOT_COLOR,
            radius: 1,
            originX: ((viewport().x % (BOARD_DOT_STEP * viewport().zoom)) + BOARD_DOT_STEP * viewport().zoom) % (BOARD_DOT_STEP * viewport().zoom),
            originY: ((viewport().y % (BOARD_DOT_STEP * viewport().zoom)) + BOARD_DOT_STEP * viewport().zoom) % (BOARD_DOT_STEP * viewport().zoom),
          })}
          style={{ position: "absolute", left: 0, top: 0, width: canvasW(), height: canvasH(), pointerEvents: "none" }}
        />

        <View
          testID="boardWorld"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: BOARD_WORLD_W,
            height: BOARD_WORLD_H,
            transform: [
              { translateX: viewport().x },
              { translateY: viewport().y },
              { scale: viewport().zoom },
            ],
            transformOrigin: "0px 0px",
          }}
        >
          <If when={landingOf() !== null}>
            <View
              testID="boardDropTarget"
              style={{
                position: "absolute",
                left: landingOf()?.x ?? 0,
                top: landingOf()?.y ?? 0,
                width: CARD_W,
                height: CARD_H,
                borderWidth: 1,
                borderColor: ACCENT,
                borderRadius: CANVAS_CARD_RADIUS,
                pointerEvents: "none",
                zIndex: 1,
              }}
            />
          </If>
          {/* 底层连线与箭头：原生 View 细条与卡片、标签同帧更新，卡片盖在线上遮住两端（原版 .st-mosaic-wires）。 */}
          <Each of={edgeSpecs()} key={(s: any) => s.key}>
            {(s: any) => {
              const wireW = () => (pickedEdge() === s().key ? BOARD_THREAD_PICKED_W : BOARD_THREAD_W);
              const wireLen = () => Math.hypot(s().end.x - s().start.x, s().end.y - s().start.y);
              const picked = () => pickedEdge() === s().key;
              return (
                <>
                  <View
                    testID={`boardWire-${s().key}`}
                    style={{
                      position: "absolute",
                      left: s().start.x,
                      top: s().start.y - wireW() / 2,
                      width: wireLen(),
                      height: wireW(),
                      backgroundColor: picked() ? BOARD_THREAD_SELECTED_COLOR : BOARD_THREAD_COLOR,
                      borderRadius: wireW() / 2,
                      transform: [{ rotate: `${s().angle}deg` }],
                      transformOrigin: "left center",
                      pointerEvents: "none",
                      zIndex: picked() ? 3 : 2,
                    }}
                  />
                  <View
                    testID={`boardArrow-${s().key}`}
                    style={{
                      position: "absolute",
                      left: s().arrowX - 10,
                      top: s().arrowY - 10,
                      width: 20,
                      height: 20,
                      transform: [{ rotate: `${s().angle}deg` }],
                      transformOrigin: "center center",
                      pointerEvents: "none",
                      zIndex: picked() ? 3 : 2,
                    }}
                  >
                    <Image accessibilityElementsHidden src={picked() ? ARROW_SELECTED_URI : ARROW_URI} style={{ width: 20, height: 20, pointerEvents: "none" }} />
                  </View>
                </>
              );
            }}
          </Each>

          <Each of={visibleList()} key={(card: any) => String(card.id)}>
            {(card: any) => {
              const id = () => String(card().id);
              const spot = () => liveSpotOf(id());
              const renderPos = createBoardSpotMotion(spot, () => drag()?.id === id());
              spotMotions.set(id(), renderPos);
              const photo = () => portraitUris()[id()];
              const hasPhoto = () => {
                const uri = photo();
                return uri !== undefined && uri !== "";
              };
              const isHovered = () => hoveredCard() === id();
              const dragging = () => drag()?.id === id() && drag()?.moved === true;
              const onPanStartCard = (e: PanEvent) => {
                suppressPress.set("");
                drag.set({ id: id(), startX: e.origin.x, startY: e.origin.y, dx: 0, dy: 0, moved: false });
              };
              const onPanEndCard = (e: PanEvent) => {
                const zoom = viewport().zoom;
                finishDrag(id(), e.translation.x / zoom, e.translation.y / zoom, e.cancelled);
              };
              const onDeleteCard = () => {
                const target = card();
                if (typeof props.onDelete === "function") props.onDelete(target);
                else removeBoardEntity(String(target.id));
              };
              return (
                <View
                  testID={`boardNode-${card().id}`}
                  role="button"
                  accessibilityLabel={String(card().name ?? "")}
                  onMouseEnter={() => hoveredCard.set(id())}
                  onMouseLeave={() => hoveredCard.set("")}
                  onPanStart={onPanStartCard}
                  onPanEnd={onPanEndCard}
                  onMouseMove={onCardMouseMove}
                  onTouchMove={(e: GestureResponderEvent) => {
                    if (drag()?.id === id()) moveCardTo(e.pageX, e.pageY);
                  }}
                  onPress={() => {
                    if (suppressPress() === id()) { suppressPress.set(""); return; }
                    props.onInspect(card());
                  }}
                  style={{
                    position: "absolute",
                    left: renderPos().x,
                    top: renderPos().y,
                    width: CARD_W,
                    height: CARD_H,
                    padding: 1,
                    backgroundColor: (isHovered() || dragging()) && isLightPalette() ? "transparent" : ((isHovered() || dragging()) ? "rgba(242,242,243,0.32)" : CANVAS_CARD_EDGE),
                    backgroundImage: isHovered() || dragging() ? (isLightPalette() ? cardHoverBorderGradient() : "none") : "none",
                    boxShadow: isLightPalette() && (isHovered() || dragging()) ? cardHoverShadow() : undefined,
                    borderRadius: CANVAS_CARD_RADIUS,
                    overflow: "hidden",
                    cursor: dragging() ? "grabbing" : "pointer",
                    userSelect: "none",
                    ...STATE_TRANSITION,
                    zIndex: dragging() ? 8 : 5,
                  }}
                >
                  <View
                    testID={`boardNodeSurface-${card().id}`}
                    style={{
                      flex: 1, width: "100%", height: "100%", position: "relative",
                      borderRadius: CANVAS_CARD_RADIUS - 1, backgroundColor: CANVAS_CARD_BG,
                      overflow: "hidden",
                    }}
                  >
                  <If when={hasPhoto()}>
                    <Image accessibilityElementsHidden src={String(photo())} style={{ position: "absolute", left: 0, top: 0, width: CARD_W, height: CARD_H, objectFit: "cover" }} />
                  </If>
                  <If when={!hasPhoto()}>
                    <View
                      style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        right: 0,
                        bottom: 0,
                        alignItems: "center",
                        justifyContent: "center",
                        pointerEvents: "none",
                      }}
                    >
                      <Text style={{ fontSize: 48, lineHeight: 48, fontWeight: 400, color: CANVAS_INITIAL_COLOR }}>
                        {String(card().name ?? "").trim().slice(0, 1)}
                      </Text>
                    </View>
                  </If>
                  <View
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: 46,
                      backgroundColor: CANVAS_CARD_BG,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderTopWidth: 0.5,
                      borderTopColor: CANVAS_CARD_EDGE,
                      flexDirection: "column",
                      justifyContent: "center",
                      pointerEvents: "none",
                    }}
                  >
                    <Text style={{ numberOfLines: 1, fontSize: 13, lineHeight: 20, fontWeight: 400, color: INK_PRIMARY }}>
                      {String(card().name ?? "")}
                    </Text>
                    <Text style={{ numberOfLines: 1, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>
                      {card().kind === "character" ? String(card().role || "未命名") : String(card().summary || kindLabelOf(card().kind))}
                    </Text>
                  </View>
                  <ActionMenu
                    triggerTestID={`cardMenu-${card().id}`}
                    triggerLabel="更多操作"
                    open={menuOpen() === id()}
                    onOpenChange={({ open: next }: { open: boolean }) => menuOpen.set(next ? id() : "")}
                    triggerOpacity={isHovered() || menuOpen() === id() ? 1 : 0}
                    style={{ position: "absolute", top: 8, right: 8, zIndex: 3 }}
                    items={[
                      { label: "编辑", testID: `cardEdit-${card().id}`, onSelect: () => props.onInspect(card()) },
                      { label: "删除", testID: `cardDelete-${card().id}`, danger: true, onSelect: onDeleteCard },
                    ]}
                  />
                  </View>

                </View>
              );
            }}
          </Each>

          {/* 穿第三卡遮挡段的虚线层：短划小 View 画在卡片上方，opacity 与短划节奏按原版 2 6 / 0.45。 */}
          <Each of={hiddenDashBars(edgeSpecs())} key={(bar: any) => bar.key}>
            {(bar: any) => (
              <View
                style={{
                  position: "absolute",
                  left: bar().cx - bar().length / 2,
                  top: bar().cy - BOARD_THREAD_W / 2,
                  width: bar().length,
                  height: BOARD_THREAD_W,
                  borderRadius: BOARD_THREAD_W / 2,
                  backgroundColor: BOARD_THREAD_COLOR,
                  opacity: 0.45,
                  transform: [{ rotate: `${bar().angle}deg` }],
                  transformOrigin: "center center",
                  pointerEvents: "none",
                  zIndex: 10,
                }}
              />
            )}
          </Each>

          <Each of={edgeSpecs()} key={(s: any) => s.key}>
            {(s: any) => {
              const length = () => Math.hypot(s().end.x - s().start.x, s().end.y - s().start.y);
              const angle = () => Math.atan2(s().end.y - s().start.y, s().end.x - s().start.x) * 180 / Math.PI;
              const picked = () => pickedEdge() === String(s().key);
              return (
                <>
                  <View
                    testID={`boardEdgeHit-${s().key}`}
                    role="button"
                    accessibilityLabel={`关系 ${s().label}`}
                    onPress={() => pickedEdge.set(String(s().key))}
                    style={{
                      position: "absolute",
                      left: s().start.x,
                      top: s().start.y - 8,
                      width: length(),
                      height: 16,
                      transform: [{ rotate: `${angle()}deg` }],
                      transformOrigin: "0px 0px",
                      zIndex: 4,
                      cursor: "pointer",
                    }}
                  />
                  <View
                    testID={`boardEdgeLabel-${s().key}`}
                    role="button"
                    accessibilityLabel={`关系 ${s().label}`}
                    onPress={() => pickedEdge.set(String(s().key))}
                    style={{
                      position: "absolute",
                      left: s().plateLeft,
                      top: s().plateTop,
                      width: s().plateW,
                      height: s().plateH,
                      borderRadius: 4,
                      borderWidth: picked() ? 0.5 : 0,
                      borderColor: ACCENT,
                      backgroundColor: CANVAS_PLATE_BG,
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      zIndex: 6,
                    }}
                  >
                    <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: 400, color: INK_PRIMARY }}>{s().label}</Text>
                  </View>
                </>
              );
            }}
          </Each>

          <Each of={visibleList()} key={(card: any) => String(card.id)}>
            {(card: any) => {
              const spot = () => renderedSpotOf(String(card().id));
              return (
                <Image accessibilityElementsHidden
                  src={PIN_URI}
                  style={{
                    position: "absolute",
                    left: spot().x + CARD_W / 2 - PIN_SIZE / 2,
                    top: spot().y + PIN_Y - PIN_SIZE / 2,
                    width: PIN_SIZE,
                    height: PIN_SIZE,
                    zIndex: 11,
                    pointerEvents: "none",
                  }}
                />
              );
            }}
          </Each>
        </View>
        {edgeDetail()}
      </View>
    </View>
  );
}
