/**
 * 实体详情页（原版 src/client/mosaic/entity.css.js .st-mosaic-page + index.js EntityPage）。
 *
 * 作为调查板左缘浮出的 440 宽覆盖抽屉（804 实测 x=16.5, y=68.5, w=440, h=585），底层画廊不卸载。
 * 进场 st-mosaic-page-in：200ms，translateX(-440px → 0)，opacity 0.4 → 1（前 120ms 淡入完成），
 * 曲线 cubic-bezier(0.05, 0.7, 0.1, 1)；退场 st-mosaic-page-out：150ms，translateX(0 → -440px)、opacity 1 → 0，
 * 曲线 cubic-bezier(0.3, 0, 0.8, 0.15)，退场期间 pointerEvents 置 none 不挡底层点击。
 *
 * 字段排布与原版一致：头部（名称/编辑·完成/关闭），摘要带（132 宽 5:7 头像 + 右侧横排短字段，标签宽 44），
 * 下方发丝分隔正文区（简介 → 长字段 → 描述 → 状态/标签/自定义 chip 带 → 关系 → 已结束）。详情页内没有删除按钮。
 */
import type { JSX } from "nsh";
import { View, Image, Scroll, Text, effect, signal, untracked, cleanup, Animated, AnimatedValue, Easing } from "nsh";
import { Button } from "nsh/base";
import { FdButton } from "fang-material-style-nsh";
import { FILL_HOVER, FOCUS_INK } from "../ui-tokens";
import { AppInput } from "../app-input";
import { tipNode } from "../ui-buttons";
import { GLYPH_CLOSE, glyphUri } from "../chrome-glyphs";
import {
  ACCENT,
  BORDER_HAIR,
  ERROR,
  INK_HAIR,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  RADIUS_LG,
  SHADOW_PANEL_RIGHT,
  SURFACE_HIGH,
} from "../ui-tokens";
import { book, patchBoardEntity } from "../../store/book";
import { generateEntityPortrait, readPortrait } from "../../store/ai";
import { CANVAS_CARD_EDGE, DETAIL_PANEL_BG } from "./board-layout";
import {
  LONG_FIELDS,
  fieldLabelOf,
  fieldValueText,
  isReferenceFieldOf,
  kindLabelOf,
  nameOfEntity,
} from "./board-shared";

const PAGE_W = 440;
const ENTER_MS = 200;
const OPACITY_IN_MS = 120;
const EXIT_MS = 150;
const EASE_PAGE_IN = Easing.bezier(0.05, 0.7, 0.1, 1);
const EASE_PAGE_OUT = Easing.bezier(0.3, 0, 0.8, 0.15);
const PORTRAIT_W = 132;
const FACT_LABEL_W = 44;

const newChipId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** 单行事实字段：compact=true 时标签与值横排（右侧身份栏），否则标签在上值在下（正文区）。 */
function DetailFieldRow(props: {
  fieldKey: string;
  label: string;
  value: () => string;
  compact: boolean;
  multiline: boolean;
  editable: boolean;
  editing: () => boolean;
  onPatch: (fields: any) => void;
}): JSX.Element {
  const canEdit = (): boolean => props.editable && props.editing();
  const testId = `mosaic-page-${props.fieldKey}`;
  const labelNode = (
    <Text
      style={{ numberOfLines: 1,
        fontSize: 12,
        lineHeight: 18,
        fontWeight: "400",
        color: INK_PRIMARY,
        ...(props.compact ? { minWidth: FACT_LABEL_W, width: FACT_LABEL_W, flexShrink: 0 } : {}),
      }}
    >
      {props.label}
    </Text>
  );

  return (
    <View
      style={{
        flexDirection: props.compact ? "row" : "column",
        alignItems: props.compact ? "center" : "stretch",
        gap: props.compact ? 8 : 4,
        minWidth: 0,
      }}
    >
      {labelNode}
      <If when={canEdit()}>
        <View style={props.compact ? { flex: 1, minWidth: 0 } : { width: "100%", minWidth: 0 }}>
          <AppInput
            testID={testId}
            value={props.value()}
            multiline={props.multiline}
            placeholder={props.label}
            onChange={({ value: next }) => props.onPatch({ [props.fieldKey]: next })}
          />
        </View>
      </If>
      <If when={!canEdit()}>
        <View testID={testId} style={props.compact ? { flex: 1, minWidth: 0 } : { width: "100%", minWidth: 0 }}>
          <Text style={{ fontSize: 13, lineHeight: 20, fontWeight: "400", color: INK_PRIMARY }}>{props.value()}</Text>
        </View>
      </If>
    </View>
  );
}

