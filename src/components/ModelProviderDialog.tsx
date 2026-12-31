/**
 * 设置页内服务商配置页：新增或编辑一个对话 / 生图服务商。
 *
 * 对齐原版 models.js ProviderSection 的独立 Dialog：
 * - 类型分段（对话模型 / 生图模型）、名称、接口地址、API Key、模型；
 * - 接口地址合法时 500ms 防抖自动请求 /models，密钥变化不重复请求；
 * - 模型列表按 chip 展示；测试连通性、取消、保存（filled）在弹窗底部；
 * - 地址变化会清空旧列表，避免把一个接口的模型保存到另一个接口下。
 */
import type { JSX } from "nsh";
import { Scroll, Text, View, effect, signal, untracked } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import { AppInput } from "./app-input";
import { TitlelessWindow } from "./TitlelessWindow";
import { ActionButton } from "./ui-buttons";
import { CompactSegmented } from "./CompactSegmented";
import {
  DIALOG_INLINE_ACTIONS_H,
  FILL_HOVER,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  LH_MD,
  LH_SM,
  MODELS_MODEL_LIST_MAX_H,
  RADIUS_PILL,
  SPACE_1,
  SPACE_2,
  SPACE_3,
  SPACE_4,
  SPACE_6,
  WARN,
  UI_FONT,
} from "./ui-tokens";
import { providerModels, saveProvider, testProvider } from "../store/ai";

export interface EditableProvider {
  id: string;
  name: string;
  baseURL: string;
  hasKey?: boolean;
  kind?: string;
  models?: { id: string; name?: string; enabled?: boolean }[];
}

interface ModelItem {
  id: string;
  name?: string;
  enabled?: boolean;
}

const KIND_OPTIONS = [
  { value: "chat", label: "对话模型", testID: "providerKindChat" },
  { value: "image", label: "生图模型", testID: "providerKindImage" },
];

function toModelItems(rows: unknown): ModelItem[] {
  const out: ModelItem[] = [];
  const seen = new Set<string>();
  if (!Array.isArray(rows)) return out;
  for (const row of rows) {
    const id = typeof row === "string"
      ? row
      : String((row as { id?: unknown; model?: unknown })?.id ?? (row as { model?: unknown })?.model ?? "");
    if (id === "" || seen.has(id)) continue;
    seen.add(id);
    const name = typeof row === "object" && row !== null && typeof (row as { name?: unknown }).name === "string"
      ? String((row as { name?: string }).name)
      : undefined;
    const enabled = typeof row === "object" && row !== null && typeof (row as { enabled?: unknown }).enabled === "boolean"
      ? Boolean((row as { enabled?: boolean }).enabled)
      : undefined;
    out.push({ id, ...(name !== undefined && name !== "" ? { name } : {}), ...(enabled !== undefined ? { enabled } : {}) });
  }
  return out;
}

/** 添加/编辑提供商独立弹窗：独立原生窗口（TitlelessWindow），挂在设置窗口上层，不替换设置里的提供商表格。 */
export function ModelProviderDialog(props: { provider: EditableProvider | null; onClose: () => void }): JSX.Element {
  return (
    <TitlelessWindow
      id="dialog-model-provider"
      testID="modelProviderDialog"
      parentId="settings"
      title={props.provider === null ? "添加提供商" : "编辑提供商"}
      width={520}
      minWidth={520}
      height={580}
      minHeight={420}
      scroll={true}
      onClose={props.onClose}
    >
      <View style={{ width: "100%", flexDirection: "column", minWidth: 0 }}>
        <ModelProviderPage provider={props.provider} onClose={props.onClose} />
      </View>
    </TitlelessWindow>
  );
}

