/**
 * 右侧历史侧边栏：回答历史与运行日志。
 * 与左侧目录侧边栏同宽 267、同底色、同头部折叠按钮与 220ms 宽度缓动；
 * 主区域右侧同时呈现圆角与单层交界阴影。内容为窄栏重排：日志按纵向条目展示，不再横向撑表格。
 */
import type { JSX } from "nsh";
import { Clipboard, Scroll, Text, View, signal } from "nsh";
import { FdButton, FdCard, FdSegmented, FdSelect } from "fang-material-style-nsh";
import { ActionButton } from "./ui-buttons";
import { notify } from "../store/base";
import { closePanelIf, historySidebarWidth } from "../store/ui";
import { answers, answersError, deleteAnswer, events, insertFromLog, loadEvents } from "../store/book";
import { stopPolishIfRunning } from "../store/ai";
import { SERIF_FONT } from "./serif-font";
import { RAIL_BODY_PAD_X, RAIL_BODY_PB } from "./rail-layout";
import {
  BORDER_DIVIDER,
  BRAND_TITLE_FONT,
  BRAND_TITLE_LH,
  BRAND_TITLE_WEIGHT,
  FONT_MD,
  FONT_SM,
  HAIRLINE_W,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  LH_MD,
  LH_SM,
  SPACE_2,
  SPACE_3,
} from "./ui-tokens";

export interface HistorySidebarProps {
  /** 插入回调；未提供时走 store 的 insertFromLog 提案流程。 */
  onInsert?: (entry: any) => void;
  /** 展开/收起动画进行中时保持固定内容宽度，避免动画中文字重排；拖拽时跟随实际面板宽度实时重排。 */
  animating?: () => boolean;
}

const EVENT_LABELS: Record<string, string> = {
  save: "保存",
  "book.create": "新建书",
  "book.delete": "删除书",
  "book.rename": "重命名",
  snapshot: "存快照",
  restore: "回滚",
  answer: "回答入库",
  "route.error": "异常",
  continue: "续写",
  rewrite: "润色",
  chat: "问答",
  style: "风格档案",
  review: "审阅",
  critique: "语法检查",
  portrait: "生成卡图",
  "board.check": "板检查",
  "board.ask": "板问答",
  "board.relate": "梳理",
  manuscript: "查看合并稿",
  consistency: "检查一致性",
  overview: "刷新概览",
  model: "模型调用",
  "writingStyle.generate": "生成风格",
};

