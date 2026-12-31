/**
 * 底部 dock 的问答输入框（ChatComposer）与提案审查盒（AiDock）。
 * 原版 src/client/panel/composer.js:187-251, 273-408。
 * - 输入框：透明底、无边框无聚焦环、padding 0、16/24，Enter 发送（submitBehavior="submit" 自动支持 Shift+Enter 换行）、
 *   Escape 收起（由 ChapterDesk 的 keymap.bind("escape", …, { when: "always" }) 处理），自动撑高上限 336（onContentSizeChange）。
 * - 控制行：左侧空 spacer（marginLeft:auto 推到右侧），右侧 gap 12：模型胶囊 ComposerModelSeat + 36×36 朱红正圆上箭头发送钮。
 * - 提案盒：chat 显示问题（12/18.6 #8e8e93 opacity .8）+ 正文（13/20）+ 4 字上下文提示；改写用 LCS diffWords 分段红删绿增；
 *   动作行：主按钮（朱红 500，内嵌键帽）+「重试 + 收起态 chevron 改进方向框」+ 右端「放弃」（#8e8e93）。
 */
import type { JSX, StyleProp, ViewStyle } from "nsh";
import { Image, Scroll, Text, View, effect, keymap, signal, untracked, windowSize } from "nsh";
import { Input } from "nsh/base";
import { typography } from "../store/ui";
import { currentChapter } from "../store/book";
import { acceptProposal, chat, closeChatComposer, dismissProposal, proposal, retryProposal, sendChatDraft, setChatDraft, stopPolishIfRunning } from "../store/ai";
import { AppText } from "./AppText";
import { ComposerModelSeat } from "./ComposerModelSeat";
import {
  GLYPH_ARROW_UP,
  glyphUri,
  GLYPH_CHEVRON_DOWN,
} from "./chrome-glyphs";
import {
  ACCENT,
  ACCENT_ACTIVE,
  DURATION_FAST,
  EASE_STANDARD,
  FONT_MD,
  FONT_SM,
  INK_DIMMED,
  INK_PRIMARY,
  INK_SECONDARY,
  INK_TERTIARY,
  KBD_H,
  KBD_MIN_W,
  LH_MD,
  LH_SM,
  RADIUS_PILL,
  RADIUS_SM,
  SEND_ACTIVE_BG,
  SEND_HOVER_BG,
  SEND_ICON_SIZE,
  SEND_SIZE,
  CHAT_INPUT_FONT,
  CHAT_INPUT_LH,
  CHAT_INPUT_MAX_H,
  CHAT_STACK_GAP,
  DOCK_ACT_FONT,
  DOCK_ACT_H,
  DOCK_ACT_LH,
  DOCK_ACT_PAD_X,
  DOCK_CTX_OPACITY,
  DOCK_DIFF_ADD_BG,
  DOCK_DIFF_ADD_INK,
  DOCK_DIFF_DEL_BG,
  DOCK_DIFF_DEL_INK,
  DOCK_QUIET_INK,
  FILL_HOVER,
  SPACE_2,
  SPACE_3,
  STATE_TRANSITION,
  STEER_CHEVRON_MS,
  SURFACE,
} from "./ui-tokens";

const SEND_ARROW_URI = glyphUri(GLYPH_ARROW_UP, "#f2f2f3", 1.6);

/** 与原版 logic.js:41-91 相同的按字符 LCS 差分（上限 400 万格，超出整段替换）。 */
const LCS_MAX_CELLS = 4_000_000;

interface DiffSeg {
  type: "same" | "add" | "del";
  text: string;
}

