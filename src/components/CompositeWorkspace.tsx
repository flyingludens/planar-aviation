/**
 * 工作区多级分块视图：选中目录条目含子条目时，标题用原生 <Text> 按层级字号显示（字色与正文一致），
 * 每个节点正文用独立多行 <Input> 直接读写自己的 text；标题数足够时可在主页面左侧外缘显示横条定位轨。
 */
import type { JSX, ViewRef } from "nsh";
import { Scroll, Text, View, cleanup, reduceMotion, signal } from "nsh";
import { Input } from "nsh/base";
import { editorAlign, typography, updateNodeText, workspaceBlockList } from "../store";
import {
  ACCENT,
  INK_PRIMARY,
  SPACE_2,
  SPACE_3,
  SPACE_6,
  UI_FONT,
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
  workspaceLevelFontSize,
  workspaceLevelLineHeight,
  SELECTION_BG,
} from "./ui-tokens";

interface RailHeading {
  nodeId: string;
  text: string;
  level: number;
  idx: number;
}

// 同一编辑器内，标题外框 ref 由分块视图注册、由左侧外缘横条轨读取 reveal；分块视图卸载时清空。
const headingBoxes = new Map<string, ViewRef>();

export function CompositeWorkspace(): JSX.Element {
  const heights = signal<Record<string, number>>({});
  cleanup(() => { headingBoxes.clear(); });
  const bodyLineH = (): number => typography().fontSize * typography().lineHeight;

  return (
    <View testID="workspaceComposite" style={{ position: "relative", flex: 1, minHeight: 0, minWidth: 0 }}>
      <Scroll testID="workspaceScroll" style={{ flex: 1, minHeight: 0, minWidth: 0 }}>
        <View
          style={{
            paddingLeft: 0,
            paddingRight: 11,
            paddingTop: SPACE_2,
            paddingBottom: SPACE_6,
            flexDirection: "column",
            gap: SPACE_2,
          }}
        >
          <Each of={workspaceBlockList()} key={(b: { kind: string; nodeId: string }) => `${b.kind}-${b.nodeId}`}>
            {(b: any) => {
              const kind = b().kind as string;
              const nodeId = String(b().nodeId);
              if (kind === "title") {
                const level = Number(b().level) || 1;
                return (
                  <View
                    ref={(node: ViewRef) => { if (node !== null && node !== undefined) headingBoxes.set(nodeId, node); }}
                    testID={`workspaceHeadingBox-${nodeId}`}
                    style={{ marginTop: SPACE_3, flexShrink: 0 }}
                  >
                    <Text
                      style={{
                        fontFamily: UI_FONT,
                        fontSize: workspaceLevelFontSize(level),
                        lineHeight: workspaceLevelLineHeight(level),
                        fontWeight: 400,
                        color: INK_PRIMARY,
                      }}
                    >
                      {b().text}
                    </Text>
                  </View>
                );
              }
              const estHeight = (): number => Math.max(bodyLineH(), b().text.split("\n").length * bodyLineH());
              const boxHeight = (): number => heights()[nodeId] ?? estHeight();
              return (
                <Input
                  testID={`workspaceBody-${nodeId}`}
                  multiline
                  scrollbar={false}
                  value={b().text}
                  onChange={(e: { value: string }) => updateNodeText(nodeId, e.value)}
                  onContentSizeChange={(e: { size: { width: number; height: number } }) => {
                    const nh = Math.max(bodyLineH(), e.size.height);
                    if (nh !== heights()[nodeId]) heights.set({ ...heights(), [nodeId]: nh });
                  }}
                  style={{
                    width: "100%",
                    flexShrink: 0,
                    height: boxHeight(),
                    minHeight: bodyLineH(),
                    fontSize: typography().fontSize,
                    lineHeight: bodyLineH(),
                    fontWeight: 400,
                    fontFamily: UI_FONT,
                    color: INK_PRIMARY,
                    textAlign: editorAlign(),
                    backgroundColor: "transparent",
                    borderWidth: 0,
                    borderRadius: 0,
                    paddingTop: 0,
                    paddingBottom: 0,
                    paddingLeft: 0,
                    paddingRight: 0,
                    caretColor: INK_PRIMARY,
                    selectionColor: SELECTION_BG,
                  }}
                />
              );
            }}
          </Each>
        </View>
      </Scroll>
    </View>
  );
}

/**
 * 标题横条定位轨：渲染在居中文本列之外的左侧外缘（紧贴主页面左侧），宽度足够时才显示，
 * 不占用也不推挤显示区正文宽度。尺寸与过渡参数取自 DSH TurnNavigator。
 */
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
    const box = headingBoxes.get(nodeId);
    if (box !== undefined) box.reveal({ vertical: "start", animated: !reduceMotion() });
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
