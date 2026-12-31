/**
 * 卡片画廊：世界观（非角色非物品）、角色、物品三个页共用的卡片网格。
 *
 * 拍立得外观按 804 实测 .st-mosaic-page-card：宽 184、高 223.735、圆角 3、纸底 #f4f1ea、
 * 内留白 9.41、正方形取景窗 #ded8ca、下巴 49.14 写名字 13/20 fw600，网格间距 12，首卡 (32.5, 130.5)。
 * 右上角三点菜单由 ActionMenu 自身承载透明度（常态 effectiveOpacity=0，悬停卡片或菜单打开为 1），
 * 不再额外套一层带 opacity 的容器，避免多层透明度相乘。
 */
import type { JSX } from "nsh";
import { GRAY_2 } from "../ui-tokens";
import { isLightPalette } from "../ui-tokens";
import { View, Image, Text, Scroll, signal } from "nsh";
import { Button } from "nsh/base";
import { ActionMenu } from "../ui-buttons";
import { CARD_TRANSITION, INK_PRIMARY, INK_SECONDARY, INK_TERTIARY, SHADOW_CARD_LIFT, SURFACE_HIGH, TAG_BG, cardHoverBorderGradient, cardHoverShadow, cardRestShadow } from "../ui-tokens";
import {
  GALLERY_CARD_W,
  GALLERY_GAP,
  PRINT_CHIN,
  PRINT_CORNER,
  PRINT_EDGE,
  PRINT_INK,
  PRINT_PAPER,
  PRINT_PAPER_EDGE,
  PRINT_SHADOW,
  PRINT_SHADOW_LIFT,
  PRINT_WELL,
  PRINT_WELL_SHADOW,
} from "./board-layout";
import { cardStyle } from "../../store/ui";
import { book } from "../../store/book";
import { readPortrait } from "../../store/ai";

const HOLD_RELATION_KIND = "持有";

const filterEntities = (mode: "world" | "cast" | "items"): ((entity: any) => boolean) => {
  if (mode === "cast") return (entity: any) => entity?.kind === "character";
  if (mode === "items") return (entity: any) => entity?.kind === "item";
  return (entity: any) => entity?.kind !== "character" && entity?.kind !== "item";
};

export function CardGallery(props: {
  mode: "world" | "cast" | "items";
  onInspect: (entity: any) => void;
  onDelete: (entity: any) => void;
}): JSX.Element {
  const portraitUris = signal<Record<string, string>>({});

  const loadPortrait = (id: string, path: string) => {
    if (path === "") return;
    if (portraitUris()[id] !== undefined && portraitUris()[id] !== "") return;
    void readPortrait(path).then((uri: string) => {
      portraitUris.update((prev) => ({ ...prev, [id]: uri }));
    }).catch(() => {});
  };

  const entities = () => book()?.mosaic?.entities ?? [];
  const visible = () => entities().filter(filterEntities(props.mode));

  visible().forEach((card: any) => loadPortrait(String(card?.id), String(card?.portrait ?? "")));

  const holdersOf = (cardId: string): string[] => {
    const nameById = new Map<string, string>(
      entities().map((row: any) => [String(row?.id), String(row?.name ?? "")]),
    );
    const holders: string[] = [];
    for (const edge of book()?.mosaic?.edges ?? []) {
      if (edge?.retired === true || edge?.truth?.kind !== HOLD_RELATION_KIND) continue;
      if (String(edge?.from) !== cardId) continue;
      const holder = nameById.get(String(edge?.to ?? ""));
      if (holder !== undefined && holder !== "" && !holders.includes(holder)) holders.push(holder);
    }
    return holders;
  };

  return (
    <Scroll style={{ flex: 1, minHeight: 0, minWidth: 0 }}>
      <If when={visible().length === 0}>
        <View style={{ paddingVertical: 16, paddingHorizontal: 0 }}>
          <Text style={{ fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>暂无内容</Text>
        </View>
      </If>
      <If when={visible().length > 0}>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: GALLERY_GAP,
            alignItems: "flex-start",
            minWidth: 0,
            paddingTop: 2,
            paddingBottom: GALLERY_GAP,
          }}
        >
          <Each of={visible()} key={(card: any) => card.id}>
            {(card: any) => (
              <GalleryCardItem
                card={card()}
                mode={props.mode}
                photoUri={portraitUris()[String(card().id)]}
                holdersText={holdersOf(String(card().id)).join("、") || "无人持有"}
                onInspect={props.onInspect}
                onDelete={props.onDelete}
              />
            )}
          </Each>
        </View>
      </If>
    </Scroll>
  );
}

