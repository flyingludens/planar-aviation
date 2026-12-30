/**
 * 底部问答框模型胶囊 ComposerModelSeat（原版 src/client/panel/composer.js:35-177 + composer.css.js:211-267）：
 * - 触发器：高 28、padding 0 4 0 8、圆角 8、透明底，悬停 FILL_HOVER；
 *   顺序为模型图标(18) → 模型名（13/20 字重 400 #b8b8bd，省略）→ 强度名（#8e8e93，可空）→ 下拉箭头（展开旋转 180°）。
 * - 点击向上弹出菜单（placement="top", align="end", offset=6）：
 *   根层两行「模型」与「强度」（仅当当前模型有强度档位时出现）；
 *   二级层顶部「‹ 返回」行，下方按服务商分组列出可选模型，选中项右侧打勾（✓），不填整行底色；
 *   点击外部关闭整个菜单，Escape 在二级先退回根层再关闭。
 */
import type { JSX } from "nsh";
import { Image, Text, View, signal } from "nsh";
import { Popover } from "nsh/base";
import {
  catalog as catalogSignalFn,
  chat,
  chatEfforts,
  modelOverrides,
  providers as providersSignalFn,
  roleModels,
  setModel,
} from "../store";
import {
  GLYPH_CHEVRON_DOWN,
  GLYPH_CHEVRON_RIGHT,
  GLYPH_MODEL,
  glyphUri,
  GLYPH_CHECK,
} from "./chrome-glyphs";
import {
  DURATION_FAST,
  EASE_STANDARD,
  FILL_HOVER,
  FONT_MD,
  FONT_SM,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  LH_MD,
  LH_SM,
  RADIUS_MD,
  RADIUS_SM,
  SEAT_MENU_BG,
  SEAT_MENU_PAD,
  SEAT_MENU_RADIUS,
  SEAT_TRIGGER_H,
  SEAT_TRIGGER_LH,
  SHADOW_SEAT_MENU,
  SPACE_3,
  STATE_TRANSITION,
} from "./ui-tokens";


export function currentChatSelection(): { provider: string; model: string; reasoningEffort?: string } | null {
  const over = modelOverrides()?.chat;
  const base = over ?? roleModels()?.chat;
  if (base === null || base === undefined || typeof base.model !== "string") return null;
  return base;
}

export function seatModelLabel(): string {
  const c = chat() as unknown as { model?: unknown } | null;
  if (c !== null && c !== undefined && typeof c.model === "string" && c.model !== "") return c.model;
  const sel = currentChatSelection();
  return sel === null || sel.model === "" ? "跟随会话" : sel.model;
}

export function currentEffortName(): string {
  const sel = currentChatSelection();
  const effortId = sel?.reasoningEffort ?? "";
  if (effortId === "") return "默认";
  const found = chatEfforts().find((e) => String(e?.id ?? "") === effortId);
  return found ? String(found.name ?? found.id) : effortId;
}

interface ModelGroup {
  id: string;
  name: string;
  models: Array<{ provider: string; model: string }>;
}

function collectGroups(): ModelGroup[] {
  const rawGroups: Array<{ id: string; name: string; models: Array<{ provider: string; model: string }> }> = [];
  const byPid = new Map<string, { id: string; name: string; models: Array<{ provider: string; model: string }> }>();
  const ensure = (pid: string, name: string) => {
    let g = byPid.get(pid);
    if (g === undefined) {
      g = { id: pid, name, models: [] };
      byPid.set(pid, g);
      rawGroups.push(g);
    }
    return g;
  };

  const provs = providersSignalFn();
  if (Array.isArray(provs) && provs.length > 0) {
    for (const row of provs) {
      const pid = String(row?.id ?? "");
      if (pid === "") continue;
      const g = ensure(pid, String(row?.name ?? pid));
      for (const m of Array.isArray(row?.models) ? row.models : []) {
        const id = String(m?.id ?? m?.model ?? "");
        if (id !== "") g.models.push({ provider: pid, model: id });
      }
    }
  }

  const cats = catalogSignalFn();
  if (rawGroups.length === 0 && Array.isArray(cats) && cats.length > 0) {
    for (const grp of cats) {
      const pid = String(grp?.id ?? grp?.provider ?? "");
      const name = String(grp?.name ?? pid);
      const g = ensure(pid, name);
      for (const m of Array.isArray(grp?.models) ? grp.models : []) {
        const id = String(m?.model ?? m?.id ?? "");
        if (id !== "") g.models.push({ provider: pid, model: id });
      }
    }
  }

  const sel = currentChatSelection();
  if (rawGroups.length === 0 && sel !== null) {
    const g = ensure(sel.provider, sel.provider);
    g.models.push({ provider: sel.provider, model: sel.model });
  }

  const seen = new Set<string>();
  const result: ModelGroup[] = [];
  for (const g of rawGroups) {
    const models: Array<{ provider: string; model: string }> = [];
    for (const m of g.models) {
      const key = `${m.provider}/${m.model}`;
      if (m.model === "" || seen.has(key)) continue;
      seen.add(key);
      models.push(m);
    }
    if (models.length > 0) result.push({ id: g.id, name: g.name, models });
  }
  return result;
}

