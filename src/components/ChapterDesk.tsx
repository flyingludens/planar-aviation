/**
 * 编辑器桌面（原版 src/client/panel/outline.js EditorDesk 与 outline.css.js .st-desk）。
 * 外盒宽 760 居中（屏幕 x=260），左右内边距 24 → 内容宽 712（x=284..996），与原版 st-desk 实测一致。
 * 章头行顶 104.5、高 36；下方 marginBottom 16 使正文框顶落在 156.5。
 */
import type { JSX } from "nsh";
import { Scrollbar } from "nsh/base";
import { workspaceScrollNode } from "./workspace-scroll";
import { Animated, AnimatedValue, Easing, Image, Scroll, Text, View, cleanup, effect, keymap, signal, untracked } from "nsh";
import { GradientRingImage } from "./GradientRingImage";
import { DARK_PANEL_BORDER } from "./ui-tokens";

import { clearTransientError } from "../store/base";
import { aiNote, dockOpen, notice, panel, editorSelection, clearEditorSelection, setDockOpen, typography, setTypography, previewTypographyWidth, chordsResolved, railOpen, picker, closeFind, findOpen, openFind, activeDetailDepth, isCodeLayerOpen } from "../store/ui";
import { manualSave, saveError, saveAs } from "../store/save";
import { answers, chapterId, currentChapter, workspaceNode, workspaceText, lastError } from "../store/book";
import { acceptProposal, aiBusy, aiError, chat, closeChatComposer, proposal, runCritique, runReview, askSelection, askContinue, polishRunning, proposalStreamText, stopPolish, stopPolishIfRunning, scan, toggleChatComposer } from "../store/ai";
import { glyphUri } from "./chrome-glyphs";
import { editorRef } from "./editor-ref";
import { bindChapterShortcuts, bindEditorEnter } from "./chapter-keybindings";
import { AppButton, IconButton } from "./ui-buttons";
import { ChatComposerBox, ProposalDockBox } from "./ProposalDockPane";
import { AiThinkingRow } from "./AiThinkingRow";
import { svgUri } from "./canvas-svgs";
import { ScanDockPane } from "./ScanDockPane";
import { WorkspaceHeadingRail } from "./WorkspaceHeadingRail";
import { RenderedLayerView } from "./RenderedLayerView";
import { CodeLayerEditor } from "./CodeLayerEditor";
import { DetailLayerStack } from "./DetailLayerStack";
import { ROOT_LAYER_DEPTH } from "../../domain/detail-layers.js";
import {
  inkOverlayColor,
  SELECTION_BG,
} from "./ui-tokens";
import {
  ACCENT,
  BG_PAGE,
  CHAPTER_HEAD_H,
  CHAPTER_HEAD_PAD_TOP,
  UI_FONT,
  DOCK_BG,
  DOCK_CHAT_GAP,
  DOCK_GAP,
  DOCK_MARGIN_BOTTOM,
  DOCK_PAD_BOTTOM,
  DOCK_PAD_TOP,
  DOCK_PAD_X,
  DOCK_RADIUS,
  isLightPalette,
  DOCK_SLOT_PT,
  HAIRLINE_BREATHE_MS,
  HAIRLINE_GROW_MS,
  HAIRLINE_REST_W,
  HAIRLINE_ROW_H,
  SHADOW_DOCK,
  DOCK_ENTER_MS,
  BUTTON_HEIGHT_LG,
  BUTTON_HEIGHT_SM,
  BORDER_INK,
  BORDER_EDGE,
  DESK_AI_BUTTON_HEIGHT,
  DESK_COUNT_PAD_X,
  DESK_FIND_GAP,
  DESK_FIND_INPUT_MIN_W,
  DESK_FIND_INPUT_PAD_X,
  DESK_FIND_INPUT_W,
  DESK_HEAD_GAP,
  DESK_HEAD_LABEL_W,
  ERROR,
  FILL_ACTIVE,
  FILL_HOVER,
  FILL_SELECTED,
  FONT_MD,
  FONT_SM,
  INK_DISABLED,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  KBD_H,
  KBD_MIN_W,
  LH_MD,
  LH_SM,
  MONOSPACE_FONT,
  NOTICE_LINE_H,
  NOTICE_LINE_PAD_X,
  NOTICE_TEXT_LH,
  RADIUS_PILL,
  RADIUS_SM,
  SHADOW_CARD,
  SURFACE_PANEL,
  SURFACE_POPOVER,
  SPACE_2,
  SPACE_4,
  STATE_TRANSITION,
  WARN,
} from "./ui-tokens";