export function diffWordsLocal(before: string, after: string): DiffSeg[] {
  const a = Array.from(before ?? "");
  const b = Array.from(after ?? "");
  if (a.length === 0) return b.length === 0 ? [] : [{ type: "add", text: b.join("") }];
  if (b.length === 0) return [{ type: "del", text: a.join("") }];
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix += 1;
  const left = a.slice(prefix);
  const right = b.slice(prefix);
  const n = left.length;
  const m = right.length;
  const out: DiffSeg[] = [];
  if (prefix > 0) out.push({ type: "same", text: a.slice(0, prefix).join("") });
  if (n === 0 && m === 0) return out;
  if (n === 0) out.push({ type: "add", text: right.join("") });
  else if (m === 0) out.push({ type: "del", text: left.join("") });
  else if ((n + 1) * (m + 1) > LCS_MAX_CELLS) {
    out.push({ type: "del", text: left.join("") });
    out.push({ type: "add", text: right.join("") });
  } else {
    const width = m + 1;
    const lcs = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i -= 1) {
      const row = i * width;
      const below = row + width;
      for (let j = m - 1; j >= 0; j -= 1) {
        lcs[row + j] = left[i] === right[j]
          ? lcs[below + j + 1] + 1
          : Math.max(lcs[below + j], lcs[row + j + 1]);
      }
    }
    const raw: DiffSeg[] = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (left[i] === right[j]) {
        raw.push({ type: "same", text: left[i] });
        i += 1;
        j += 1;
      } else if (lcs[(i + 1) * width + j] >= lcs[i * width + j + 1]) {
        raw.push({ type: "del", text: left[i] });
        i += 1;
      } else {
        raw.push({ type: "add", text: right[j] });
        j += 1;
      }
    }
    for (; i < n; i += 1) raw.push({ type: "del", text: left[i] });
    for (; j < m; j += 1) raw.push({ type: "add", text: right[j] });
    for (const seg of raw) {
      const last = out[out.length - 1];
      if (last !== undefined && last.type === seg.type) last.text += seg.text;
      else out.push({ ...seg });
    }
  }
  return out;
}

/** 光标附近前后各 4 字（原版 insertionContext 的 trim 规则）。 */
function contextWindow(): { before: string; after: string; at: number } {
  const p = proposal();
  const ch = currentChapter();
  const text = String(ch?.text ?? "");
  const at = p !== null && Number.isInteger(p.at)
    ? Math.max(0, Math.min(text.length, Number(p.at)))
    : p !== null && typeof p.baseText === "string" && p.baseText !== ""
      ? Math.max(0, text.indexOf(p.baseText))
      : text.length;
  const trim = (raw: string, keepTail: boolean): string => {
    const limit = 4;
    if (raw.length <= limit) return raw.trim();
    return (keepTail ? raw.slice(-limit) : raw.slice(0, limit)).replace(/^\s+|\s+$/g, "");
  };
  return {
    before: trim(text.slice(0, at), true),
    after: trim(text.slice(at), false),
    at,
  };
}

export function ChatComposerBox(): JSX.Element {
  const inputH = signal(CHAT_INPUT_LH);

  return (
    <View
      testID="chatComposer"
      style={{ width: "100%", minWidth: 0, flexDirection: "column", gap: CHAT_STACK_GAP }}
    >
      <Input
        testID="aiInput"
        value={chat().draft}
        onChange={(e: { value: string }) => setChatDraft(e.value)}
        onSubmit={() => {
          if (chat().busy || chat().draft.trim() === "") return;
          void sendChatDraft();
        }}
        onKeyPress={(e: { key: string }) => {
          if (e.key === "Escape") { if (stopPolishIfRunning()) return; closeChatComposer(); }
        }}
        onContentSizeChange={(e: { size: { width: number; height: number } }) => {
          const h = Math.max(CHAT_INPUT_LH, Math.min(CHAT_INPUT_MAX_H, e.size.height));
          if (Number.isFinite(h) && h !== inputH()) inputH.set(h);
        }}
        submitBehavior="submit"
        returnKeyType="send"
        multiline
        autoFocus
        accessibilityLabel="向 AI 提问或让它接着写"
        style={{
          width: "100%",
          minWidth: 0,
          height: inputH(),
          minHeight: CHAT_INPUT_LH,
          maxHeight: CHAT_INPUT_MAX_H,
          backgroundColor: "transparent",
          color: INK_PRIMARY,
          caretColor: INK_PRIMARY,
          borderWidth: 0,
          borderColor: "transparent",
          borderRadius: RADIUS_SM,
          padding: 0,
          fontSize: CHAT_INPUT_FONT,
          lineHeight: CHAT_INPUT_LH,
          boxShadow: [],
        }}
        focusStyle={{ boxShadow: [] }}
      />

      <View
        style={{
          width: "100%",
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: SPACE_4_G,
        }}
      >
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE_4_G, flexShrink: 0 }}>
          <ComposerModelSeat />
          <View
            testID="aiSendChat"
            role="button"
            disabled={chat().busy || chat().draft.trim() === ""}
            accessibilityLabel="发送"
            accessibilityState={{ disabled: chat().busy || chat().draft.trim() === "" }}
            onPress={() => {
              if (chat().busy || chat().draft.trim() === "") return;
              void sendChatDraft();
            }}
            style={{
              width: SEND_SIZE,
              height: SEND_SIZE,
              minWidth: SEND_SIZE,
              minHeight: SEND_SIZE,
              borderRadius: RADIUS_PILL,
              backgroundColor: ACCENT,
              opacity: chat().busy || chat().draft.trim() === "" ? 0.4 : 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              cursor: chat().busy || chat().draft.trim() === "" ? "default" : "pointer",
              transitionProperty: "background-color, opacity",
              transitionDuration: DURATION_FAST,
              transitionTimingFunction: EASE_STANDARD,
            }}
            hoverStyle={chat().busy || chat().draft.trim() === "" ? undefined : { backgroundColor: SEND_HOVER_BG }}
            activeStyle={chat().busy || chat().draft.trim() === "" ? undefined : { backgroundColor: SEND_ACTIVE_BG }}
          >
            <Image accessibilityElementsHidden src={SEND_ARROW_URI} style={{ width: SEND_ICON_SIZE, height: SEND_ICON_SIZE }} />
          </View>
        </View>
      </View>

      {chat().truncated === true
        ? (
            <View testID="chatTruncated">
              <AppText size="caption" tone="variant">回答超出了长度上限，可以缩小范围再问一次。</AppText>
            </View>
          )
        : null}
    </View>
  );
}

