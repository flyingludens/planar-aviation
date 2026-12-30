/**
 * 随笔弹窗：顶部新随笔捕获框 + 固定约 4 条高度的列表视口（少条收缩不留空白，多条内部滚动）。
 * 点击条目原地展开完整内容（共享 ExpandReveal 展开动效，不回填顶部草稿）；悬停条目显示编辑与删除按钮。
 */
import type { JSX } from "nsh";
import { Scroll, Text, View, effect, signal } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import { AppInput } from "./app-input";
import { TitlelessWindow } from "./TitlelessWindow";
import { ExpandReveal } from "../../ui/ExpandReveal";
import { activeNoteDraftId, book, closePanelIf, noteDraftText, setNoteDraftText, updateNotes, panel } from "../store";
import { FILL_HOVER, FILL_SELECTED, FONT_MD, FONT_SM, INK_PRIMARY, INK_TERTIARY, LH_MD, LH_SM, SPACE_3, UI_FONT } from "./ui-tokens";

export const NOTE_ROW_H = 52;
export const NOTE_MAX_VISIBLE_ROWS = 4;

const WINDOW_HEADER_H = 80;
const CONTENT_PT = 12;
const CONTENT_PB = 24;
const INPUT_H = 56;
const FOOTER_H = 36;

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

export function NotesDialog(): JSX.Element {
  const ordered = (): any[] => [...(book()?.notes ?? [])].sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));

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
    }
    wasOpen = isOpen;
  });

  const close = (): void => {
    const notes = book()?.notes ?? [];
    const kept = notes.filter((note: any) => String(note.text ?? "").trim() !== "");
    if (kept.length !== notes.length) updateNotes(kept);
    closePanelIf("notes");
  };

  const save = (): void => {
    if (!canSave()) return;
    setNoteDraftText(noteDraftText());
    closePanelIf("notes");
  };

  const draftNote = (): any | undefined => (book()?.notes ?? []).find((note: any) => note.id === activeNoteDraftId());
  const title = (): string => Number.isFinite(draftNote()?.at) ? timeOf(Number(draftNote()!.at)) : "随笔";
  const canSave = (): boolean => noteDraftText().trim() !== "";

  const visibleRows = (): number => Math.min(NOTE_MAX_VISIBLE_ROWS, Math.max(1, ordered().length));
  const listViewportH = (): number => visibleRows() * NOTE_ROW_H;
  // 与 TitlelessWindow 的标题高与正文上下内距严格对齐：窗口总高刚好包住捕获框 + 列表视口 + 底部按钮，无多余空白。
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

  const removeNote = (id: string): void => {
    updateNotes((book()?.notes ?? []).filter((n: any) => String(n.id) !== id));
    if (expandedId() === id) expandedId.set("");
    if (editingId() === id) editingId.set("");
    if (activeNoteDraftId() === id) setNoteDraftText("");
  };

  return (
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
            autoFocus
            value={noteDraftText()}
            onChange={({ value }) => setNoteDraftText(value)}
            placeholder="记下这一刻的灵感…"
            accessibilityLabel="记下这一刻的灵感…"
          />
        </View>
        <View
          testID="notesListViewport"
          style={{ maxHeight: listViewportH(), width: "100%", flexShrink: 0, flexDirection: "column", minHeight: 0 }}
        >
          <If when={ordered().length === 0}>
            <Text testID="notesEmptyText" style={{ paddingTop: 8, paddingLeft: 12, fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_TERTIARY }}>还没有随笔。</Text>
          </If>
          <If when={ordered().length > 0}>
            <Scroll style={{ width: "100%", maxHeight: listViewportH(), flexGrow: 0, flexShrink: 0 }}>
              <View style={{ flexDirection: "column", width: "100%" }}>
                <Each of={ordered()} key={(item: any) => String(item.id)}>
                  {(item: any) => {
                    const id = String(item().id);
                    const isOpen = (): boolean => expandedId() === id || editingId() === id;
                    return (
                      <View
                        testID={"noteItem-" + id}
                        onMouseEnter={() => hoveredId.set(id)}
                        onMouseLeave={() => hoveredId.set("")}
                        style={{
                          borderRadius: 8,
                          backgroundColor: activeNoteDraftId() === id ? FILL_SELECTED : (isOpen() ? FILL_HOVER : "transparent"),
                          flexDirection: "column",
                          flexShrink: 0,
                          width: "100%",
                        }}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", height: NOTE_ROW_H, flexShrink: 0, minWidth: 0 }}>
                          <View
                            testID={"noteRow-" + id}
                            role="button"
                            accessibilityLabel={firstLine(String(item().text ?? ""))}
                            onPress={() => toggleExpand(id)}
                            style={{ flex: 1, minWidth: 0, height: NOTE_ROW_H, paddingLeft: 12, paddingRight: 8, justifyContent: "center", gap: 2 }}
                          >
                            <Text testID={"noteTitle-" + id} style={{ fontFamily: UI_FONT, numberOfLines: 1, fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY }}>
                              {firstLine(String(item().text ?? ""))}
                            </Text>
                            <View testID={"noteAt-" + id}>
                              <Text testID={"noteTime-" + id} style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>
                                {timeOf(Number(item().at))}
                              </Text>
                            </View>
                          </View>
                          <If when={hoveredId() === id}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingRight: 8, flexShrink: 0 }}>
                              <FdButton variant="text" compact testID={"noteEdit-" + id} onPress={() => startEdit(id)}>编辑</FdButton>
                              <FdButton variant="text" compact testID={"noteDelete-" + id} onPress={() => removeNote(id)}>删除</FdButton>
                            </View>
                          </If>
                        </View>
                        <If when={isOpen()}>
                          <ExpandReveal testID={"noteExpand-" + id}>
                            <View style={{ paddingLeft: 12, paddingRight: 12, paddingBottom: 10, flexDirection: "column" }}>
                              <If when={editingId() !== id}>
                                <Text testID={"noteFullText-" + id} style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>
                                  {String(item().text ?? "")}
                                </Text>
                              </If>
                              <If when={editingId() === id}>
                                <AppInput
                                  testID={"noteEditInput-" + id}
                                  multiline
                                  value={editDraft()}
                                  onChange={({ value }) => editDraft.set(value)}
                                  accessibilityLabel="编辑随笔内容"
                                />
                                <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
                                  <FdButton variant="text" compact testID={"noteEditCancel-" + id} onPress={() => editingId.set("")}>取消</FdButton>
                                  <FdButton variant="filled" compact testID={"noteEditDone-" + id} disabled={editDraft().trim() === ""} onPress={() => commitEdit(id)}>完成</FdButton>
                                </View>
                              </If>
                            </View>
                          </ExpandReveal>
                        </If>
                      </View>
                    );
                  }}
                </Each>
              </View>
            </Scroll>
          </If>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", height: FOOTER_H, flexShrink: 0, gap: SPACE_3 }}>
          <FdButton testID="notesCancel" variant="text" onPress={close}>取消</FdButton>
          <FdButton testID="notesSave" variant="filled" disabled={!canSave()} onPress={save}>保存</FdButton>
        </View>
        </View>
      </View>
    </TitlelessWindow>
  );
}
