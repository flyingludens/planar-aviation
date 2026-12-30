/** 模型下拉的取值分隔、分组与兜底规则（模型配置页与图像生成页共用）。 */
import { presetLabelOf } from "../editor-constants";

export interface SelectOption {
  value: string;
  label: string;
  group?: string;
  note?: string;
}

/** 选项值里分隔服务商与模型的一字节，避免模型 id 里的斜杠被误切。不用空字节：release 压缩会把 NUL 写成原始字节，打包会失败。 */
export const SELECT_SEP = "\u001f";

/** 按原版 ModelSelect 的规则生成选项：分组标题是服务商名（内置叫「内置模型」），
 *  内置项用共享预设名且不加尾注，自定义项把模型 id 放尾注。 */
export function selectRowsOf(groups: any[], includeClear: boolean): SelectOption[] {
  const rows: SelectOption[] = [];
  if (includeClear) rows.push({ value: "", label: "跟随默认" });
  for (const group of groups ?? []) {
    const id = String(group?.id ?? "");
    if (id === "") continue;
    const builtin = id === "agnes";
    const heading = builtin ? "内置模型" : String(group?.name ?? id);
    for (const m of Array.isArray(group?.models) ? group.models : []) {
      const mid = String(m?.model ?? m?.id ?? "");
      if (mid === "") continue;
      rows.push({
        value: `${id}${SELECT_SEP}${mid}`,
        label: builtin ? presetLabelOf({ provider: id, model: mid }) : String(m?.name ?? mid),
        group: heading,
        ...(builtin ? {} : { note: mid }),
      });
    }
  }
  return rows;
}

/** 当前选中项不在目录里时的兜底行，沿用同一套分组、命名与尾注规则。 */
export function fallbackRowOf(provider: string, model: string, providerName?: string): SelectOption {
  const builtin = provider === "agnes";
  return {
    value: `${provider}${SELECT_SEP}${model}`,
    label: builtin ? presetLabelOf({ provider, model }) : model,
    group: builtin ? "内置模型" : String(providerName ?? provider),
    ...(builtin ? {} : { note: model }),
  };
}

/** 解析下拉值；空串表示「跟随默认」，分隔符缺失或服务商为空时返回 null。 */
export function parseSelectValue(value: string | null): { provider: string; model: string } | null {
  if (value === null || value === "") return null;
  const at = value.indexOf(SELECT_SEP);
  if (at <= 0 || at === value.length - 1) return null;
  return { provider: value.slice(0, at), model: value.slice(at + 1) };
}