export function ComposerModelSeat(): JSX.Element {
  const open = signal(false);
  const pane = signal<"root" | "model" | "effort">("root");

  const closeMenu = (): void => {
    open.set(false);
    pane.set("root");
  };

  const pickModel = (provider: string, model: string): void => {
    const cur = currentChatSelection();
    void setModel("chat", {
      provider,
      model,
      ...(cur?.reasoningEffort ? { reasoningEffort: cur.reasoningEffort } : {}),
    }).catch(() => {});
    closeMenu();
  };

  const pickEffort = (effortId: string): void => {
    const cur = currentChatSelection();
    if (cur !== null) {
      const next: Record<string, string> = { provider: cur.provider, model: cur.model };
      if (effortId !== "") next.reasoningEffort = effortId;
      void setModel("chat", next).catch(() => {});
    }
    closeMenu();
  };

  const trigger = (
    <View
      testID="chatModelSelect"
      role="button"
      accessibilityLabel={seatModelLabel()}
      accessibilityState={{ expanded: open(), hasPopup: true }}
      onPress={() => {
        if (open()) closeMenu();
        else {
          pane.set("root");
          open.set(true);
        }
      }}
      style={{
        height: SEAT_TRIGGER_H,
        paddingLeft: 8,
        paddingRight: 4,
        borderRadius: RADIUS_SM,
        backgroundColor: open() ? FILL_HOVER : "transparent",
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        maxWidth: 300,
        flexShrink: 0,
        cursor: "pointer",
        ...STATE_TRANSITION,
      }}
      hoverStyle={{ backgroundColor: FILL_HOVER }}
    >
      <Image accessibilityElementsHidden src={glyphUri(GLYPH_MODEL, INK_SECONDARY, 1.6)} style={{ width: 18, height: 18, flexShrink: 0 }} />
      <Text
        style={{
          fontSize: FONT_MD,
          lineHeight: SEAT_TRIGGER_LH,
          fontWeight: 400,
          color: INK_SECONDARY,
          numberOfLines: 1,
          flexShrink: 1,
          minWidth: 0,
        }}
      >
        {seatModelLabel()}
      </Text>
      {chatEfforts().length > 0 && currentChatSelection()?.reasoningEffort
        ? (
            <Text style={{ fontSize: FONT_MD, lineHeight: SEAT_TRIGGER_LH, fontWeight: 400, color: INK_PRIMARY, numberOfLines: 1, flexShrink: 0 }}>
              {currentEffortName()}
            </Text>
          )
        : null}
      <View
        style={{
          width: 12,
          height: 12,
          transform: [{ rotate: open() ? "180deg" : "0deg" }],
          transitionProperty: "transform",
          transitionDuration: DURATION_FAST,
          transitionTimingFunction: EASE_STANDARD,
          flexShrink: 0,
        }}
      >
        <Image accessibilityElementsHidden src={glyphUri(GLYPH_CHEVRON_DOWN, INK_SECONDARY, 1.6)} style={{ width: 12, height: 12 }} />
      </View>
    </View>
  );

  return (
    <Popover
      open={open()}
      onOpenChange={(e: { open: boolean }) => {
        if (e.open) open.set(true);
        else closeMenu();
      }}
      placement="top"
      align="end"
      offset={6}
      closeOnEscape={false}
      closeOnPressOutside={true}
      onCancel={() => {
        if (pane() !== "root") pane.set("root");
        else closeMenu();
      }}
      trigger={trigger}
      popupStyle={{
        minWidth: 240,
        maxWidth: 360,
        backgroundColor: SEAT_MENU_BG,
        borderRadius: SEAT_MENU_RADIUS,
        padding: SEAT_MENU_PAD,
        boxShadow: SHADOW_SEAT_MENU,
        flexDirection: "column",
      }}
    >
      <If when={pane() === "root"}>
        <View style={{ flexDirection: "column", gap: 2, padding: 2 }}>
          <SeatRow testID="chatSeatRowModel" label="模型" value={seatModelLabel()} onPress={() => pane.set("model")} />
          <If when={chatEfforts().length > 0}>
            <SeatRow testID="chatSeatRowEffort" label="强度" value={currentEffortName()} onPress={() => pane.set("effort")} />
          </If>
        </View>
      </If>
      <If when={pane() === "model"}>
        <View style={{ flexDirection: "column", padding: 2, maxHeight: 360 }}>
          <View
            testID="chatSeatBack"
            role="button"
            accessibilityLabel="返回"
            onPress={() => pane.set("root")}
            style={{ height: 26, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: RADIUS_SM, cursor: "pointer" }}
            hoverStyle={{ backgroundColor: FILL_HOVER }}
          >
            <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>‹ 返回</Text>
          </View>
          <If when={collectGroups().length === 0}>
            <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_TERTIARY, padding: 8 }}>没有可用的模型</Text>
          </If>
          <Each of={collectGroups()} key="index">
            {(group) => (
              <View style={{ flexDirection: "column" }}>
                <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY, paddingTop: 8, paddingBottom: 2, paddingHorizontal: 8 }}>
                  {group().name}
                </Text>
                <Each of={group().models} key="index">
                  {(m) => (
                    <SeatOption
                      testID={`chatSeatOpt-${m().provider}-${m().model}`}
                      label={m().model}
                      checked={currentChatSelection()?.provider === m().provider && currentChatSelection()?.model === m().model}
                      onPress={() => pickModel(m().provider, m().model)}
                    />
                  )}
                </Each>
              </View>
            )}
          </Each>
        </View>
      </If>
      <If when={pane() === "effort"}>
        <View style={{ flexDirection: "column", padding: 2, maxHeight: 360 }}>
          <View
            testID="chatSeatEffortBack"
            role="button"
            accessibilityLabel="返回"
            onPress={() => pane.set("root")}
            style={{ height: 26, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: RADIUS_SM, cursor: "pointer" }}
            hoverStyle={{ backgroundColor: FILL_HOVER }}
          >
            <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY }}>‹ 返回</Text>
          </View>
          <SeatOption
            testID="chatSeatEffort-default"
            label="默认"
            checked={(currentChatSelection()?.reasoningEffort ?? "") === ""}
            onPress={() => pickEffort("")}
          />
          <Each of={chatEfforts()} key="index">
            {(item) => (
              <SeatOption
                testID={`chatSeatEffort-${String(item().id)}`}
                label={String(item().name ?? item().id)}
                checked={(currentChatSelection()?.reasoningEffort ?? "") === String(item().id)}
                onPress={() => pickEffort(String(item().id))}
              />
            )}
          </Each>
        </View>
      </If>
    </Popover>
  );
}

