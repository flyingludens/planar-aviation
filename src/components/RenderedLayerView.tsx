/**
 * 数字层富文本内容编辑视图：
 * - 第 1 层直接编辑底稿 node.text；第 N>=2 层高亮显示本层字段区间，字段内输入写回该字段 text，底稿区输入局部写回 node.text。
 * - 选区动作条由 RichEditor 原生 bubbleMenu 承载，贴着选中文字上方弹出，无选区自动隐藏。
 * - 格式参数（frontmatter）不在上层显示也不被上层编辑破坏；行距字号预览对显示生效。
 */
import type { JSX } from "nsh";
import { Scroll, View, cleanup, effect, signal, untracked } from "nsh";
import { workspaceScrollNode } from "./workspace-scroll";
import { RichEditor, RichEditorPlugin, createRichEditor, setTextSelection, type RichEditorSession, type RichEditorStyles } from "nsh/base";
import {
  activeDetailDepth,
  applyLayerRichPlainEdit,
  clearEditorSelection,
  displayFontSizeOverride,
  displayLineHeightOverride,
  draftFromRichMapped,
  reportDetailRichAnchor,
  setEditorSelection,
  setContentTitleVisible,
  typography,
  workspaceLayerPieces,
  workspaceNode,
  type DetailAnchorDraft,
} from "../store";
import { parseCodeTypography } from "../../domain/code-style.js";
import { pmPosFromPlainOffset, plainOffsetFromPmPos } from "../../domain/detail-layers.js";
import {
  blocksExpectedPlain,
  blocksToRichJson,
  buildLayerRichBlocks,
  locateSegmentsInPlain,
  mapRichSelectionToDraft,
} from "../../domain/layer-rich-blocks.js";
import { DetailLayerActionBar } from "./DetailLayerActionBar";
import { editorRef, type EditorSelectionHandle } from "./editor-ref";
import { INK_PRIMARY, MONOSPACE_FONT, UI_FONT, isLightPalette } from "./ui-tokens";

const FIELD_HL_PLUGIN_KEY = "detailFieldHighlight";

let cachedStyleSrc = "";
let cachedStyleParsed: { fontSize?: number; lineHeight?: number; body: string } = { body: "" };
function currentParsedStyle(): { fontSize?: number; lineHeight?: number; body: string } {
  const ws = workspaceNode();
  const src = String(ws?.text ?? "") + "@" + String(activeDetailDepth()) + "@" + workspaceLayerPieces().length;
  if (src !== cachedStyleSrc) { cachedStyleSrc = src; cachedStyleParsed = parseCodeTypography(String(ws?.text ?? "")); }
  return cachedStyleParsed;
}

export function firstHeadingBottomOffset(): number {
  return Math.round(richStyles().nodes?.["heading[level=1]"] && (richStyles().nodes!["heading[level=1]"] as any).lineHeight || 30) + 8;
}

function richStyles(): RichEditorStyles {
  const real = currentParsedStyle();
  const base = displayFontSizeOverride() ?? real.fontSize ?? typography().fontSize;
  const lhRatio = displayLineHeightOverride() ?? real.lineHeight ?? typography().lineHeight;
  const lh = Math.round(base * lhRatio * 10) / 10;
  const ink = INK_PRIMARY;
  const h1 = Math.round(base * 1.55);
  const h2 = Math.round(base * 1.32);
  const h3 = Math.round(base * 1.16);
  return {
    root: { backgroundColor: "transparent", fontFamily: UI_FONT, fontSize: base, lineHeight: lh, fontWeight: 400, color: ink },
    content: { backgroundColor: "transparent", fontFamily: UI_FONT, fontSize: base, lineHeight: lh, fontWeight: 400, color: ink, paddingRight: 11, paddingTop: 4, paddingBottom: 16 },
    caret: { backgroundColor: isLightPalette() ? "#1f2a33" : "#e8e8ea" },
    nodes: {
      paragraph: { fontFamily: UI_FONT, fontSize: base, lineHeight: lh, fontWeight: 400, color: ink, marginTop: 0, marginBottom: 10 },
      "heading[level=1]": { fontFamily: UI_FONT, fontSize: h1, lineHeight: Math.round(h1 * 1.35), fontWeight: 400, color: ink, marginTop: 0, marginBottom: 8 },
      "heading[level=2]": { fontFamily: UI_FONT, fontSize: h2, lineHeight: Math.round(h2 * 1.38), fontWeight: 400, color: ink, marginTop: 8, marginBottom: 6 },
      "heading[level=3]": { fontFamily: UI_FONT, fontSize: h3, lineHeight: Math.round(h3 * 1.42), fontWeight: 400, color: ink, marginTop: 6, marginBottom: 5 },
    },
    marks: {
      strong: { fontWeight: 600 },
      emphasis: { fontStyle: "italic" },
      code: { fontFamily: MONOSPACE_FONT, fontSize: Math.max(11, base - 1) },
    },
  };
}

