/**
 * 查找胶囊：默认显示查找图标 + 快捷键 ⌘F；点击后横向展开为纯黑查找区域，
 * 仅包含查找图标、输入框与上一处/下一处定位按钮。再次点击查找图标、清空已输入查询
 * 或当前章节无正文时自动收起。展开/收起沿用带过冲回弹的胶囊缓动。
 */
import type { JSX } from "nsh";
import { Image, Text, View, cleanup, effect, reduceMotion, signal, untracked } from "nsh";
import { Button, Input } from "nsh/base";
import { closeFind, isCodeLayerOpen, findHitIndex, findOpen, findQuery, openFind, setEditorSelection, setFindHitIndex, setFindQuery } from "../store/ui";
import { workspaceText, workspaceCodeFormat, workspaceLevelRenderSource } from "../store/book";
import { stopPolishIfRunning } from "../store/ai";
import { activeExpandable, clearExpandable, requestExpandable } from "../../ui/expandable-coordinator";
import { findMatches } from "./editor-constants";
import { editorRef } from "./editor-ref";
import { renderedPlainText } from "./rendered-markdown";
import { IconButton, tipNode } from "./ui-buttons";
import {
  GLYPH_ARROW_DOWN,
  GLYPH_ARROW_UP,
  GLYPH_SEARCH,
  glyphUri,
} from "./chrome-glyphs";
import {
  CAPSULE_EXPANDED_BG,
  FILL_ACTIVE,
  FILL_HOVER,
  FILL_SELECTED,
  DESK_SHORTCUT_GAP,
  FILL_SELECTED_HOVER,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  INK_TERTIARY,
  LH_SM,
  MONOSPACE_FONT,
  STATE_TRANSITION,
} from "./ui-tokens";

const COLLAPSED_W = 50;
const EXPANDED_W = 236;
const HEIGHT = 28;
const OPEN_MS = 280;
const FIND_ID = "findCapsule";
const CLOSE_MS = 210;

const easeOutBack = (t: number, overshoot: number): number => {
  const c1 = overshoot;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
};