const SPACE_4_G = 12;

const CAST_VERB: Record<string, string> = { add: "新增", update: "更新" };
const CAST_TARGET: Record<string, string> = { character: "人物", setting: "设定", relationship: "关系" };

/** 单个键帽样式（对应 .st-kbd：32×24、12/18 字重 500 #8e8e93）。 */
function KbdChip(props: { label: string }): JSX.Element {
  return (
    <View
      style={{
        minWidth: KBD_MIN_W,
        height: KBD_H,
        marginLeft: 8,
        paddingHorizontal: 4,
        borderRadius: 4,
        backgroundColor: "transparent",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        pointerEvents: "none",
      }}
    >
      <Text style={{ fontSize: FONT_SM, lineHeight: LH_SM, fontWeight: 400, color: INK_PRIMARY, textAlign: "center" }}>
        {props.label}
      </Text>
    </View>
  );
}

function DockActionButton(props: {
  testID?: string;
  label: string;
  kbd?: string;
  primary?: boolean;
  quiet?: boolean;
  style?: StyleProp<ViewStyle>;
  onPress: () => void;
}): JSX.Element {
  const isPrimary = props.primary === true;
  const baseColor = INK_PRIMARY;
  return (
    <View
      testID={props.testID}
      role="button"
      onPress={props.onPress}
      style={[
        {
          height: props.kbd !== undefined ? 32 : DOCK_ACT_H,
          paddingVertical: 4,
          paddingHorizontal: DOCK_ACT_PAD_X,
          borderRadius: RADIUS_SM,
          backgroundColor: "transparent",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          cursor: "pointer",
          ...(props.quiet ? { marginLeft: "auto" } : {}),
          ...STATE_TRANSITION,
        },
        props.style,
      ]}
      hoverStyle={{ backgroundColor: FILL_HOVER }}
    >
      <Text
        style={{
          fontSize: DOCK_ACT_FONT,
          lineHeight: DOCK_ACT_LH,
          fontWeight: 400,
          color: baseColor,
          numberOfLines: 1,
          pointerEvents: "none",
        }}
      >
        {props.label}
      </Text>
      {props.kbd !== undefined ? <KbdChip label={props.kbd} /> : null}
    </View>
  );
}

