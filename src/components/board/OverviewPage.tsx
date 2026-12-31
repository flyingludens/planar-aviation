/**
 * 概览页：章节导航与选中章阅读面板（手写梗概、生成概览、正文），使用组件库。
 */
import type { JSX } from "nsh";
import { View, Text, Scroll, signal, effect, untracked } from "nsh";
import { FdButton, FdCard, FdFormField, FdListRow } from "fang-material-style-nsh";
import { AppInput } from "../app-input";
import { TitlelessWindow } from "../TitlelessWindow";
import { ERROR, FONT_MD, INK_PRIMARY, INK_SECONDARY, INK_TERTIARY, UI_FONT } from "../ui-tokens";
import { BoardPageHeader } from "./BoardPageHeader";
import { DETAIL_PANEL_BG, DETAIL_PANEL_RADIUS } from "./board-layout";
import { fetchManuscript } from "../../store/save";
import { book, refreshOverview, updateNodeSummary } from "../../store/book";
import { runConsistencyCheck } from "../../store/ai";

const ISSUE_KIND_LABELS: Record<string, string> = {
  name: "名称",
  detail: "细节",
  timeline: "时间线",
  fact: "事实",
};

function OverviewChapterBody(props: {
  chapter: any;
  summaryDraft: () => string;
  onSummaryChange: (value: string) => void;
}): JSX.Element {
  const chapterOverview = () => book()?.overview?.chapters?.[String(props.chapter?.id)];
  const text = () => (typeof props.chapter?.text === "string" ? props.chapter.text : "");
  return (
    <View style={{ flexDirection: "column", gap: 12, minWidth: 0 }}>
      <FdFormField label="手写梗概">
        <AppInput
          testID="overviewSummaryInput"
          multiline
          value={props.summaryDraft()}
          placeholder="本章梗概…"
          onChange={({ value }) => props.onSummaryChange(value)}
          accessibilityLabel="手写梗概"
        />
      </FdFormField>
      <FdFormField label="生成概览">
        <If when={chapterOverview() !== undefined}>
          <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: FONT_MD, lineHeight: 20, color: INK_PRIMARY }}>{String(chapterOverview()?.text ?? "")}</Text>
        </If>
        <If when={chapterOverview() === undefined}>
          <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>还没有生成这一章的概览。</Text>
        </If>
      </FdFormField>
      <FdFormField label="正文">
        <If when={text() === ""}>
          <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>这一章还没有正文。</Text>
        </If>
        <If when={text() !== ""}>
          <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: FONT_MD, lineHeight: 20, color: INK_PRIMARY }}>{text()}</Text>
        </If>
      </FdFormField>
    </View>
  );
}

