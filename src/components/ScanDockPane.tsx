/**
 * 底部 dock 的审稿 / 锐评结果盒（原版 src/client/panel/scan.js + scan.css.js:22-84）。
 * - 标题行：标题（13/20 字重 500 #f2f2f3）+ 计数（12/18 #8e8e93 tabular-nums，busy/失败不画）+ ✕ 关闭钮。
 * - busy：原版 AiThinking 行（spinner + 三句思考文案轮换，scan.critiqueThinking / scan.reviewThinking 原文）。
 * - 正常：锐评先画总评（#b8b8bd pre-wrap padding 2px 0 4px），列表 `<Scroll>` 上限 min(46vh,440)；
 *   每行 padding 8px 0（首行无上边线 paddingTop 0、末行 paddingBottom 0），标签胶囊 12/18 padding 0 8 底 accent 14% 字 accent；
 *   修正建议行 marginTop 2、朱红箭头 → marginRight 4 + #b8b8bd 文本。
 * - 底部动作行（非 busy 非失败）：重试（accent 字 500）+ 锐评专属改进方向（chevron 收起/展开 + 行内输入框，高度与动作钮对齐）+ 关闭（右推）。
 */
import type { JSX } from "nsh";
import { Image, Scroll, Text, View, signal } from "nsh";
import { Input } from "nsh/base";
import { FdIcon } from "fang-material-style-nsh";
import { clearScan, runCritique, runReview, scan } from "../store/ai";
import { ACCENT_TINT } from "./ui-tokens";
import { AppText } from "./AppText";
import { AiThinkingRow, CRITIQUE_THINKING_LABELS, REVIEW_THINKING_LABELS } from "./AiThinkingRow";
import { SCAN_KIND_LABELS } from "./editor-constants";
import {
  glyphUri,
  GLYPH_CHEVRON_DOWN,
} from "./chrome-glyphs";
import {
  ACCENT,
  DOCK_QUIET_INK,
  FONT_MD,
  FONT_SM,
  FILL_HOVER,
  BORDER_EDGE,
  INK_DIMMED,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  LH_MD,
  LH_SM,
  RADIUS_PILL,
  RADIUS_SM,
  SPACE_2,
  SPACE_3,
  SPACE_4,
  STATE_TRANSITION,
  STEER_CHEVRON_MS,
  SURFACE,
} from "./ui-tokens";

const KINDS = ["grammar", "punctuation", "repeat", "wording", "consistency"];

const kindOf = (row: any): string => (KINDS.includes(row?.kind) ? row.kind : "wording");

