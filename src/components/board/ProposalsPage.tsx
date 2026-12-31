/**
 * 提案书签页：列表、详情、接受/拒绝/删除，使用 FdButton / FdListRow / FdCard。
 */
import type { JSX } from "nsh";
import { View, Text, Scroll, signal, untracked } from "nsh";
import { FdButton, FdCard, FdListRow } from "fang-material-style-nsh";
import { ERROR, INK_PRIMARY, INK_SECONDARY, INK_TERTIARY, POSITIVE } from "../ui-tokens";
import { BoardPageHeader } from "./BoardPageHeader";
import { ConfirmDialog } from "../ConfirmDialog";
import {
  SOURCE_LABELS,
  STATUS_LABELS,
  describeChangeLine,
  timeOf,
} from "./board-shared";
import { DETAIL_PANEL_BG, DETAIL_PANEL_RADIUS } from "./board-layout";
import { book, proposals, loadProposals, deleteProposal } from "../../store/book";
import { answerStoredProposal } from "../../store/ai";

function ProposalDetailBody(props: {
  row: any;
  busy: () => boolean;
  onAnswer: (id: string, status: "accepted" | "rejected") => void;
  onDiscard: (id: string) => void;
}): JSX.Element {
  const row = (): any => props.row;
  const meta = () =>
    [
      SOURCE_LABELS[String(row()?.source ?? "")] ?? String(row()?.source ?? ""),
      (book()?.chapters ?? []).find((chapter: any) => chapter?.id === row()?.sourceChapterId)?.title ?? "",
      timeOf(row()?.at),
    ].filter((part) => part !== "").join(" · ");

  return (
    <View style={{ flexDirection: "column", gap: 12, minWidth: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minWidth: 0 }}>
        <Text style={{ numberOfLines: 1, fontSize: 13, lineHeight: 20, fontWeight: 400, color: INK_PRIMARY, flexShrink: 1 }}>
          {SOURCE_LABELS[String(row()?.source ?? "")] ?? String(row()?.source ?? "")}
        </Text>
        <Text style={{ fontSize: 12, lineHeight: 18, color: INK_PRIMARY, flexShrink: 0 }}>
          {STATUS_LABELS[String(row()?.status ?? "")] ?? String(row()?.status ?? "")}
        </Text>
      </View>
      <Text style={{ fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>{meta()}</Text>

      <If when={(row()?.evidence ?? []).length > 0}>
        <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
          <Each of={row().evidence ?? []} key={(line: any) => String(line)}>
            {(line: any) => (
              <FdCard class="mb-0 p-(--fd-space-8)">
                <Text style={{ fontSize: 12, lineHeight: 18, color: INK_SECONDARY }}>{String(line())}</Text>
              </FdCard>
            )}
          </Each>
        </View>
      </If>

      <If when={(row()?.changes ?? []).length > 0}>
        <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
          <Each of={row().changes ?? []} key={(change: any) => JSON.stringify(change)}>
            {(change: any) => (
              <Text style={{ fontSize: 13, lineHeight: 20, color: INK_PRIMARY }}>
                {describeChangeLine(change(), book()?.mosaic?.entities ?? [], book()?.mosaic?.edges ?? [])}
              </Text>
            )}
          </Each>
        </View>
      </If>

      <If when={row()?.status === "pending"}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
          <FdButton
            testID={`proposal-accept-${row().id}`}
            variant="text"
            disabled={props.busy()}
            onPress={() => props.onAnswer(String(row().id), "accepted")}
          >
            接受
          </FdButton>
          <FdButton
            testID={`proposal-reject-${row().id}`}
            variant="text"
            disabled={props.busy()}
            onPress={() => props.onAnswer(String(row().id), "rejected")}
          >
            拒绝
          </FdButton>
        </View>
      </If>
      <If when={row()?.status !== "pending"}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>
          <FdButton
            testID={`proposal-delete-${row().id}`}
            variant="text"
            disabled={props.busy()}
            onPress={() => props.onDiscard(String(row().id))}
          >
            删除
          </FdButton>
        </View>
      </If>
    </View>
  );
}

export function ProposalsPage(): JSX.Element {
  const busy = signal(false);
  const pickedId = signal<string>("");
  const doomedId = signal<string>("");

  untracked(() => {
    void loadProposals().catch(() => {});
  });

  const rows = () => proposals();
  const chapterTitleOf = (id: string) => (book()?.chapters ?? []).find((chapter: any) => chapter?.id === id)?.title ?? "";
  const metaOf = (row: any) =>
    [
      SOURCE_LABELS[String(row?.source ?? "")] ?? String(row?.source ?? ""),
      chapterTitleOf(String(row?.sourceChapterId ?? "")),
      timeOf(row?.at),
    ].filter((part) => part !== "").join(" · ");

  const picked = () => rows().find((row: any) => row?.id === pickedId()) ?? rows()[0];

  const answerById = (id: string, status: "accepted" | "rejected") => {
    void (async () => {
      if (busy()) return;
      const row = rows().find((item: any) => String(item?.id) === id);
      if (row === undefined) return;
      busy.set(true);
      try {
        await answerStoredProposal(row, status);
        await loadProposals();
      } catch {
        // 下层动作已通知失败，保留提案供重试
      } finally {
        busy.set(false);
      }
    })();
  };

  const discardById = (id: string) => {
    void (async () => {
      if (busy()) return;
      busy.set(true);
      try {
        await deleteProposal(id);
        if (pickedId() === id) pickedId.set("");
        await loadProposals();
      } catch {
        // deleteProposal 已通知失败
      } finally {
        busy.set(false);
      }
    })();
  };

  return (
    <View style={{ flex: 1, minHeight: 0, flexDirection: "column", minWidth: 0 }}>
      <BoardPageHeader title="提案" />

      <If when={rows().length === 0}>
        <View testID="boardProposalsEmpty" style={{ height: 50, paddingVertical: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Text style={{ fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>还没有待处理的提案。</Text>
        </View>
      </If>

      <If when={rows().length > 0}>
        <View style={{ flexDirection: "row", flex: 1, minHeight: 0, minWidth: 0, gap: 16 }}>
          <View style={{ width: 220, flexShrink: 0, minWidth: 0, flexDirection: "column" }}>
            <Scroll style={{ flex: 1, minHeight: 0 }}>
              <View style={{ flexDirection: "column", minWidth: 0 }}>
                <Each of={rows()} key={(row: any) => row.id}>
                  {(row: any) => (
                    <FdListRow
                      testID={`proposal-${row().id}`}
                      active={picked()?.id === row().id}
                      divided={false}
                      onActivate={() => pickedId.set(String(row().id))}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minWidth: 0 }}>
                        <Text style={{ numberOfLines: 1, fontSize: 13, lineHeight: 20, fontWeight: 400, color: INK_PRIMARY, flexShrink: 1 }}>
                          {`${Array.isArray(row().changes) ? row().changes.length : 0} 处改动`}
                        </Text>
                        <Text style={{ fontSize: 12, lineHeight: 18, color: INK_SECONDARY, flexShrink: 0 }}>
                          {STATUS_LABELS[String(row().status ?? "")] ?? String(row().status ?? "")}
                        </Text>
                      </View>
                      <Text style={{ numberOfLines: 1, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>{metaOf(row())}</Text>
                      <If when={(row().evidence ?? []).length > 0}>
                        <Text style={{ numberOfLines: 1, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>{String(row().evidence[0])}</Text>
                      </If>
                    </FdListRow>
                  )}
                </Each>
              </View>
            </Scroll>
          </View>

          <View style={{ flex: 1, minWidth: 0, flexDirection: "column" }}>
            <Scroll style={{ flex: 1, minHeight: 0 }}>
              <View style={{ backgroundColor: DETAIL_PANEL_BG, borderRadius: DETAIL_PANEL_RADIUS, paddingVertical: 16, paddingHorizontal: 24, minHeight: "100%" }}>
                <Each of={picked() === undefined ? [] : [picked()]} key={(r: any) => r.id}>
                  {(r: any) => (
                    <ProposalDetailBody
                      row={r()}
                      busy={() => busy()}
                      onAnswer={answerById}
                      onDiscard={(id: string) => { if (!busy()) doomedId.set(id); }}
                    />
                  )}
                </Each>
              </View>
            </Scroll>
          </View>
        </View>
      </If>
      {doomedId() !== "" ? (
        <ConfirmDialog
          open={true}
          testID="proposalDeleteDialog"
          confirmTestID="proposalDeleteConfirm"
          cancelTestID="proposalDeleteCancel"
          title="删除这条提案记录？"
          message="这条提案记录会从磁盘删除，删除后无法恢复。"
          confirmLabel="删除"
          cancelLabel="取消"
          busy={busy()}
          onCancel={() => { if (!busy()) doomedId.set(""); }}
          onConfirm={() => {
            const targetId = doomedId();
            doomedId.set("");
            if (targetId !== "") void discardById(targetId);
          }}
        />
      ) : null}
    </View>
  );
}
