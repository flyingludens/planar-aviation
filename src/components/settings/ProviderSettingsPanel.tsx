/**
 * 设置 · 提供商：表格列出已配置的模型提供商，一行一个提供商；点击行展开查看模型列表，
 * 每个模型用开关控制是否在「模型配置」中可选。顶部「添加」进入设置页内的提供商配置页面。
 */
import type { JSX } from "nsh";
import { Text, View, signal } from "nsh";
import { FdButton, FdSwitch } from "fang-material-style-nsh";
import { deleteProvider, providers, setProviderModelEnabled } from "../../store";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModelProviderPage } from "../ModelProviderDialog";
import type { EditableProvider } from "../ModelProviderDialog";
import {
  BORDER_EDGE,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  INK_TERTIARY,
  LH_MD,
  LH_SM,
  SPACE_2,
  SPACE_3,
  SPACE_4,
  SURFACE,
  UI_FONT,
} from "../ui-tokens";
import { SETTINGS_TITLE_STYLE } from "./settings-panel";

type ProviderRow = EditableProvider;

const COL_CARET = 16;
const COL_NAME = 100;
const COL_TYPE = 52;
const COL_COUNT = 40;
const COL_KEY = 64;
const COL_ACTIONS = 100;
const COL_GAP = 4;

export function ProviderSettingsPanel(): JSX.Element {
  const editorOpen = signal(false);
  const editorRow = signal<ProviderRow | null>(null);
  const deleteTarget = signal<ProviderRow | null>(null);
  const deleting = signal(false);
  const expandedIds = signal<string[]>([]);

  const customProviders = (): ProviderRow[] => (providers() as ProviderRow[]) ?? [];
  const isExpanded = (id: string): boolean => expandedIds().includes(id);
  const toggleExpanded = (id: string): void => {
    const list = expandedIds();
    expandedIds.set(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  };

  const openAdd = (): void => {
    editorRow.set(null);
    editorOpen.set(true);
  };

  const openEdit = (row: ProviderRow): void => {
    editorRow.set(row);
    editorOpen.set(true);
  };

  const closeEditor = (): void => {
    editorOpen.set(false);
    editorRow.set(null);
  };

  const runDelete = (): void => {
    const target = deleteTarget();
    if (target === null || deleting()) return;
    deleting.set(true);
    void (async () => {
      try {
        const ok = await deleteProvider(target.id);
        if (ok) deleteTarget.set(null);
      } catch {
        // deleteProvider 已通知失败，保留待删目标供重试
      } finally {
        deleting.set(false);
      }
    })();
  };

  const toggleModel = (providerId: string, modelId: string, enabled: boolean): void => {
    void setProviderModelEnabled(providerId, modelId, enabled).catch(() => {});
  };

  const headerCell = (label: string, width?: number): JSX.Element => (
    <Text
      style={{
        fontFamily: UI_FONT,
        width: width ?? undefined,
        flex: width === undefined ? 1 : undefined,
        minWidth: 0,
        fontSize: FONT_SM,
        lineHeight: LH_SM,
        color: INK_TERTIARY,
        numberOfLines: 1,
      }}
    >
      {label}
    </Text>
  );

  return (
    <>
      <If when={editorOpen()}>
        <View testID="providerSettingsPanel" style={{ width: "100%", flexDirection: "column", gap: SPACE_4, minWidth: 0 }}>
          <View style={{ height: 32, flexDirection: "row", alignItems: "center", gap: SPACE_3 }}>
            <FdButton testID="providerBack" variant="text" compact onPress={closeEditor}>
              ← 返回
            </FdButton>
            <Text testID="providerEditorTitle" style={SETTINGS_TITLE_STYLE}>
              {editorRow() === null ? "添加提供商" : "编辑提供商"}
            </Text>
          </View>
          <View style={{ width: 340, maxWidth: "100%", alignSelf: "flex-start", minWidth: 0 }}>
            <ModelProviderPage provider={editorRow()} onClose={closeEditor} />
          </View>
        </View>
      </If>
      <If when={!editorOpen()}>
      <View testID="providerSettingsPanel" style={{ width: "100%", maxWidth: 760, flexDirection: "column", gap: SPACE_3, minWidth: 0 }}>
        <View testID="providerTopBar" style={{ height: 32, flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>
          <FdButton testID="providerNew" variant="text" compact onPress={openAdd}>
            添加
          </FdButton>
        </View>

        <View testID="modelGroup-providers" style={{ width: "100%", flexDirection: "column", gap: 0, minWidth: 0 }}>
          <View
            testID="providerTableHeader"
            style={{
              height: 32,
              flexDirection: "row",
              alignItems: "center",
              gap: COL_GAP,
              borderBottomWidth: 0.5,
              borderBottomColor: BORDER_EDGE,
              flexShrink: 0,
            }}
          >
            <View style={{ width: COL_CARET, flexShrink: 0 }} />
            {headerCell("提供商", COL_NAME)}
            {headerCell("类型", COL_TYPE)}
            {headerCell("接口地址")}
            {headerCell("模型", COL_COUNT)}
            {headerCell("密钥", COL_KEY)}
            <View style={{ width: COL_ACTIONS, flexShrink: 0 }} />
          </View>

          <If when={customProviders().length === 0}>
            <Text testID="providersEmpty" style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, paddingVertical: SPACE_4 }}>
              还没有模型提供商。
            </Text>
          </If>

          <Each of={customProviders()} key={(row: ProviderRow) => row.id}>
            {(row) => (
              <View style={{ width: "100%", flexDirection: "column", minWidth: 0 }}>
                <View
                  testID={`providerRow-${row().id}`}
                  role="button"
                  accessibilityLabel={`${isExpanded(row().id) ? "收起" : "展开"} ${row().name}`}
                  onPress={() => toggleExpanded(row().id)}
                  style={{
                    minHeight: 40,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: COL_GAP,
                    borderBottomWidth: 0.5,
                    borderBottomColor: BORDER_EDGE,
                    cursor: "pointer",
                    minWidth: 0,
                  }}
                >
                  <Text style={{ width: COL_CARET, flexShrink: 0, fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, textAlign: "center" }}>
                    {isExpanded(row().id) ? "▾" : "▸"}
                  </Text>
                  <Text
                    testID={`providerNameText-${row().id}`}
                    style={{ width: COL_NAME, flexShrink: 0, fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY, numberOfLines: 1 }}
                  >
                    {row().name}
                  </Text>
                  <Text style={{ width: COL_TYPE, flexShrink: 0, fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY, numberOfLines: 1 }}>
                    {row().kind === "image" ? "生图模型" : "对话模型"}
                  </Text>
                  <Text
                    testID={`providerBaseUrlText-${row().id}`}
                    style={{ flex: 1, minWidth: 0, fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY, numberOfLines: 1 }}
                  >
                    {row().baseURL}
                  </Text>
                  <Text
                    testID={`providerModelsText-${row().id}`}
                    style={{ width: COL_COUNT, flexShrink: 0, fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY, numberOfLines: 1 }}
                  >
                    {`${(row().models ?? []).length} 个`}
                  </Text>
                  <Text
                    testID={`providerKeyState-${row().id}`}
                    style={{ width: COL_KEY, flexShrink: 0, fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY, numberOfLines: 1 }}
                  >
                    {row().hasKey ? "Key 已保存" : "未填 Key"}
                  </Text>
                  <View style={{ width: COL_ACTIONS, flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: SPACE_2 }}>
                    <FdButton testID={`providerEdit-${row().id}`} variant="text" compact onPress={() => openEdit(row())}>
                      编辑
                    </FdButton>
                    <FdButton testID={`providerDelete-${row().id}`} variant="text" compact onPress={() => deleteTarget.set(row())}>
                      删除
                    </FdButton>
                  </View>
                </View>

                <If when={isExpanded(row().id)}>
                  <View
                    testID={`providerModels-${row().id}`}
                    style={{
                      width: "100%",
                      flexDirection: "column",
                      gap: 0,
                      paddingLeft: COL_CARET + COL_GAP + 8,
                      paddingRight: SPACE_3,
                      paddingTop: SPACE_2,
                      paddingBottom: SPACE_2,
                      backgroundColor: SURFACE,
                      minWidth: 0,
                    }}
                  >
                    <Each of={row().models ?? []} key={(model: any) => String(model.id)}>
                      {(model: any) => (
                        <View
                          testID={`providerModelRow-${row().id}-${model().id}`}
                          style={{
                            minHeight: 36,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: SPACE_3,
                            borderBottomWidth: 0.5,
                            borderBottomColor: BORDER_EDGE,
                            minWidth: 0,
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0, flexDirection: "column" }}>
                            <Text
                              testID={`providerModelName-${row().id}-${model().id}`}
                              style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY, numberOfLines: 1 }}
                            >
                              {String(model().name ?? model().id)}
                            </Text>
                            <If when={String(model().name ?? model().id) !== String(model().id)}>
                              <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, numberOfLines: 1 }}>
                                {String(model().id)}
                              </Text>
                            </If>
                          </View>
                          <FdSwitch
                            testID={`providerModelSwitch-${row().id}-${model().id}`}
                            checked={model().enabled !== false}
                            accessibilityLabel={`启用 ${String(model().name ?? model().id)}`}
                            onChange={({ checked }) => toggleModel(row().id, String(model().id), checked)}
                          />
                        </View>
                      )}
                    </Each>
                  </View>
                </If>
              </View>
            )}
          </Each>
        </View>
      </View>

      <If when={deleteTarget() !== null}>
        <ConfirmDialog
          open={true}
          testID="providerDeleteDialog"
          confirmTestID={`providerDeleteConfirm-${deleteTarget()?.id ?? ""}`}
          cancelTestID={`providerDeleteCancel-${deleteTarget()?.id ?? ""}`}
          title={`删除 · ${deleteTarget()?.name ?? ""}`}
          confirmLabel="删除"
          cancelLabel="取消"
          busy={deleting()}
          onConfirm={runDelete}
          onCancel={() => {
            if (!deleting()) deleteTarget.set(null);
          }}
        />
      </If>
      </If>
    </>
  );
}
