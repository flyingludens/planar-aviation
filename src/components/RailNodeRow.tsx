/**
 * 目录树单行：用组件库 FdListRow 承载行布局与槽位，保留目录特有的缩进、折叠、重命名与行尾操作。
 */
import type { JSX } from "nsh";
import { Image, Text, View, cleanup, effect, signal, reduceMotion, untracked } from "nsh";
import { Input } from "nsh/base";
import { FdListRow } from "fang-material-style-nsh";
import { selectNode } from "../store/ui";
import { saveNow } from "../store/save";
import { chapterId, selectedNodeId } from "../store/book";
import { RailRowActions } from "./RailRowActions";
import { glyphUri, GLYPH_CHEVRON_DOWN } from "./chrome-glyphs";
import { RAIL_FOLD_EASE, RAIL_FOLD_MS } from "./rail-motion";
import {
  RAIL_CARET_SIZE,
  RAIL_DOT,
  RAIL_INDENT_STEP,
  RAIL_LEADING_INSET,
  RAIL_ROW_GAP,
  RAIL_ROW_H_CHAPTER,
  RAIL_ROW_PR,
  RAIL_ROW_RADIUS,
  RAIL_ROWS_GAP,
  railLevelCaretIcon,
  railLevelFontSize,
  railLevelLineHeight,
} from "./rail-layout";
import {
  FILL_HOVER,
  FILL_SELECTED,
  INK_PRIMARY,
  INK_TERTIARY,
  RADIUS_PILL,
  RAIL_DOT_INK,
  STATE_TRANSITION,
} from "./ui-tokens";

export interface TreeRow {
  node: any;
  depth: number;
  hasChildren: boolean;
  collapsed: boolean;
  visible: boolean;
}

export function nodeDisplayTitle(node: any): string {
  return node?.title || "未命名";
}

export interface RailNodeRowProps {
  entry: () => TreeRow;
  editingId: () => string | null;
  onToggleFold: (event: { id: string }) => void;
  onStartRename: (event: { id: string }) => void;
  onEndRename: (event: { id: string }) => void;
  onRenameNode: (id: string, title: string) => void;
  onRequestRemove: (node: any) => void;
  onAddChild: (id: string) => void;
}

