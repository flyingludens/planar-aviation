/**
 * 版本页：快照列表、存快照与确认回滚，使用 FdButton / FdListRow / ConfirmDialog。
 */
import type { JSX } from "nsh";
import { View, Text, Scroll, signal, untracked } from "nsh";
import { FdButton, FdListRow } from "fang-material-style-nsh";
import { INK_PRIMARY, INK_SECONDARY, INK_TERTIARY } from "../ui-tokens";
import { BoardPageHeader } from "./BoardPageHeader";
import { ConfirmDialog } from "../ConfirmDialog";
import { timeOf } from "./board-shared";
import { snapshots, loadSnapshots, saveSnapshot, restoreSnapshot } from "../../store/save";

export function VersionsPage(): JSX.Element {
  const busy = signal(false);
  const confirming = signal<any>(null);

  untracked(() => {
    void loadSnapshots().catch(() => {});
  });

  const rows = () => [...(snapshots() ?? [])].reverse();

  const snap = () => {
    void (async () => {
      busy.set(true);
      try {
        await saveSnapshot(`手动快照 ${timeOf(Date.now())}`);
      } catch {
        // saveSnapshot 已通知失败
      } finally {
        busy.set(false);
      }
    })();
  };

  const restore = (id: string) => {
    void (async () => {
      busy.set(true);
      try {
        await restoreSnapshot(id);
        await loadSnapshots();
      } catch {
        // restoreSnapshot 已通知失败
      } finally {
        busy.set(false);
      }
    })();
  };

  return (
    <View style={{ flex: 1, minHeight: 0, flexDirection: "column", minWidth: 0 }}>
      <BoardPageHeader
        title="版本"
        actions={
          <FdButton testID="version-snapshot" variant="text" disabled={busy()} onPress={snap}>存快照</FdButton>
        }
      />

      <Scroll style={{ flex: 1, minHeight: 0, minWidth: 0 }}>
        <View style={{ flexDirection: "column", minWidth: 0 }}>
          <Each of={rows()} key={(row: any) => row.id}>
            {(row: any) => (
              <FdListRow
                testID={`snapshotRow-${row().id}`}
                divided={false}
                meta={
                  <FdButton
                    testID={`snapshotRestore-${row().id}`}
                    variant="text"
                    compact
                    disabled={busy()}
                    onPress={() => confirming.set(row())}
                  >
                    回滚
                  </FdButton>
                }
              >
                <Text style={{ numberOfLines: 1, fontSize: 13, lineHeight: 20, fontWeight: 400, color: INK_PRIMARY }}>{row().label}</Text>
                <Text style={{ numberOfLines: 1, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>{timeOf(row().at)}</Text>
              </FdListRow>
            )}
          </Each>
          <If when={rows().length === 0}>
            <Text style={{ fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>还没有快照。</Text>
          </If>
        </View>
      </Scroll>

      <If when={confirming() !== null}>
        <ConfirmDialog
          open={true}
          testID="versionRestoreConfirmDialog"
          title={`用「${confirming()?.label ?? ""}」覆盖现在的稿子？之后的改动会消失。`}
          confirmLabel="回滚"
          cancelLabel="取消"
          busy={busy()}
          onConfirm={() => {
            const id = String(confirming()?.id ?? "");
            confirming.set(null);
            restore(id);
          }}
          onCancel={() => confirming.set(null)}
        />
      </If>
    </View>
  );
}
