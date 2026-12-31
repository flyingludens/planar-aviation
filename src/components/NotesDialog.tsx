/**
 * 随笔弹窗：顶部新随笔捕获框（保存才写入列表）+ 固定 4 条高度的列表视口。
 * 点击条目在原槽位平滑过渡卡片高度并交叉切换紧凑/展开两套布局（展开与收起均有动效），
 * 展开卡正文阅读区加大、按钮区固定在展开区域下方；紧凑态悬停显示编辑与删除。
 */
import type { JSX } from "nsh";
import { Scroll, Text, View, cleanup, effect, reduceMotion, signal, untracked } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import { AppInput } from "./app-input";
import { TitlelessWindow } from "./TitlelessWindow";
import { ConfirmDialog } from "./ConfirmDialog";
import { ActionButton } from "./ui-buttons";
import { closePanelIf, noteDraftText, setNoteDraftText, panel } from "../store/ui";
import { book, updateNotes } from "../store/book";
import { FILL_HOVER, FILL_SELECTED, FONT_MD, FONT_SM, INK_PRIMARY, INK_TERTIARY, LH_MD, LH_SM, SPACE_3, STATE_TRANSITION, UI_FONT, cardHoverShadow, cardRestShadow } from "./ui-tokens";

export const NOTE_ROW_H = 52;
export const NOTE_MAX_VISIBLE_ROWS = 4;
export const NOTE_EXPAND_MS = 220;
export const NOTE_EXPANDED_BODY_MIN_H = 104;

const WINDOW_HEADER_H = 80;
const CONTENT_PT = 12;
const CONTENT_PB = 24;
const INPUT_H = 56;
const FOOTER_H = 36;
const EXPANDED_MIN_CARD_H = 212; // 14(上内距) + 24(meta) + 12(距) + 104(正文最小高) + 12(距) + 34(底部按钮栏) + 12(下内距) = 212

/** 卡片高度缓动插值（easeOutCubic）：elapsedMs∈[0,duration] 单调从 fromH 过渡到 toH。 */
export function noteCardHeightAt(fromH: number, toH: number, elapsedMs: number, durationMs: number = NOTE_EXPAND_MS): number {
  const p = Math.max(0, Math.min(1, elapsedMs / durationMs));
  return fromH + (toH - fromH) * (1 - Math.pow(1 - p, 3));
}

/** 交叉过渡内容透明度：切换布局时前 35% 淡到 0，中点换布局后在 35%~90% 淡回 1；不切换布局时恒为 1。 */
export function noteCardOpacityAt(elapsedMs: number, needSwap: boolean, durationMs: number = NOTE_EXPAND_MS): number {
  if (!needSwap) return 1;
  const p = Math.max(0, Math.min(1, elapsedMs / durationMs));
  if (p < 0.35) return Math.max(0, 1 - p / 0.35);
  if (p >= 0.9) return 1;
  return (p - 0.35) / 0.55;
}

const firstLine = (text: string): string => {
  const head = String(text ?? "").split("\n")[0].trim();
  return head === "" ? "（空）" : head;
};

const pad2 = (n: number): string => (n < 10 ? "0" + n : String(n));

const timeOf = (at: number): string => {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
};

interface NoteCardItemProps {
  id: string;
  text: () => string;
  at: () => number;
  isOpen: () => boolean;
  isEditing: () => boolean;
  hovered: () => boolean;
  editDraft: () => string;
  onHoverChange: (hovering: boolean) => void;
  onToggle: () => void;
  onStartEdit: () => void;
  onChangeEditDraft: (value: string) => void;
  onCommitEdit: () => void;
  onCancelEdit: () => void;
  onRemove: () => void;
}

/**
 * 单张随笔卡：外层高度用逐帧插值（GPUI 不支持 transitionProperty:height），内层内容交叉淡入淡出并在中点换布局分支。
 * 展开和收起两个方向都有高度与透明度过渡；两支互斥挂载，任何时刻都不会出现双份首行或双份 testID。
 */