type DockMode = "working" | "scan" | "composer" | "proposal" | null;

type DockNoticeSource = "notice" | "saveError" | "lastError" | "aiError" | "scanError";

/** 原版 core.js:1194-1211 来源收拢到发丝线思考位一处；报错优先于「已保存」等 4 秒轻提示，避免新错误被旧轻提示挡住。 */
function dockBannerInfo(): { text: string; tone: "info" | "error" | "warn"; source: DockNoticeSource } {
  const rawN = notice();
  const n = (rawN.surface ?? "main") === "main" ? rawN : { text: "", tone: "info" as const };
  if (n.text !== "" && n.tone === "error") return { text: n.text, tone: "error", source: "notice" };
  const errors: Array<{ text: string; tone: "info" | "error" | "warn"; source: DockNoticeSource }> = [
    { text: saveError(), tone: "error", source: "saveError" },
    { text: lastError(), tone: "error", source: "lastError" },
    { text: aiError(), tone: "error", source: "aiError" },
    { text: String(scan()?.error ?? ""), tone: "error", source: "scanError" },
  ];
  const firstError = errors.find((item) => item.text !== "");
  if (firstError !== undefined) return firstError;
  if (n.text !== "") return { text: n.text, tone: n.tone, source: "notice" };
  return { text: "", tone: "info", source: "notice" };
}

function noticeText(): string {
  return dockBannerInfo().text;
}

function noticeInnerTestID(): string {
  const source = dockBannerInfo().source;
  return source === "aiError" ? "aiError" : source === "scanError" ? "scanError" : "statusNoticeText";
}

function noticeInkColor(): string {
  const tone = dockBannerInfo().tone;
  if (tone === "error") return ERROR;
  if (tone === "warn") return WARN;
  return INK_PRIMARY;
}

