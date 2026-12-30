/**
 * AI 思考态行 AiThinking（原版 composer.js:475-512 + composer.css.js:294-331）：
 * - 文案：四句叠放同一格，共用同一个 7.2s 周期信号 phase（0..1），每句按自己的相位偏移窗口映射 opacity / translateY。
 *   第 i 句的活跃区间是 [(i/4 + 0) % 1, (i/4 + 0.27) % 1]，其中前 4% 周期淡入、中间常显、22%–27% 淡出，位移 ±3px。
 *   用统一时钟（无 item delay，只用一个 loop）保证任意时刻都恰好有一句 opacity=1，绝不叠影或全空。
 */
import type { JSX } from "nsh";
import { Animated, AnimatedValue, Easing, Image, Text, View, cleanup } from "nsh";
import {
  ACCENT,
  FONT_MD,
  INK_SECONDARY,
  INK_TERTIARY,
  LH_MD,
  THINKING_CYCLE_MS,
  THINKING_SHIFT,
  THINKING_SPINNER_SIZE,
  THINKING_SPIN_MS,
} from "./ui-tokens";

export const CHAT_THINKING_LABELS = ["在想下一句", "正在读你写到这里的地方", "找下一句的语气", "快好了"];
export const CRITIQUE_THINKING_LABELS = ["在挑这一节的文法毛病", "看句子断得对不对", "在写总评"];
export const REVIEW_THINKING_LABELS = ["在这一节里找问题", "看标点和断句", "快看完了"];

const spinnerArcUri = (): string => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5.25" fill="none" stroke="rgba(195,39,43,0.4)" stroke-width="1.5"/><path d="M6 0.75 A5.25 5.25 0 0 1 11.25 6" fill="none" stroke="${ACCENT}" stroke-width="1.5" stroke-linecap="round"/></svg>`,
)}`;

function SpinningMark(): JSX.Element {
  const angle = new AnimatedValue(0);
  const loop = Animated.loop(Animated.timing(angle, { toValue: 1, duration: THINKING_SPIN_MS, easing: Easing.linear }), {
    iterations: 1_000_000,
    resetBeforeIteration: true,
  });
  void loop.start();
  cleanup(() => loop.stop());
  return (
    <View style={{ width: THINKING_SPINNER_SIZE, height: THINKING_SPINNER_SIZE, flexShrink: 0, pointerEvents: "none" }}>
      <Image accessibilityElementsHidden src={spinnerArcUri()} style={{ width: THINKING_SPINNER_SIZE, height: THINKING_SPINNER_SIZE, transform: [{ rotate: angle.mul(360) }] }} />
    </View>
  );
}

/**
 * 将统一时钟 p∈[0,1] 映射到第 i 句的相位 u=(p - i/N + 1) mod 1：
 * 利用 interpolate 在 [0, N] 上的分段线性函数 f(x)=三角脉冲峰（0..4% 上升，4..22% 平台，22..27% 下降，其余 0），
 * 令 x = (p*1 + (N - i)/N) —— 这样 i 越大、越晚进入活跃窗口（与原版 animation-delay 一致，第 0 句 0 时刻先显）。
 */
function CycleLabel(props: { label: string; index: number; count: number }): JSX.Element {
  const master = new AnimatedValue(0);
  const loop = Animated.loop(
    Animated.timing(master, { toValue: 1, duration: THINKING_CYCLE_MS, easing: Easing.linear }),
    { iterations: 1_000_000, resetBeforeIteration: true },
  );
  void loop.start();
  cleanup(() => loop.stop());

  const N = props.count;
  const i = props.index;
  const seg = 1 / N;
  // 每句占据一个槽段 [i*seg, (i+1)*seg]，在槽段交界处与前一句交叉淡入淡出（前 80% 常显，最后 20% 淡出；段初已完成淡入）。
  const start = i * seg;
  const end = (i + 1) * seg;
  const fadeW = seg * 0.22;
  let inputRange: number[];
  let opacityRange: number[];
  let shiftRange: number[];
  if (i === 0) {
    // 第 0 句：p=0 满显，end-fadeW 前满显，end 处归零；直到 1-fadeW*0.5 保持 0，p=1 回到 1 与下一轮衔接。
    inputRange = [0, end - fadeW, end, 1 - fadeW * 0.5, 1];
    opacityRange = [1, 1, 0, 0, 1];
    shiftRange = [0, 0, -THINKING_SHIFT, THINKING_SHIFT, 0];
  } else {
    inputRange = [0, start - fadeW * 0.5, start, end - fadeW, end, 1];
    opacityRange = [0, 0, 1, 1, 0, 0];
    shiftRange = [THINKING_SHIFT, THINKING_SHIFT, 0, 0, -THINKING_SHIFT, -THINKING_SHIFT];
  }
  // 确保 inputRange 严格递增
  const cleanIn: number[] = [];
  const cleanOutO: number[] = [];
  const cleanOutT: number[] = [];
  for (let k = 0; k < inputRange.length; k += 1) {
    const v = inputRange[k];
    if (cleanIn.length > 0 && v <= cleanIn[cleanIn.length - 1]) continue;
    cleanIn.push(v);
    cleanOutO.push(opacityRange[k]);
    cleanOutT.push(shiftRange[k]);
  }

  return (
    <Text
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        fontSize: FONT_MD,
        lineHeight: LH_MD,
        color: INK_TERTIARY,
        numberOfLines: 1,
        opacity: master.interpolate({ inputRange: cleanIn, outputRange: cleanOutO, extrapolate: "clamp" }),
        transform: [{ translateY: master.interpolate({ inputRange: cleanIn, outputRange: cleanOutT, extrapolate: "clamp" }) }],
        pointerEvents: "none",
      }}
    >
      {props.label}
    </Text>
  );
}

export interface AiThinkingRowProps {
  /** 提问文本。 */
  question?: string;
  /** 过程提示文案。 */
  labels?: readonly string[];
  /** 测试定位标识。 */
  testID?: string;
}

export function AiThinkingRow(props: AiThinkingRowProps): JSX.Element {
  const labels = props.labels ?? CHAT_THINKING_LABELS;
  const question = props.question ?? "";
  return (
    <View
      testID={props.testID ?? "dockThinking"}
      role="status"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        minWidth: 0,
        minHeight: 20,
        overflow: "hidden",
      }}
    >
      {question !== ""
        ? (
            <>
              <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_TERTIARY, maxWidth: "60%", numberOfLines: 1, flexShrink: 1 }}>
                {question}
              </Text>
              <Text style={{ fontSize: FONT_MD, lineHeight: LH_MD, color: INK_TERTIARY, opacity: 0.45, flexShrink: 0 }}>·</Text>
            </>
          )
        : null}
      <View style={{ position: "relative", flexDirection: "row", alignItems: "center", width: 145, height: LH_MD, flexShrink: 0 }}>
        <Each of={labels} key="index">
          {(item, index) => <CycleLabel label={item()} index={index()} count={labels.length} />}
        </Each>
      </View>
    </View>
  );
}