function NoteCardItem(props: NoteCardItemProps): JSX.Element {
  const initialOpen = untracked(() => props.isOpen());
  const mode = signal<"compact" | "expanded">(initialOpen ? "expanded" : "compact");
  const cardH = signal(initialOpen ? EXPANDED_MIN_CARD_H : NOTE_ROW_H);
  const contentOpacity = signal(1);
  const naturalH = signal(0);
  let timer: ReturnType<typeof setInterval> | null = null;

  const stopTimer = (): void => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
  cleanup(stopTimer);

  const targetHeight = (measured: number, open: boolean): number => {
    if (!open) return NOTE_ROW_H;
    return Math.max(EXPANDED_MIN_CARD_H, measured > 0 ? measured : 0);
  };

  effect(() => {
    const open = props.isOpen();
    const measured = naturalH();
    untracked(() => {
      stopTimer();
      const toH = targetHeight(measured, open);
      const targetMode: "compact" | "expanded" = open ? "expanded" : "compact";
      if (reduceMotion()) {
        mode.set(targetMode);
        cardH.set(toH);
        contentOpacity.set(1);
        return;
      }
      const fromH = cardH();
      const startMode = mode();
      const needSwap = startMode !== targetMode;
      if (!needSwap && Math.abs(fromH - toH) < 0.5) {
        cardH.set(toH);
        contentOpacity.set(1);
        return;
      }
      let swapped = !needSwap;
      const startedAt = Date.now();
      const tick = (): void => {
        const elapsed = Date.now() - startedAt;
        const p = Math.min(1, elapsed / NOTE_EXPAND_MS);
        cardH.set(noteCardHeightAt(fromH, toH, elapsed));
        if (!swapped && p >= 0.35) {
          swapped = true;
          mode.set(targetMode);
        }
        contentOpacity.set(noteCardOpacityAt(elapsed, needSwap));
        if (p >= 1) {
          stopTimer();
          if (!swapped) mode.set(targetMode);
          cardH.set(toH);
          contentOpacity.set(1);
        }
      };
      timer = setInterval(tick, 16);
      tick();
    });
  });

  return (
    <View
      testID={"noteItem-" + props.id}
      onMouseEnter={() => props.onHoverChange(true)}
      onMouseLeave={() => props.onHoverChange(false)}
      style={{
        borderRadius: 10,
        backgroundColor: props.isOpen() ? FILL_SELECTED : (props.hovered() ? FILL_HOVER : "transparent"),
        boxShadow: props.hovered() ? cardHoverShadow() : cardRestShadow(),
        ...STATE_TRANSITION,
        flexDirection: "column",
        flexShrink: 0,
        width: "100%",
        height: cardH(),
        overflow: "hidden",
      }}
    >
      <View
        testID={"noteExpand-" + props.id}
        onLayout={(e) => {
          const h = e.bounds.size.height;
          if (h > 0 && Math.abs(naturalH() - h) > 0.5) naturalH.set(h);
        }}
        style={{ width: "100%", flexShrink: 0, opacity: contentOpacity() }}
      >
        <If when={mode() === "compact"}>
          <View style={{ flexDirection: "row", alignItems: "center", height: NOTE_ROW_H, flexShrink: 0, minWidth: 0 }}>
            <View
              testID={"noteRow-" + props.id}
              role="button"
              accessibilityLabel={firstLine(props.text())}
              onPress={() => props.onToggle()}
              style={{ flex: 1, minWidth: 0, height: NOTE_ROW_H, paddingLeft: 12, paddingRight: 8, justifyContent: "center", gap: 2 }}
            >
              <Text testID={"noteTitle-" + props.id} style={{ fontFamily: UI_FONT, numberOfLines: 1, fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY }}>
                {firstLine(props.text())}
              </Text>
              <View testID={"noteAt-" + props.id}>
                <Text testID={"noteTime-" + props.id} style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_TERTIARY }}>
                  {timeOf(props.at())}
                </Text>
              </View>
            </View>
            <If when={props.hovered()}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingRight: 8, flexShrink: 0 }}>
                <FdButton variant="text" compact testID={"noteEdit-" + props.id} onPress={() => props.onStartEdit()}>编辑</FdButton>
                <FdButton variant="text" compact testID={"noteDelete-" + props.id} onPress={() => props.onRemove()}>删除</FdButton>
              </View>
            </If>
          </View>
        </If>
        <If when={mode() === "expanded"}>
          <View testID={"noteExpandedCard-" + props.id} style={{ flexDirection: "column", paddingTop: 14, paddingLeft: 16, paddingRight: 16, paddingBottom: 12, gap: 12, width: "100%" }}>
            {/* 顶部仅放时间与点击收起区，保持干净 */}
            <View style={{ flexDirection: "row", alignItems: "center", height: 24, minWidth: 0 }}>
              <View
                testID={"noteRow-" + props.id}
                role="button"
                accessibilityLabel={firstLine(props.text())}
                onPress={() => props.onToggle()}
                style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", height: 24 }}
              >
                <Text testID={"noteTime-" + props.id} style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_TERTIARY }}>
                  {timeOf(props.at())}
                </Text>
              </View>
            </View>
            {/* 加大正文阅读区（最小 104px 高） */}
            <View testID={"noteBodyArea-" + props.id} style={{ width: "100%", minHeight: NOTE_EXPANDED_BODY_MIN_H, flexShrink: 0, flexDirection: "column" }}>
              <If when={!props.isEditing()}>
                <Text testID={"noteFullText-" + props.id} style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: 22, fontWeight: 400, color: INK_PRIMARY, width: "100%" }}>
                  {props.text()}
                </Text>
              </If>
              <If when={props.isEditing()}>
                <AppInput
                  testID={"noteEditInput-" + props.id}
                  multiline
                  variant="outlined"
                  value={props.editDraft()}
                  onChange={({ value }) => props.onChangeEditDraft(value)}
                  accessibilityLabel="编辑随笔内容"
                />
              </If>
            </View>
            {/* 按钮区固定在展开区域下方 */}
            <View testID={"noteActionsBar-" + props.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8, height: 34, width: "100%", flexShrink: 0 }}>
              <If when={!props.isEditing()}>
                <FdButton variant="text" compact testID={"noteCollapseBtn-" + props.id} onPress={() => props.onToggle()}>收起</FdButton>
                <FdButton variant="text" compact testID={"noteEdit-" + props.id} onPress={() => props.onStartEdit()}>编辑</FdButton>
                <FdButton variant="text" compact testID={"noteDelete-" + props.id} onPress={() => props.onRemove()}>删除</FdButton>
              </If>
              <If when={props.isEditing()}>
                <ActionButton variant="text" testID={"noteEditCancel-" + props.id} onPress={() => props.onCancelEdit()}>取消</ActionButton>
                <ActionButton variant="filled" testID={"noteEditDone-" + props.id} disabled={props.editDraft().trim() === ""} onPress={() => props.onCommitEdit()}>完成</ActionButton>
              </If>
            </View>
          </View>
        </If>
      </View>
    </View>
  );
}