export function ChapterDesk(): JSX.Element {
  const finding = findOpen;
  const editorFocused = signal(false);

  // 发丝线提示统一限时消失；新错误替换旧错误时重新计时。
  effect(() => {
    const banner = dockBannerInfo();
    if (banner.text === "" || banner.source === "notice") return;
    const timer = setTimeout(() => {
      untracked(() => clearTransientError(banner.source));
    }, 4000);
    cleanup(() => clearTimeout(timer));
  });

  const chapter = (): any | undefined => currentChapter();
  const wsNode = workspaceNode;
  const textOf = (): string => workspaceText();
  const wsHasChildren = (): boolean => {
    const n = wsNode();
    return n !== undefined && Array.isArray(n.children) && n.children.length > 0;
  };
  const closeFindAndFocus = (): void => { closeFind(); editorRef.node?.focus(); };

  let lastChapterId = "";
  effect(() => {
    const id = String(wsNode()?.id ?? "");
    untracked(() => {
      if (id !== lastChapterId) {
        lastChapterId = id;
        clearEditorSelection(); // 切标题只清理旧选区，保持当前选中的描写层级不跳回第 1 层
      }
    });
  });


  /** 润色：有选区就改写选区，没有选区才在光标处续写（与原版同一个入口的两种行为）。 */
  const polish = (): void => {
    const sel = editorSelection();
    const text = textOf();
    if (text.slice(sel.start, sel.end).trim() !== "") {
      void askSelection("");
      return;
    }
    void askContinue();
  };

  // 没有提案时只依赖 proposal 信号；有提案时才看当前章节 id。不读整本 book()，
  // 否则每次正文输入都会让底部停靠框的所有绑定跟着重算。
  const activeProposal = (): any | null => {
    const p = proposal();
    if (p === null) return null;
    const id = chapterId();
    if (id !== "") return p.chapterId === id ? p : null;
    const current = chapter();
    return current !== undefined && p.chapterId === current.id ? p : null;
  };

  const scanOpen = (): boolean => scan() !== null && scan()?.kind !== null && scan() !== undefined;
  const composerOpen = (): boolean => chat() !== null && chat().open === true;
  const chatWaiting = (): boolean => chat() !== null && chat().busy === true;
  const working = (): boolean => aiBusy() || chatWaiting();

  const dockMode = (): DockMode => {
    if (working() && (activeProposal() !== null || chatWaiting() || aiBusy())) return "working";
    if (scanOpen()) return "scan";
    if (composerOpen()) return "composer";
    if (activeProposal() !== null) return "proposal";
    return null;
  };

  const hasContent = (): boolean => {
    // 原版 outline.js:809：只有 dockMode 非空（working/scan/proposal/composer）才算有内容；纯草稿不会把 idle 发丝线变可点。
    return dockMode() !== null;
  };

  const showBox = (): boolean => {
    const mode = dockMode();
    // 原版 outline.js:812-815：working 时收在发丝线上；composer 常显；proposal/scan 由 dockOpen 控制（新结果自动展开）。
    if (mode === "working") return false;
    if (mode === "composer") return true;
    return mode !== null && dockOpen();
  };

  // 对应原版 outline.js:802-805：新提案或新审稿结果到达时自动展开框（working 不抢展开）。
  let lastResultKey = "";
  effect(() => {
    const p = proposal();
    const sc = scan();
    const key = p !== null ? `p:${String(p.id)}` : sc !== null && sc.kind !== null ? `s:${String(sc.kind)}` : "";
    untracked(() => {
      if (key !== "" && key !== lastResultKey) setDockOpen(true);
      lastResultKey = key;
    });
  });

  effect(() => {
    aiBusy();
    chat();
    proposal();
    scan();
    untracked(() => {});
  });

  const onPanel = (): boolean => panel() !== "none" || picker() !== null || saveAs() !== null;
  keymap.bind("mod+s", () => {
    if (!editorFocused() || onPanel()) return;
    void manualSave();
  }, { when: "always", overFocused: true });
  const focusEditor = (): void => {
    editorFocused.set(true);
  };
  const blurEditor = (): void => {
    editorFocused.set(false);
  };
  // Enter / ⌘⏎ 只在有本章可采纳的续写提案且编辑器聚焦时拦截；平时完全不绑，避免吞掉换行。
  effect(() => {
    const live = activeProposal();
    const ready = editorFocused() && !finding() && !onPanel() && live !== null && live.kind === "continue";
    if (!ready) return;
    return bindEditorEnter(() => { acceptProposal(); });
  });
  effect(() => {
    if (!editorFocused() || finding() || onPanel() || activeProposal() === null) return;
    return keymap.bind("mod+enter", () => { acceptProposal(); }, { when: "always" });
  });
  effect(() => {
    const ch = chordsResolved();
    return bindChapterShortcuts(ch, {
      review: () => { if (!onPanel()) void runReview().catch(() => {}); },
      critique: () => { if (!onPanel()) void runCritique("").catch(() => {}); },
      ask: () => { if (!finding() && !onPanel()) { if (polishRunning()) stopPolish(); else polish(); } },
      chat: () => { if (!finding() && !onPanel()) toggleChatComposer(); },
    });
  });
  keymap.bind("mod+f", () => {
    if (finding()) closeFindAndFocus();
    else if (textOf() !== "") openFind();
  }, { when: "always", overFocused: true });
  keymap.bind("escape", () => {
    if (stopPolishIfRunning()) return;
    if (finding()) {
      closeFindAndFocus();
      return;
    }
    if (scan() !== null || activeProposal() !== null) setDockOpen(false);
    if (chat() !== null && chat().open) closeChatComposer();
  }, { when: "always", overFocused: true });

 const dockOpacity = new AnimatedValue(1);
  let lastBoxOpen = showBox();
  effect(() => {
    const open = showBox();
    const mode = dockMode();
    untracked(() => {
      if (open && (!lastBoxOpen || mode === "composer")) {
        void dockOpacity.stop();
        dockOpacity.set(0);
        void dockOpacity.timing(1, { duration: DOCK_ENTER_MS, easing: Easing.inOut(Easing.ease) });
      }
      lastBoxOpen = open;
    });
  });


  const hairlineSvg = (working: boolean): string => {
    const c = working ? ACCENT : INK_PRIMARY;
    const oSide = working ? 0.24 : 0.056;
    const oPeak = working ? 0.62 : 0.14;
    return svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 1" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset="0.22" stop-color="${c}" stop-opacity="${oSide}"/><stop offset="0.5" stop-color="${c}" stop-opacity="${oPeak}"/><stop offset="0.78" stop-color="${c}" stop-opacity="${oSide}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><rect x="0" y="0" width="300" height="1" fill="url(#g)"/></svg>`,
    );
  };

  const hairline = (): JSX.Element => {
    const state = dockMode() === "working" ? "working" : hasContent() ? "kept" : "idle";
    const clickable = hasContent();
    return (
      <View
        testID="dockHairline"
        role="button"
        accessibilityLabel={state === "working" ? "在想下一句" : clickable ? "上一次的结果" : undefined}
        style={{
          width: "100%",
          minHeight: HAIRLINE_ROW_H,
          flexDirection: "column",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: 2,
          cursor: clickable ? "pointer" : "default",
        }}
        onPress={() => {
          if (hasContent()) setDockOpen(true);
        }}
      >
        <View style={{ width: "100%", minHeight: NOTICE_LINE_H, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingLeft: NOTICE_LINE_PAD_X, paddingRight: NOTICE_LINE_PAD_X, overflow: "hidden" }}>
          <If
            when={noticeText() !== ""}
            else={state === "working" ? <AiThinkingRow question={chat().question || aiNote()} testID="hairlineThinking" /> : null}
          >
            {noticeRow(0)}
          </If>
        </View>
        <HairlineLine working={state === "working"} svgUri={hairlineSvg(state === "working")} />
      </View>
    );
  };

  const dockSlot = (): JSX.Element => (
    <View testID="dockSlot" style={{ flexShrink: 0, width: "100%", flexDirection: "column", minWidth: 0, paddingTop: DOCK_SLOT_PT }}>
      <If when={working() && proposalStreamText() !== ""}>
        <View
          testID="aiStreamPreview"
          style={{
            width: "100%",
            maxHeight: 320,
            flexDirection: "column",
            borderRadius: DOCK_RADIUS,
            borderWidth: 1,
            borderColor: isLightPalette() ? BORDER_EDGE : DARK_PANEL_BORDER,
            backgroundColor: isLightPalette() ? DOCK_BG : "#000000",
            marginBottom: DOCK_MARGIN_BOTTOM,
            paddingTop: DOCK_PAD_TOP,
            paddingBottom: DOCK_PAD_BOTTOM,
            paddingHorizontal: DOCK_PAD_X,
            boxShadow: SHADOW_DOCK,
          }}
        >
          <Scroll style={{ width: "100%" }}>
            <Text testID="aiStreamPreviewText" style={{ fontFamily: UI_FONT, fontSize: typography().fontSize, lineHeight: typography().fontSize * typography().lineHeight, color: INK_PRIMARY }}>
              {proposalStreamText()}
            </Text>
          </Scroll>
        </View>
      </If>
      <View
        testID="aiDock"
        class={showBox() ? "flex flex-col w-full" : "hidden"}
        style={{
          position: "relative",
          width: "100%",
          flexDirection: "column",
          gap: dockMode() === "composer" || chat().open ? DOCK_CHAT_GAP : DOCK_GAP,
          borderRadius: DOCK_RADIUS,
          backdropFilter: isLightPalette() ? "blur(18px)" : "none",
          borderWidth: 1,
          borderColor: isLightPalette() ? "transparent" : DARK_PANEL_BORDER,
          backgroundColor: isLightPalette() ? DOCK_BG : "#000000",
          marginBottom: DOCK_MARGIN_BOTTOM,
          paddingTop: DOCK_PAD_TOP,
          paddingBottom: DOCK_PAD_BOTTOM,
          paddingHorizontal: DOCK_PAD_X,
          minWidth: 0,
          boxShadow: SHADOW_DOCK,
          opacity: dockOpacity,
        }}
      >
        <If when={dockMode() === "working"}>
          <AiThinkingRow question={chat().question || aiNote()} />
        </If>
        <If when={dockMode() === "scan"}><ScanDockPane /></If>
        <If when={dockMode() === "proposal"}><ProposalDockBox /></If>
        <If when={dockMode() === "composer"}><ChatComposerBox /></If>
        <If when={isLightPalette()}><GradientRingImage testID="aiDockGradRing" radii={[DOCK_RADIUS, DOCK_RADIUS, DOCK_RADIUS, DOCK_RADIUS]} insetOffset={1} /></If>
      </View>
      <If when={showBox() && noticeText() !== ""}>
        {noticeRow(NOTICE_LINE_PAD_X)}
      </If>
      <View class={showBox() ? "hidden" : "flex flex-col w-full"}>{hairline()}</View>
    </View>
  );

  // 以下函数在 JSX 的 `{...}` 插值与属性位置直接调用，确保 NSH 编译器对每个信号读取建立响应式订阅。
  const noticeRow = (padX: number): JSX.Element => (
    <View
      testID="statusNotice"
      role="status"
      accessibilityLabel={noticeText()}
      style={{
        width: "100%",
        minHeight: NOTICE_LINE_H,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingLeft: padX,
        paddingRight: padX,
        overflow: "hidden",
      }}
    >
      <Text
        testID={noticeInnerTestID()}
        style={{
          numberOfLines: 1,
          flexShrink: 1,
          minWidth: 0,
          textAlign: "center",
          fontSize: FONT_SM,
          lineHeight: NOTICE_TEXT_LH,
          color: noticeInkColor(),
        }}
      >
        {noticeText()}
      </Text>
    </View>
  );

  const widthResizeSide = signal<"left" | "right" | null>(null);
  const widthHoverSide = signal<"left" | "right" | null>(null);
  const widthLineY = signal<number | null>(null);
  const widthHandleH = signal(0);
  const widthHostW = signal(0);
  const widthPanLeft = new AnimatedValue(0);
  const widthPanRight = new AnimatedValue(0);
  let widthPanStartW = typography().width;
  let widthPanTimer: ReturnType<typeof setInterval> | null = null;
  let widthPanSeq = 0;
  const stopWidthPan = (): void => {
    widthPanSeq += 1;
    if (widthPanTimer !== null) {
      clearInterval(widthPanTimer);
      widthPanTimer = null;
    }
  };
  cleanup(stopWidthPan);
  const applyPanWidth = (side: "left" | "right", tx: number): void => {
    // 居中内容列：拉右缘向右或拉左缘向左，总宽度都按 2 倍位移增长。
    const delta = side === "right" ? tx * 2 : -tx * 2;
    const maxW = Math.min(1100, widthHostW() > 0 ? widthHostW() : 1100);
    previewTypographyWidth(Math.min(maxW, widthPanStartW + delta));
  };
  const beginWidthPan = (side: "left" | "right"): void => {
    stopWidthPan();
    widthPanStartW = Math.min(typography().width, widthHostW() > 0 ? widthHostW() : typography().width);
    widthResizeSide.set(side);
    widthPanTimer = setInterval(() => {
      const current = widthResizeSide();
      if (current === null) return;
      const seq = widthPanSeq;
      const source = current === "left" ? widthPanLeft : widthPanRight;
      void source.getValue().then((tx) => {
        // 左右各自独立的 pan 值在每轮松手后归零；丢弃过期异步读取避免回弹。
        if (seq === widthPanSeq && widthResizeSide() === current) applyPanWidth(current, tx);
      }).catch(() => {});
    }, 6);
  };
  const finishWidthPan = (side: "left" | "right", tx: number): void => {
    if (widthResizeSide() !== side) return;
    stopWidthPan();
    applyPanWidth(side, tx);
    widthResizeSide.set(null);
    (side === "left" ? widthPanLeft : widthPanRight).set(0);
    setTypography(typography());
  };
  const widthLineTop = (): number => {
    const h = widthHandleH();
    const y = widthLineY();
    const center = y === null ? h / 2 : y;
    return Math.max(0, Math.min(Math.max(0, h - 80), center - 40));
  };
  const widthHandle = (side: "left" | "right"): JSX.Element => {
    const active = (): boolean => widthResizeSide() === side || widthHoverSide() === side;
    return (
      <View
        testID={`contentWidthHandle-${side}`}
        role="adjustable"
        accessibilityLabel={side === "left" ? "调整内容区宽度（左边缘）" : "调整内容区宽度（右边缘）"}
        onLayout={(e) => { widthHandleH.set(e.bounds.size.height); }}
        onMouseEnter={(e) => {
          widthHoverSide.set(side);
          widthLineY.set(e.position.y);
        }}
        onMouseMove={(e) => {
          if (widthHoverSide() === side || widthResizeSide() === side) widthLineY.set(e.position.y);
        }}
        onMouseLeave={() => {
          if (widthHoverSide() === side) widthHoverSide.set(null);
        }}
        pan={{ x: side === "left" ? widthPanLeft : widthPanRight }}
        onPanStart={() => beginWidthPan(side)}
        onPanEnd={(event) => finishWidthPan(side, event.translation.x)}
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          ...(side === "left" ? { left: -5 } : { right: -5 }),
          width: 10,
          zIndex: 30,
          cursor: "col-resize",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          testID={`contentWidthLine-${side}`}
          style={{
            position: "absolute",
            left: 4.5,
            top: widthLineTop(),
            width: 1,
            height: 80,
            opacity: active() ? 1 : 0,
            backgroundImage: `linear-gradient(to bottom, ${inkOverlayColor(0)} 0%, ${inkOverlayColor(0.42)} 26%, ${inkOverlayColor(0.42)} 74%, ${inkOverlayColor(0)} 100%)`,
            transitionProperty: "opacity",
            transitionDuration: 120,
            pointerEvents: "none",
          }}
        />
      </View>
    );
  };

  return (
    <View
      testID="chapterDeskHost"
      onLayout={(e) => { widthHostW.set(e.bounds.size.width); }}
      style={{
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        width: "100%",
        flexDirection: "row",
        alignItems: "stretch",
        justifyContent: "center",
        position: "relative",
      }}
    >
    <View
      testID="chapterDesk"
      style={{
        width: typography().width,
        height: "100%",
        maxWidth: "100%",
        minHeight: 0,
        minWidth: 0,
        position: "relative",
        paddingTop: CHAPTER_HEAD_PAD_TOP,
        paddingHorizontal: 24,
        paddingBottom: 0,
        flexDirection: "column",
        backgroundColor: "transparent",
      }}
    >
      <View testID="writeEditorWrap" style={{ position: "relative", flex: 1, minHeight: 0, minWidth: 0, flexDirection: "column" }}>
        <If when={wsNode() === undefined}>
          <View testID="writeEmpty" style={{ width: "100%", padding: 12 }}><Text style={{ fontSize: 13, lineHeight: 20, color: INK_TERTIARY }}>还没有章节，先新建一章。</Text></View>
        </If>
        <If when={isCodeLayerOpen()}>
          <CodeLayerEditor onFocusChange={(focused) => { if (focused) focusEditor(); else blurEditor(); }} />
        </If>
        <If when={!isCodeLayerOpen() && wsNode() !== undefined}>
          <RenderedLayerView />
        </If>
      </View>

      {dockSlot()}
      {widthHandle("left")}
      {widthHandle("right")}
    </View>
    <WorkspaceHeadingRail leftGutterWidth={() => Math.max(0, (widthHostW() - typography().width) / 2)} />
    <DetailLayerStack />
    <If when={workspaceScrollNode() !== null}>
      <Scrollbar
        testID="pageSideScrollbar"
        scroll={workspaceScrollNode() ?? undefined}
        mode="always"
        minThumbLength={36}
        thumbStyle={{ backgroundColor: isLightPalette() ? "#c8ccd2" : "#434750", borderRadius: 999 }}
        style={{ position: "absolute", top: 16, bottom: 16, right: 2, width: 10, zIndex: 50, backgroundColor: "transparent", padding: 1 }}
      />
    </If>
    </View>
  );
}

/** 发丝线底线：宽度用数值信号 + 260ms Animated 过渡（不使用 GPUI 不支持的 transitionProperty:width）；
 * 呼吸循环只在 working=true 时启动并在离开 working 时 stop，保证非工作状态没有任何无限动画拖累测试安静期。 */
function HairlineLine(props: { working: boolean; svgUri: string }): JSX.Element {
  const ratio = new AnimatedValue(props.working ? 1 : HAIRLINE_REST_W);
  const breathe = new AnimatedValue(1);
  let prevWorking = props.working;

  effect(() => {
    const w = props.working;
    untracked(() => {
      if (w !== prevWorking) {
        prevWorking = w;
        void ratio.stop();
        void ratio.timing(w ? 1 : HAIRLINE_REST_W, { duration: HAIRLINE_GROW_MS, easing: Easing.inOut(Easing.ease) });
      }
      if (w) {
        void breathe.stop();
        breathe.set(1);
        void Animated.loop(
          Animated.sequence([
            Animated.timing(breathe, { toValue: 0.82, duration: HAIRLINE_BREATHE_MS / 2, easing: Easing.inOut(Easing.ease) }),
            Animated.timing(breathe, { toValue: 1, duration: HAIRLINE_BREATHE_MS / 2, easing: Easing.inOut(Easing.ease) }),
          ]),
          { iterations: 100000 },
        ).start();
      } else {
        void breathe.stop();
        breathe.set(1);
      }
    });
  });

  cleanup(() => {
    void ratio.stop();
    void breathe.stop();
  });

  return (
    <View style={{ width: "100%", alignItems: "center", height: 1, overflow: "hidden" }}>
      <View style={{ width: "100%", height: 1, opacity: breathe, transform: [{ scaleX: ratio }] }}>
        <Image accessibilityElementsHidden src={props.svgUri} style={{ width: "100%", height: 1 }} />
      </View>
    </View>
  );
}