export function ModelProviderPage(props: { provider: EditableProvider | null; onClose: () => void }): JSX.Element {
  const provider = props.provider;
  const editing = provider !== null;
  const draftName = signal(provider?.name ?? "");
  const draftBaseUrl = signal(provider?.baseURL ?? "");
  const draftApiKey = signal("");
  const draftKind = signal<"chat" | "image">(provider?.kind === "image" ? "image" : "chat");
  const draftModels = signal<ModelItem[]>(toModelItems(provider?.models ?? []));
  const modelsLoading = signal(false);
  const modelsError = signal("");
  const testing = signal(false);
  const testResult = signal<{ ok: boolean; text: string } | null>(null);
  const saving = signal(false);
  const formError = signal("");
  const showModelsError = (): boolean => !modelsLoading() && modelsError() !== "";
  const showModelsHint = (): boolean => !modelsLoading() && modelsError() === "" && draftModels().length === 0;
  const showModelsList = (): boolean => !modelsLoading() && modelsError() === "" && draftModels().length > 0;
  const showTestResult = (): boolean => !testing() && testResult() !== null;

  // 端点决定模型目录：地址合法时分段后自动读取；读失败保留已加载列表，避免编辑已存服务商时丢掉旧模型。
  effect(() => {
    const baseURL = draftBaseUrl().trim();
    if (!/^https?:\/\//i.test(baseURL)) {
      modelsLoading.set(false);
      modelsError.set("");
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      modelsLoading.set(true);
      modelsError.set("");
      // 密钥不参与依赖：输入 Key 的每一键不该重新拉目录，但请求仍带上当前值。
      const apiKey = untracked(() => draftApiKey());
      void providerModels({
        id: provider === null ? undefined : provider.id,
        baseURL,
        apiKey,
      }).then((result) => {
        if (cancelled) return;
        untracked(() => {
          modelsLoading.set(false);
          if (result.ok) {
            const previous = new Map(untracked(() => draftModels()).map((m) => [m.id, m.enabled !== false] as const));
            draftModels.set(toModelItems(result.models).map((m) => ({ ...m, enabled: previous.get(m.id) ?? true })));
          }
          else modelsError.set(String(result.error ?? "读取模型失败"));
        });
      }).catch((failure: unknown) => {
        if (cancelled) return;
        untracked(() => {
          modelsLoading.set(false);
          modelsError.set(failure instanceof Error ? failure.message : String(failure ?? "读取模型失败"));
        });
      });
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  const close = (): void => {
    if (saving()) return;
    props.onClose();
  };

  const runTest = (): void => {
    if (testing() || saving()) return;
    const baseURL = draftBaseUrl().trim();
    if (baseURL === "") {
      testResult.set({ ok: false, text: "先填写接口地址。" });
      return;
    }
    testing.set(true);
    testResult.set(null);
    void (async () => {
      try {
        const result = await testProvider({
          id: provider === null ? undefined : provider.id,
          baseURL,
          apiKey: draftApiKey(),
        });
        testing.set(false);
        if (result?.ok === true) {
          testResult.set({ ok: true, text: `连接正常，${Number(result.count ?? 0)} 个模型` });
        } else {
          testResult.set({ ok: false, text: String(result?.error ?? "连接失败") });
        }
      } catch (failure) {
        testing.set(false);
        testResult.set({ ok: false, text: failure instanceof Error ? failure.message : String(failure ?? "连接失败") });
      }
    })();
  };

  const runSave = (): void => {
    if (saving() || modelsLoading()) return;
    const name = draftName().trim();
    const baseURL = draftBaseUrl().trim();
    if (name === "" || baseURL === "" || draftModels().length === 0) {
      formError.set("名称、接口地址和至少一个模型 ID 必填。");
      return;
    }
    saving.set(true);
    formError.set("");
    void (async () => {
      try {
        const result = await saveProvider({
          id: provider === null ? undefined : provider.id,
          name,
          baseURL,
          apiKey: draftApiKey(),
          kind: draftKind(),
          models: draftModels(),
        });
        saving.set(false);
        if (result.ok) props.onClose();
        else formError.set(String(result.error ?? "保存失败"));
      } catch (failure) {
        saving.set(false);
        formError.set(failure instanceof Error ? failure.message : String(failure ?? "保存失败"));
      }
    })();
  };

  return (
      <View style={{ flexDirection: "column", gap: SPACE_4, minWidth: 0, width: "100%" }}>
        <ModelField label="用途">
          <View style={{ flexDirection: "row" }}>
            <CompactSegmented
              testID="providerKind"
              options={KIND_OPTIONS}
              valueOf={() => draftKind()}
              onChange={({ value }) => draftKind.set(value === "image" ? "image" : "chat")}
            />
          </View>
        </ModelField>

        <ModelField label="名称">
          <AppInput
            testID="providerName"
            value={draftName()}
            onChange={({ value }) => {
              draftName.set(value);
              formError.set("");
            }}
            placeholder="服务商名称"
            accessibilityLabel="服务商名称"
          />
        </ModelField>

        <ModelField label="接口地址">
          <AppInput
            testID="providerBaseUrl"
            value={draftBaseUrl()}
            onChange={({ value }) => {
              draftBaseUrl.set(value);
              // 新端点有自己的目录：旧地址的模型会误导保存。
              draftModels.set([]);
              modelsError.set("");
              testResult.set(null);
              formError.set("");
            }}
            placeholder="https://api.example.com/v1"
            accessibilityLabel="接口地址"
          />
        </ModelField>

        <ModelField label="API Key">
          <AppInput
            testID="providerApiKey"
            password
            value={draftApiKey()}
            onChange={({ value }) => {
              draftApiKey.set(value);
              testResult.set(null);
              formError.set("");
            }}
            placeholder={editing ? "留空则保留已保存的 Key" : "可选"}
            accessibilityLabel="API Key"
          />
        </ModelField>

        <ModelField label="模型">
          <View testID="providerModels" style={{ flexDirection: "column", gap: SPACE_2, minWidth: 0 }}>
            <If when={modelsLoading()}>
              <View testID="providerModelsLoading">
                <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>正在读取模型…</Text>
              </View>
            </If>
            <If when={showModelsError()}>
              <View testID="providerModelsError">
                <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{modelsError()}</Text>
              </View>
            </If>
            <If when={showModelsHint()}>
              <View testID="providerModelsHint">
                <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>填写接口地址后自动读取模型。</Text>
              </View>
            </If>
            <If when={showModelsList()}>
              <Scroll testID="providerModelsList" style={{ maxHeight: MODELS_MODEL_LIST_MAX_H }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE_2, paddingBottom: SPACE_1 }}>
                  <Each of={draftModels()} key={(model: ModelItem) => model.id}>
                    {(model) => (
                      <View
                        testID={`providerModel-${model().id}`}
                        style={{
                          paddingVertical: SPACE_1,
                          paddingHorizontal: SPACE_3,
                          borderRadius: RADIUS_PILL,
                          backgroundColor: FILL_HOVER,
                        }}
                      >
                        <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_SECONDARY, numberOfLines: 1 }}>
                          {model().name ?? model().id}
                        </Text>
                      </View>
                    )}
                  </Each>
                </View>
              </Scroll>
            </If>
          </View>
        </ModelField>

        <If when={formError() !== ""}>
          <View testID="providerFormError">
            <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{formError()}</Text>
          </View>
        </If>

        <If when={testing() || testResult() !== null}>
          <If when={testing()}>
            <View testID="providerTesting">
              <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>测试中…</Text>
            </View>
          </If>
          <If when={showTestResult()}>
            <View testID={testResult()?.ok === true ? "providerTestOk" : "providerTestError"}>
              <Text style={{ fontFamily: UI_FONT, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>{testResult()?.text ?? ""}</Text>
            </View>
          </If>
        </If>

        <View
          style={{
            height: DIALOG_INLINE_ACTIONS_H,
            paddingTop: SPACE_3,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: SPACE_3,
          }}
        >
          <ActionButton
            testID="providerTest"
            variant="text"
            disabled={testing() || saving()}
            onPress={runTest}
          >
            {testing() ? "测试中…" : "测试连通性"}
          </ActionButton>
          <ActionButton
            testID="providerCancel"
            variant="text"
            disabled={saving()}
            onPress={close}
          >
            取消
          </ActionButton>
          <ActionButton
            testID="providerSave"
            variant="filled"
            disabled={saving() || modelsLoading()}
            onPress={runSave}
          >
            {saving() ? "…" : "保存"}
          </ActionButton>
        </View>
      </View>
  );
}

function ModelField(props: { label: string; children: JSX.Element }): JSX.Element {
  return (
    <View style={{ flexDirection: "column", gap: SPACE_2, minWidth: 0 }}>
      <Text style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY }}>{props.label}</Text>
      {props.children}
    </View>
  );
}