export function NotesDialog(): JSX.Element {
  const ordered = (): any[] => [...(book()?.notes ?? [])].filter((n) => String(n.text ?? "").trim() !== "").sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));

  const expandedId = signal("");
  const hoveredId = signal("");
  const editingId = signal("");
  const editDraft = signal("");
  const contentStackH = signal(0);
  let wasOpen = panel() === "notes";
  effect(() => {
    const isOpen = panel() === "notes";
    if (isOpen && !wasOpen) {
      expandedId.set("");
      editingId.set("");
      hoveredId.set("");
      setNoteDraftText("");
      const notes = book()?.notes ?? [];
      const clean = notes.filter((n: any) => String(n.text ?? "").trim() !== "");
      if (clean.length !== notes.length) updateNotes(clean);
    }
    wasOpen = isOpen;
  });

  const close = (): void => {
    setNoteDraftText("");
    closePanelIf("notes");
  };

  const save = (): void => {
    if (!canSave()) return;
    const item = { id: "note-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10).padEnd(8, "0"), text: noteDraftText(), at: Date.now() };
    updateNotes([item, ...(book()?.notes ?? [])]);
    setNoteDraftText("");
    closePanelIf("notes");
  };

  const title = (): string => "随笔";
  const canSave = (): boolean => noteDraftText().trim() !== "";

  // 视口始终保留至少 4 个条目的高度（不随条目少收缩），超过 4 条时内部滚动。
  const listViewportH = (): number => NOTE_MAX_VISIBLE_ROWS * NOTE_ROW_H;
  const dialogHeight = (): number => {
    const innerH = contentStackH() > 0 ? contentStackH() : (INPUT_H + SPACE_3 + listViewportH() + SPACE_3 + FOOTER_H);
    return WINDOW_HEADER_H + CONTENT_PT + CONTENT_PB + innerH;
  };

  const toggleExpand = (id: string): void => {
    if (editingId() !== "" && editingId() !== id) editingId.set("");
    if (editingId() === id) return;
    expandedId.set(expandedId() === id ? "" : id);
  };

  const startEdit = (id: string): void => {
    const hit = (book()?.notes ?? []).find((n: any) => String(n.id) === id);
    if (!hit) return;
    editDraft.set(String(hit.text ?? ""));
    expandedId.set(id);
    editingId.set(id);
  };

  const commitEdit = (id: string): void => {
    if (editDraft().trim() === "") return;
    updateNotes((book()?.notes ?? []).map((n: any) => (String(n.id) === id ? { ...n, text: editDraft() } : n)));
    editingId.set("");
  };

  const doomedNoteId = signal<string | null>(null);

  const removeNote = (id: string): void => {
    updateNotes((book()?.notes ?? []).filter((n: any) => String(n.id) !== id));
    if (expandedId() === id) expandedId.set("");
    if (editingId() === id) editingId.set("");
  };

  return (
    <>
    <TitlelessWindow
      id="dialog-notes"
      open={panel() === "notes"}
      title={title()}
      testID="notesDialog"
      width={620}
      height={dialogHeight()}
      minHeight={260}
      scroll={false}
      onClose={close}
    >
      <View testID="notesCapture" style={{ width: "100%", flexShrink: 0, flexDirection: "column" }}>
        <View
          testID="notesContentStack"
          onLayout={(e) => {
            const h = e.bounds.size.height;
            if (h > 0 && Math.abs(contentStackH() - h) > 0.5) contentStackH.set(h);
          }}
          style={{ width: "100%", flexDirection: "column", gap: SPACE_3, flexShrink: 0 }}
        >
          <View style={{ height: INPUT_H, width: "100%", flexShrink: 0 }}>
            <AppInput
              testID="notesDraftInput"
              multiline
              variant="outlined"
              autoFocus
              value={noteDraftText()}
              onChange={({ value }) => setNoteDraftText(value)}
              placeholder="记下这一刻的灵感…"
              accessibilityLabel="记下这一刻的灵感…"
            />
          </View>
          <View
            testID="notesListViewport"
            style={{ height: listViewportH(), minHeight: listViewportH(), width: "100%", flexShrink: 0, flexDirection: "column" }}
          >
            <If when={ordered().length === 0}>
              <Text testID="notesEmptyText" style={{ paddingTop: 8, paddingLeft: 12, fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_TERTIARY }}>还没有随笔。</Text>
            </If>
            <If when={ordered().length > 0}>
              <Scroll style={{ width: "100%", height: listViewportH(), flexGrow: 0, flexShrink: 0 }}>
                <View style={{ flexDirection: "column", width: "100%" }}>
                  <Each of={ordered()} key={(item: any) => String(item.id)}>
                    {(item: any) => (
                      <NoteCardItem
                        id={String(item().id)}
                        text={() => String(item().text ?? "")}
                        at={() => Number(item().at)}
                        isOpen={() => expandedId() === String(item().id) || editingId() === String(item().id)}
                        isEditing={() => editingId() === String(item().id)}
                        hovered={() => hoveredId() === String(item().id)}
                        editDraft={() => editDraft()}
                        onHoverChange={(h) => hoveredId.set(h ? String(item().id) : "")}
                        onToggle={() => toggleExpand(String(item().id))}
                        onStartEdit={() => startEdit(String(item().id))}
                        onChangeEditDraft={(v) => editDraft.set(v)}
                        onCommitEdit={() => commitEdit(String(item().id))}
                        onCancelEdit={() => editingId.set("")}
                        onRemove={() => doomedNoteId.set(String(item().id))}
                      />
                    )}
                  </Each>
                </View>
              </Scroll>
            </If>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", height: FOOTER_H, flexShrink: 0, gap: SPACE_3 }}>
            <ActionButton testID="notesCancel" variant="text" onPress={close}>取消</ActionButton>
            <ActionButton testID="notesSave" variant="filled" disabled={!canSave()} onPress={save}>保存</ActionButton>
          </View>
        </View>
      </View>
    </TitlelessWindow>
    {doomedNoteId() !== null ? (
      <ConfirmDialog
        open={true}
        testID="noteDeleteDialog"
        confirmTestID="noteDeleteConfirm"
        cancelTestID="noteDeleteCancel"
        title="删除这条随笔？"
        message="这条随笔会被删除，删除后无法恢复。"
        confirmLabel="删除"
        cancelLabel="取消"
        onCancel={() => doomedNoteId.set(null)}
        onConfirm={() => {
          const targetId = doomedNoteId();
          doomedNoteId.set(null);
          if (targetId !== null) removeNote(targetId);
        }}
      />
    ) : null}
    </>
  );
}