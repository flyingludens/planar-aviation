/**
 * 上下文弹窗：左侧场景列表，右侧所选场景的构成横条、官方版本与「我的版本」。
 *
 * 与原版 src/client/panel/context.js 同一套语义：系统提示词走全局 prompts.json 的副本库，
 * 书的部分走 context.json 的版本历史；官方版本只读展示，副本的新建、替换、恢复、删除都在
 * 我的版本区里完成。主外框与新建副本弹窗都用统一无标题窗口 TitlelessWindow，读窗里不放任何输入框。
 */
import type { JSX } from "nsh";
import { Scroll, Text, View, effect, signal, untracked } from "nsh";
import { FdButton, FdListRow } from "fang-material-style-nsh";
import { DialogField } from "./dialog-typography";
import { TitlelessWindow } from "./TitlelessWindow";
import { CompactFormDialog } from "./CompactFormDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { closePanelIf, panel } from "../store/ui";
import { addContextVersion, addPromptDoc, book, contextData, contextError, deleteContextVersion, resetContext, resetPrompt, saveContext, savePrompt } from "../store/book";
import { AppText } from "./AppText";
import { CompactSegmented } from "./CompactSegmented";
import { AppInput } from "./app-input";
import { FONT_MD, FONT_SM, LH_MD, LH_SM, SPACE_3, UI_FONT } from "./ui-tokens";
import {
  ACCENT,
  CONTEXT_BODY_TOP,
  CONTEXT_CONTENT_W,
  CONTEXT_DIVIDER_Y,
  CONTEXT_GAP,
  CONTEXT_H,
  CONTEXT_LEFT_W,
  CONTEXT_PAD_X,
  CONTEXT_RIGHT_W,
  CONTEXT_SCENE_META_LH,
  CONTEXT_SCENE_META_SIZE,
  CONTEXT_SCENE_PAD_H,
  CONTEXT_SCENE_ROW_H,
  CONTEXT_SCENE_TITLE_LH,
  CONTEXT_SCENE_TITLE_SIZE,
  CONTEXT_VISIBLE_H,
  CONTEXT_W,
  CTX_BODY_FONT,
  CTX_BODY_LH,
  CTX_DETAIL_HEAD_H,
  CTX_DETAIL_META_LH,
  CTX_DETAIL_META_SIZE,
  CTX_DETAIL_TITLE_LH,
  CTX_DETAIL_TITLE_SIZE,
  CTX_HEAD_INNER_PT,
  CTX_HEAD_INNER_PX,
  CTX_LABEL_LH,
  CTX_LABEL_SIZE,
  CTX_MINE_GAP,
  CTX_MINE_HEAD_H,
  CTX_MINE_H,
  CTX_MINE_PAD,
  CTX_SEG_BAR_H,
  CTX_SEG_BAR_MX,
  CTX_SEG_BAR_MT,
  CTX_SEG_BAR_W,
  CTX_SEG_FONT,
  CTX_SEG_GAP,
  CTX_SEG_PAD_H,
  CTX_SEG_RADIUS,
  CTX_SEG_RING,
  CONTEXT_SMALL_BUTTON_FONT_SIZE,
  CONTEXT_SMALL_BUTTON_HEIGHT,
  CONTEXT_SMALL_BUTTON_PADDING_X,
  CTX_VERSION_LIST_W,
  CTX_VERSION_ROW_H,
  CTX_VERSION_TIME_LH,
  CTX_VERSION_TIME_SIZE,
  CTX_VERSION_TITLE_LH,
  CTX_VERSION_TITLE_SIZE,
  CTX_ZONE_GAP,
  CTX_ZONE_PAD,
  HAIRLINE,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  INNER_CARD_BG,
  INNER_CARD_EDGE,
  INNER_CARD_RADIUS,
  PILL_RADIUS,
  ROW_ACTIVE_BG,
  ROW_RADIUS,
  SEG_PALETTE,
  segTone,
} from "./dialog-layout";

const SYSTEM = "@system";
/**
 * 路由合成的占位条目：代表一次旧覆盖，背后没有真实文档，所以界面不给它删除按钮。
 */
