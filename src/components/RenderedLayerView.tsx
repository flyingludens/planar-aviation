/**
 * 显示层富文本视图：直接把文档正文 node.text（Markdown 解析为富文本）渲染供直接书写。
 * 编码层与显示层共用同一份 node.text：显示层改内容写回 node.text（保留代码 frontmatter 格式参数块），
 * 编码层改源码后切回显示层立即按最新正文渲染。无新增层数、无字段拼贴覆盖、无选区新增层级气泡。
 */
import type { JSX } from "nsh";
import { Scroll, Text, View, cleanup, effect, signal, untracked } from "nsh";
import { workspaceScrollNode } from "./workspace-scroll";
import { RichEditor, createRichEditor, setTextSelection, type RichEditorSession, type RichEditorStyles } from "nsh/base";
import { clearEditorSelection, displayFontSizeOverride, displayLineHeightOverride, setEditorSelection, setContentTitleVisible, typography } from "../store/ui";
import { applyDisplayPlainBodyEdit, applyLayerRichPlainEdit, displayBodyPlainText, nodeTreeHeadingDepth, workspaceLayerPieces, workspaceNode } from "../store/book";
import { parseCodeTypography } from "../../domain/code-style.js";
import { pmPosFromPlainOffset, plainOffsetFromPmPos } from "../../domain/detail-layers.js";
import {
  blocksExpectedPlain,
  blocksToRichJson,
  buildLayerRichBlocks,
  locateSegmentsInPlain,
} from "../../domain/layer-rich-blocks.js";
import { editorRef, type EditorSelectionHandle } from "./editor-ref";
import { undoRedoKeymap } from "./editor-keymap";
import { INK_PRIMARY, MONOSPACE_FONT, UI_FONT, isLightPalette } from "./ui-tokens";

let cachedStyleKey = "";
let cachedStyleParsed: { fontSize?: number; lineHeight?: number; body: string; frontmatter?: string } = { body: "" };
function currentParsedStyle(): { fontSize?: number; lineHeight?: number; body: string } {
  const ws = workspaceNode();
  const id = String(ws?.id ?? "");
  const src = String(ws?.text ?? "");
  // Most chapters have no `---` style block. Only a chapter that actually contains the marker
  // needs the full parse on a text edit; a plain text edit keeps the same cached style result.
  const hasMarker = src.indexOf("---") !== -1;
  const key = id + "\u0000" + (hasMarker ? src : "");
  if (key !== cachedStyleKey) {
    cachedStyleKey = key;
    cachedStyleParsed = hasMarker ? parseCodeTypography(src) : { fontSize: undefined, lineHeight: undefined, body: src, frontmatter: "" };
  }
  return cachedStyleParsed;
}

export function firstHeadingBottomOffset(): number {
  return Math.round(richStyles().nodes?.["heading[level=1]"] && (richStyles().nodes!["heading[level=1]"] as any).lineHeight || 30) + 8;
}

