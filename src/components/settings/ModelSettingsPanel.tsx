/**
 * 设置 · 模型配置：给续写、润色、对话、调查板四个模型用途挑模型，并选择推理档位。
 * 模型目录在设置页挂载/切换分页时由 SettingsPage 统一重读；这里只负责角色选择与生效提示。
 */
import type { JSX } from "nsh";
import { Text, View, effect, signal } from "nsh";
import { FdSelect } from "fang-material-style-nsh";
import {
  catalog,
  modelOverrides,
  providers,
  roleModels,
  setModel,
} from "../../store";
import { modelEfforts } from "../../data/model-settings.js";
import { ModelEffortAxis } from "../ModelEffortAxis";
import { ImageSettingsPanel } from "./ImageSettingsPanel";
import {
  ACCENT,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  LH_MD,
  LH_SM,
  MODELS_FLASH_MS,
  SPACE_3,
  UI_FONT,
  registerPaletteUpdater,
  type UiPaletteMode,
} from "../ui-tokens";
import { fallbackRowOf, parseSelectValue, SELECT_SEP, selectRowsOf, type SelectOption } from "./model-options";
import { SettingsPanelColumn, SETTINGS_TITLE_STYLE, settingsGroupStyle } from "./settings-panel";

const ROLES: readonly { role: string; label: string }[] = [
  { role: "continue", label: "续写" },
  { role: "suggest", label: "润色" },
  { role: "chat", label: "对话" },
  { role: "mosaic", label: "调查板" },
];

const GROUP_HEAD_STYLE = {
  height: 20,
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: SPACE_3,
  minWidth: 0,
};

const SAVED_STYLE = {
  fontFamily: UI_FONT,
  fontSize: FONT_SM,
  lineHeight: LH_SM,
  color: INK_PRIMARY,
};

export function ModelSettingsPanel(): JSX.Element {
  const flashKey = signal("");
  let flashTimer: ReturnType<typeof setTimeout> | null = null;

  const markSaved = (key: string): void => {
    flashKey.set(key);
    if (flashTimer !== null) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flashTimer = null;
      flashKey.set("");
    }, MODELS_FLASH_MS);
  };

  effect(() => () => {
    if (flashTimer !== null) clearTimeout(flashTimer);
  });

  const roleOptions = (role: string): SelectOption[] => {
    const rows = selectRowsOf(catalog(), true);
    const chosen = modelOverrides()?.[role] ?? roleModels()?.[role];
    if (chosen !== null && chosen !== undefined && chosen.provider && chosen.model) {
      const provider = String(chosen.provider);
      const model = String(chosen.model);
      if (!rows.some((row) => row.value === `${provider}${SELECT_SEP}${model}`)) {
        const named = ((providers() as any[]) ?? []).find((row: any) => String(row.id) === provider);
        rows.push(fallbackRowOf(provider, model, named?.name));
      }
    }
    return rows;
  };

  const roleValue = (role: string): string => {
    const selected = roleModels()?.[role];
    if (selected === null || selected === undefined) return "";
    return `${selected.provider}${SELECT_SEP}${selected.model}`;
  };

  const onRoleChange = (role: string, value: string | null): void => {
    void (async () => {
      let ok = false;
      if (value === null || value === "") {
        ok = await setModel(role, null);
      } else {
        const picked = parseSelectValue(value);
        if (picked === null) return;
        ok = await setModel(role, picked);
      }
      if (ok) markSaved(role);
    })().catch(() => {});
  };

  return (
    <SettingsPanelColumn testID="modelsDialog">
      <Each of={ROLES} key="index">
        {(item, index) => (
          <View testID={`modelGroup-${item().role}`} style={settingsGroupStyle()}>
            <View style={GROUP_HEAD_STYLE}>
              <Text style={SETTINGS_TITLE_STYLE}>{item().label}</Text>
              <If when={flashKey() === item().role}>
                <Text testID={`modelFlash-${item().role}`} style={SAVED_STYLE}>✓ 已生效</Text>
              </If>
            </View>
            <FdSelect
              testID={`modelRole-${item().role}`}
              placeholder="跟随默认"
              variant="filled"
              options={roleOptions(item().role)}
              value={roleValue(item().role)}
              onChange={({ value }) => onRoleChange(item().role, value)}
            />
            <EffortAxisForRole role={item().role} onSaved={() => markSaved(item().role)} />
          </View>
        )}
      </Each>
      <ImageSettingsPanel />
    </SettingsPanelColumn>
  );
}

/** 按角色读取当前模型提供的推理档位；任何模型没有档位时整条轴不渲染。 */
function EffortAxisForRole(props: { role: string; onSaved: () => void }): JSX.Element {
  const levels = signal<Array<{ id: string; name?: string }>>([]);
  let requestToken = 0;

  effect(() => {
    const sel = roleModels()?.[props.role] ?? modelOverrides()?.[props.role];
    if (sel === null || sel === undefined || !sel.provider || !sel.model) {
      requestToken += 1;
      levels.set([]);
      return;
    }
    const currentToken = ++requestToken;
    void modelEfforts({ provider: String(sel.provider), model: String(sel.model) })
      .then((res) => {
        if (requestToken === currentToken) levels.set(Array.isArray(res?.efforts) ? res.efforts : []);
      })
      .catch(() => {
        if (requestToken === currentToken) levels.set([]);
      });
  });

  const pick = (effortId: string): void => {
    const sel = roleModels()?.[props.role] ?? modelOverrides()?.[props.role];
    if (sel === null || sel === undefined) return;
    const next: Record<string, string> = { provider: String(sel.provider), model: String(sel.model) };
    if (effortId !== "") next.reasoningEffort = effortId;
    void (async () => {
      if (await setModel(props.role, next)) props.onSaved();
    })().catch(() => {});
  };

  return (
    <If when={levels().length > 0}>
      <ModelEffortAxis
        testID={`effortAxis-${props.role}`}
        levels={() => levels()}
        valueOf={() => currentEffortFor(props.role)}
        onPick={({ id }) => pick(id)}
      />
    </If>
  );
}

function currentEffortFor(role: string): string {
  const sel = modelOverrides()?.[role] ?? roleModels()?.[role];
  return typeof sel?.reasoningEffort === "string" ? sel.reasoningEffort : "";
}

registerPaletteUpdater((mode: UiPaletteMode): void => {
  SAVED_STYLE.color = mode === "light" ? "#1a1718" : "#ffffff";
});