const APPLIED_ENTRY = "__applied__";

const SCENE_LABELS: Record<string, string> = {
  continue: "续写",
  suggest: "改写",
  chat: "聊天",
  review: "审阅",
  critique: "锐评",
  consistency: "一致性",
  "overview.chapter": "章节梗概",
  "overview.global": "全书梗概",
  "mosaic.check": "板面检查",
  "mosaic.ask": "板面问答",
  "mosaic.relate": "关系提取",
  writingStyle: "风格提取",
  harness: "会话开场",
};

const PART_LABELS: Record<string, string> = {
  writingStyle: "行文规范",
  bookMeta: "书名与体裁",
  chapterList: "章节清单",
  globalSummary: "全书梗概",
  settingCards: "设定卡",
  boardDigest: "板面清单",
  suspectFacts: "可疑事实",
  chapterCast: "本章人物",
  chapterRelations: "本章关系",
  chapterSummary: "本章梗概",
  otherSummaries: "其他章梗概",
  previousChapterText: "上一章原文",
  nextChapterText: "下一章原文",
  caretWindows: "光标窗口",
  chapterText: "本章正文",
  toolHints: "工具指引",
};

interface ContextEntry {
  id: string;
  text: string;
  at: number | null;
}

const pad2 = (n: number): string => (n < 10 ? "0" + n : String(n));

const timeOf = (at: number | null): string => {
  if (at === null || !Number.isFinite(at)) return "我的版本";
  const d = new Date(at);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
};

/** 胶囊宽度按原版 flex: 1 1 auto 加左右 4px 内距反推：文字宽加 8 为基准，扣除间距后的剩余宽度平分。 */
const segWidths = (labels: string[]): number[] => {
  const count = labels.length;
  if (count === 0) return [];
  const bases = labels.map((label) => Array.from(label).length * CTX_SEG_FONT + CTX_SEG_PAD_H * 2);
  const totalBase = bases.reduce((sum, w) => sum + w, 0);
  const extra = (CTX_SEG_BAR_W - (count - 1) * CTX_SEG_GAP - totalBase) / count;
  return bases.map((base) => base + extra);
};

/** 原版 804 实测 contextBody 高度：y=206 起至 752.72（右侧详情卡同高 546.72）。 */
const CTX_VISIBLE_REAL_H = CONTEXT_H - 76 - 8;

