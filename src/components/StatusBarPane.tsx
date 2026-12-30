/**
 * 底部状态栏与模型浮卡（对应原版 src/client/panel/status.js 与 status.css.js）。
 * 状态栏高 30 贴底；中间信息行（章名 第 i/n 节 · N 字 · 保存时间 · 模型）整体居中，模型按钮在信息行末尾。
 * 模型浮卡锚在模型槽正上方（bottom: 26）并相对模型槽水平居中，无外置全屏背板，不会挡住顶栏按钮。
 */
import type { JSX } from "nsh";
import { Text, View, cleanup, effect, signal } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import {
  book,
  workspaceNode, workspaceCharCount,
  modelCardOpen,
  roleModels,
  saveError,
  savedAt,
  toggleModelCard,
} from "../store";
import { ROLE_LABELS, clockTime, modelButtonText, statusModelRows } from "./editor-constants";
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
  STATUS_POP_BOTTOM,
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
  const popWidth = signal(STATUS_POP_MIN_W);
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

  const positionCode = (): string => {
    const target = String(chapter()?.id ?? "");
    const nodes: any[] = Array.isArray(book()?.nodes) ? (book()!.nodes as any[]) : [];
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
    return (walk(nodes, []) ?? [1]).join(".");
  };

  const saveStatusText = (): string => {
    if (saveError() !== "") return "没能保存";
    const at = savedAt();
    if (at > 0) return `${clockTime(at)} 保存`;
    return "未保存";
  };

  const sep = (): JSX.Element => (
    <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, opacity: STATUS_SEP_OPACITY, flexShrink: 0 }}>·</Text>
  );

  const centerContent = (): JSX.Element => {
    const current = chapter();
    const chars = workspaceCharCount();
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: STATUS_RUN_GAP, minWidth: 0 }}>
        {current === undefined
          ? <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY }}>未选择章节</Text>
          : (
              <View style={{ flexDirection: "row", alignItems: "center", minWidth: 0 }}>
                <Text testID="statusBookName" style={{ numberOfLines: 1, fontSize: FONT_SM, lineHeight: LH_SM, color: INK_SECONDARY, marginRight: STATUS_NAME_MR, maxWidth: STATUS_NAME_MAX_W, flexShrink: 1 }}>
                  {book()?.title || ""}
                </Text>
                <Text testID="statusNodePath" style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, flexShrink: 0 }}>
                  {positionCode()}
                </Text>
              </View>
            )}
        {sep()}
        <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, flexShrink: 0 }}>{`${chars} 字`}</Text>
        {sep()}
        <View testID="statusSavedAt" style={{ borderRadius: RADIUS_XS, backgroundColor: saveFlash() ? STATUS_FLASH_BG : "transparent", flexShrink: 0 }}>
          <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>
            {saveStatusText()}
          </Text>
        </View>
        {sep()}
      </View>
    );
  };

  const modelPopup = (): JSX.Element => (
    <View
      testID="statusModelCard"
      role="dialog"
      accessibilityLabel="各角色模型"
      onLayout={(e) => {
        const w = e.bounds.size.width;
        if (w > 0 && Math.abs(w - popWidth()) > 0.5) popWidth.set(w);
      }}
      style={{
        position: "absolute",
        left: "50%",
        bottom: STATUS_POP_BOTTOM,
        transform: [{ translateX: -popWidth() / 2 }],
        minWidth: STATUS_POP_MIN_W,
        maxWidth: STATUS_POP_MAX_W,
        padding: STATUS_POP_PAD,
        borderRadius: RADIUS_MD,
        backgroundColor: SURFACE_HIGH,
        borderWidth: 0.5,
        borderColor: BORDER_EDGE,
        flexDirection: "column",
        gap: STATUS_POP_GAP,
        zIndex: 80,
        boxShadow: SHADOW_STATUS_POP,
      }}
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

  const modelButton = (): JSX.Element => (
    // 原版 .st-status-model-slot：槽宽等于按钮布局宽（按钮自身 margin 0 -4px 外扩），浮卡 left:50% 锚在槽正中。
    <View style={{ position: "relative", flexDirection: "row", alignItems: "center", height: LH_SM, minWidth: 0, flexShrink: 0 }}>
        <FdButton
          testID="statusModelButton"
          variant="text"
          compact
          accessibilityLabel={modelCardOpen() ? "关闭模型详情" : "模型"}
          onPress={() => toggleModelCard()}
          class={modelCardOpen() ? "bg-fd-state-pressed" : ""}
        >
          <View style={{ flexDirection: "row", alignItems: "center", minWidth: 0 }}>
            <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY, marginRight: STATUS_KEY_MR, flexShrink: 0 }}>模型</Text>
            <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY, minWidth: 0, flexShrink: 1, numberOfLines: 1 }}>{modelButtonText(roleModels())}</Text>
          </View>
        </FdButton>
        <If when={modelCardOpen()}>
          {modelPopup()}
        </If>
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
        {centerContent()}
        {modelButton()}
      </View>
    </View>
  );
}