export function RailNodeRow(props: RailNodeRowProps): JSX.Element {
  const hovered = signal(false);
  const draft = signal("");

  const id = String(props.entry().node.id);
  const rowHeight = RAIL_ROW_H_CHAPTER;
  const contentH = rowHeight;
  const fontSize = (): number => railLevelFontSize(props.entry().depth);
  const lineHeight = (): number => railLevelLineHeight(props.entry().depth);
  const caretIcon = (): number => railLevelCaretIcon(props.entry().depth);
  const fullH = rowHeight + RAIL_ROWS_GAP;
  const outerH = signal(props.entry().visible ? fullH : 0);
  const outerOpacity = signal(props.entry().visible ? 1 : 0);
  let foldTimer: ReturnType<typeof setInterval> | null = null;
  const stopFoldTimer = (): void => {
    if (foldTimer !== null) {
      clearInterval(foldTimer);
      foldTimer = null;
    }
  };
  cleanup(stopFoldTimer);
  effect(() => {
    const visible = props.entry().visible;
    const reduced = reduceMotion();
    untracked(() => {
      stopFoldTimer();
      const target = visible ? fullH : 0;
      const targetOpacity = visible ? 1 : 0;
      if (reduced) {
        outerH.set(target);
        outerOpacity.set(targetOpacity);
        return;
      }
      const from = outerH();
      const fromOpacity = outerOpacity();
      if (Math.abs(from - target) < 0.01) {
        outerH.set(target);
        outerOpacity.set(targetOpacity);
        return;
      }
      const startedAt = Date.now();
      const tick = (): void => {
        const progress = Math.min(1, (Date.now() - startedAt) / RAIL_FOLD_MS);
        const eased = 1 - Math.pow(1 - progress, 3);
        outerH.set(from + (target - from) * eased);
        outerOpacity.set(fromOpacity + (targetOpacity - fromOpacity) * eased);
        if (progress >= 1) {
          stopFoldTimer();
          outerH.set(target);
          outerOpacity.set(targetOpacity);
        }
      };
      foldTimer = setInterval(tick, 16);
      tick();
    });
  });

  // 高亮只取决于选中的节点/章节 id；不读整本 book()，这样正文每敲一个字都不会让每一行
  // 重新判断一次自己是否当前行。
  const isCurrent = (): boolean => {
    const sel = selectedNodeId();
    const activeId = sel === "" || sel === null || sel === undefined ? chapterId() : String(sel);
    return id === activeId;
  };
  const isEditing = (): boolean => props.editingId() === id;
  const showInlineActions = (): boolean => hovered() && !isEditing();

  // 防重入：Enter 先 submit 再 blur、Escape 取消后再 blur，都只执行第一次收尾。
  let finished = false;

  const beginRename = (): void => {
    if (isEditing()) return;
    finished = false;
    draft.set(String(props.entry().node.title ?? ""));
    props.onStartRename({ id });
  };

  const commitRename = (): void => {
    if (finished || props.editingId() !== id) return;
    finished = true;
    props.onEndRename({ id });
    const next = draft().trim();
    if (next !== "") props.onRenameNode(id, next);
  };

  const cancelRename = (): void => {
    if (finished) return;
    finished = true;
    draft.set(String(props.entry().node.title ?? ""));
    props.onEndRename({ id });
  };

  const selectThis = (): void => {
    if (isEditing()) return;
    void saveNow();
    selectNode(id);
  };

  const pressName = (): void => {
    // 点标题行只做选中；折叠/展开子项只由左侧 caret 按钮承担。
    selectThis();
  };

  const leading = (): JSX.Element => {
    if (!props.entry().hasChildren) {
      return (
        <View
          style={{
            width: RAIL_DOT,
            height: RAIL_DOT,
            borderRadius: RADIUS_PILL,
            backgroundColor: RAIL_DOT_INK,
          }}
        />
      );
    }
    const collapsed = props.entry().collapsed;
    return (
      <View
        testID={"railCaret-" + id}
        role="button"
        accessibilityLabel={collapsed ? "展开" : "折叠"}
        onPress={() => { if (!isEditing()) props.onToggleFold({ id }); }}
        style={{
          width: RAIL_CARET_SIZE,
          height: RAIL_CARET_SIZE,
          minWidth: RAIL_CARET_SIZE,
          minHeight: RAIL_CARET_SIZE,
          marginLeft: -4,
          marginRight: -4,
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <View
          testID={"railCaretIcon-" + id}
          style={{
            width: caretIcon(),
            height: caretIcon(),
            flexShrink: 0,
            transform: [{ rotate: collapsed ? "-90deg" : "0deg" }],
            transitionProperty: "transform",
            transitionDuration: reduceMotion() ? 0 : RAIL_FOLD_MS,
            transitionTimingFunction: RAIL_FOLD_EASE,
          }}
        >
          <Image
            accessibilityElementsHidden
            src={glyphUri(GLYPH_CHEVRON_DOWN, INK_PRIMARY, 1.6)}
            style={{ width: "100%", height: "100%" }}
          />
        </View>
      </View>
    );
  };

  const meta = (): JSX.Element => (
    <RailRowActions
      visible={showInlineActions}
      height={contentH}
      renameTestID={"writeRenameNode-" + id}
      removeTestID={"writeRemoveNode-" + id}
      addTestID={"railAddChild-" + id}
      renameLabel={"重命名 " + nodeDisplayTitle(props.entry().node)}
      removeLabel={"删除 " + nodeDisplayTitle(props.entry().node)}
      addLabel={"在「" + nodeDisplayTitle(props.entry().node) + "」下新建下一级"}
      onRename={() => beginRename()}
      onRemove={() => props.onRequestRemove(props.entry().node)}
      onAdd={() => props.onAddChild(id)}
    />
  );

  return (
    <View
      role="button"
      accessibilityLabel={nodeDisplayTitle(props.entry().node)}
      onPress={pressName}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      style={{
        width: "100%",
        minWidth: 0,
        boxSizing: "border-box",
        // 缩进放在行外：层级越深，行左缘越靠右，行外框宽度相应变窄。
        paddingLeft: RAIL_INDENT_STEP * props.entry().depth,
        height: outerH(),
        opacity: outerOpacity(),
        overflow: "hidden",
        pointerEvents: props.entry().visible ? "auto" : "none",
      }}
    >
      <FdListRow
        testID={"writeNodeRow-" + id}
        interactive={false}
        active={isCurrent()}
        divided={false}
        leading={leading()}
        meta={meta()}
        style={{
          position: "relative",
          width: "100%",
          boxSizing: "border-box",
          height: rowHeight,
          minHeight: rowHeight,
          paddingTop: 0,
          paddingBottom: 0,
          paddingLeft: RAIL_LEADING_INSET,
          paddingRight: RAIL_ROW_PR,
          gap: RAIL_ROW_GAP,
          borderRadius: RAIL_ROW_RADIUS,
          backgroundColor: isCurrent() ? FILL_SELECTED : (hovered() ? FILL_HOVER : "transparent"),
          cursor: "pointer",
          ...STATE_TRANSITION,
        }}
      >
        <If
          when={isEditing()}
          else={
            <View
              testID={"writeNode-" + id}
              style={{
                width: "100%",
                minWidth: 0,
                height: contentH,
                alignItems: "flex-start",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  numberOfLines: 1,
                  textOverflow: "ellipsis",
                  maxWidth: "100%",
                  flexShrink: 1,
                  minWidth: 0,
                  fontSize: fontSize(),
                  lineHeight: lineHeight(),
                  fontWeight: 400,
                  color: INK_PRIMARY,
                }}
              >
                {nodeDisplayTitle(props.entry().node)}
              </Text>
            </View>
          }
        >
          <View
            onFocusOut={() => commitRename()}
            style={{
              width: "100%",
              minWidth: 0,
              height: contentH,
              justifyContent: "center",
            }}
          >
            <Input
              testID={"railRenameInput-" + id}
              accessibilityLabel={"重命名 " + nodeDisplayTitle(props.entry().node)}
              value={draft()}
              onChange={(e: { value: string }) => draft.set(e.value)}
              onSubmit={() => commitRename()}
              onKeyPress={(e: { key: string }) => {
                if (e.key === "Escape") cancelRename();
              }}
              autoFocus
              style={{
                width: "100%",
                height: contentH,
                fontSize: fontSize(),
                lineHeight: lineHeight(),
                fontWeight: 400,
                color: INK_PRIMARY,
                placeholderColor: INK_TERTIARY,
                caretColor: INK_PRIMARY,
                backgroundColor: "transparent",
                borderWidth: 0,
                borderRadius: 0,
                outlineWidth: 0,
                paddingTop: 0,
                paddingBottom: 0,
                paddingLeft: 0,
                paddingRight: 0,
              }}
            />
          </View>
        </If>
      </FdListRow>
    </View>
  );
}