function readRootTextOf(nodeId: string): string {
  const root = workspaceNode();
  if (!root) return "";
  const find = (n: any): any => {
    if (String(n.id) === String(nodeId)) return n;
    for (const c of (Array.isArray(n.children) ? n.children : [])) { const f = find(c); if (f) return f; }
    return undefined;
  };
  const hit = find(root);
  return hit ? String(hit.text ?? "") : "";
}

export function RenderedLayerView(): JSX.Element {
  const initialBlocks = buildLayerRichBlocks(workspaceLayerPieces(), readRootTextOf);
  const session: RichEditorSession = createRichEditor({
    content: blocksToRichJson(initialBlocks) as any,
    format: "json",
    plugins: [
      { plugin: "history" },
      { plugin: "baseKeymap" },
      new RichEditorPlugin(FIELD_HL_PLUGIN_KEY),
    ],
  });
  let disposed = false;
  let suppressUpdate = false;
  let loadedNodeId = String(workspaceNode()?.id ?? "");
  let loadedDepth = Number(activeDetailDepth()) || 1;
  let caretInitDone = false;
  let scrollY = 0;
  let myScrollRef: any = null;
  let blocks = initialBlocks;
  let locatedSegs = locateSegmentsInPlain(blocks, session.getText());
  let lastPlain = session.getText();
  let pendingCaretPlain: number | null = null;
  const localDraft = signal<DetailAnchorDraft | null>(null);
  const pointerHeld = signal<boolean>(false);
  const lastSelRange = { s: 0, t: 0 };
  let touchEndTimer: ReturnType<typeof setTimeout> | null = null;
  const editorH = signal<number>(Math.max(300, Math.ceil(session.getText().length / 38) * 40 + 80));

  const placeCaretAtPlain = (plainOff: number): void => {
    const doc = session.getJSON();
    const plainLen = session.getText().length;
    const pm = pmPosFromPlainOffset(doc, Math.max(0, Math.min(plainLen, plainOff)));
    session.run(setTextSelection(pm, pm));
  };

  const placeInitialCaretForView = (depth: number): void => {
    const wid = String(workspaceNode()?.id ?? "");
    const plainNow = session.getText();
    if (depth >= 2) {
      const firstField = locatedSegs.find((s) => s.fieldEntryId !== "" && s.ownerNodeId === wid && s.pStart >= 0);
      if (firstField) { placeCaretAtPlain(firstField.pEnd); return; }
    }
    placeCaretAtPlain(plainNow.length);
  };

  const refreshFieldHighlights = (): void => {
    if (disposed) return;
    const docJson = session.getJSON();
    const ranges: Array<{ id: string; s: number; e: number }> = [];
    for (const seg of locatedSegs) {
      if (seg.fieldEntryId === "" || seg.pStart < 0 || seg.pEnd <= seg.pStart) continue;
      const last = ranges[ranges.length - 1];
      if (last && last.id === seg.fieldEntryId && seg.pStart - last.e <= 2) last.e = Math.max(last.e, seg.pEnd);
      else ranges.push({ id: seg.fieldEntryId, s: seg.pStart, e: seg.pEnd });
    }
    const cls = isLightPalette() ? "bg-[#ffe7a3]" : "bg-[#4a3d1c]";
    const decos = ranges
      .map((r) => ({ from: pmPosFromPlainOffset(docJson, r.s), to: pmPosFromPlainOffset(docJson, r.e), kind: "inline" as const, attrs: { class: cls }, inclusiveStart: false, inclusiveEnd: false }))
      .filter((d) => d.to > d.from);
    try { session.setDecorations(FIELD_HL_PLUGIN_KEY, decos); } catch { /* session 尚未挂载视图时由下次同步补齐 */ }
  };

  const handle: EditorSelectionHandle = {
    focus: () => { session.focus(); },
    setSelection: (start: number, end?: number) => {
      const doc = session.getJSON();
      const a = pmPosFromPlainOffset(doc, start);
      const b = end === undefined ? a : pmPosFromPlainOffset(doc, end);
      session.run(setTextSelection(a, b));
    },
  };
  editorRef.node = handle;

  const publishDraftFromRange = (s: number, t: number): void => {
    const mapped = mapRichSelectionToDraft(locatedSegs, s, t);
    if (mapped === null) {
      localDraft.set(null);
      reportDetailRichAnchor(null);
      return;
    }
    const draft = draftFromRichMapped({
      ownerNodeId: mapped.nodeId,
      anchorParentId: mapped.parentId,
      anchorStart: mapped.anchorStart,
      anchorEnd: mapped.anchorEnd,
    });
    localDraft.set(draft);
    reportDetailRichAnchor(draft);
  };

  const stopUpdate = session.on("update", () => {
    if (disposed || suppressUpdate || session.composing) return;
    const nowPlain = session.getText();
    if (nowPlain === lastPlain) return;
    // 记录本次编辑位置，若外部内容导致必须重装文本时把光标放回改动处附近
    let cp = 0;
    const minL = Math.min(lastPlain.length, nowPlain.length);
    while (cp < minL && lastPlain.charCodeAt(cp) === nowPlain.charCodeAt(cp)) cp += 1;
    pendingCaretPlain = cp + (nowPlain.length - lastPlain.length);

    const res = applyLayerRichPlainEdit(locatedSegs, lastPlain, nowPlain);
    if (!res.applied) pendingCaretPlain = cp + (nowPlain.length - lastPlain.length);
    // 立即按最新 store 片段刷新区间与底色，保证连续敲键映射准确
    blocks = buildLayerRichBlocks(workspaceLayerPieces(), readRootTextOf);
    locatedSegs = locateSegmentsInPlain(blocks, nowPlain);
    lastPlain = nowPlain;
    refreshFieldHighlights();
  });

  effect(() => {
    // 显式订阅当前节点、层级、排版预览与主题信号
    const nid = String(workspaceNode()?.id ?? "");
    const depth = Number(activeDetailDepth()) || 1;
    displayFontSizeOverride();
    displayLineHeightOverride();
    typography().fontSize;
    typography().lineHeight;
    isLightPalette();
    untracked(() => {
      if (disposed) return;
      const pieces = workspaceLayerPieces();
      const nextBlocks = buildLayerRichBlocks(pieces, readRootTextOf);
      const expectedPlain = blocksExpectedPlain(nextBlocks);
      const forceReload = nid !== loadedNodeId || depth !== loadedDepth;
      blocks = nextBlocks;

      if (forceReload || session.getText().trimEnd() !== expectedPlain.trimEnd()) {
        suppressUpdate = true;
        try { session.setContent(blocksToRichJson(nextBlocks) as any, "json"); } finally { suppressUpdate = false; }
        localDraft.set(null);
        reportDetailRichAnchor(null);
        loadedNodeId = nid;
        loadedDepth = depth;
        const plainNow = session.getText();
        locatedSegs = locateSegmentsInPlain(nextBlocks, plainNow);
        lastPlain = plainNow;
        if (forceReload) {
          caretInitDone = true;
          placeInitialCaretForView(depth);
        } else if (pendingCaretPlain !== null) {
          placeCaretAtPlain(pendingCaretPlain);
        }
        pendingCaretPlain = null;
      } else {
        // 本次输入已同步回 store 且编辑器内容一致：不重装文本，光标与原生撤销历史保持不动
        loadedNodeId = nid;
        loadedDepth = depth;
        const plainNow = session.getText();
        locatedSegs = locateSegmentsInPlain(nextBlocks, plainNow);
        lastPlain = plainNow;
        pendingCaretPlain = null;
        if (!caretInitDone) { caretInitDone = true; placeInitialCaretForView(depth); }
      }
      refreshFieldHighlights();
    });
  });

  setTimeout(() => {
    if (!disposed && !caretInitDone) { caretInitDone = true; placeInitialCaretForView(loadedDepth); refreshFieldHighlights(); }
  }, 0);

  cleanup(() => {
    if (workspaceScrollNode() === myScrollRef) workspaceScrollNode.set(null);
    disposed = true;
    if (touchEndTimer !== null) clearTimeout(touchEndTimer);
    stopUpdate();
    clearEditorSelection();
    if (editorRef.node === handle) editorRef.node = null;
    session.dispose();
  });

  return (
    <View
      testID="renderedLayerWrap"
      onTouchStart={() => {
        pointerHeld.set(true);
        if (touchEndTimer !== null) { clearTimeout(touchEndTimer); touchEndTimer = null; }
      }}
      onTouchEnd={() => {
        pointerHeld.set(false);
        touchEndTimer = setTimeout(() => {
          touchEndTimer = null;
          if (!disposed && !pointerHeld()) publishDraftFromRange(lastSelRange.s, lastSelRange.t);
        }, 0);
      }}
      onTouchCancel={() => { pointerHeld.set(false); }}
      style={{ position: "relative", flex: 1, minHeight: 0, minWidth: 0, width: "100%", flexDirection: "column" }}
    >
      <Scroll
        testID="renderedLayerScroll"
        scrollbar={false}
        ref={(r: any) => { myScrollRef = r; workspaceScrollNode.set(r); }}
        onScroll={(e: { offset: { x: number; y: number } }) => {
          scrollY = e.offset.y;
          setContentTitleVisible(scrollY < firstHeadingBottomOffset());
        }}
        style={{ flex: 1, minHeight: 0, width: "100%" }}
      >
      <RichEditor
        testID="renderedLayerView"
        editor={session}
        bubbleMenu={localDraft() !== null
          ? <DetailLayerActionBar
              testID="detailBubbleMenu"
              anchor={localDraft() ?? undefined}
              onAfterAction={() => { localDraft.set(null); reportDetailRichAnchor(null); }}
            />
          : undefined}
        bubbleMenuPlacement="top"
        bubbleMenuOffset={8}
        onContentSizeChange={(e: { contentSize: { width: number; height: number } }) => {
          const nextH = Math.ceil(e.contentSize.height + 32);
          if (nextH !== editorH()) editorH.set(nextH);
        }}
        onSelectionChange={(e: { selection: { from: number; to: number } }) => {
          if (disposed) return;
          const doc = session.getJSON();
          const s = plainOffsetFromPmPos(doc, e.selection.from);
          const t = plainOffsetFromPmPos(doc, e.selection.to);
          setEditorSelection(s, t);
          lastSelRange.s = s; lastSelRange.t = t;
          if (pointerHeld()) {
            // 鼠标/手指仍按住选字中：挂起气泡，松手选完后再弹（已在气泡上的点击不改选区，不受影响）
            if (localDraft() !== null) localDraft.set(null);
            reportDetailRichAnchor(null);
            return;
          }
          publishDraftFromRange(s, t);
        }}
        styles={richStyles()}
        style={{ width: "100%", height: editorH(), flexShrink: 0, backgroundColor: "transparent" }}
      />
      </Scroll>
    </View>
  );
}
