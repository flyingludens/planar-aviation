/**
 * 书架页（原版 src/client/panel/library.js BookLibrary）。
 * 头部：返回当前书按钮（仅在有最近打开的书时显示）、「我的书库」、右侧「共 N 本」。
 * 卡片网格末尾是「+ 新建一本书」卡；重命名为页内内联表单；删除走 ConfirmDialog + 删除文件开关。
 */
import type { JSX } from "nsh";
import { Image, Scroll, Text, View, signal } from "nsh";
import { FdButton, FdSwitch, FdTextField } from "fang-material-style-nsh";
import { notify } from "../store/base";
import { notice, openWrite } from "../store/ui";
import { book, books, currentFolder, deleteBook, openBook, rememberedBook, renameBook } from "../store/book";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ShelfNewBookButton } from "../../ui/ShelfNewBookButton";
import { NewBookDialog } from "../components/NewBookDialog";
import { ShelfCard } from "../components/ShelfCard";
import { IconButton } from "../components/ui-buttons";
import { ActionButton } from "../components/ui-buttons";
import { AppInput } from "../components/app-input";
import {
  ACCENT,
  BORDER_EDGE,
  BUTTON_HEIGHT_MD,
  CARD_TRANSITION,
  ERROR,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  INK_TERTIARY,
  LH_MD,
  LH_SM,
  RADIUS_SM,
  SHELF_CARD_PAD_Y,
  SHELF_CARD_SHADOW_LIFT,
  SHELF_FORM_GAP,
  SHELF_FORM_HINT_MB,
  SHELF_FORM_INPUT_H,
  SHELF_FORM_INPUT_PAD_X,
  SHELF_FORM_INPUT_PAD_Y,
  SHELF_FORM_PAD,
  SHELF_FORM_ROW_GAP,
  SHELF_FORM_ROW_MT,
  SHELF_HEAD_GAP,
  SHELF_HEAD_PAD_BOTTOM,
  SHELF_HEAD_PAD_RIGHT,
  SHELF_HEAD_PAD_TOP,
  SHELF_HEAD_TITLE_FONT,
  SHELF_HEAD_TITLE_LH,
  SHELF_HOVER_TRANSLATE,
  SHELF_NEW_GAP,
  SHELF_NEW_OPEN_RING,
  SHELF_NEW_PAD,
  SHELF_PAGE_PAD_BOTTOM,
  SHELF_PLUS_FONT,
  SHELF_PLUS_LH,
  SHELF_REST_TRANSLATE,
  leadingPad,
} from "../components/ui-tokens";
import { DOT_GRID_URI } from "../components/canvas-svgs";
import {
  glyphUri,
  GLYPH_BACK_ICON,
} from "../components/chrome-glyphs";
import {
  SHELF_CARD_H,
  SHELF_CARD_W,
  SHELF_EDGE,
  SHELF_GAP,
  SHELF_HEAD_BOTTOM_GAP,
  SHELF_HEAD_H,
  SHELF_HEAD_TOP,
  SHELF_INK,
  SHELF_INK_DIM,
  SHELF_INK_SUB,
  SHELF_INSET_X,
  SHELF_PAGE_BG,
  SHELF_RADIUS,
  SHELF_SURFACE,
} from "../components/shelf-layout";