function ChipPill(props: {
  label: string;
  chipTestId: string;
  editing: () => boolean;
  onRemove: () => void;
}): JSX.Element {
  return (
    <>
      <If when={props.editing()}>
        <View
          testID={props.chipTestId}
          role="button"
          accessibilityLabel={`移除 ${props.label}`}
          onPress={props.onRemove}
          style={{
            paddingHorizontal: 8,
            borderRadius: 999,
            backgroundColor: FILL_HOVER,
            height: 20,
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <Text style={{ fontSize: 12, lineHeight: 18, color: INK_SECONDARY }}>{props.label}</Text>
        </View>
      </If>
      <If when={!props.editing()}>
        <View
          style={{
            paddingHorizontal: 8,
            borderRadius: 999,
            backgroundColor: FILL_HOVER,
            height: 20,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontSize: 12, lineHeight: 18, color: INK_SECONDARY }}>{props.label}</Text>
        </View>
      </If>
    </>
  );
}

function ChipBandRow(props: {
  labelText: string;
  chips: () => { key: string; label: string; remove: () => void }[];
  addTestId: string;
  chipTestId: string;
  placeholder: string;
  draft: () => string;
  setDraft: (value: string) => void;
  add: () => void;
  editing: () => boolean;
}): JSX.Element {
  return (
    <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
      <Text style={{ fontSize: 12, lineHeight: 18, color: INK_PRIMARY }}>{props.labelText}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, minWidth: 0 }}>
        <Each of={props.chips()} key={(c: any) => c.key}>
          {(c: any) => (
            <ChipPill
              label={String(c().label)}
              chipTestId={props.chipTestId}
              editing={props.editing}
              onRemove={() => c().remove()}
            />
          )}
        </Each>
        <If when={props.editing()}>
          <View style={{ flex: 1, minWidth: 120 }}>
            <AppInput
              testID={props.addTestId}
              value={props.draft()}
              placeholder={props.placeholder}
              onChange={({ value: next }) => props.setDraft(next)}
              onSubmit={() => props.add()}
            />
          </View>
        </If>
      </View>
    </View>
  );
}