export function OverviewPage(): JSX.Element {
  const busy = signal(false);
  const pickedId = signal<string>("");
  const summaryDraft = signal("");
  const manuscript = signal<string | null>(null);
  const issues = signal<any[] | null>(null);
  const errorText = signal("");

  const chapters = () => book()?.chapters ?? [];
  const picked = () => chapters().find((chapter: any) => chapter?.id === pickedId()) ?? chapters()[0];

  effect(() => {
    const id = pickedId();
    untracked(() => {
      const current = chapters().find((chapter: any) => chapter?.id === id) ?? chapters()[0];
      summaryDraft.set(current === undefined ? "" : String(current?.summary ?? ""));
    });
  });

  const refresh = () => {
    void (async () => {
      busy.set(true);
      errorText.set("");
      try {
        await refreshOverview(true);
      } catch (failure: any) {
        errorText.set(String(failure?.message ?? failure));
      } finally {
        busy.set(false);
      }
    })();
  };

  const runManuscript = () => {
    void (async () => {
      errorText.set("");
      try {
        const result = await fetchManuscript();
        if (result.ok) manuscript.set(result.markdown ?? "");
        else errorText.set(result.error ?? "读取合并稿失败。");
      } catch (failure) {
        errorText.set(failure instanceof Error ? failure.message : String(failure ?? "读取合并稿失败。"));
      }
    })();
  };

  const runConsistency = () => {
    void (async () => {
      errorText.set("");
      try {
        const result = await runConsistencyCheck();
        if (result.ok) issues.set(result.issues ?? []);
        else errorText.set(result.error ?? "先写几章，再做连续性检查。");
      } catch (failure) {
        errorText.set(failure instanceof Error ? failure.message : String(failure ?? "连续性检查失败。"));
      }
    })();
  };

  return (
    <View style={{ flex: 1, minHeight: 0, flexDirection: "column", minWidth: 0 }}>
      <BoardPageHeader
        title="概览"
        actions={
          <>
            <FdButton testID="overviewRefresh" variant="text" disabled={busy()} onPress={refresh}>刷新</FdButton>
            <FdButton testID="overviewManuscript" variant="text" onPress={runManuscript}>查看合并稿</FdButton>
            <FdButton testID="overviewConsistency" variant="text" onPress={runConsistency}>检查一致性</FdButton>
          </>
        }
      />

      <If when={errorText() !== ""}>
        <View testID="overviewError" style={{ marginBottom: 8, flexShrink: 0 }}>
          <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: 12, lineHeight: 18, color: INK_PRIMARY }}>{errorText()}</Text>
        </View>
      </If>

      <If when={book() === null}>
        <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: FONT_MD, lineHeight: 20, color: INK_TERTIARY }}>正在读取书…</Text>
      </If>
      <If when={book() !== null}>
        <View style={{ flexDirection: "row", flex: 1, minHeight: 0, minWidth: 0, gap: 16 }}>
          <View style={{ width: 220, flexShrink: 0, minWidth: 0, flexDirection: "column" }}>
            <Scroll style={{ flex: 1, minHeight: 0 }}>
              <View style={{ flexDirection: "column", minWidth: 0 }}>
                <Each of={chapters()} key={(chapter: any) => chapter.id}>
                  {(chapter: any) => (
                    <FdListRow
                      active={picked()?.id === chapter().id}
                      divided={false}
                      onActivate={() => pickedId.set(String(chapter().id))}
                    >
                      <Text style={{ fontFamily: UI_FONT, numberOfLines: 1, fontSize: FONT_MD, lineHeight: 20, fontWeight: 400, color: INK_PRIMARY }}>
                        {chapter().title || "未命名"}
                      </Text>
                      <Text style={{ fontFamily: UI_FONT, fontWeight: 400, numberOfLines: 1, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>
                        {`${String(typeof chapter().text === "string" ? chapter().text : "").length} 字`}
                      </Text>
                    </FdListRow>
                  )}
                </Each>
                <If when={chapters().length === 0}>
                  <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>这本书还没有章节。</Text>
                </If>
              </View>
            </Scroll>
          </View>

          <View style={{ flex: 1, minWidth: 0, flexDirection: "column" }}>
            <Scroll style={{ flex: 1, minHeight: 0 }}>
              <View style={{ backgroundColor: DETAIL_PANEL_BG, borderRadius: DETAIL_PANEL_RADIUS, paddingVertical: 16, paddingHorizontal: 24, minHeight: "100%" }}>
                <Each of={picked() === undefined ? [] : [picked()]} key={(c: any) => c.id}>
                  {(c: any) => (
                    <OverviewChapterBody
                      chapter={c()}
                      summaryDraft={() => summaryDraft()}
                      onSummaryChange={(value: string) => {
                        summaryDraft.set(value);
                        updateNodeSummary(String(c().id), value);
                      }}
                    />
                  )}
                </Each>
              </View>
            </Scroll>
          </View>
        </View>
      </If>

      <If when={manuscript() !== null}>
        <TitlelessWindow id="dialog-manuscript" testID="manuscriptDialog" open={true} title="查看合并稿" width={760} height={620} scroll={false} onClose={() => manuscript.set(null)}>
          <Scroll style={{ maxHeight: 520, minWidth: 0 }}>
            <View style={{ paddingBottom: 16 }}>
              <If when={manuscript() === ""}>
                <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: FONT_MD, lineHeight: 20, color: INK_TERTIARY }}>还没有定稿的正文。</Text>
              </If>
              <If when={manuscript() !== ""}>
                <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: FONT_MD, lineHeight: 20, color: INK_PRIMARY }}>{manuscript()}</Text>
              </If>
            </View>
          </Scroll>
        </TitlelessWindow>
      </If>

      <If when={issues() !== null}>
        <TitlelessWindow id="dialog-consistency" testID="consistencyDialog" open={true} title="一致性检查" width={600} height={460} scroll={false} onClose={() => issues.set(null)}>
          <Scroll style={{ maxHeight: 520, minWidth: 0 }}>
            <View style={{ flexDirection: "column", gap: 12, minWidth: 0, paddingBottom: 16 }}>
              <If when={(issues() ?? []).length === 0}>
                <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: FONT_MD, lineHeight: 20, color: INK_PRIMARY }}>没有发现矛盾。</Text>
              </If>
              <Each of={issues() ?? []} key={(issue: any) => `${String(issue?.kind ?? "")}|${String(issue?.where ?? "")}|${String(issue?.problem ?? "")}|${String(issue?.evidence ?? "")}`}>
                {(issue: any) => (
                  <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: 12, lineHeight: 18, color: INK_PRIMARY }}>{ISSUE_KIND_LABELS[String(issue().kind ?? "")] ?? String(issue().kind ?? "")}</Text>
                      <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: FONT_MD, lineHeight: 20, color: INK_PRIMARY }}>{`${String(issue()?.where ?? "") !== "" ? `${issue().where}：` : ""}${issue().problem}`}</Text>
                    </View>
                    <If when={String(issue()?.evidence ?? "") !== ""}>
                      <Text style={{ fontFamily: UI_FONT, fontWeight: 400, fontSize: 12, lineHeight: 18, color: INK_PRIMARY }}>{issue().evidence}</Text>
                    </If>
                  </View>
                )}
              </Each>
            </View>
          </Scroll>
        </TitlelessWindow>
      </If>
    </View>
  );
}