export function ShelfPage(): JSX.Element {
  const GLYPH_BACK = glyphUri(GLYPH_BACK_ICON, SHELF_INK_SUB, 1.6);
  const creating = signal(false);
  const renameTarget = signal<{ folder: string; title: string } | null>(null);
  const renameDraft = signal("");
  const renaming = signal(false);
  const deleteTarget = signal<{ folder: string; title: string } | null>(null);
  const removeFiles = signal(false);
  const deleting = signal(false);
  const actionError = signal("");



  const remembered = (): { folder: string; title: string } | null => rememberedBook();

  const backToBook = (): void => {
    actionError.set("");
    const target = remembered();
    if (target !== null) {
      void openBook(target.folder).catch(() => {});
      return;
    }
    if (book() !== null && currentFolder() !== "") {
      openWrite();
    }
  };

  const commitRename = async (): Promise<void> => {
    const target = renameTarget();
    if (target === null || renaming()) return;
    const title = renameDraft().trim();
    if (title === "" || title === target.title) {
      renameTarget.set(null);
      return;
    }
    renaming.set(true);
    actionError.set("");
    try {
      await renameBook(target.folder, title);
      renameTarget.set(null);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : String(failure ?? "");
      actionError.set(message);
      notify(message, "error");
    } finally {
      renaming.set(false);
    }
  };

  const commitDelete = async (): Promise<void> => {
    const target = deleteTarget();
    if (target === null || deleting()) return;
    deleting.set(true);
    actionError.set("");
    try {
      await deleteBook(target.folder, removeFiles());
      deleteTarget.set(null);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : String(failure ?? "");
      actionError.set(message);
      notify(message, "error");
    } finally {
      deleting.set(false);
    }
  };

  const inlineRenameForm = (): JSX.Element => (
    <View
      testID="shelfRenameForm"
      style={{
        width: SHELF_CARD_W,
        height: SHELF_CARD_H,
        flexShrink: 0,
        borderRadius: SHELF_RADIUS,
        borderWidth: 0.5,
        borderStyle: "solid",
        borderColor: SHELF_EDGE,
        backgroundColor: SHELF_SURFACE,
        padding: SHELF_FORM_PAD,
        gap: SHELF_FORM_GAP,
        flexDirection: "column",
        alignItems: "stretch",
        justifyContent: "flex-start",
      }}
    >
      <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: SHELF_INK_DIM, marginBottom: SHELF_FORM_HINT_MB, flexShrink: 0 }}>
        新的书名（会同时改目录名）
      </Text>
      <AppInput
        testID="shelfRenameInput"
        value={renameDraft()}
        onChange={({ value }) => renameDraft.set(value)}
        onSubmit={() => { void commitRename(); }}
        onKeyPress={({ key }) => {
          if (key === "Enter") void commitRename();
          if (key === "Escape") renameTarget.set(null);
        }}
        autoFocus
        selectTextOnFocus
        accessibilityLabel="新的书名"
        style={{ width: "100%" }}
      />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: SHELF_FORM_ROW_GAP, marginTop: SHELF_FORM_ROW_MT, flexShrink: 0 }}>
        <ActionButton
          testID="shelfRenameSave"
          variant="filled"
          disabled={renaming() || renameDraft().trim() === ""}
          onPress={() => { void commitRename(); }}
        >
          保存
        </ActionButton>
        <ActionButton
          testID="shelfRenameCancel"
          variant="text"
          disabled={renaming()}
          onPress={() => renameTarget.set(null)}
        >
          取消
        </ActionButton>
      </View>
    </View>
  );

  return (
    <View
      testID="shelfPage"
      style={{
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        flexDirection: "column",
        backgroundColor: SHELF_PAGE_BG,
        position: "relative",
      }}
    >
      <Image accessibilityElementsHidden
        src={DOT_GRID_URI}
        style={{ position: "absolute", left: 0, top: 0, width: 1280, height: 860, pointerEvents: "none" }}
      />
      <Scroll
        testID="shelfScroll"
        style={{
          flex: 1,
          minHeight: 0,
          width: "100%",
          zIndex: 1,
          paddingHorizontal: SHELF_INSET_X,
          paddingTop: SHELF_HEAD_TOP,
          paddingBottom: SHELF_PAGE_PAD_BOTTOM,
        }}
      >
        <View
          desktop={{ windowDrag: true }}
          style={{
            marginBottom: SHELF_HEAD_BOTTOM_GAP,
            height: SHELF_HEAD_H,
            paddingTop: SHELF_HEAD_PAD_TOP,
            paddingBottom: SHELF_HEAD_PAD_BOTTOM,
            paddingLeft: leadingPad(),
            paddingRight: SHELF_HEAD_PAD_RIGHT,
            flexDirection: "row",
            alignItems: "center",
            gap: SHELF_HEAD_GAP,
            borderBottomWidth: 0.5,
            borderBottomColor: BORDER_EDGE,
            flexShrink: 0,
          }}
        >
          {remembered() !== null
            ? (
                <IconButton
                  testID="libraryBack"
                  accessibilityLabel={`回到《${remembered()?.title ?? ""}》`}
                  size={28}
                  iconSize={14}
                  icon={GLYPH_BACK}
                  onPress={backToBook}
                />
              )
            : null}
          <Text style={{ fontSize: SHELF_HEAD_TITLE_FONT, lineHeight: SHELF_HEAD_TITLE_LH, fontWeight: 400, color: SHELF_INK }}>我的书库</Text>
          <View style={{ flex: 1 }} />
          <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: SHELF_INK_DIM }}>{`共 ${books().length} 本`}</Text>
        </View>

        {actionError() !== "" || (notice().surface ?? "main") === "main" && notice().text !== ""
          ? (
              <View testID="shelfMessage" style={{ paddingBottom: SHELF_CARD_PAD_Y / 2 }}>
                <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: actionError() !== "" || notice().tone === "error" ? INK_PRIMARY : INK_TERTIARY }}>
                  {actionError() !== "" ? actionError() : (notice().surface ?? "main") === "main" ? notice().text : ""}
                </Text>
              </View>
            )
          : null}

        <View
          testID="shelfList"
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "flex-start",
            alignContent: "flex-start",
            gap: SHELF_GAP,
          }}
        >
          <Each of={books()} key={(entry: any) => String(entry.folder)}>
            {(entry: any) => (
              <ShelfCard
                entry={() => entry()}
                onOpen={() => { void openBook(entry().folder).catch(() => {}); }}
                onRename={() => {
                  actionError.set("");
                  renameDraft.set(String(entry().title));
                  renameTarget.set({ folder: entry().folder, title: entry().title });
                }}
                onDelete={() => {
                  actionError.set("");
                  removeFiles.set(false);
                  deleteTarget.set({ folder: entry().folder, title: entry().title });
                }}
              />
            )}
          </Each>

          <ShelfNewBookButton
            open={creating()}
            onPress={() => {
              actionError.set("");
              creating.set(true);
            }}
          />

          <If when={renameTarget() !== null}>
            {inlineRenameForm()}
          </If>
        </View>
      </Scroll>

      <NewBookDialog open={creating()} onClose={() => creating.set(false)} />

      <ConfirmDialog
        testID="deleteBookDialog"
        open={deleteTarget() !== null}
        title={`删除《${deleteTarget()?.title ?? ""}》？`}
        confirmLabel="删除"
        cancelLabel="取消"
        busy={deleting()}
        height={232}
        onConfirm={() => { void commitDelete(); }}
        onCancel={() => deleteTarget.set(null)}
      >
        <View style={{ flexDirection: "column", gap: 0, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <FdSwitch
              testID="deleteRemoveFilesSwitch"
              checked={removeFiles()}
              accessibilityLabel="同时删除书的工作目录和里面的文件"
              onChange={({ checked }) => removeFiles.set(checked)}
            />
            <Text style={{ fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY }}>同时删除书的工作目录和里面的文件</Text>
          </View>
          <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: SHELF_INK_DIM, marginTop: 4 }}>
            {removeFiles() ? "整个目录会被删除，包括手稿和快照，无法恢复。" : "只从书库移除，目录和文件保留在磁盘上。"}
          </Text>
        </View>
      </ConfirmDialog>
    </View>
  );
}
