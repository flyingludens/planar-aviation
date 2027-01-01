/**
 * 底部状态栏与模型浮卡（对应原版 src/client/panel/status.js 与 status.css.js）。
 * 状态栏高 30 贴底；中间信息行（章名 第 i/n 节 · N 字 · 保存时间 · 模型）整体居中，模型按钮在信息行末尾。
 * 模型浮卡锚在模型槽正上方（bottom: 26）并相对模型槽水平居中，无外置全屏背板，不会挡住顶栏按钮。
 */
import type { JSX } from "nsh";
import { Text, View, cleanup, effect, signal } from "nsh";
import { Popover } from "nsh/base";
import { ActionButton } from "./ui-buttons";
import { closeModelCard, modelCardOpen, toggleModelCard } from "../store/ui";
import { saveError } from "../store/save";
import { book, workspaceNode, workspaceCharCount, savedAt } from "../store/book";
import { roleModels } from "../store/ai";
import { ROLE_LABELS, clockTimeSeconds, modelButtonText, statusModelRows } from "./editor-constants";
import { treeStructureKey } from "../../domain/tree.js";
import {
  BG_PAGE,
  BORDER_EDGE,
  ERROR,
  FILL_ACTIVE,
  FILL_HOVER,
  FILL_SELECTED,
  FONT_SM,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  LH_SM,
  RADIUS_MD,
  RADIUS_XS,
  SHADOW_STATUS_POP,
  STATUS_BAR_H,
  STATUS_BAR_PAD_X,
  STATUS_FLASH_BG,
  STATUS_FLASH_MS,
  STATUS_KEY_MR,
  STATUS_MODEL_MARGIN_X,
  STATUS_MODEL_PAD_X,
  STATUS_NAME_MR,
  STATUS_NAME_MAX_W,
  STATUS_POP_GAP,
  STATUS_POP_MAX_W,
  STATUS_POP_MIN_W,
  STATUS_POP_PAD,
  STATUS_POP_ROW_GAP,
  STATUS_RUN_GAP,
  STATUS_SEP_OPACITY,
  SURFACE_HIGH,
} from "./ui-tokens";

