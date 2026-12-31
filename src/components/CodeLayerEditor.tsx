/**
 * 编码层 IDE 视图：外层容器与数字层一样干净（无徽标栏/卡片框/提示文字），本体为等宽代码面 + 左行号槽。
 * 行号画在原生 contentLayer 里，按 coordsAtPos 返回的真实行坐标定位，与文字同帧滚动不错位；
 * 当前行有淡底色与左侧 2px 红色标记条，代码标签按语法高亮着色；编辑代码实时写回最高层字段或章节正文。
 */
import type { JSX } from "nsh";
import { Scroll, Text, View, cleanup, effect, signal, untracked } from "nsh";
import { workspaceScrollNode } from "./workspace-scroll";
import { RichEditor, RichEditorPlugin, createRichEditor, setTextSelection, type RichEditorSession } from "nsh/base";
import { clearEditorSelection, displayFontSizeOverride, displayLineHeightOverride, setEditorSelection, typography } from "../store/ui";
import { applyCodeLayerEdit, codeLayerSourceText, workspaceCodeFormat } from "../store/book";
import { normalizeCodeFormat, syntaxToneClass, getDocumentRenderer } from "../../domain/document-renderers.js";
import { pmPosFromPlainOffset, plainOffsetFromPmPos } from "../../domain/detail-layers.js";
import { activeLineIndexForOffsets } from "../../domain/code-layer-model.js";
import { editorRef, type EditorSelectionHandle } from "./editor-ref";
import { undoRedoKeymap } from "./editor-keymap";
import { BORDER_INK, INK_PRIMARY, INK_TERTIARY, MONOSPACE_FONT, isLightPalette } from "./ui-tokens";

export const CODE_LAYER_RED = "#d93025";
export const CODE_GUTTER_WIDTH = 48;
export const CODE_GUTTER_DIVIDER_X = 41;
const CODE_SYNTAX_PLUGIN_KEY = "syntaxTags";

export interface GutterRow {
  lineNo: number;
  start: number;
  top: number;
  height: number;
}

export function codeLineMetrics(): { fontSize: number; lineHeight: number; gutterFontSize: number } {
  // 工具栏字号/行距是纯显示样式：编码层与数字层同样跟随显示预览变化，不改代码里的真实参数
  const fontSize = displayFontSizeOverride() ?? typography().fontSize;
  const ratio = displayLineHeightOverride() ?? typography().lineHeight;
  const lineHeight = Math.max(fontSize + 4, Math.round(fontSize * ratio * 10) / 10);
  return { fontSize, lineHeight, gutterFontSize: Math.max(10, fontSize - 2) };
}