function SeatRow(props: { label: string; value: string; onPress: () => void; testID?: string }): JSX.Element {
  return (
    <View
      testID={props.testID}
      role="button"
      accessibilityLabel={`${props.label} ${props.value}`}
      onPress={props.onPress}
      style={{
        height: 32,
        paddingHorizontal: 8,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE_3,
        borderRadius: RADIUS_MD,
        cursor: "pointer",
        ...STATE_TRANSITION,
      }}
      hoverStyle={{ backgroundColor: FILL_HOVER }}
    >
      <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY, flexShrink: 0 }}>{props.label}</Text>
      <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY, flex: 1, minWidth: 0, textAlign: "right", numberOfLines: 1 }}>
        {props.value}
      </Text>
      <Image accessibilityElementsHidden src={glyphUri(GLYPH_CHEVRON_RIGHT, INK_TERTIARY, 1.6)} style={{ width: 12, height: 12, flexShrink: 0 }} />
    </View>
  );
}

function SeatOption(props: { label: string; checked: boolean; onPress: () => void; testID?: string }): JSX.Element {
  return (
    <View
      testID={props.testID}
      onPress={props.onPress}
      role="menuitemradio"
      accessibilityState={{ checked: props.checked }}
      style={{
        minHeight: 32,
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: RADIUS_MD,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE_3,
        cursor: "pointer",
        ...STATE_TRANSITION,
      }}
      hoverStyle={{ backgroundColor: FILL_HOVER }}
    >
      <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY, flex: 1, minWidth: 0, numberOfLines: 1 }}>
        {props.label}
      </Text>
      {props.checked
        ? <Image accessibilityElementsHidden src={glyphUri(GLYPH_CHECK, INK_PRIMARY, 1.6)} style={{ width: 14, height: 14, flexShrink: 0 }} />
        : <View style={{ width: 14, height: 14, flexShrink: 0 }} />}
    </View>
  );
}