let cachedRichStylesKey = "";
let cachedRichStyles: RichEditorStyles | null = null;
function richStyles(): RichEditorStyles {
  const real = currentParsedStyle();
  const base = displayFontSizeOverride() ?? real.fontSize ?? typography().fontSize;
  const lhRatio = displayLineHeightOverride() ?? real.lineHeight ?? typography().lineHeight;
  const lh = Math.round(base * lhRatio * 10) / 10;
  const ink = INK_PRIMARY;
  const light = isLightPalette();
  // Keep one object identity while the typography inputs are unchanged: RichEditor treats a new
  // styles object as a restyle pass and re-lays out the whole document, so a fresh literal on
  // every keystroke is the difference between one text update and a full reflow.
  const key = `${base}|${lh}|${ink}|${light ? 1 : 0}`;
  if (cachedRichStyles !== null && key === cachedRichStylesKey) return cachedRichStyles;
  const h1 = Math.round(base * 1.55);
  const h2 = Math.round(base * 1.32);
  const h3 = Math.round(base * 1.16);
  const next: RichEditorStyles = {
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
  cachedRichStylesKey = key;
  cachedRichStyles = next;
  return next;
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
  const isLeaf = (): boolean => {
    const ws = workspaceNode();
    return ws !== undefined && (!Array.isArray(ws.children) || ws.children.length === 0);
  };
  return (
    <>
      <If when={isLeaf()}><LeafPlainLayerView /></If>
      <If when={!isLeaf()}><ContainerLayerView /></If>
    </>
  );
}

function ContainerLayerView(): JSX.Element {
  const initialBlocks = buildLayerRichBlocks(workspaceLayerPieces(), readRootTextOf);
  const session: RichEditorSession = createRichEditor({
    content: blocksToRichJson(initialBlocks) as any,
    format: "json",
    plugins: [{ plugin: "history" }, undoRedoKeymap(), { plugin: "baseKeymap" }],
  });
  let disposed = false;
  let suppressUpdate = false;
  let loadedNodeId = String(workspaceNode()?.id ?? "");
  let caretInitDone = false;
  let myScrollRef: any = null;
  let blocks = initialBlocks;
  let locatedSegs = locateSegmentsInPlain(blocks, session.getText());
  let lastPlain = session.getText();
  let pendingCaretPlain: number | null = null;
  const editorH = signal<number>(Math.max(300, Math.ceil(session.getText().length / 38) * 40 + 80));

  const placeCaretAtPlain = (plainOff: number): void => {
    const doc = session.getJSON();
    const plainLen = session.getText().length;
    const pm = pmPosFromPlainOffset(doc, Math.max(0, Math.min(plainLen, plainOff)));
    session.run(setTextSelection(pm, pm));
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

  const stopUpdate = session.on("update", () => {
    if (disposed || suppressUpdate || session.composing) return;
    const nowPlain = session.getText();
    if (nowPlain === lastPlain) return;
    let cp = 0;
    const minL = Math.min(lastPlain.length, nowPlain.length);
    while (cp < minL && lastPlain.charCodeAt(cp) === nowPlain.charCodeAt(cp)) cp += 1;
    pendingCaretPlain = cp + (nowPlain.length - lastPlain.length);
    applyLayerRichPlainEdit(locatedSegs, lastPlain, nowPlain);
    blocks = buildLayerRichBlocks(workspaceLayerPieces(), readRootTextOf);
    locatedSegs = locateSegmentsInPlain(blocks, session.getText());
    lastPlain = session.getText();
  });

  effect(() => {
    const nid = String(workspaceNode()?.id ?? "");
    displayFontSizeOverride();
    displayLineHeightOverride();
    typography().fontSize;
    typography().lineHeight;
    isLightPalette();
    workspaceLayerPieces();
    untracked(() => {
      if (disposed) return;
      const nextBlocks = buildLayerRichBlocks(workspaceLayerPieces(), readRootTextOf);
      const expectedPlain = blocksExpectedPlain(nextBlocks);
      const forceReload = nid !== loadedNodeId;
      blocks = nextBlocks;
      if (forceReload || session.getText().trimEnd() !== expectedPlain.trimEnd()) {
        suppressUpdate = true;
        try { session.setContent(blocksToRichJson(nextBlocks) as any, "json"); } finally { suppressUpdate = false; }
        loadedNodeId = nid;
        const plainNow = session.getText();
        locatedSegs = locateSegmentsInPlain(nextBlocks, plainNow);
        lastPlain = plainNow;
        if (forceReload || !caretInitDone) {
          caretInitDone = true;
          placeCaretAtPlain(plainNow.length);
        } else if (pendingCaretPlain !== null) {
          placeCaretAtPlain(pendingCaretPlain);
        }
        pendingCaretPlain = null;
      } else {
        loadedNodeId = nid;
        const plainNow = session.getText();
        locatedSegs = locateSegmentsInPlain(nextBlocks, plainNow);
        lastPlain = plainNow;
        pendingCaretPlain = null;
        if (!caretInitDone) { caretInitDone = true; placeCaretAtPlain(plainNow.length); }
      }
    });
  });

  setTimeout(() => { if (!disposed && !caretInitDone) { caretInitDone = true; placeCaretAtPlain(session.getText().length); } }, 0);

  cleanup(() => {
    if (workspaceScrollNode() === myScrollRef) workspaceScrollNode.set(null);
    disposed = true;
    stopUpdate();
    clearEditorSelection();
    if (editorRef.node === handle) editorRef.node = null;
    session.dispose();
  });

  return (
    <View testID="renderedLayerWrap" style={{ position: "relative", flex: 1, minHeight: 0, minWidth: 0, width: "100%", flexDirection: "column" }}>
      <Scroll
        testID="renderedLayerScroll"
        scrollbar={false}
        ref={(r: any) => { myScrollRef = r; workspaceScrollNode.set(r); }}
        onScroll={(e: { offset: { x: number; y: number } }) => {
          setContentTitleVisible(e.offset.y < firstHeadingBottomOffset());
        }}
        style={{ flex: 1, minHeight: 0, width: "100%" }}
      >
      <RichEditor
        testID="renderedLayerView"
        editor={session}
        onContentSizeChange={(e: { contentSize: { width: number; height: number } }) => {
          const nextH = Math.ceil(e.contentSize.height + 32);
          if (nextH !== editorH()) editorH.set(nextH);
        }}
        onSelectionChange={(e: { selection: { from: number; to: number } }) => {
          if (disposed) return;
          const doc = session.getJSON();
          setEditorSelection(plainOffsetFromPmPos(doc, e.selection.from), plainOffsetFromPmPos(doc, e.selection.to));
        }}
        styles={richStyles()}
        style={{ width: "100%", height: editorH(), flexShrink: 0, backgroundColor: "transparent" }}
      />
      </Scroll>
    </View>
  );
}
function LeafPlainLayerView(): JSX.Element {
  const ws0 = workspaceNode();
  const initialBody = displayBodyPlainText();
  const session: RichEditorSession = createRichEditor({
    content: initialBody,
    format: "text",
    plugins: [{ plugin: "history" }, undoRedoKeymap(), { plugin: "baseKeymap" }],
  });
  let disposed = false;
  let suppressUpdate = false;
  let loadedNodeId = String(ws0?.id ?? "");
  let caretInitDone = false;
  let myScrollRef: any = null;
  let lastPlain = session.getText();
  const editorH = signal<number>(Math.max(300, Math.ceil(session.getText().length / 38) * 40 + 80));

  const placeCaretAtPlain = (plainOff: number): void => {
    const doc = session.getJSON();
    const plainLen = session.getText().length;
    const pm = pmPosFromPlainOffset(doc, Math.max(0, Math.min(plainLen, plainOff)));
    session.run(setTextSelection(pm, pm));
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

  // 纯文本 1:1 写回：编辑器里的纯文本就是正文 body，回车就是 \n、空行就是 \n\n，不按字符串搜索猜位置。
  const stopUpdate = session.on("update", () => {
    if (disposed || suppressUpdate || session.composing) return;
    const nowPlain = session.getText();
    if (nowPlain === lastPlain) return;
    lastPlain = nowPlain;
    applyDisplayPlainBodyEdit(nowPlain);
  });

  effect(() => {
    const nid = String(workspaceNode()?.id ?? "");
    const nextBody = displayBodyPlainText();
    untracked(() => {
      if (disposed) return;
      if (nid !== loadedNodeId || session.getText() !== nextBody) {
        const isNodeSwitch = nid !== loadedNodeId;
        suppressUpdate = true;
        try { session.setContent(nextBody, "text"); } finally { suppressUpdate = false; }
        loadedNodeId = nid;
        lastPlain = session.getText();
        if (isNodeSwitch || !caretInitDone) placeCaretAtPlain(nextBody.length);
      }
      loadedNodeId = nid;
    });
  });

  const initTimer = setTimeout(() => {
    if (!disposed && !caretInitDone) { caretInitDone = true; placeCaretAtPlain(session.getText().length); }
  }, 0);

  cleanup(() => {
    clearTimeout(initTimer);
    disposed = true;
    if (workspaceScrollNode() === myScrollRef) workspaceScrollNode.set(null);
    stopUpdate();
    clearEditorSelection();
    if (editorRef.node === handle) editorRef.node = null;
    session.dispose();
  });

  let cachedHeadingKey = "";
  let cachedHeadingStyle: any = null;
  const headingStyle = (): any => {
    const ws = workspaceNode();
    const depth = ws ? Math.min(3, Math.max(1, nodeTreeHeadingDepth(String(ws.id)))) : 1;
    const st = (richStyles().nodes as any)?.["heading[level=" + depth + "]"] ?? richStyles().root;
    const key = `${depth}|${st.fontSize}|${st.lineHeight}|${String(st.color)}`;
    if (cachedHeadingStyle !== null && key === cachedHeadingKey) return cachedHeadingStyle;
    cachedHeadingKey = key;
    cachedHeadingStyle = { fontFamily: UI_FONT, fontSize: st.fontSize, lineHeight: st.lineHeight, fontWeight: 400, color: st.color, marginTop: 0, marginBottom: 10 };
    return cachedHeadingStyle;
  };

  return (
    <Scroll
      testID="renderedLayerScroll"
      scrollbar={false}
      ref={(r: any) => { myScrollRef = r; workspaceScrollNode.set(r); }}
      onScroll={(e: { offset: { x: number; y: number } }) => {
        setContentTitleVisible(e.offset.y < firstHeadingBottomOffset());
      }}
      style={{ flex: 1, minHeight: 0, width: "100%" }}
    >
      <View testID="renderedLayerView" style={{ width: "100%", flexDirection: "column", minWidth: 0, position: "relative" }}>
        <Text testID="displayLeafTitle" style={headingStyle()}>{String(workspaceNode()?.title ?? "")}</Text>
        <RichEditor
          testID="displayLayerBodyInput"
          editor={session}
          onContentSizeChange={(e: { contentSize: { width: number; height: number } }) => {
            const nextH = Math.ceil(e.contentSize.height + 32);
            if (nextH !== editorH()) editorH.set(nextH);
          }}
          onSelectionChange={(e: { selection: { from: number; to: number } }) => {
            if (disposed) return;
            const doc = session.getJSON();
            setEditorSelection(plainOffsetFromPmPos(doc, e.selection.from), plainOffsetFromPmPos(doc, e.selection.to));
          }}
          styles={richStyles()}
          style={{ width: "100%", height: editorH(), flexShrink: 0, backgroundColor: "transparent" }}
        />
      </View>
    </Scroll>
  );
}