export function ScanDockPane(): JSX.Element {
  const steerOpen = signal(false);
  const steerText = signal("");

  const isCritique = (): boolean => scan()?.kind === "critique";
  const isBusy = (): boolean => scan()?.busy === true;
  const isFailed = (): boolean => typeof scan()?.error === "string" && scan()?.error !== "";
  const rows = (): any[] => {
    const current = scan();
    if (current === null) return [];
    if (current.kind === "critique") {
      return Array.isArray(current.critique?.points) ? current.critique.points : [];
    }
    return Array.isArray(current.issues) ? current.issues : [];
  };
  const verdict = (): string => {
    const current = scan();
    if (current?.kind !== "critique") return "";
    const value = current.critique?.verdict;
    return typeof value === "string" ? value : "";
  };

  const runSteer = (): void => {
    const direction = steerText().trim();
    if (direction === "") return;
    steerText.set("");
    steerOpen.set(false);
    void runCritique(direction, { reuseContext: true }).catch(() => {});
  };

  const renderRow = (item: () => any, index: () => number): JSX.Element => {
    const fix = (): string => {
      const k = isCritique() ? "advice" : "suggestion";
      const v = item()?.[k];
      return typeof v === "string" ? v : "";
    };
    const where = (): string => (typeof item()?.where === "string" ? item().where : "");
    return (
      <View
        style={{
          flexDirection: "column",
          minWidth: 0,
          paddingTop: index() === 0 ? 0 : SPACE_3,
          paddingBottom: index() === rows().length - 1 ? 0 : SPACE_3,
          borderTopWidth: index() === 0 ? 0 : 0.5,
          borderTopColor: BORDER_EDGE,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE_3, minWidth: 0, marginBottom: 2 }}>
          <View style={{ paddingHorizontal: SPACE_3, borderRadius: RADIUS_PILL, backgroundColor: ACCENT_TINT, flexShrink: 0 }}>
            <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY, fontWeight: 400 }}>
              {SCAN_KIND_LABELS[kindOf(item())] ?? "用词"}
            </Text>
          </View>
          {where() !== ""
            ? <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, numberOfLines: 1, flexShrink: 1, minWidth: 0 }}>{where()}</Text>
            : null}
        </View>
        <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_PRIMARY }}>
          {String(item()?.problem ?? "")}
        </Text>
        {fix() !== ""
          ? (
              <View style={{ flexDirection: "row", alignItems: "flex-start", marginTop: 2, minWidth: 0 }}>
                <View style={{ marginRight: SPACE_2, flexShrink: 0, flexDirection: "row", alignItems: "center" }}>
                  <FdIcon name="chevron-right" class="tint-fd-color-primary" />
                </View>
                <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_SECONDARY, flex: 1, minWidth: 0 }}>{fix()}</Text>
              </View>
            )
          : null}
      </View>
    );
  };

  return (
    <View testID="scanPanel" style={{ width: "100%", flexDirection: "column", gap: 12, minWidth: 0 }}>
      <View style={{ height: 40, flexDirection: "row", alignItems: "center", gap: SPACE_3, minWidth: 0, flexShrink: 0 }}>
        <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY, flexShrink: 0 }}>
          {isCritique() ? "文法锐评" : "这一节的问题"}
        </Text>
        {!isBusy() && !isFailed()
          ? (
              <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_TERTIARY, fontVariant: "tabular-nums", flexShrink: 0 }}>
                {`${rows().length} 处`}
              </Text>
            )
          : null}
        <View style={{ flex: 1 }} />
        <View
          testID="scanClose"
          role="button"
          accessibilityLabel="关闭"
          onPress={() => clearScan()}
          style={{
            height: 40,
            paddingHorizontal: 12,
            borderRadius: RADIUS_SM,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            ...STATE_TRANSITION,
          }}
          hoverStyle={{ backgroundColor: FILL_HOVER }}
        >
          <FdIcon name="x" class="tint-fd-color-on-surface-variant" />
        </View>
      </View>

      <If when={isBusy()}>
        <AiThinkingRow labels={isCritique() ? CRITIQUE_THINKING_LABELS : REVIEW_THINKING_LABELS} />
      </If>

      <If when={!isBusy() && !isFailed()}>
        <View style={{ flexDirection: "column", gap: SPACE_3, minWidth: 0 }}>
          {verdict() !== ""
            ? (
                <View testID="scanVerdict" style={{ paddingTop: 2, paddingBottom: 4 }}>
                  <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_SECONDARY }}>{verdict()}</Text>
                </View>
              )
            : null}
          {rows().length === 0
            ? (
                <Text style={{ fontSize: FONT_MD, lineHeight: 20.8, color: INK_TERTIARY }}>
                  {isCritique() ? "这一节没挑出毛病。" : "这一节没挑出问题。"}
                </Text>
              )
            : (
                <Scroll style={{ maxHeight: 370, width: "100%" }}>
                  <View style={{ flexDirection: "column", minWidth: 0, paddingBottom: SPACE_2 }}>
                    <Each of={rows()} key="index">
                      {(item: any, index: any) => renderRow(item, index)}
                    </Each>
                  </View>
                </Scroll>
              )}
          {scan()?.truncated === true
            ? (
                <View testID="scanTruncated">
                  <AppText size="caption" tone="variant">回答超出了长度上限，下面的清单可能不完整。可以把这一节分成两半再审一次</AppText>
                </View>
              )
            : null}
        </View>
      </If>

      <If when={!isBusy() && !isFailed()}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, flexShrink: 0, minWidth: 0 }}>
          <View
            testID="scanRun"
            role="button"
            onPress={() => {
              if (isCritique()) void runCritique("", { reuseContext: true }).catch(() => {});
              else void runReview().catch(() => {});
            }}
            style={{
              height: 28,
              paddingVertical: 4,
              paddingHorizontal: 12,
              borderRadius: RADIUS_SM,
              flexDirection: "row",
              alignItems: "center",
              cursor: "pointer",
              ...STATE_TRANSITION,
            }}
            hoverStyle={{ backgroundColor: FILL_HOVER }}
          >
            <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, fontWeight: 400, color: INK_PRIMARY, pointerEvents: "none" }}>重试</Text>
          </View>
          {isCritique()
            ? (
                <>
                  <View
                    testID="scanSteerToggle"
                    role="button"
                    accessibilityLabel="改进方向"
                    accessibilityState={{ expanded: steerOpen() }}
                    onPress={() => steerOpen.set(!steerOpen())}
                    style={{
                      height: 22,
                      paddingHorizontal: 8,
                      borderRadius: RADIUS_SM,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 2,
                      cursor: "pointer",
                      ...STATE_TRANSITION,
                    }}
                    hoverStyle={{ backgroundColor: FILL_HOVER }}
                  >
                    <Image accessibilityElementsHidden
                      src={glyphUri(GLYPH_CHEVRON_DOWN, INK_TERTIARY, 1.6)}
                      style={{
                        width: 12,
                        height: 12,
                        transform: [{ rotate: steerOpen() ? -90 : 0 }],
                        transitionProperty: "transform",
                        transitionDuration: STEER_CHEVRON_MS,
                        transitionTimingFunction: "ease",
                      }}
                    />
                    <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, color: INK_PRIMARY, pointerEvents: "none" }}>改进方向</Text>
                  </View>
                  <If when={steerOpen()}>
                    <Input
                      testID="scanSteer"
                      value={steerText()}
                      onChange={(e: { value: string }) => steerText.set(e.value)}
                      onSubmit={() => runSteer()}
                      onKeyPress={(e: { key: string }) => {
                        if (e.key === "Enter") runSteer();
                        if (e.key === "Escape") steerOpen.set(false);
                      }}
                      submitBehavior="submit"
                      placeholder="这次重点看什么（可选，Enter 运行）"
                      accessibilityLabel="改进方向"
                      style={{
                        flex: 1,
                        minWidth: 140,
                        height: 28,
                        backgroundColor: SURFACE,
                        color: INK_PRIMARY,
                        placeholderColor: INK_DIMMED,
                        borderWidth: 0,
                        borderRadius: RADIUS_SM,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        fontSize: FONT_MD,
                        lineHeight: LH_MD,
                      }}
                    />
                  </If>
                </>
              )
            : null}
          <View
            testID="scanFootClose"
            role="button"
            onPress={() => clearScan()}
            style={{
              marginLeft: "auto",
              height: 28,
              paddingVertical: 4,
              paddingHorizontal: 12,
              borderRadius: RADIUS_SM,
              flexDirection: "row",
              alignItems: "center",
              cursor: "pointer",
              ...STATE_TRANSITION,
            }}
            hoverStyle={{ backgroundColor: FILL_HOVER }}
          >
            <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: DOCK_QUIET_INK, pointerEvents: "none" }}>关闭</Text>
          </View>
        </View>
      </If>
    </View>
  );
}