export function StatusBarPane(): JSX.Element {
  const chapter = (): any | undefined => workspaceNode();

  const saveFlash = signal(false);
  let prevSavedAt: number | null = null;
  effect(() => {
    const at = savedAt();
    if (at === 0) return;
    const prev = prevSavedAt;
    prevSavedAt = at;
    if (prev === at) return;
    saveFlash.set(true);
    const timer = setTimeout(() => saveFlash.set(false), STATUS_FLASH_MS);
    cleanup(() => clearTimeout(timer));
  });

  let positionMemoKey = "";
  let positionMemo = "";
  const positionCode = (): string => {
    const target = String(chapter()?.id ?? "");
    const currentBook = book();
    const nodes: any[] = Array.isArray(currentBook?.nodes) ? (currentBook!.nodes as any[]) : [];
    // 章节位置只随树结构变化，正文输入不改变它；结构签名相同时直接复用上次结果。
    const key = target + "\u0000" + treeStructureKey(nodes);
    if (key === positionMemoKey) return positionMemo;
    const walk = (list: any[], trail: number[]): number[] | null => {
      for (let i = 0; i < list.length; i += 1) {
        const node = list[i];
        if (node === null || typeof node !== "object") continue;
        const next = [...trail, i + 1];
        if (target !== "" && String(node.id ?? "") === target) return next;
        const children: any[] = Array.isArray(node.children) ? node.children : [];
        if (children.length > 0) {
          const hit = walk(children, next);
          if (hit !== null) return hit;
        }
      }
      return null;
    };
    positionMemoKey = key;
    positionMemo = (walk(nodes, []) ?? [1]).join(".");
    return positionMemo;
  };

  const saveStatusText = (): string => {
    if (saveError() !== "") return "没能保存";
    const at = savedAt();
    if (at > 0) return `上次保存 ${clockTimeSeconds(at)}`;
    return "尚未保存";
  };



  const applyModelCardOpen = (next: boolean): void => {
    if (modelCardOpen() === next) return;
    if (next) toggleModelCard();
    else closeModelCard();
  };

  // 浮卡内容交给 Popover 挂在根覆盖层渲染：不再塞进只有 30px 高的状态栏容器里，避免原生视图裁切导致点了看不见。
  const modelPopupContent = (): JSX.Element => (
    <View
      testID="statusModelCard"
      role="dialog"
      accessibilityLabel="各角色模型"
      style={{ width: "100%", flexDirection: "column", gap: STATUS_POP_GAP }}
    >
      {statusModelRows(roleModels()).length === 0
        ? (
            <View testID="statusModelEmpty">
              <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>跟随会话</Text>
            </View>
          )
        : (
            <Each of={statusModelRows(roleModels())} key={(row: any) => String(row.role)}>
              {(row: any) => (
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: STATUS_POP_ROW_GAP, minWidth: 0 }}>
                  <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY, flexShrink: 0 }}>{ROLE_LABELS[row().role] ?? row().role}</Text>
                  <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY, minWidth: 0, flexShrink: 1 }}>{row().label}</Text>
                </View>
              )}
            </Each>
          )}
    </View>
  );

  const modelTrigger = (
    <ActionButton
      testID="statusModelButton"
      variant="text"
      height={20}
      minWidth={0}
      paddingHorizontal={6}
      borderRadius={RADIUS_XS}
      accessibilityLabel={modelCardOpen() ? "关闭模型详情" : "模型"}
      style={modelCardOpen() ? { backgroundColor: FILL_ACTIVE } : undefined}
    >
      <View style={{ flexDirection: "row", alignItems: "center", minWidth: 0 }}>
        <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY, marginRight: STATUS_KEY_MR, flexShrink: 0 }}>模型</Text>
        <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY, minWidth: 0, flexShrink: 1, numberOfLines: 1 }}>{modelButtonText(roleModels())}</Text>
      </View>
    </ActionButton>
  );

  const modelButton = (): JSX.Element => (
    <View style={{ flexDirection: "row", alignItems: "center", minWidth: 0, flexShrink: 0 }}>
      <Popover
        open={modelCardOpen()}
        onOpenChange={(e: { open: boolean }) => applyModelCardOpen(e.open)}
        placement="top"
        align="center"
        offset={6}
        closeOnEscape
        closeOnPressOutside={true}
        onCancel={() => applyModelCardOpen(false)}
        trigger={modelTrigger}
        popupStyle={{
          minWidth: STATUS_POP_MIN_W,
          maxWidth: STATUS_POP_MAX_W,
          padding: STATUS_POP_PAD,
          borderRadius: RADIUS_MD,
          backgroundColor: SURFACE_HIGH,
          borderWidth: 0.5,
          borderColor: BORDER_EDGE,
          boxShadow: SHADOW_STATUS_POP,
          flexDirection: "column",
        }}
      >
        {modelPopupContent()}
      </Popover>
    </View>
  );

  return (
    <View
      testID="statusBar"
      style={{
        position: "relative",
        height: STATUS_BAR_H,
        width: "100%",
        flexShrink: 0,
        paddingHorizontal: STATUS_BAR_PAD_X,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: BG_PAGE,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: STATUS_RUN_GAP, minWidth: 0 }}>
        <If
          when={chapter() === undefined}
          else={
            <View style={{ flexDirection: "row", alignItems: "center", minWidth: 0 }}>
              <Text testID="statusBookName" style={{ numberOfLines: 1, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_SECONDARY, marginRight: STATUS_NAME_MR, maxWidth: STATUS_NAME_MAX_W, flexShrink: 1 }}>
                {book()?.title || ""}
              </Text>
              <Text testID="statusNodePath" style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, flexShrink: 0 }}>
                {positionCode()}
              </Text>
            </View>
          }
        >
          <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>未选择章节</Text>
        </If>
        <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, opacity: STATUS_SEP_OPACITY, flexShrink: 0 }}>·</Text>
        <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, flexShrink: 0 }}>{`${workspaceCharCount()} 字`}</Text>
        <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, opacity: STATUS_SEP_OPACITY, flexShrink: 0 }}>·</Text>
        <View testID="statusSavedAt" style={{ borderRadius: RADIUS_XS, backgroundColor: saveFlash() ? STATUS_FLASH_BG : "transparent", flexShrink: 0 }}>
          <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>
            {saveStatusText()}
          </Text>
        </View>
        <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, opacity: STATUS_SEP_OPACITY, flexShrink: 0 }}>·</Text>
        {modelButton()}
      </View>
    </View>
  );
}
