/**
 * 调查板共享的纯常量与纯函数。
 *
 * 调查板的各页都要把实体的 kind、字段名、提案操作、来源与状态翻成中文，也要把一个变更
 * 拼成一行描述、把时间戳拼成可读时间。这些都不依赖任何组件原语，也不碰 store，放在一处，
 * 各页从同一个地方取文案，避免同一措辞在两个页面写出两个版本。
 */
import { KIND_FIELDS, REFERENCE_FIELDS, REFERENCE_LIST_FIELDS } from "../../../domain/schema.js";

/** 五种实体卡的中文名，与新建弹窗的「类型」下拉同一套措辞。 */
export const KIND_LABELS: Record<string, string> = {
  character: "角色",
  place: "地点",
  faction: "组织",
  item: "物品",
  event: "事件",
};

/** 字段名的中文标签，与原版 labels.js 的 FIELD_LABEL_KEYS 一一对应。 */
export const FIELD_LABELS: Record<string, string> = {
  role: "身份",
  gender: "性别",
  age: "年龄",
  nationality: "国籍",
  appearance: "外貌",
  personality: "性格",
  motivation: "动机",
  arc: "成长线",
  location: "位置",
  atmosphere: "氛围",
  controlledBy: "控制者",
  purpose: "宗旨",
  base: "驻地",
  leader: "首领",
  members: "成员",
  origin: "来源",
  holder: "持有者",
  significance: "意义",
  when: "时间",
  where: "地点",
  participants: "参与者",
  consequence: "后果",
};

/** 提案操作的中文名，与原版 locale.js 的 mosaic.op.* 同一套措辞。 */
export const OP_LABELS: Record<string, string> = {
  "entity.upsert": "新增或更新",
  "edge.upsert": "新增或更新关系",
  "belief.add": "补充人物认知",
  "status.add": "新增状态",
  "status.remove": "移除状态",
  "edge.retire": "隐去关系",
};

/** 提案来源的中文名。 */
export const SOURCE_LABELS: Record<string, string> = {
  check: "来自检查本章",
  relate: "来自梳理",
  chat: "来自对话",
};

/** 提案状态的中文名。 */
export const STATUS_LABELS: Record<string, string> = {
  pending: "待处理",
  accepted: "已接受",
  rejected: "已拒绝",
};

/** 需要多行输入的长字段：外观、性格等属于正文长度的描述。 */
export const LONG_FIELDS = new Set([
  "appearance",
  "personality",
  "motivation",
  "arc",
  "atmosphere",
  "purpose",
  "significance",
  "consequence",
]);

/** 某 kind 在 schema 中声明的字段，按 schema 顺序。 */
export function kindFieldsOf(kind: string): string[] {
  return (KIND_FIELDS as Record<string, string[]>)[kind] ?? [];
}

/** 字段名的中文标签；未知字段原样返回，保证新增字段不会静默消失。 */
export function fieldLabelOf(key: string): string {
  return FIELD_LABELS[key] ?? String(key ?? "");
}

/** 判断字段是否存引用（单个 id 或 id 数组），引用字段在详情页只读。 */
export function isReferenceFieldOf(field: string): boolean {
  return REFERENCE_FIELDS.includes(field) || REFERENCE_LIST_FIELDS.includes(field);
}

/**
 * 字段值的展示文本。
 *
 * 引用字段存的是 id，引用列表存的是 id 数组，都通过 entities 解析成名字；解不出来的 id
 * 原样显示而不是消失，这样坏引用在页面上是可见的一行，而不是看不见的空洞。
 */
export function fieldValueText(entity: any, field: string, entities: any[]): string {
  if (REFERENCE_FIELDS.includes(field)) {
    const id = String(entity?.[field] ?? "").trim();
    return id === "" ? "" : (idOfName(entities, id) ?? id);
  }
  if (REFERENCE_LIST_FIELDS.includes(field)) {
    const ids = Array.isArray(entity?.[field]) ? entity[field] : [];
    return ids.map((id) => idOfName(entities, String(id)) ?? String(id ?? "")).filter((name) => name !== "").join("、");
  }
  return String(entity?.[field] ?? "");
}

const idOfName = (entities: any[], id: string): string | undefined =>
  (Array.isArray(entities) ? entities : []).find((row) => row?.id === id)?.name;

/** kind 的中文名。 */
export function kindLabelOf(kind: string): string {
  return KIND_LABELS[kind] ?? String(kind ?? "");
}

/** 实体 id 的中文名：找不到时返回「未命名」，与原版 mosaic.untitled 一致。 */
export function nameOfEntity(entities: any[], id: string): string {
  return (Array.isArray(entities) ? entities : []).find((row: any) => row?.id === id)?.name ?? "未命名";
}

/** 一条变更的中文描述，用于提案页详情与关系网审查卡。格式与原版 labels.js 的 describeChange 一致。 */
export function describeChangeLine(change: any, entities: any[], edges: any[]): string {
  const op = String(change?.op ?? "");
  const nameOf = (id: string) => nameOfEntity(entities, String(id ?? ""));
  const edgeNameOf = (id: string) => {
    const edge = (Array.isArray(edges) ? edges : []).find((row) => row?.id === id);
    if (edge === undefined) return nameOf(id);
    return `${nameOf(String(edge.from ?? ""))} —${String(edge?.truth?.kind ?? "")}→ ${nameOf(String(edge.to ?? ""))}`;
  };
  const resolve = (id: string) => nameOf(id);
  const name = change?.name ?? resolve(String(change?.from ?? change?.entityId ?? ""));
  const kind = change?.kind || change?.truth?.kind || "";
  if (op === "entity.upsert") {
    const what = change?.kind === "character" ? (change?.role ?? "") : (change?.summary ?? "");
    return `${name} → ${what}`;
  }
  if (op === "edge.upsert") {
    return `${resolve(String(change?.from ?? "")) || "?"} —${kind}→ ${resolve(String(change?.to ?? "")) || "?"}`;
  }
  if (op === "edge.retire") {
    return `${edgeNameOf(String(change?.edgeId ?? "")) || change?.reason || "?"} 退役`;
  }
  if (op === "status.add") return `${name} +${change?.label ?? ""}`;
  if (op === "status.remove") return `${name} -${change?.label ?? ""}`;
  if (op === "belief.add") return `${resolve(String(change?.holderId ?? ""))} 认为 ${change?.kind ?? ""}`;
  return op === "" ? "？" : op;
}

/** 时间戳的本地化字符串；非正数时间戳返回空串。 */
export function timeOf(at: any): string {
  return Number.isFinite(at) && Number(at) > 0 ? new Date(Number(at)).toLocaleString() : "";
}

/** 时间戳的时钟形式（时:分:秒），用于「存快照」标签等需要短格式的场景。 */
export function clockTime(at: any): string {
  if (!Number.isFinite(at) || Number(at) <= 0) return "";
  return new Date(Number(at)).toLocaleTimeString();
}