function GalleryCardItem(props: {
  card: any;
  mode: "world" | "cast" | "items";
  photoUri?: string;
  holdersText: string;
  onInspect: (entity: any) => void;
  onDelete: (entity: any) => void;
}): JSX.Element {
  const hovered = signal(false);
  const menuOpen = signal(false);
  const card = (): any => props.card;
  const id = String(card().id);
  const isGame = (): boolean => cardStyle() === "game";
  const photo = (): string | undefined => props.photoUri;
  const hasPhoto = (): boolean => {
    const uri = photo();
    return uri !== undefined && uri !== "";
  };
  const roleText = (): string => String(card().role ?? "");
  const tags = (): string[] => props.mode === "cast"
    ? (Array.isArray(card().statuses) ? card().statuses : []).map((s: any) => String(s?.label ?? s ?? "")).filter((t: string) => t !== "")
    : props.mode === "items" ? [props.holdersText] : [];

  return (
    <View
      testID={`boardCard-${id}`}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      style={{
        position: "relative",
        width: GALLERY_CARD_W,
        height: isGame() ? 258 : 184 / 0.8224,
        flexShrink: 0,
        borderRadius: isGame() ? 16 : PRINT_CORNER,
        padding: 1,
        backgroundColor: hovered() && !isGame() && isLightPalette() ? "transparent" : (isGame() ? "#ffffff14" : PRINT_PAPER_EDGE),
        backgroundImage: hovered() && !isGame() && isLightPalette() ? cardHoverBorderGradient() : "none",
        boxShadow: hovered() ? cardHoverShadow() : cardRestShadow(),
        transform: hovered() ? "translateY(-2px)" : "none",
        overflow: "hidden",
        flexDirection: "column",
        cursor: "pointer",
        userSelect: "none",
        ...CARD_TRANSITION,
      }}
    >
      <View
        testID={`boardCardSurface-${id}`}
        style={{
          flex: 1, width: "100%", minHeight: 0, position: "relative",
          borderRadius: (isGame() ? 16 : PRINT_CORNER) - 1, backgroundColor: isGame() ? GRAY_2 : PRINT_PAPER,
          overflow: "hidden", flexDirection: "column",
        }}
      >
      <Button
        testID={`boardEntity-${id}`}
        accessibilityLabel={String(card().name ?? "")}
        onPress={() => props.onInspect(card())}
        onMouseEnter={() => hovered.set(true)}
        onMouseLeave={() => hovered.set(false)}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          right: 0,
          bottom: 0,
          padding: 0,
          backgroundColor: "transparent",
          zIndex: 0,
        }}
        hoverStyle={{ backgroundColor: "transparent" }}
        activeStyle={{ backgroundColor: "rgba(0,0,0,0.04)" }}
      />

      <If when={isGame()}>
        <View
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: SURFACE_HIGH,
            justifyContent: "flex-end",
          }}
        >
          <If when={hasPhoto()}>
            <Image accessibilityElementsHidden src={String(photo())} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          </If>
          <View
            style={{
              position: "relative",
              width: "100%",
              height: "58%",
              backgroundImage: "linear-gradient(180deg, rgba(11,11,12,0) 0%, rgba(11,11,12,0.82) 100%)",
              justifyContent: "flex-end",
              paddingBottom: 8,
              paddingHorizontal: 12,
              flexDirection: "column",
              gap: 4,
              zIndex: 1,
            }}
          >
            <Text style={{ numberOfLines: 1, fontSize: 16, lineHeight: 24, fontWeight: 400, color: INK_PRIMARY }}>
              {String(card().name ?? "")}
            </Text>
            <If when={props.mode !== "world"}>
              <Text style={{ numberOfLines: 1, fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>
                {props.mode === "items" ? props.holdersText : roleText()}
              </Text>
            </If>
            <If when={props.mode === "cast" && tags().length > 0}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
                <Each of={tags()} key={(tag: string) => tag}>
                  {(tag: any) => (
                    <View style={{ paddingHorizontal: 6, borderRadius: 999, backgroundColor: TAG_BG }}>
                      <Text style={{ fontSize: 11, lineHeight: 16, color: INK_PRIMARY }}>{String(tag())}</Text>
                    </View>
                  )}
                </Each>
              </View>
            </If>
          </View>
        </View>
      </If>

      <If when={!isGame()}>
        <View
          onMouseEnter={() => hovered.set(true)}
          onMouseLeave={() => hovered.set(false)}
          style={{
            flex: 1,
            minHeight: 0,
            width: "100%",
            paddingTop: PRINT_EDGE,
            paddingHorizontal: PRINT_EDGE,
            paddingBottom: 0,
            flexDirection: "column",
            pointerEvents: "none",
          }}
        >
          <View style={{ flex: 1, minHeight: 0, width: "100%", backgroundColor: PRINT_WELL, overflow: "hidden", boxShadow: PRINT_WELL_SHADOW }}>
            <If when={hasPhoto()}>
              <Image accessibilityElementsHidden src={String(photo())} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </If>
          </View>
          <View style={{ flex: "0 0 auto", height: PRINT_CHIN, paddingTop: 6, paddingHorizontal: 2, flexDirection: "column", justifyContent: "flex-start" }}>
            <Text style={{ numberOfLines: 1, fontSize: 13, lineHeight: 20, fontWeight: 400, color: PRINT_INK }}>
              {String(card().name ?? "")}
            </Text>
          </View>
        </View>
      </If>

      <ActionMenu
        open={menuOpen()}
        onOpenChange={({ open: next }: { open: boolean }) => menuOpen.set(next)}
        triggerTestID={`cardMenu-${id}`}
        triggerLabel="更多操作"
        triggerOpacity={hovered() || menuOpen() ? 1 : 0}
        style={{ position: "absolute", top: 8, right: 8, zIndex: 3 }}
        items={[
          { label: "编辑", testID: `cardEdit-${id}`, onSelect: () => props.onInspect(card()) },
          { label: "删除", testID: `cardDelete-${id}`, danger: true, onSelect: () => props.onDelete(card()) },
        ]}
      />
      </View>

    </View>
  );
}
