/**
 * 标题横条定位轨：渲染在居中文本列之外的左侧外缘，点击通过渲染层 reveal 桥滚动到对应子标题，不依赖任何 Input。
 */
import type { JSX } from "nsh";
import { View, reduceMotion, signal } from "nsh";
import { workspaceBlockList } from "../store/book";
import { workspaceHeadingReveal } from "./rendered-markdown";
import {
  ACCENT,
  HEADING_BAR_ACTIVE_SCALE,
  HEADING_BAR_H,
  HEADING_BAR_HOVER_SCALE,
  HEADING_BAR_REST_SCALE,
  HEADING_BAR_TRANSITION_MS,
  HEADING_BAR_W,
  HEADING_RAIL_FRAME_W,
  HEADING_RAIL_INSET,
  HEADING_RAIL_LEFT,
  HEADING_RAIL_MAX_H,
  HEADING_RAIL_PITCH,
  workspaceLevelColor,
} from "./ui-tokens";

interface RailHeading {
  nodeId: string;
  text: string;
  level: number;
  idx: number;
}

export function WorkspaceHeadingRail(props: { leftGutterWidth: () => number }): JSX.Element {
  const activeHeading = signal("");
  const hoveredHeading = signal("");
  const headings = (): RailHeading[] =>
    workspaceBlockList()
      .filter((b) => b.kind === "title")
      .map((b, idx) => ({ nodeId: b.nodeId, text: b.text, level: b.level, idx }));
  const showRail = (): boolean =>
    headings().length >= 2 && props.leftGutterWidth() >= HEADING_RAIL_LEFT + HEADING_RAIL_FRAME_W;

  const jumpTo = (nodeId: string): void => {
    activeHeading.set(nodeId);
    workspaceHeadingReveal.current?.(nodeId);
  };

  return (
    <If when={showRail()}>
      <View
        style={{
          position: "absolute",
          left: HEADING_RAIL_LEFT,
          top: 0,
          bottom: 0,
          width: HEADING_RAIL_FRAME_W,
          justifyContent: "center",
          pointerEvents: "box-none",
          zIndex: 30,
        }}
      >
        <View
          testID="workspaceHeadingRail"
          role="group"
          accessibilityLabel="标题快速定位"
          style={{ position: "relative", width: HEADING_RAIL_FRAME_W, height: Math.min(HEADING_RAIL_MAX_H, headings().length * HEADING_RAIL_PITCH + HEADING_RAIL_INSET * 2) }}
        >
          <Each of={headings()} key={(h: RailHeading) => h.nodeId}>
            {(h: any) => {
              const id = () => String(h().nodeId);
              const scale = (): number => {
                if (activeHeading() === id()) return HEADING_BAR_ACTIVE_SCALE;
                if (hoveredHeading() === id()) return HEADING_BAR_HOVER_SCALE;
                return HEADING_BAR_REST_SCALE;
              };
              return (
                <View
                  testID={`headingBar-${id()}`}
                  role="button"
                  accessibilityLabel={`跳转到标题 ${h().text}`}
                  accessibilityState={{ selected: activeHeading() === id() }}
                  onPress={() => jumpTo(id())}
                  onMouseEnter={() => hoveredHeading.set(id())}
                  onMouseLeave={() => hoveredHeading.set("")}
                  focusVisibleStyle={{ outlineWidth: 1, outlineColor: ACCENT, outlineOffset: 1 }}
                  style={{
                    position: "absolute",
                    left: 0,
                    top: h().idx * HEADING_RAIL_PITCH + (HEADING_RAIL_INSET - HEADING_RAIL_PITCH / 2),
                    width: HEADING_RAIL_FRAME_W,
                    height: HEADING_RAIL_PITCH,
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  <View
                    testID={`headingBarLine-${id()}`}
                    style={{
                      width: HEADING_BAR_W,
                      height: HEADING_BAR_H,
                      borderRadius: 999,
                      backgroundColor: workspaceLevelColor(h().level),
                      opacity: activeHeading() === id() ? 1 : 0.65,
                      transform: [{ scaleX: scale() }],
                      transformOrigin: "left center",
                      transitionProperty: "transform, opacity, background-color",
                      transitionDuration: reduceMotion() ? 0 : HEADING_BAR_TRANSITION_MS,
                      transitionTimingFunction: "ease",
                      pointerEvents: "none",
                    }}
                  />
                </View>
              );
            }}
          </Each>
        </View>
      </View>
    </If>
  );
}