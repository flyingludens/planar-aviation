/**
 * 设置 · 图像生成：生图模型下拉与风格分段。
 * 只有存在自定义生图服务商时才显示「服务」选择行；只有内置模型一个选项时不渲染无意义的单选。
 */
import type { JSX } from "nsh";
import { Text, View, effect, signal, untracked } from "nsh";
import { FdSelect } from "fang-material-style-nsh";
import {
  imageSettings,
  loadImageModels,
  providers,
  setImage,
} from "../../store";
import { AGNES_IMAGE_MODEL } from "../../data/agnes.js";
import { CompactSegmented } from "../CompactSegmented";
import {
  ACCENT,
  FONT_SM,
  INK_PRIMARY,
  LH_SM,
  MODELS_FLASH_MS,
  SPACE_3,
  UI_FONT,
  registerPaletteUpdater,
  type UiPaletteMode,
} from "../ui-tokens";
import { fallbackRowOf, parseSelectValue, SELECT_SEP, selectRowsOf, type SelectOption } from "./model-options";
import { SettingsRow, SETTINGS_TITLE_STYLE, settingsGroupStyle } from "./settings-panel";

const IMAGE_STYLE_OPTIONS = [
  { value: "realistic", label: "真实" },
  { value: "anime", label: "动漫" },
  { value: "pixel", label: "像素" },
  { value: "sketch", label: "素描" },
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

export function ImageSettingsPanel(): JSX.Element {
  const flashKey = signal("");
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  const imageModels = signal<any[]>([]);

  effect(() => () => {
    if (flashTimer !== null) clearTimeout(flashTimer);
  });

  effect(() => {
    const providerId = String(imageSettings()?.provider ?? "agnes");
    providers();
    untracked(() => {
      void loadImageModels().then((rows) => {
        if (String(imageSettings()?.provider ?? "agnes") === providerId) {
          imageModels.set(Array.isArray(rows) ? rows : []);
        }
      }).catch(() => {
        if (String(imageSettings()?.provider ?? "agnes") === providerId) imageModels.set([]);
      });
    });
  });

  const img = (): any => imageSettings() ?? { provider: "agnes", model: "", style: "realistic" };
  const provider = (): string => String(img().provider ?? "agnes");

  const providerOptions = (): { value: string; label: string }[] => {
    const opts = [{ value: "agnes", label: "内置模型" }];
    for (const row of providers()) {
      if (row?.kind === "image") opts.push({ value: String(row.id), label: String(row.name) });
    }
    return opts;
  };

  const modelOptions = (): SelectOption[] => {
    const p = provider();
    const builtin = p === "agnes";
    const row = providers().find((r: any) => String(r.id) === p);
    const choices = builtin
      ? imageModels().map((m: any) => ({ model: String(m?.id ?? m?.model ?? ""), name: m?.name }))
      : (Array.isArray(row?.models) ? row.models : []).map((m: any) => ({ model: String(m?.id ?? m?.model ?? ""), name: m?.name }));
    const rows = selectRowsOf([{ id: p, name: row?.name, models: choices }], false);
    const current = String(img().model ?? "");
    if (current !== "" && !rows.some((o) => o.value === `${p}${SELECT_SEP}${current}`)) {
      rows.push(fallbackRowOf(p, current, row?.name));
    }
    return rows;
  };

  const modelValue = (): string => `${provider()}${SELECT_SEP}${String(img().model ?? "")}`;

  const markSaved = (): void => {
    flashKey.set("image");
    if (flashTimer !== null) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flashTimer = null;
      flashKey.set("");
    }, MODELS_FLASH_MS);
  };

  const applyImage = (patch: any): void => {
    void (async () => {
      if (await setImage(patch)) markSaved();
    })().catch(() => {});
  };

  return (
    <View testID="imageSettingsPanel" style={settingsGroupStyle()}>
      <View testID="modelGroup-image" style={settingsGroupStyle()}>
        <View style={GROUP_HEAD_STYLE}>
          <Text style={SETTINGS_TITLE_STYLE}>图像生成</Text>
          <If when={flashKey() === "image"}>
            <Text testID="modelFlash-image" style={SAVED_STYLE}>✓ 已生效</Text>
          </If>
        </View>

        <If when={providerOptions().length > 1}>
          <SettingsRow testID="imageProviderRow" label="服务" labelTestID="imageProviderLabel">
            <CompactSegmented
              testID="imageProviderSegmented"
              options={providerOptions()}
              valueOf={() => provider()}
              onChange={({ value: next }) => {
                if (next === "agnes") {
                  applyImage({ provider: "agnes", model: AGNES_IMAGE_MODEL });
                } else {
                  const row = providers().find((r: any) => String(r.id) === next);
                  const first = Array.isArray(row?.models) && row.models[0]
                    ? String(row.models[0].id ?? row.models[0].model)
                    : "";
                  applyImage({ provider: next, model: first });
                }
              }}
            />
          </SettingsRow>
        </If>

        <SettingsRow label="生图模型" labelTestID="imageModelLabel" />
        <FdSelect
          testID="imageModelSelect"
          variant="filled"
          options={modelOptions()}
          value={modelValue()}
          onChange={({ value: v }) => {
            const picked = parseSelectValue(v);
            if (picked !== null) applyImage({ model: picked.model });
          }}
        />

        <SettingsRow testID="imageStyleRow" label="风格" labelTestID="imageStyleLabel">
          <CompactSegmented
            testID="imageStyleSegmented"
            options={IMAGE_STYLE_OPTIONS}
            valueOf={() => String(img().style ?? "realistic")}
            onChange={({ value: style }) => applyImage({ style })}
          />
        </SettingsRow>
      </View>
    </View>
  );
}

registerPaletteUpdater((mode: UiPaletteMode): void => {
  SAVED_STYLE.color = mode === "light" ? "#1a1718" : "#ffffff";
});
