/**
 * 推理档位横轴（对齐原版 models.js EffortAxis）：
 * - 圆点直径 9，选中朱红并带 3px 晕；根容器画一条发丝线，左右各缩进半个档位；
 * - 每个档位是带 radio 语义的按钮（默认档在最前），悬停只铺安静底色、不改布局；
 * - 档位均匀等分，标签居中，键盘聚焦时画 2px 墨白 45% 外圈。
 */
import type { JSX } from "nsh";
import { Text, View } from "nsh";
import { AppButton } from "./ui-buttons";
import {
  ACCENT,
  BORDER_EDGE,
  EFFORT_DOT_SIZE,
  EFFORT_IDLE_RING,
  EFFORT_SELECTED_GLOW,
  FILL_ACTIVE,
  FILL_HOVER,
  FOCUS_INK,
  FOCUS_RING_W,
  FONT_SM,
  INK_PRIMARY,
  INK_TERTIARY,
  LH_SM,
  MODELS_TYPE_ROW_H,
  RADIUS_SM,
  SPACE_1,
  SPACE_2,
  SPACE_3,
  SURFACE,
} from "./ui-tokens";

export interface EffortLevel {
  id: string;
  name?: string;
}

export interface ModelEffortAxisProps {
  /** 档位列表访问器；默认档「默认」由组件自己排在最前。 */
  levels: () => readonly EffortLevel[];
  /** 当前档位 id；空串表示默认。 */
  valueOf: () => string;
  /** 选择回调。 */
  onPick: (event: { id: string }) => void;
  /** 测试定位标识。 */
  testID: string;
  /** 可见名称。 */
  label?: string;
}

export function ModelEffortAxis(props: ModelEffortAxisProps): JSX.Element {
  const stops = (): EffortLevel[] => [
    { id: "", name: "默认" },
    ...(props.levels() ?? []),
  ];
  const lineEdge = (): `${number}%` => `${50 / Math.max(1, stops().length)}%` as `${number}%`;

  return (
    <View
      testID={props.testID}
      role="radiogroup"
      accessibilityLabel={props.label ?? "推理强度"}
      style={{ position: "relative", flexDirection: "row", alignItems: "flex-start", marginTop: SPACE_3, width: "100%" }}
    >
      <View
        style={{
          position: "absolute",
          top: EFFORT_DOT_SIZE / 2,
          left: lineEdge(),
          right: lineEdge(),
          height: 1,
          backgroundColor: BORDER_EDGE,
          pointerEvents: "none",
        }}
      />
      <Each of={stops()} key={(level: EffortLevel) => level.id === "" ? "default" : level.id}>
        {(level) => {
          const active = (): boolean => props.valueOf() === level().id;
          return (
            <AppButton
              testID={`${props.testID}-stop-${level().id === "" ? "default" : level().id}`}
              accessibilityLabel={level().name ?? level().id}
              role="radio"
              accessibilityState={{ checked: active() }}
              onPress={() => props.onPick({ id: level().id })}
              height={MODELS_TYPE_ROW_H}
              paddingHorizontal={SPACE_1}
              style={{ flex: 1, minWidth: 0, borderRadius: RADIUS_SM, justifyContent: "flex-start" }}
              hoverStyle={{ backgroundColor: FILL_HOVER }}
              activeStyle={{ backgroundColor: FILL_ACTIVE }}
              focusVisibleStyle={{
                borderRadius: RADIUS_SM,
                boxShadow: [{ x: 0, y: 0, blur: 0, spread: FOCUS_RING_W, color: FOCUS_INK }],
              }}
            >
              <View style={{ flexDirection: "column", alignItems: "center", gap: SPACE_2 }}>
                <View
                  testID={`${props.testID}-dot-${level().id === "" ? "default" : level().id}`}
                  style={{
                    width: EFFORT_DOT_SIZE,
                    height: EFFORT_DOT_SIZE,
                    borderRadius: EFFORT_DOT_SIZE / 2,
                    backgroundColor: active() ? ACCENT : SURFACE,
                    boxShadow: active() ? EFFORT_SELECTED_GLOW : EFFORT_IDLE_RING,
                  }}
                />
                <Text
                  style={{
                    fontSize: FONT_SM,
                    lineHeight: LH_SM,
                    color: INK_PRIMARY,
                    numberOfLines: 1,
                  }}
                >
                  {level().name ?? level().id}
                </Text>
              </View>
            </AppButton>
          );
        }}
      </Each>
    </View>
  );
}