export function FindCapsule(): JSX.Element {
  const open = signal(false);
  const width = signal(COLLAPSED_W);
  let collapsing = false;
  let widthTimer: ReturnType<typeof setInterval> | null = null;
  let ignoreBlurUntil = 0;
  let pointerInside = false;

  const clearWidthTimer = (): void => {
    if (widthTimer !== null) {
      clearInterval(widthTimer);
      widthTimer = null;
    }
  };
  cleanup(() => clearWidthTimer());

  const animateTo = (target: number, duration: number, overshoot: number, done?: () => void): void => {
    clearWidthTimer();
    const from = width();
    if (reduceMotion() || Math.abs(from - target) < 0.5) {
      width.set(target);
      if (done !== undefined) done();
      return;
    }
    const startedAt = Date.now();
    const tick = (): void => {
      const progress = Math.min(1, (Date.now() - startedAt) / duration);
      const eased = easeOutBack(progress, overshoot);
      width.set(from + (target - from) * eased);
      if (progress >= 1) {
        clearWidthTimer();
        width.set(target);
        if (done !== undefined) done();
      }
    };
    widthTimer = setInterval(tick, 16);
    tick();
  };

  effect(() => {
    const want = findOpen();
    untracked(() => {
      if (want) {
        requestExpandable(FIND_ID);
        if (!open()) {
          open.set(true);
          ignoreBlurUntil = Date.now() + 300;
        }
        collapsing = false;
        animateTo(EXPANDED_W, OPEN_MS, 1.25);
      } else if (open() && !collapsing) {
        clearExpandable(FIND_ID);
        collapsing = true;
        animateTo(COLLAPSED_W, CLOSE_MS, 0.65, () => {
          open.set(false);
          collapsing = false;
        });
      }
    });
  });

  // 其他可展开胶囊打开时，查找立即收起。
  effect(() => {
    const active = activeExpandable();
    untracked(() => {
      if (findOpen() && active !== null && active !== FIND_ID) closeFind();
    });
  });

  const chapterText = (): string => workspaceText();

  const hits = (): { start: number; end: number }[] => {
    if (!findOpen()) return [];
    const basis = isCodeLayerOpen() ? chapterText() : renderedPlainText(workspaceLevelRenderSource(), workspaceCodeFormat());
    return findMatches(basis, findQuery());
  };

  const closeAndFocus = (): void => {
    closeFind();
    editorRef.node?.focus();
  };

  const toggleFindOpen = (): void => {
    if (findOpen()) closeAndFocus();
    else openFind();
  };

  const stepHit = (delta: number): void => {
    const list = hits();
    if (list.length === 0) return;
    const next = ((findHitIndex() + delta) % list.length + list.length) % list.length;
    setFindHitIndex(next);
    const hit = list[next];
    setEditorSelection(hit.start, hit.end);
    const node = editorRef.node;
    if (node !== null && isCodeLayerOpen()) {
      node.focus();
      node.setSelection(hit.start, hit.end);
    }
  };

  const onQueryChange = (value: string): void => {
    const hadQuery = findQuery() !== "";
    setFindQuery(value);
    // 已输入过查询后清空内容：自动收起。
    if (hadQuery && value === "") closeAndFocus();
  };

  const listEmpty = (): boolean => hits().length === 0;

  return (
    <View
      testID="findCapsule"
      onFocusIn={() => {
        ignoreBlurUntil = 0;
      }}
      onFocusOut={() => {
        if (Date.now() < ignoreBlurUntil || pointerInside) return;
        if (findOpen() && findQuery() === "") closeFind();
      }}
      onMouseEnter={() => { pointerInside = true; }}
      onMouseLeave={() => { pointerInside = false; }}
      style={{
        width: width(),
        height: HEIGHT,
        flexShrink: 0,
        borderRadius: 999,
        backgroundColor: open() ? CAPSULE_EXPANDED_BG : "transparent",
        overflow: "hidden",
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      <View
        testID="writeFindBar"
        style={{
          width: EXPANDED_W,
          height: HEIGHT,
          paddingHorizontal: 2,
          gap: 2,
          flexDirection: "row",
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        <Button
          testID="writeFindOpen"
          accessibilityLabel="查找"
          tooltip={tipNode("查找", "bottom")}
          selected={open()}
          onPress={toggleFindOpen}
          style={{
            width: open() ? 28 : COLLAPSED_W,
            height: 28,
            padding: 0,
            paddingLeft: open() ? 0 : 8,
            paddingRight: open() ? 0 : 8,
            gap: DESK_SHORTCUT_GAP,
            borderWidth: 0,
            borderRadius: 999,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            cursor: "pointer",
            backgroundColor: open() ? FILL_SELECTED : "transparent",
            ...STATE_TRANSITION,
          }}
          hoverStyle={{ backgroundColor: open() ? FILL_SELECTED_HOVER : FILL_HOVER }}
          activeStyle={{ backgroundColor: FILL_ACTIVE }}
        >
          <Image accessibilityElementsHidden src={glyphUri(GLYPH_SEARCH, INK_PRIMARY, 1.6)} style={{ width: 14, height: 14, flexShrink: 0 }} />
          <If when={!open()}>
            <Text
              testID="writeFindShortcut"
              style={{
                fontSize: FONT_SM,
                lineHeight: LH_SM,
                fontWeight: 400,
                fontFamily: MONOSPACE_FONT,
                color: INK_TERTIARY,
                flexShrink: 0,
              }}
            >
              ⌘F
            </Text>
          </If>
        </Button>
        <If when={open()}>
          <Input
            testID="writeFindInput"
            accessibilityLabel="查找…"
            value={findQuery()}
            onChange={(e: { value: string }) => onQueryChange(e.value)}
            onSubmit={() => stepHit(1)}
            onKeyPress={(e: { key: string }) => {
              if (e.key === "Escape") { if (stopPolishIfRunning()) return; closeAndFocus(); }
            }}
            placeholder="查找…"
            autoFocus
            style={{
              width: 150,
              height: 24,
              minHeight: 24,
              flexShrink: 0,
              fontSize: FONT_MD,
              lineHeight: LH_SM,
              paddingTop: 0,
              paddingBottom: 0,
              paddingLeft: 4,
              paddingRight: 4,
              color: INK_PRIMARY,
              placeholderColor: INK_TERTIARY,
              caretColor: INK_PRIMARY,
              backgroundColor: "transparent",
              borderWidth: 0,
              borderRadius: 999,
              outlineWidth: 0,
            }}
          />
          <IconButton
            testID="writeFindPrev"
            accessibilityLabel="上一个"
            icon={glyphUri(GLYPH_ARROW_UP, INK_PRIMARY, 1.6)}
            size={24}
            iconSize={12}
            disabled={listEmpty()}
            onPress={() => stepHit(-1)}
          />
          <IconButton
            testID="writeFindNext"
            accessibilityLabel="下一个"
            icon={glyphUri(GLYPH_ARROW_DOWN, INK_PRIMARY, 1.6)}
            size={24}
            iconSize={12}
            disabled={listEmpty()}
            onPress={() => stepHit(1)}
          />
        </If>
      </View>
    </View>
  );
}