export function ContextPanel(): JSX.Element {
  const sceneId = signal("chat");
  const partKey = signal(SYSTEM);
  const versionId = signal<string | null>(null);
  // null = 新建副本草稿为空；字符串 = 打开且草稿为该值。
  // 窗口开关单独用 copyOpen 控制：草稿每输入一个字都会变，若直接读 dialogDraft 决定开窗会逐字重建窗口。
  const dialogDraft = signal<string | null>(null);
  const copyOpen = signal(false);
  const copyError = signal("");
  const versionDeleteId = signal<string | null>(null);
  const busy = signal(false);
  // 一次只跑一个写动作，用闭包同步防重：busy 是信号，同帧两下点击都会读到 false。
  let busyLock = false;

  // 进入上下文（作为设置分页挂载）时重置一次默认场景与分段。
  effect(() => {
    untracked(() => {
      sceneId.set("chat");
      partKey.set(SYSTEM);
      versionId.set(null);
      dialogDraft.set(null);
      copyOpen.set(false);
      copyError.set("");
    });
  });

const scenes = (): any[] => contextData()?.scenes ?? [];
  const scene = (): any | undefined => scenes().find((row) => row.id === sceneId()) ?? scenes()[0];
  const partOf = (): any | null => (partKey() === SYSTEM ? null : scene()?.parts.find((row: any) => row.key === partKey()) ?? null);
  const official = (): string => (partKey() === SYSTEM ? (scene()?.system?.text ?? "") : (partOf()?.official ?? ""));
  const override = (): string => (partKey() === SYSTEM ? (scene()?.system?.override ?? "") : (partOf()?.override ?? ""));
  const replaceable = (): boolean => (partKey() === SYSTEM ? (scene()?.promptKey ?? "") !== "" : partOf()?.replaceable === true);
  const partLabel = (): string => (partKey() === SYSTEM ? "系统提示词" : PART_LABELS[partKey()] ?? partKey());

  const partOptions = (): { value: string; label: string; testID: string }[] => {
    const current = scene();
    const hasSystem = current !== undefined && current !== null && current.system !== null;
    const parts: any[] = current?.parts ?? [];
    return [
      ...(hasSystem ? [{ value: SYSTEM, label: "系统提示词", testID: "contextTabSystem" }] : []),
      ...parts.map((part: any) => ({
        value: String(part.key),
        label: PART_LABELS[part.key] ?? String(part.key),
        testID: `contextPartTab-${String(part.key)}`,
      })),
    ];
  };

  /** 我的版本条目：SYSTEM 段取全局副本库，其余取该部分的版本数组，都是新在前。 */
  const entries = (): ContextEntry[] => {
    const current = scene();
    if (partKey() === SYSTEM) {
      const row = (contextData()?.prompts ?? []).find((item: any) => item.key === current?.promptKey);
      return [...(row?.docs ?? [])].map((doc: any) => ({ id: String(doc.id), text: String(doc.text ?? ""), at: doc.at ?? null })).reverse();
    }
    return [...(partOf()?.versions ?? [])].map((doc: any) => ({ id: String(doc.id), text: String(doc.text ?? ""), at: doc.at ?? null })).reverse();
  };
  const selected = (): ContextEntry | null => entries().find((row) => row.id === versionId()) ?? entries()[0] ?? null;
  const isSent = (row: ContextEntry): boolean => override() !== "" && row.text === override();

  /** 选中条目的详情与操作。单独成函数：调用处先判空再传，TS 才认得这个非空。 */
  const selectedDetail = (entry: ContextEntry): JSX.Element => (
    <View style={{ flex: 1, width: "100%", minWidth: 0, minHeight: 0, flexDirection: "column", gap: 6 }}>
      <Scroll style={{ flex: 1, minHeight: 0 }}>
        <View testID="contextSelectedText">
          <Text style={{ fontFamily: UI_FONT, fontSize: CTX_VERSION_TITLE_SIZE, lineHeight: CTX_VERSION_TITLE_LH, color: INK_PRIMARY }}>
            {entry.text}
          </Text>
        </View>
      </Scroll>
      <View style={{ height: CONTEXT_SMALL_BUTTON_HEIGHT, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
        {!isSent(entry)
          ? (
              <FdButton
                testID="contextSetActive"
                variant="filled"
                compact
                disabled={busy()}
                onPress={() => { void applyText(entry.text); }}
              >
                替换
              </FdButton>
            )
          : null}
        {partKey() !== SYSTEM && entry.id !== APPLIED_ENTRY && !isSent(entry)
          ? (
              <View testID="contextDeleteEntry">
                <FdButton
                  testID={`contextDeleteVersion-${entry.id}`}
                  variant="text"
                  compact
                  disabled={busy()}
                  onPress={() => { versionDeleteId.set(entry.id); }}
                >
                  删除条目
                </FdButton>
              </View>
            )
          : null}
      </View>
    </View>
  );

  const pick = (key: string): void => {
    partKey.set(key);
    versionId.set(null);
    // 报错属于产生它的那个部分：不清掉，切过去之后读成刚切到的部分失败了。
    copyError.set("");
  };

  const pickScene = (row: any): void => {
    sceneId.set(String(row.id));
    pick(row.system !== null && row.system !== undefined ? SYSTEM : (row.parts[0]?.key ?? SYSTEM));
  };

  /** 把一份文本写成该部分当前发送的版本——SYSTEM 走 prompt 覆盖，其余走书的覆盖。 */
  const applyText = (text: string): Promise<void> => {
    const current = scene();
    if (current === undefined) return Promise.resolve();
    const target = partKey() === SYSTEM
      ? savePrompt(String(current.promptKey ?? ""), text)
      : saveContext(String(book()?.id ?? ""), String(current.id), partKey(), text);
    return run(() => target);
  };

  const revert = (): Promise<void> => {
    const current = scene();
    if (current === undefined) return Promise.resolve();
    const target = partKey() === SYSTEM
      ? resetPrompt(String(current.promptKey ?? ""))
      : resetContext(String(book()?.id ?? ""), String(current.id), partKey());
    return run(() => target);
  };

  const deleteEntry = (id: string): Promise<void> => {
    const current = scene();
    if (current === undefined || partKey() === SYSTEM) return Promise.resolve();
    return run(() => deleteContextVersion(String(book()?.id ?? ""), String(current.id), partKey(), id))
      .then((result) => {
        if (result !== null && versionId() === id) versionId.set(null);
      });
  };

  /**
   * 跑一次写动作。
   *
   * 四个写操作原来是同一段九行代码各写一遍：防重、清错、try/catch、重读。抽出来之后，
   * 失败只缺一处也不会再发生。
   */
  const run = async (action: () => Promise<any>): Promise<any> => {
    if (busyLock) return null;
    busyLock = true;
    busy.set(true);
    copyError.set("");
    try {
      const result = await action();
      if (result === null) {
        copyError.set(contextError() || "操作失败");
        return null;
      }
      return result;
    } catch (failure) {
      copyError.set(failure instanceof Error ? failure.message : String(failure));
      return null;
    } finally {
      busyLock = false;
      busy.set(false);
    }
  };

  /** 弹窗的保存：新建一份副本文档——只入列表，不改变发送内容。 */
  const addCopy = async (): Promise<void> => {
    const current = scene();
    const draft = dialogDraft();
    if (current === undefined || draft === null || draft.trim() === "") return;
    const result = partKey() === SYSTEM
      ? await run(() => addPromptDoc(String(current.promptKey ?? ""), draft))
      : await run(() => addContextVersion(String(book()?.id ?? ""), String(current.id), partKey(), draft));
    // 写失败不关弹窗：关掉等于把失败藏进刚被关掉的窗后面。
    if (result === null) return;
    dialogDraft.set(null);
    copyOpen.set(false);
    const rows = partKey() === SYSTEM
      ? ((result.prompts ?? []).find((row: any) => row.key === current.promptKey)?.docs ?? [])
      : (result.versions?.[current.id]?.[partKey()] ?? []);
    const newest = rows[rows.length - 1];
    if (newest !== undefined) versionId.set(String(newest.id));
  };

  const replacedCount = (row: any): number => (row.system !== null && row.system?.override !== "" ? 1 : 0)
    + (row.parts ?? []).filter((part: any) => part.override !== "").length;

  const shownError = (): string => copyError() !== "" ? copyError() : contextError();

  return (
    <View testID="contextDialog" style={{ width: "100%", minWidth: 0, flexDirection: "column" }}>
      <View
        testID="contextBody"
        style={{ width: "100%", height: CTX_VISIBLE_REAL_H, flexShrink: 0, flexDirection: "row", gap: CONTEXT_GAP }}
      >
        <Scroll testID="contextSceneList" style={{ width: 132, height: CTX_VISIBLE_REAL_H, flexShrink: 0 }}>
          <View style={{ flexDirection: "column", gap: 2, paddingRight: 4 }}>
            <Each of={scenes()} key={(row: any) => String(row.id)}>
              {(row: any) => (
                <FdListRow
                  testID={`contextScene-${row().id}`}
                  active={scene()?.id === row().id}
                  onActivate={() => pickScene(row())}
                  meta={replacedCount(row()) > 0 ? "已替换" : undefined}
                >
                  <Text
                    style={{ fontFamily: UI_FONT, numberOfLines: 1, fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY }}
                  >
                    {SCENE_LABELS[row().id] ?? row().id}
                  </Text>
                </FdListRow>
              )}
            </Each>
          </View>
        </Scroll>
        <View
          testID="contextDetailCard"
          style={{
            flex: 1,
            minWidth: 0,
            height: CTX_VISIBLE_REAL_H,
            flexShrink: 0,
            backgroundColor: INNER_CARD_BG,
            borderRadius: INNER_CARD_RADIUS,
            borderWidth: 0.5,
            borderColor: INNER_CARD_EDGE,
            overflow: "hidden",
            flexDirection: "column",
          }}
        >
          <View
            testID="contextDetailHeader"
            style={{
              height: CTX_DETAIL_HEAD_H,
              flexShrink: 0,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingLeft: CTX_HEAD_INNER_PX,
              paddingRight: CTX_HEAD_INNER_PX,
              borderBottomWidth: 0.5,
              borderBottomColor: HAIRLINE,
            }}
          >
            <Text testID="contextDetailTitle" style={{ fontFamily: UI_FONT, fontSize: CTX_DETAIL_TITLE_SIZE, lineHeight: CTX_DETAIL_TITLE_LH, fontWeight: 400, color: INK_PRIMARY }}>
              {partLabel()}
            </Text>
            <Text style={{ fontFamily: UI_FONT, fontSize: CTX_DETAIL_META_SIZE, lineHeight: CTX_DETAIL_META_LH, color: INK_TERTIARY }}>
              {override() !== "" ? "已替换" : (replaceable() ? "官方" : "只读")}
            </Text>
          </View>
          <View style={{ marginTop: CTX_SEG_BAR_MT, marginLeft: CTX_SEG_BAR_MX, marginRight: CTX_SEG_BAR_MX, minWidth: 0 }}>
            <Scroll horizontal style={{ width: "100%" }}>
              <CompactSegmented
                testID="contextPartsSegmented"
                options={partOptions()}
                valueOf={() => partKey()}
                onChange={({ value }) => pick(value)}
              />
            </Scroll>
          </View>
          <View style={{ flex: 1, minHeight: 0, padding: CTX_ZONE_PAD, flexDirection: "column", gap: CTX_ZONE_GAP }}>
            <Text testID="contextOfficialLabel" style={{ fontFamily: UI_FONT, fontSize: CTX_LABEL_SIZE, lineHeight: CTX_LABEL_LH, fontWeight: 400, color: INK_PRIMARY }}>官方版本</Text>
            <Scroll testID="contextOfficialText" style={{ flex: 1, minHeight: 0 }}>
              <Text style={{ fontFamily: UI_FONT, fontSize: CTX_BODY_FONT, lineHeight: CTX_BODY_LH, color: INK_PRIMARY }}>
                {official() === "" ? "（空）" : official()}
              </Text>
            </Scroll>
          </View>
          <View
            style={{
              height: CTX_MINE_H,
              flexShrink: 0,
              padding: CTX_MINE_PAD,
              borderTopWidth: 0.5,
              borderTopColor: HAIRLINE,
              flexDirection: "column",
              gap: CTX_MINE_GAP,
            }}
          >
            <View style={{ height: CTX_MINE_HEAD_H, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: SPACE_3 }}>
              <Text testID="contextMineLabel" style={{ fontFamily: UI_FONT, fontSize: CTX_LABEL_SIZE, lineHeight: CTX_LABEL_LH, fontWeight: 400, color: INK_PRIMARY }}>我的版本</Text>
              <View style={{ flex: 1, minWidth: 0 }} />
              {replaceable()
                ? (
                    <FdButton
                      testID="contextNewCopy"
                      variant="text"
                      compact
                      disabled={busy()}
                      onPress={() => {
                        copyError.set("");
                        dialogDraft.set("");
                        copyOpen.set(true);
                      }}
                    >
                      新建副本
                    </FdButton>
                  )
                : null}
              {override() !== ""
                ? (
                    <FdButton
                      testID="contextRevert"
                      variant="text"
                      compact
                      disabled={busy()}
                      onPress={() => { void revert(); }}
                    >
                      恢复
                    </FdButton>
                  )
                : null}
            </View>
            {shownError() !== ""
              ? (
                  <View testID="contextErrorText" style={{ flexShrink: 0 }}>
                    <Text style={{ fontFamily: UI_FONT, fontSize: CTX_VERSION_TIME_SIZE, lineHeight: CTX_VERSION_TIME_LH, color: INK_PRIMARY }}>{shownError()}</Text>
                  </View>
                )
              : null}
            <View style={{ flex: 1, minHeight: 0, flexDirection: "row", gap: SPACE_3 }}>
              <View style={{ width: CTX_VERSION_LIST_W, height: "100%", flexShrink: 0, flexDirection: "column" }}>
                {entries().length === 0
                  ? <Text style={{ fontFamily: UI_FONT, fontSize: CTX_LABEL_SIZE, lineHeight: CTX_LABEL_LH, color: INK_TERTIARY }}>（空）</Text>
                  : (
                      <Scroll testID="contextVersions" style={{ flex: 1, minHeight: 0 }}>
                        <View style={{ flexDirection: "column", gap: 2, paddingRight: 4 }}>
                          <Each of={entries()} key={(row: any) => String(row.id)}>
                            {(row: any) => (
                              <FdListRow
                                testID={`contextVersion-${row().id}`}
                                active={selected()?.id === row().id}
                                onActivate={() => versionId.set(row().id)}
                                meta={isSent(row())
                                  ? (
                                      <View testID={`contextSentBadge-${row().id}`}>
                                        <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY }}>
                                          当前发送
                                        </Text>
                                      </View>
                                    )
                                  : undefined}
                              >
                                <View style={{ flexDirection: "column", gap: 2, minWidth: 0 }}>
                                  <Text style={{ fontFamily: UI_FONT, numberOfLines: 1, fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY }}>
                                    {row().text === "" ? "（空）" : row().text.split("\n")[0]}
                                  </Text>
                                  <Text style={{ fontFamily: UI_FONT, numberOfLines: 1, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>
                                    {timeOf(row().at)}
                                  </Text>
                                </View>
                              </FdListRow>
                            )}
                          </Each>
                        </View>
                      </Scroll>
                    )}
              </View>
              <View style={{ flex: 1, minWidth: 0, minHeight: 0, flexDirection: "column" }}>
                {selected() === null
                  ? <Text style={{ fontFamily: UI_FONT, fontSize: CTX_LABEL_SIZE, lineHeight: CTX_LABEL_LH, color: INK_TERTIARY }}>（空）</Text>
                  : selectedDetail(selected()!)}
              </View>
            </View>
          </View>
        </View>
      </View>
      <CompactFormDialog
        id="dialog-context-copy"
        open={copyOpen()}
        title="新建副本"
        testID="contextCopyDialog"
        width={500}
        initialHeight={240}
        cancelTestID="contextCopyCancel"
        confirmTestID="contextCopySave"
        confirmLabel="新建副本"
        confirmAccessibilityLabel="新建副本"
        confirmDisabled={(dialogDraft() ?? "").trim() === ""}
        busy={busy()}
        onCancel={() => { if (!busy()) { dialogDraft.set(null); copyOpen.set(false); } }}
        onConfirm={() => { void addCopy(); }}
      >
        <DialogField label="副本内容">
          <AppInput
            testID="contextCopyInput"
            multiline
            autoFocus
            value={dialogDraft() ?? ""}
            onChange={({ value }) => dialogDraft.set(value)}
            accessibilityLabel="新建副本内容"
          />
        </DialogField>
        {copyError() !== ""
          ? (
              <View testID="contextCopyError">
                <AppText size="caption" tone="error">{copyError()}</AppText>
              </View>
            )
          : null}
      </CompactFormDialog>
      {versionDeleteId() !== null ? (
        <ConfirmDialog
          open={true}
          testID="contextDeleteVersionDialog"
          confirmTestID="contextDeleteVersionConfirm"
          cancelTestID="contextDeleteVersionCancel"
          title="删除这个上下文版本？"
          message="该版本会从 context.json 中移除，删除后无法恢复。"
          confirmLabel="删除"
          cancelLabel="取消"
          busy={busy()}
          onCancel={() => { if (!busy()) versionDeleteId.set(null); }}
          onConfirm={() => {
            const targetId = versionDeleteId();
            versionDeleteId.set(null);
            if (targetId !== null) void deleteEntry(targetId);
          }}
        />
      ) : null}
    </View>
  );
}