/** 改进方向收起/展开开关（原版 SteerBox showLabel=false，默认收起，chevron 展开转 -90deg）。 */
function SteerToggle(props: {
  open: boolean;
  onToggle: () => void;
}): JSX.Element {
  return (
    <View
      testID="proposalSteerToggle"
      accessibilityLabel="改进方向"
      role="button"
      accessibilityState={{ expanded: props.open }}
      onPress={props.onToggle}
      style={{
        width: 28,
        height: DOCK_ACT_H,
        borderRadius: RADIUS_SM,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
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
          transform: [{ rotate: props.open ? "-90deg" : "0deg" }],
          transitionProperty: "transform",
          transitionDuration: STEER_CHEVRON_MS,
          transitionTimingFunction: "ease",
        }}
      />
    </View>
  );
}

export function ProposalDockBox(): JSX.Element {
  const steerDraft = signal("");
  const steerOpen = signal(false);
  // 改进方向输入框展开时优先于编辑器 Escape 收起自身；收起后解绑交还底层 Escape。
  effect(() => {
    if (!steerOpen()) return;
    return keymap.bind("escape", () => { if (stopPolishIfRunning()) return; steerOpen.set(false); }, { when: "always" });
  });
  effect(() => {
    const pid = String(proposal()?.id ?? "");
    untracked(() => {
      steerDraft.set("");
      steerOpen.set(false);
    });
  });

  const current = (): any | null => proposal();
  const isCast = (): boolean => current()?.kind === "cast";
  const isChat = (): boolean => current()?.kind === "chat";
  const isRewrite = (): boolean => current()?.kind === "rewrite";

  const submitRetry = (direction: string): void => {
    const d = direction.trim();
    steerDraft.set("");
    steerOpen.set(false);
    void retryProposal(d);
  };

  const castMarks = (): any[] => {
    const c = current();
    if (Array.isArray(c?.marks)) return c.marks;
    if (Array.isArray(c?.cast)) return c.cast;
    return [];
  };

  const diffSegments = (): DiffSeg[] => {
    const c = current();
    return diffWordsLocal(String(c?.baseText ?? ""), String(c?.proposedText ?? ""));
  };

  /**
   * 原版 outline.js 的 dockProse 判定与 composer.css.js 的 data-prose 规则：
   * 改写和续写只有在可见字数不超过版心行预算时使用正文版式，长文回落界面字号；
   * 聊天回答和设定提案保持界面字号。
   */
  const proseBudget = (): number => {
    const t = typography();
    return Math.round((t.width / t.fontSize) * 4.5);
  };
  const dockProseShort = (): boolean => {
    const c = current();
    if (c === null || (c.kind !== "rewrite" && c.kind !== "continue")) return false;
    const visible = String(c.proposedText ?? "").replace(/\s/g, "").length;
    return visible <= proseBudget();
  };
  const proseFontSize = (): number => (dockProseShort() ? typography().fontSize : FONT_MD);
  const proseLineHeight = (): number => {
    const t = typography();
    return dockProseShort() ? t.fontSize * t.lineHeight : LH_MD;
  };
  const proseMaxHeight = (): number => Math.round(windowSize().height * 0.6);

  const ctx = (): { before: string; after: string } => contextWindow();

  const acceptLabel = (): string => {
    const c = current();
    if (c?.kind === "chat") return "插入正文";
    if (c?.kind === "continue") return "插入正文";
    return "采纳";
  };

  const acceptKbd = (): string => {
    const c = current();
    if (c?.kind === "continue") return "Enter";
    return "⌘⏎";
  };

  return (
    <View testID="aiProposal" style={{ width: "100%", flexDirection: "column", gap: 8, minWidth: 0 }}>
      {isCast()
        ? (
            <View style={{ flexDirection: "column", gap: SPACE_3, minWidth: 0 }}>
              <AppText size="label">{String(current()?.question ?? "")}</AppText>
              {String(current()?.reply ?? "") !== ""
                ? <AppText size="body">{String(current().reply)}</AppText>
                : null}
              <Each of={castMarks()} key="index">
                {(mark: any) => (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE_3, minWidth: 0 }}>
                    <AppText size="caption" tone="primary">{CAST_VERB[mark().verb] ?? "新增"}</AppText>
                    <AppText size="caption" tone="variant">{CAST_TARGET[mark().target] ?? String(mark().target ?? "")}</AppText>
                    <AppText size="body">{String(mark().label ?? "")}</AppText>
                    {mark().detail ? <AppText size="caption" tone="variant">{String(mark().detail)}</AppText> : null}
                  </View>
                )}
              </Each>
            </View>
          )
        : (
            <View style={{ flexDirection: "column", gap: 8, minWidth: 0 }}>
              {isChat()
                ? (
                    <Text style={{ fontSize: FONT_SM, lineHeight: 18.6, color: INK_TERTIARY, opacity: 0.8, numberOfLines: 2 }}>
                      {String(current()?.question ?? "")}
                    </Text>
                  )
                : null}
              {isRewrite()
                ? (
                    <Scroll style={{ width: "100%", maxHeight: proseMaxHeight() }}>
                      <View style={{ width: "100%", flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start" }}>
                        <Each of={diffSegments()} key="index">
                          {(seg: () => DiffSeg) => (
                            <Text
                              style={{
                                fontSize: proseFontSize(),
                                lineHeight: proseLineHeight(),
                                fontWeight: 400,
                                color: INK_PRIMARY,
                                backgroundColor: seg().type === "del" ? DOCK_DIFF_DEL_BG : seg().type === "add" ? DOCK_DIFF_ADD_BG : "transparent",
                                borderRadius: 4,
                                marginHorizontal: 0.5,
                              }}
                            >
                              {seg().text}
                            </Text>
                          )}
                        </Each>
                      </View>
                    </Scroll>
                  )
                : (
                    <Scroll style={{ width: "100%", maxHeight: proseMaxHeight() }}>
                      <View style={{ position: "relative", width: "100%", minWidth: 0, paddingRight: 96 }}>
                        <Text style={{ fontSize: proseFontSize(), lineHeight: proseLineHeight(), fontWeight: 400, color: INK_PRIMARY }}>
                          {String(current()?.proposedText ?? "")}
                        </Text>
                        {ctx().after !== ""
                          ? (
                              <Text
                                style={{
                                  position: "absolute",
                                  right: 0,
                                  top: 0,
                                  fontSize: 12.35,
                                  lineHeight: LH_MD,
                                  color: INK_SECONDARY,
                                  opacity: DOCK_CTX_OPACITY,
                                }}
                              >
                                {ctx().after}…
                              </Text>
                            )
                          : null}
                      </View>
                    </Scroll>
                  )}
            </View>
          )}

      {chat().truncated === true
        ? (
            <View testID="chatTruncated">
              <AppText size="caption" tone="variant">回答超出了长度上限，可以缩小范围再问一次。</AppText>
            </View>
          )
        : null}

      <View
        style={{
          width: "100%",
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 4,
          flexShrink: 0,
          minWidth: 0,
        }}
      >
        <DockActionButton
          testID="aiAcceptProposal"
          label={isCast() ? "写入书中" : acceptLabel()}
          kbd={isCast() ? "⌘⏎" : acceptKbd()}
          primary
          onPress={() => acceptProposal()}
        />
        {isCast()
          ? null
          : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 0, flexShrink: steerOpen() ? 1 : 0, minWidth: 0, marginLeft: 4 }}>
                <DockActionButton testID="aiRetryProposal" label="重试" onPress={() => submitRetry("")} />
                <SteerToggle open={steerOpen()} onToggle={() => steerOpen.set(!steerOpen())} />
                {steerOpen()
                  ? (
                      <Input
                        testID="proposalSteer"
                        value={steerDraft()}
                        onChange={(e: { value: string }) => steerDraft.set(e.value)}
                        onSubmit={(e: { text: string }) => submitRetry(e.text)}
                        submitBehavior="submit"
                        autoFocus
                        placeholder="这次怎么改（Enter 重写）"
                        accessibilityLabel="改进方向"
                        style={{
                          flex: 1,
                          minWidth: 120,
                          height: DOCK_ACT_H,
                          backgroundColor: SURFACE,
                          color: INK_PRIMARY,
                          placeholderColor: INK_DIMMED,
                          borderWidth: 0,
                          borderRadius: RADIUS_SM,
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          fontSize: DOCK_ACT_FONT,
                          lineHeight: DOCK_ACT_LH,
                          marginLeft: 4,
                        }}
                      />
                    )
                  : null}
              </View>
            )}
        <DockActionButton testID="aiDismissProposal" label="放弃" quiet onPress={() => dismissProposal()} />
      </View>
    </View>
  );
}