export function HistorySidebar(props: HistorySidebarProps): JSX.Element {
  const liveWidth = signal(0);
  const contentWidth = (): number => {
    if (props.animating !== undefined && props.animating()) return historySidebarWidth();
    const live = liveWidth();
    return live > 0 ? live : historySidebarWidth();
  };
  const confirmDeleteId = signal("");
  const copiedId = signal("");
  const busyId = signal("");
  const page = signal("answers");
  const eventFilter = signal("all");

  const eventType = (event: any): string => String(event?.action ?? event?.type ?? "model");
  const eventName = (event: any): string => {
    const type = eventType(event);
    const label = EVENT_LABELS[type] ?? type;
    const what = event?.title ?? event?.folder ?? event?.model ?? event?.path ?? "";
    return what === "" ? label : label + " " + what;
  };
  const eventDetail = (event: any): string => {
    if (event?.ok !== true) {
      return "✗ " + String(event?.error ?? "") + " · " + String(event?.ms ?? "?") + "ms";
    }
    return "✓" + (event?.truncated === true ? " ⋯" : "") + " " + String(event?.ms ?? "?") + "ms";
  };
  const eventTypes = (): string[] => [...new Set(events().map(eventType))].sort();
  const visibleEvents = (): any[] => {
    const filter = eventFilter();
    return events().filter((event: any) => filter === "all" || eventType(event) === filter).reverse();
  };
  const eventTime = (event: any): string =>
    new Date(Number(event?.time ?? event?.at ?? 0)).toLocaleTimeString([], { hour12: false });

  const copyOne = (entry: any): void => {
    const id = String(entry.id);
    void (async () => {
      const result = await Clipboard.writeText(String(entry.reply ?? ""));
      if (result === "failed") {
        notify("复制失败：剪贴板不可用", "error");
        return;
      }
      copiedId.set(id);
    })();
  };

  const insertOne = (entry: any): void => {
    if (typeof props.onInsert === "function") {
      props.onInsert(entry);
      return;
    }
    insertFromLog(entry);
    closePanelIf("answers");
  };

  const removeOne = (id: string): void => {
    if (busyId() !== "") return;
    busyId.set(id);
    void (async () => {
      try {
        const result = await deleteAnswer(id);
        if (!result.ok) return;
        confirmDeleteId.set("");
      } catch {
        // deleteAnswer 已通知失败，保留确认操作供重试
      } finally {
        busyId.set("");
      }
    })();
  };

  return (
    <View
      testID="historySidebar"
      class="h-full w-full min-w-0 min-h-0 bg-fd-color-surface-container-low"
      onLayout={(e) => {
        const w = e.bounds.size.width;
        if (w > 0 && Math.abs(w - liveWidth()) > 0.25) liveWidth.set(w);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") { if (stopPolishIfRunning()) return; closePanelIf("answers"); }
      }}
      style={{
        flexDirection: "column",
        alignItems: "flex-end",
        overflow: "hidden",
      }}
    >
      <View testID="historySidebarContent" style={{ width: contentWidth(), flex: 1, minHeight: 0, flexDirection: "column" }}>
        <View
          testID="historySidebarHeader"
          desktop={{ windowDrag: true }}
          style={{ marginTop: 10, height: 28, flexShrink: 0 }}
        />

          <View
            testID="historySidebarBrand"
            style={{
              paddingLeft: RAIL_BODY_PAD_X,
              paddingRight: RAIL_BODY_PAD_X,
              paddingTop: 8,
              paddingBottom: 12,
              flexDirection: "row",
              alignItems: "center",
              flexShrink: 0,
            }}
          >
            <Text
              testID="historySidebarTitle"
              style={{
                fontFamily: SERIF_FONT,
                fontSize: BRAND_TITLE_FONT,
                lineHeight: BRAND_TITLE_LH,
                fontWeight: BRAND_TITLE_WEIGHT,
                color: INK_PRIMARY,
              }}
            >
              历史
            </Text>
          </View>

          <View
            testID="answersDialog"
            style={{
              flex: 1,
              minHeight: 0,
              flexDirection: "column",
              gap: SPACE_3,
              paddingLeft: RAIL_BODY_PAD_X,
              paddingRight: RAIL_BODY_PAD_X,
              paddingBottom: RAIL_BODY_PB,
            }}
          >
            <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center" }}>
              <FdSegmented
                testID="answersPage"
                label="历史视图"
                compact
                options={[
                  { value: "answers", label: "回答历史", testID: "answersPageTab-answers" },
                  { value: "events", label: "运行日志", testID: "answersPageTab-events" },
                ]}
                value={page()}
                onChange={({ value }) => {
                  page.set(value);
                  if (value === "events") void loadEvents().catch(() => {});
                }}
              />
            </View>

            <If when={page() === "events"}>
              <View testID="eventsPanel" style={{ flex: 1, minHeight: 0, flexDirection: "column", gap: SPACE_3 }}>
                <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: SPACE_3 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <FdSelect
                      testID="log-type-filter"
                      variant="filled"
                      options={[{ value: "all", label: "全部类型" }, ...eventTypes().map((type) => ({ value: type, label: EVENT_LABELS[type] ?? type }))]}
                      value={eventFilter()}
                      onChange={({ value }) => eventFilter.set(value ?? "all")}
                    />
                  </View>
                  <FdButton testID="eventsRefresh" variant="text" compact accessibilityLabel="刷新" onPress={() => { void loadEvents().catch(() => {}); }}>
                    刷新
                  </FdButton>
                </View>
                <Scroll testID="eventsList" style={{ flex: 1, minHeight: 0 }}>
                  <View style={{ flexDirection: "column", width: "100%" }}>
                    <If when={visibleEvents().length === 0}>
                      <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>还没有记录。</Text>
                    </If>
                    <Each
                      of={visibleEvents()}
                      key={(event: any) => String(event?.time ?? event?.at ?? 0) + "-" + String(event?.action ?? event?.type ?? "model") + "-" + String(event?.title ?? event?.folder ?? event?.model ?? event?.path ?? "")}
                    >
                      {(event: any) => (
                        <View
                          style={{
                            flexDirection: "column",
                            gap: SPACE_2,
                            paddingTop: SPACE_3,
                            paddingBottom: SPACE_3,
                            borderBottomWidth: HAIRLINE_W,
                            borderBottomColor: BORDER_DIVIDER,
                            minWidth: 0,
                          }}
                        >
                          <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY, numberOfLines: 2 }}>
                            {eventName(event())}
                          </Text>
                          <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, numberOfLines: 2 }}>
                            {eventTime(event()) + " · " + eventDetail(event())}
                          </Text>
                        </View>
                      )}
                    </Each>
                  </View>
                </Scroll>
              </View>
            </If>

            <If when={page() === "answers"}>
              <View style={{ flex: 1, minHeight: 0, flexDirection: "column", gap: SPACE_3 }}>
                <If when={answersError() !== ""}>
                  <View testID="answersError" style={{ flexShrink: 0 }}>
                    <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{answersError()}</Text>
                  </View>
                </If>
                <If when={answers().length === 0 && answersError() === ""}>
                  <View testID="answersEmpty" style={{ height: 18, flexShrink: 0 }}>
                    <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>还没有回答。</Text>
                  </View>
                </If>
                <If when={answers().length > 0 || answersError() !== ""}>
                  <Scroll testID="answersList" style={{ flex: 1, minHeight: 0 }}>
                    <View style={{ flexDirection: "column", gap: SPACE_3 }}>
                      <Each of={answers()} key={(item) => String(item.id)}>
                        {(item) => (
                          <FdCard testID={"answerItem-" + String(item().id)} class="p-(--fd-space-12)">
                            <View style={{ flexDirection: "column", gap: SPACE_2, minWidth: 0 }}>
                              <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY }}>
                                {item().question || "（无问题）"}
                              </Text>
                              <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_SECONDARY }}>
                                {String(item().reply ?? "")}
                              </Text>
                              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: SPACE_2 }}>
                                <If when={copiedId() === item().id}>
                                  <View testID={"answerCopied-" + String(item().id)}>
                                    <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>已复制</Text>
                                  </View>
                                </If>
                                <FdButton testID={"answerCopy-" + String(item().id)} variant="text" compact onPress={() => copyOne(item())}>复制</FdButton>
                                <FdButton testID={"answerInsert-" + String(item().id)} variant="text" compact onPress={() => insertOne(item())}>插入正文</FdButton>
                                <If when={confirmDeleteId() === item().id}>
                                  <ActionButton testID={"answerDeleteCancel-" + String(item().id)} variant="text" onPress={() => confirmDeleteId.set("")}>取消</ActionButton>
                                  <ActionButton testID={"answerDeleteConfirm-" + String(item().id)} variant="filled" disabled={busyId() !== ""} onPress={() => removeOne(String(item().id))}>确认删除</ActionButton>
                                </If>
                                <If when={confirmDeleteId() !== item().id}>
                                  <FdButton testID={"answerDelete-" + String(item().id)} variant="text" compact onPress={() => confirmDeleteId.set(String(item().id))}>删除</FdButton>
                                </If>
                              </View>
                            </View>
                          </FdCard>
                        )}
                      </Each>
                    </View>
                  </Scroll>
                </If>
              </View>
            </If>
          </View>
        </View>
      </View>
  );
}