export function EntityDetailPage(props: { entityId: string; onClose: () => void; closing?: boolean }): JSX.Element {
  const entities = (): any[] => book()?.mosaic?.entities ?? [];
  const edges = (): any[] => book()?.mosaic?.edges ?? [];
  const entity = (): any | null => entities().find((row: any) => row?.id === props.entityId) ?? null;

  const editing = signal(false);
  const isEditing = () => editing();
  const nameDraft = signal(String(entity()?.name ?? ""));
  const statusDraft = signal("");
  const tagDraft = signal("");
  const customLabel = signal("");
  const customValue = signal("");
  const portraitUri = signal("");
  const portraitBusy = signal(false);
  const portraitError = signal("");
  const isClosing = signal(Boolean(props.closing));

  const tx = new AnimatedValue(isClosing() ? -PAGE_W : -PAGE_W);
  const op = new AnimatedValue(0.4);

  const playEnter = () => {
    void tx.stop();
    void op.stop();
    tx.set(-PAGE_W);
    op.set(0.4);
    void Animated.parallel([
      Animated.timing(tx, { toValue: 0, duration: ENTER_MS, easing: EASE_PAGE_IN }),
      Animated.timing(op, { toValue: 1, duration: OPACITY_IN_MS, easing: EASE_PAGE_IN }),
    ]).start();
  };

  const playExit = () => {
    void tx.stop();
    void op.stop();
    void Animated.parallel([
      Animated.timing(tx, { toValue: -PAGE_W, duration: EXIT_MS, easing: EASE_PAGE_OUT }),
      Animated.timing(op, { toValue: 0, duration: EXIT_MS, easing: EASE_PAGE_OUT }),
    ]).start();
  };

  untracked(() => {
    playEnter();
  });

  let prevClosing = Boolean(props.closing);
  effect(() => {
    const closingNow = Boolean(props.closing);
    untracked(() => {
      if (closingNow === prevClosing) return;
      prevClosing = closingNow;
      isClosing.set(closingNow);
      if (closingNow) playExit();
      else playEnter();
    });
  });

  cleanup(() => {
    void tx.stop();
    void op.stop();
  });

  let nameCancelled = false;

  effect(() => {
    const path = String(entity()?.portrait ?? "");
    if (path === "") {
      untracked(() => portraitUri.set(""));
      return;
    }
    untracked(() => {
      void readPortrait(path).then((uri) => {
        if (String(entity()?.portrait ?? "") === path) portraitUri.set(uri);
      }).catch(() => {});
    });
  });

  const patch = (fields: any): void => {
    patchBoardEntity(props.entityId, fields);
  };

  const commitName = (): void => {
    if (nameCancelled) {
      nameCancelled = false;
      return;
    }
    const next = nameDraft().trim();
    if (next !== "" && next !== String(entity()?.name ?? "")) {
      patch({ name: next });
    } else {
      nameDraft.set(String(entity()?.name ?? ""));
    }
  };

  const cancelName = (): void => {
    nameCancelled = true;
    nameDraft.set(String(entity()?.name ?? ""));
  };

  const toggleEditing = (): void => {
    if (!editing()) {
      nameDraft.set(String(entity()?.name ?? ""));
      nameCancelled = false;
      portraitError.set("");
      editing.set(true);
    } else {
      commitName();
      editing.set(false);
    }
  };

  const runPortrait = (): void => {
    const target = entity();
    if (target === null || portraitBusy()) return;
    portraitBusy.set(true);
    portraitError.set("");
    void (async () => {
      try {
        const result = await generateEntityPortrait(target);
        if (!result.ok) portraitError.set(result.error ?? "生成配图失败");
      } catch (failure) {
        portraitError.set(failure instanceof Error ? failure.message : String(failure ?? "生成配图失败"));
      } finally {
        portraitBusy.set(false);
      }
    })();
  };

  const addStatus = (): void => {
    const label = statusDraft().trim();
    statusDraft.set("");
    if (label === "") return;
    const list = Array.isArray(entity()?.statuses) ? entity().statuses : [];
    if (!list.some((row: any) => row?.label === label)) {
      patch({ statuses: [...list, { id: newChipId("s"), label }] });
    }
  };

  const addTag = (): void => {
    const tag = tagDraft().trim();
    tagDraft.set("");
    if (tag === "") return;
    const list = Array.isArray(entity()?.tags) ? entity().tags : [];
    if (!list.includes(tag)) patch({ tags: [...list, tag] });
  };

  const addCustom = (): void => {
    const label = customLabel().trim();
    const value = customValue().trim();
    customLabel.set("");
    customValue.set("");
    if (label === "") return;
    const list = Array.isArray(entity()?.custom) ? entity().custom : [];
    const held = list.find((row: any) => row?.label === label);
    patch({
      custom: held === undefined
        ? [...list, { id: newChipId("c"), label, value }]
        : list.map((row: any) => (row.label === label ? { ...row, value } : row)),
    });
  };

  const outgoing = (): any[] => edges().filter((edge: any) => edge?.from === props.entityId && edge?.retired !== true);
  const incoming = (): any[] => edges().filter((edge: any) => edge?.to === props.entityId && edge?.retired !== true);
  const retired = (): any[] =>
    edges().filter((edge: any) => (edge?.from === props.entityId || edge?.to === props.entityId) && edge?.retired === true);

  const renderEdgeRow = (edge: any, otherId: string, arrow: string): JSX.Element => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, minWidth: 0 }}>
      <Text style={{ fontSize: 13, lineHeight: 20, color: INK_PRIMARY }}>{nameOfEntity(entities(), otherId)}</Text>
      <Text style={{ fontSize: 12, lineHeight: 18, color: INK_SECONDARY }}>{`${arrow}${String(edge?.truth?.kind ?? "") || "未命名"}`}</Text>
      {String(edge?.truth?.note ?? "") !== "" ? (
        <Text style={{ fontSize: 12, lineHeight: 18, color: INK_TERTIARY }}>{String(edge.truth.note)}</Text>
      ) : null}
    </View>
  );

  const bodyRowStyle = (isLast: () => boolean) => ({
    paddingVertical: 12,
    borderBottomWidth: isLast() ? 0 : 0.5,
    borderBottomColor: INK_HAIR,
    minWidth: 0,
  });

  const fieldRowNode = (fieldKey: string, compact: boolean): JSX.Element => (
    <DetailFieldRow
      fieldKey={fieldKey}
      label={fieldLabelOf(fieldKey)}
      value={() => fieldValueText(entity(), fieldKey, entities())}
      compact={compact}
      multiline={LONG_FIELDS.has(fieldKey)}
      editable={!isReferenceFieldOf(fieldKey)}
      editing={isEditing}
      onPatch={patch}
    />
  );

  return (
    <View
      testID="mosaic-entity-page"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        bottom: 0,
        width: PAGE_W,
        zIndex: 20,
        backgroundColor: DETAIL_PANEL_BG,
        borderRightWidth: 0.5,
        borderRightColor: CANVAS_CARD_EDGE,
        borderTopRightRadius: RADIUS_LG,
        borderBottomRightRadius: RADIUS_LG,
        boxShadow: SHADOW_PANEL_RIGHT,
        overflow: "hidden",
        flexDirection: "column",
        minHeight: 0,
        opacity: op,
        transform: [{ translateX: tx }],
        pointerEvents: isClosing() ? "none" : "auto",
      }}
    >
      {/* 头部：12px 上下内距 + 40 高控件 + 0.5 底线 = 64.5 高，与 804 实测一致。 */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          flexShrink: 0,
          paddingTop: 12,
          paddingBottom: 12,
          paddingLeft: 16,
          paddingRight: 16,
          borderBottomWidth: 0.5,
          borderBottomColor: INK_HAIR,
          minWidth: 0,
        }}
      >
        <If when={editing()}>
          <View style={{ flex: 1, minWidth: 0 }} onFocusOut={() => commitName()}>
            <AppInput
              testID="mosaic-page-name"
              value={nameDraft()}
              onChange={({ value }) => nameDraft.set(value)}
              onSubmit={() => commitName()}
              onKeyPress={({ key }) => {
                if (key === "Escape") cancelName();
              }}
              autoFocus
            />
          </View>
        </If>
        <If when={!editing()}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ numberOfLines: 1, fontSize: 16, lineHeight: 24, fontWeight: 400, color: INK_PRIMARY }}>
              {entity()?.name ?? ""}
            </Text>
          </View>
        </If>
        <If when={editing()}>
          <FdButton testID="mosaic-entity-edit" variant="text" onPress={toggleEditing}>
            完成
          </FdButton>
        </If>
        <If when={!editing()}>
          <FdButton testID="mosaic-entity-edit" variant="text" onPress={toggleEditing}>
            编辑
          </FdButton>
        </If>
        <FdButton
          testID="mosaicEntityClose"
          variant="text"
          accessibilityLabel="关闭"
          icon={<Image accessibilityElementsHidden src={glyphUri(GLYPH_CLOSE, INK_SECONDARY, 1.6)} style={{ width: 14, height: 14 }} />}
          onPress={props.onClose}
        />
      </View>

      <Scroll style={{ flex: 1, minHeight: 0, minWidth: 0 }}>
        <View style={{ padding: 16, flexDirection: "column", gap: 12, minWidth: 0 }}>
          <If when={entity() === null}>
            <Text style={{ fontSize: 13, lineHeight: 20, color: INK_TERTIARY }}>这张卡牌不在了。</Text>
          </If>

          <If when={entity() !== null}>
            {/* 摘要带：132 宽头像（5:7）在左，右侧短字段横排（gap 16）。 */}
            <View style={{ flexDirection: "row", gap: 16, alignItems: "flex-start", minWidth: 0 }}>
              <View style={{ width: PORTRAIT_W, flexShrink: 0, flexDirection: "column", gap: 8 }}>
                <View
                  style={{
                    position: "relative",
                    width: PORTRAIT_W,
                    aspectRatio: "5 / 7",
                    borderRadius: 12,
                    overflow: "hidden",
                    backgroundColor: SURFACE_HIGH,
                    boxShadow: [{ x: 0, y: 0, blur: 0, spread: 0.5, color: CANVAS_CARD_EDGE }],
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <If when={portraitUri() !== ""}>
                    <Image accessibilityElementsHidden src={portraitUri()} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", objectFit: "cover" }} />
                  </If>
                  <If when={portraitUri() === ""}>
                    <Text style={{ fontSize: 24, lineHeight: 24, fontWeight: 400, color: FOCUS_INK }}>
                      {String(entity()?.name ?? "").trim().slice(0, 1)}
                    </Text>
                  </If>
                  <If when={editing()}>
                    <Button
                      testID="mosaic-generate-portrait"
                      accessibilityLabel={portraitUri() !== "" ? "重新生成配图" : "生成配图"}
                      tooltip={tipNode(portraitUri() !== "" ? "重新生成配图" : "生成配图", "top")}
                      disabled={portraitBusy()}
                      onPress={runPortrait}
                      style={{
                        position: "absolute",
                        right: 4,
                        bottom: 4,
                        width: 28,
                        height: 28,
                        minHeight: 28,
                        padding: 0,
                        borderRadius: 999,
                        backgroundColor: ACCENT,
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 3,
                      }}
                    >
                      <Text style={{ fontSize: 14, lineHeight: 16, color: INK_PRIMARY }}>✦</Text>
                    </Button>
                  </If>
                </View>
                <If when={portraitError() !== ""}>
                  <View testID="mosaicPortraitError">
                    <Text style={{ fontSize: 12, lineHeight: 18, color: INK_PRIMARY }}>{portraitError()}</Text>
                  </View>
                </If>
              </View>

              <View style={{ flex: 1, minWidth: 0, flexDirection: "column", gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <Text style={{ minWidth: FACT_LABEL_W, width: FACT_LABEL_W, flexShrink: 0, fontSize: 12, lineHeight: 18, color: INK_PRIMARY }}>分类</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 13, lineHeight: 20, color: INK_PRIMARY }}>{kindLabelOf(String(entity()?.kind ?? ""))}</Text>
                  </View>
                </View>
                <Each of={allBriefFields()} key={(f: string) => f}>
                  {(f: any) => fieldRowNode(String(f()), true)}
                </Each>
              </View>
            </View>

            {/* 正文区：简介、长字段、描述、chip 带、关系、已结束，行间发丝线。 */}
            <View style={{ flexDirection: "column", borderTopWidth: 0.5, borderTopColor: INK_HAIR, minWidth: 0 }}>
              <View style={bodyRowStyle(() => false)}>
                <DetailFieldRow
                  fieldKey="summary"
                  label="简介"
                  value={() => String(entity()?.summary ?? "")}
                  compact={false}
                  multiline={false}
                  editable={true}
                  editing={isEditing}
                  onPatch={patch}
                />
              </View>
              <Each of={allLongFields()} key={(f: string) => f}>
                {(f: any) => (
                  <View style={bodyRowStyle(() => false)}>{fieldRowNode(String(f()), false)}</View>
                )}
              </Each>
              <View style={bodyRowStyle(() => false)}>
                <DetailFieldRow
                  fieldKey="description"
                  label="描述"
                  value={() => String(entity()?.description ?? "")}
                  compact={false}
                  multiline={true}
                  editable={true}
                  editing={isEditing}
                  onPatch={patch}
                />
              </View>
              <View style={bodyRowStyle(() => false)}>
                <ChipBandRow
                  labelText="状态"
                  chips={() => (entity()?.statuses ?? []).map((st: any) => ({
                    key: String(st?.id ?? st?.label),
                    label: String(st?.label ?? ""),
                    remove: () => patch({ statuses: (entity()?.statuses ?? []).filter((each: any) => each.label !== st.label) }),
                  }))}
                  addTestId="mosaic-page-status-add"
                  placeholder="加一个状态，回车确认"
                  draft={() => statusDraft()}
                  setDraft={(value: string) => statusDraft.set(value)}
                  add={addStatus}
                  chipTestId="mosaic-page-status-chip"
                  editing={isEditing}
                />
              </View>
              <View style={bodyRowStyle(() => false)}>
                <ChipBandRow
                  labelText="标签"
                  chips={() => (entity()?.tags ?? []).map((tag: any) => ({
                    key: String(tag),
                    label: String(tag),
                    remove: () => patch({ tags: (entity()?.tags ?? []).filter((each: any) => each !== tag) }),
                  }))}
                  addTestId="mosaic-page-tag-add"
                  placeholder="加一个标签，回车确认"
                  draft={() => tagDraft()}
                  setDraft={(value: string) => tagDraft.set(value)}
                  add={addTag}
                  chipTestId="mosaic-page-tag-chip"
                  editing={isEditing}
                />
              </View>
              <View style={bodyRowStyle(() => false)}>
                <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
                  <Text style={{ fontSize: 12, lineHeight: 18, color: INK_PRIMARY }}>自定义</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, minWidth: 0 }}>
                    <Each of={entity()?.custom ?? []} key={(r: any) => String(r.id)}>
                      {(r: any) => (
                        <ChipPill
                          label={`${r().label}：${r().value}`}
                          chipTestId="mosaic-page-custom-chip"
                          editing={isEditing}
                          onRemove={() => patch({ custom: (entity()?.custom ?? []).filter((each: any) => each.id !== r().id) })}
                        />
                      )}
                    </Each>
                    <If when={editing()}>
                      <View style={{ flex: 1, minWidth: 100 }}>
                        <AppInput testID="mosaic-page-custom-label" value={customLabel()} placeholder="字段名" onChange={({ value: v }) => customLabel.set(v)} />
                      </View>
                      <View style={{ flex: 1, minWidth: 100 }}>
                        <AppInput testID="mosaic-page-custom-value" value={customValue()} placeholder="内容" onChange={({ value: v }) => customValue.set(v)} onSubmit={() => addCustom()} />
                      </View>
                    </If>
                  </View>
                </View>
              </View>
              <View style={bodyRowStyle(() => retired().length === 0)}>
                <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
                  <Text style={{ fontSize: 12, lineHeight: 18, color: INK_PRIMARY }}>关系</Text>
                  <If when={outgoing().length === 0 && incoming().length === 0}>
                    <Text style={{ fontSize: 13, lineHeight: 20, color: INK_PRIMARY }}>还没有人物关系。</Text>
                  </If>
                  <If when={outgoing().length > 0 || incoming().length > 0}>
                    <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
                      <Each of={outgoing()} key={(edge: any) => String(edge.id)}>
                        {(edge: any) => renderEdgeRow(edge(), String(edge().to), "→ ")}
                      </Each>
                      <Each of={incoming()} key={(edge: any) => String(edge.id)}>
                        {(edge: any) => renderEdgeRow(edge(), String(edge().from), "← ")}
                      </Each>
                    </View>
                  </If>
                </View>
              </View>
              <If when={retired().length > 0}>
                <View style={bodyRowStyle(() => true)}>
                  <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <Text style={{ fontSize: 12, lineHeight: 18, color: INK_PRIMARY }}>已结束</Text>
                    <View style={{ flexDirection: "column", gap: 4, minWidth: 0 }}>
                      <Each of={retired()} key={(edge: any) => String(edge.id)}>
                        {(edge: any) => renderEdgeRow(edge(), String(edge().from) === props.entityId ? String(edge().to) : String(edge().from), "· ")}
                      </Each>
                    </View>
                  </View>
                </View>
              </If>
            </View>
          </If>
        </View>
      </Scroll>
    </View>
  );

  function allFields(): string[] {
    const kind = String(entity()?.kind ?? "");
    return (KIND_FIELDS_MAP as Record<string, string[]>)[kind] ?? [];
  }
  function allBriefFields(): string[] {
    return allFields().filter((f) => !LONG_FIELDS.has(f));
  }
  function allLongFields(): string[] {
    return allFields().filter((f) => LONG_FIELDS.has(f));
  }
}

import { KIND_FIELDS as KIND_FIELDS_MAP } from "../../../domain/schema.js";