export function CodeLayerEditor(props: { onFocusChange?: (focused: boolean) => void }): JSX.Element {
  const initialCode = codeLayerSourceText();
  const session: RichEditorSession = createRichEditor({
    content: initialCode,
    format: "text",
    plugins: [
      { plugin: "history" },
      undoRedoKeymap(),
      { plugin: "baseKeymap" },
      new RichEditorPlugin(CODE_SYNTAX_PLUGIN_KEY),
    ],
  });

  let lastSyncedPlain = session.getText();
  let lastStyledKey = "";
  let lastGutterKey = "";
  let myCodeScroll: any = null;
  const codeEditorH = signal<number>(Math.max(300, (session.getText().split('\n').length + 4) * 24 + 40));
  let didInitCaret = false;
  let initCaretTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  let hlTimer: ReturnType<typeof setTimeout> | null = null;
  let gutterTimer: ReturnType<typeof setTimeout> | null = null;
  const rowsSignal = signal<GutterRow[]>([]);
  const cursorPlain = signal<number>(initialCode.length);

  const applyHighlights = (): void => {
    if (disposed) return;
    const plainNow = session.getText();
    const light = isLightPalette();
    const fmt = normalizeCodeFormat(workspaceCodeFormat());
    const key = fmt + '|' + String(light) + '|' + plainNow;
    if (key === lastStyledKey) return;
    lastStyledKey = key;
    const renderer = getDocumentRenderer(fmt);
    const tokens = renderer.highlight(plainNow);
    const docJson = session.getJSON();
    const decos: any[] = [];
    for (const t of tokens) {
      const from = pmPosFromPlainOffset(docJson, t.start);
      const to = pmPosFromPlainOffset(docJson, t.end);
      if (to <= from) continue;
      decos.push({ from, to, kind: "inline", attrs: { class: syntaxToneClass(t.tone, light) } });
    }
    session.setDecorations(CODE_SYNTAX_PLUGIN_KEY, decos);
    refreshGutter();
  };

  // 每次按当前真实排版坐标计算；只在数值变化时写入 signal，避免排版前后缓存锁死导致折行错位或无限刷新。
  const refreshGutter = (): void => {
    if (disposed) return;
    const plain = session.getText();
    const m = codeLineMetrics();
    lastGutterKey = plain + '@' + String(m.fontSize) + ':' + String(m.lineHeight);
    const docJson = session.getJSON();
    const lines = plain.split("\n");
    const fallbackH = m.lineHeight;
    const out: GutterRow[] = [];
    let off = 0;
    for (let i = 0; i < lines.length; i += 1) {
      const pm = pmPosFromPlainOffset(docJson, off);
      const c = session.coordsAtPos(pm) as { y?: number; height?: number } | null;
      const h = c && typeof c.height === "number" && c.height > 0 ? c.height : fallbackH;
      const y = c && typeof c.y === "number" && Number.isFinite(c.y) ? c.y : i * fallbackH;
      out.push({ lineNo: i + 1, start: off, top: y, height: h });
      off += lines[i].length + 1;
    }
    const prev = rowsSignal();
    const same = prev.length === out.length && prev.every((r, i) => r.lineNo === out[i].lineNo && r.start === out[i].start && Math.abs(r.top - out[i].top) < 0.5 && Math.abs(r.height - out[i].height) < 0.5);
    if (!same) rowsSignal.set(out);
  };

  const moveCaretToEnd = (): void => {
    const plain = session.getText();
    const pm = pmPosFromPlainOffset(session.getJSON(), plain.length);
    session.run(setTextSelection(pm, pm));
    cursorPlain.set(plain.length);
    setEditorSelection(plain.length, plain.length);
  };

  const ensureInitialCaret = (): void => {
    if (disposed || didInitCaret) return;
    didInitCaret = true;
    session.focus();
    moveCaretToEnd();
    refreshGutter();
  };

  applyHighlights();

  const handle: EditorSelectionHandle = {
    focus: () => { session.focus(); },
    setSelection: (start: number, end?: number) => {
      const doc = session.getJSON();
      const a = pmPosFromPlainOffset(doc, start);
      const b = end === undefined ? a : pmPosFromPlainOffset(doc, end);
      session.run(setTextSelection(a, b));
      cursorPlain.set(end === undefined ? start : b);
    },
  };
  editorRef.node = handle;

  const stopUpdate = session.on("update", () => {
    if (disposed) return;
    const textNow = session.getText();
    if (textNow !== lastSyncedPlain) {
      const ok = applyCodeLayerEdit(textNow);
      if (ok) {
        lastSyncedPlain = codeLayerSourceText();
      } else if (hlTimer === null) {
        setTimeout(() => {
          if (disposed) return;
          if (session.getText() !== lastSyncedPlain) {
            session.setContent(lastSyncedPlain, "text");
            moveCaretToEnd();
          }
        }, 0);
      }
    }
    if (hlTimer !== null) clearTimeout(hlTimer);
    hlTimer = setTimeout(() => { hlTimer = null; applyHighlights(); refreshGutter(); }, 0);
  });
  const stopFocus = session.on("focus", () => { if (!disposed) props.onFocusChange?.(true); });
  const stopBlur = session.on("blur", () => { if (!disposed) props.onFocusChange?.(false); });

  effect(() => {
    const src = codeLayerSourceText();
    workspaceCodeFormat();
    isLightPalette();
    const m = codeLineMetrics();
    m.fontSize; m.lineHeight; m.gutterFontSize;
    untracked(() => {
      if (disposed || session.composing) return;
      if (session.getText() !== src) {
        session.setContent(src, "text");
        lastSyncedPlain = session.getText();
        moveCaretToEnd();
      } else {
        lastSyncedPlain = src;
      }
      applyHighlights();
      refreshGutter();
      // 字号/行距变化后的重排需要一帧布局，布局完成后再补一次真实坐标同步
      if (gutterTimer !== null) clearTimeout(gutterTimer);
      gutterTimer = setTimeout(() => { gutterTimer = null; if (!disposed) refreshGutter(); }, 80);
    });
  });

  refreshGutter();
  initCaretTimer = setTimeout(() => { initCaretTimer = null; ensureInitialCaret(); }, 0);

  cleanup(() => {
    if (workspaceScrollNode() === myCodeScroll) workspaceScrollNode.set(null);
    disposed = true;
    if (initCaretTimer !== null) clearTimeout(initCaretTimer);
    if (hlTimer !== null) clearTimeout(hlTimer);
    if (gutterTimer !== null) clearTimeout(gutterTimer);
    stopUpdate();
    stopFocus();
    stopBlur();
    clearEditorSelection();
    if (editorRef.node === handle) editorRef.node = null;
    session.dispose();
  });

  const activeRowIdx = (): number => activeLineIndexForOffsets(rowsSignal().map((r) => r.start), cursorPlain());
  const activeRow = (): GutterRow | null => rowsSignal()[activeRowIdx()] ?? null;

  return (
    <View testID="codeLayerWrap" style={{ flex: 1, minHeight: 0, minWidth: 0, width: "100%", backgroundColor: "transparent" }}>
      <Scroll
        testID="codeLayerScroll"
        scrollbar={false}
        ref={(r: any) => { myCodeScroll = r; workspaceScrollNode.set(r); }}
        style={{ flex: 1, minHeight: 0, width: "100%" }}
      >
      <RichEditor
        testID="codeLayerEditor"
        editor={session}
        autoFocus={true}
        onContentSizeChange={(e: { contentSize: { width: number; height: number } }) => {
          const nextH = Math.ceil(e.contentSize.height + 32);
          if (nextH !== codeEditorH()) codeEditorH.set(nextH);
          ensureInitialCaret();
          refreshGutter();
        }}
        onSelectionChange={(e: { selection: { from: number; to: number } }) => {
          const doc = session.getJSON();
          const s = plainOffsetFromPmPos(doc, e.selection.from);
          cursorPlain.set(s);
          setEditorSelection(s, plainOffsetFromPmPos(doc, e.selection.to));
        }}
        contentLayer={
          <View testID="codeGutterLayer" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, pointerEvents: "none" }}>
            <If when={activeRow() !== null}>
              <View
                testID="codeActiveLineBg"
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: activeRow()?.top ?? 0,
                  height: activeRow()?.height ?? codeLineMetrics().lineHeight,
                  backgroundColor: isLightPalette() ? "rgba(45,92,140,0.07)" : "rgba(150,200,245,0.10)",
                }}
              />
              <View
                testID="codeActiveLineBar"
                style={{ position: "absolute", left: 0, top: activeRow()?.top ?? 0, width: 2, height: activeRow()?.height ?? codeLineMetrics().lineHeight, backgroundColor: CODE_LAYER_RED }}
              />
            </If>
            <View style={{ position: "absolute", left: CODE_GUTTER_DIVIDER_X, top: 0, bottom: 0, width: 1, backgroundColor: BORDER_INK, opacity: 0.55 }} />
            <Each of={rowsSignal()} key={(r: GutterRow) => String(r.lineNo)}>
              {(rFn: () => GutterRow) => {
                const lineNo = rFn().lineNo;
                const currentRow = (): GutterRow => rowsSignal().find((x) => x.lineNo === lineNo) ?? { lineNo, start: 0, top: 0, height: 24 };
                return (
                  <Text
                    testID={"codeLineNo-" + String(lineNo)}
                    style={{
                      position: "absolute",
                      left: 2,
                      width: CODE_GUTTER_DIVIDER_X - 8,
                      top: currentRow().top,
                      height: currentRow().height,
                      fontFamily: MONOSPACE_FONT,
                      fontSize: codeLineMetrics().gutterFontSize,
                      lineHeight: currentRow().height,
                      fontWeight: 400,
                      textAlign: "right",
                      color: activeRowIdx() === lineNo - 1 ? INK_PRIMARY : INK_TERTIARY,
                    }}
                  >
                    {String(lineNo)}
                  </Text>
                );
              }}
            </Each>
          </View>
        }
        styles={{
          root: { backgroundColor: "transparent", fontFamily: MONOSPACE_FONT, fontWeight: 400, fontSmoothing: "antialiased" },
          content: { fontFamily: MONOSPACE_FONT, fontSize: codeLineMetrics().fontSize, lineHeight: codeLineMetrics().lineHeight, fontWeight: 400, color: INK_PRIMARY, fontSmoothing: "antialiased", paddingLeft: CODE_GUTTER_WIDTH, paddingRight: 11, paddingTop: 2, paddingBottom: 16 },
          caret: { backgroundColor: CODE_LAYER_RED },
          nodes: { paragraph: { fontFamily: MONOSPACE_FONT, fontSize: codeLineMetrics().fontSize, lineHeight: codeLineMetrics().lineHeight, fontWeight: 400, color: INK_PRIMARY, marginTop: 0, marginBottom: 0 } },
        }}
        style={{ width: "100%", height: codeEditorH(), flexShrink: 0, backgroundColor: "transparent" }}
      />
      </Scroll>
    </View>
  );
}