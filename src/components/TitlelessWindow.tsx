/**
 * 统一无标题窗口：与设置页同风格的无标题独立窗口。
 * 结构：80px 可拖拽标题区（标题距顶 24px + 应用自绘关闭钮）+ 内容区；默认内边距左右 24、上 4、下 24，文件选择等整页内容可 flush 铺满。
 * 用 windows.open 在原生层创建独立窗口，因此弹窗组件可保留各自的本地状态与位置。
 */
import type { JSX } from "nsh";
import { Scroll, Text, View, effect, untracked } from "nsh";
import { Window } from "nsh/desktop";
import type { WindowRef } from "nsh/desktop";
import { IconButton } from "./ui-buttons";
import {
  BG_PAGE,
  BORDER_EDGE,
  DARK_PANEL_BORDER,
  DIALOG_WINDOW_BORDER_INSET,
  DIALOG_WINDOW_BORDER_RADIUS,
  isLightPalette,
  INK_PRIMARY,
  INK_SECONDARY,
  PAGE_TITLE_FONT,
  PAGE_TITLE_LH,
  PAGE_TITLE_WEIGHT,
  SPACE_4,
  UI_FONT,
} from "./ui-tokens";

const TITLELESS_TITLE_BAR = {
  style: "hidden" as const,
  controls: "app" as const,
};

export interface TitlelessWindowProps {
  id: string;
  title: string;
  open?: boolean;
  testID?: string;
  titleTestID?: string;
  closeTestID?: string;
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
  scroll?: boolean;
  flush?: boolean;
  titleDivider?: boolean;
  onClose: () => void;
  children?: JSX.Element;
}

function WindowContent(props: {
  id: string;
  title: string;
  testID?: string;
  titleTestID?: string;
  closeTestID?: string;
  scroll: boolean;
  flush: boolean;
  titleDivider: boolean;
  onClose: () => void;
  children?: JSX.Element;
}): JSX.Element {
  const body = (
    <View style={{ width: "100%", flexDirection: "column", gap: SPACE_4, minWidth: 0, minHeight: props.scroll ? undefined : 0, flex: props.scroll ? undefined : 1 }}>
      {props.children}
    </View>
  );
  return (
    <View
      testID={props.testID}
      class="h-full flex-1 flex-col min-h-0 min-w-0 text-fd-color-on-surface"
      style={{ position: "relative", backgroundColor: BG_PAGE }}
    >
      <View
        testID={props.testID === undefined ? undefined : props.testID + "Header"}
        desktop={{ windowDrag: true }}
        style={{
          height: 80,
          minHeight: 80,
          paddingLeft: 24,
          paddingRight: 24,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          borderBottomWidth: props.titleDivider ? 0.5 : 0,
          borderBottomColor: props.titleDivider ? BORDER_EDGE : "transparent",
          flexShrink: 0,
        }}
      >
        <Text
          testID={props.titleTestID ?? (props.testID === undefined ? undefined : props.testID + "Title")}
          style={{
            flex: 1,
            minWidth: 0,
            fontFamily: UI_FONT,
            fontSize: PAGE_TITLE_FONT,
            lineHeight: PAGE_TITLE_LH,
            fontWeight: PAGE_TITLE_WEIGHT,
            color: INK_PRIMARY,
            numberOfLines: 1,
          }}
        >
          {props.title}
        </Text>
        <IconButton
          testID={props.closeTestID ?? (props.testID === undefined ? "dialogClose" : props.testID + "Close")}
          accessibilityLabel="关闭"
          size={28}
          glyph="✕"
          glyphSize={15}
          glyphColor={INK_SECONDARY}
          onPress={props.onClose}
        />
      </View>
      <View
        style={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          flexDirection: "column",
          overflow: "hidden",
          paddingLeft: props.flush ? 0 : 24,
          paddingRight: props.flush ? 0 : 24,
          paddingTop: props.flush ? 0 : SPACE_4,
          paddingBottom: props.flush ? 0 : 24,
        }}
      >
        {props.scroll
          ? (
              <Scroll testID={props.testID === undefined ? undefined : props.testID + "Body"} style={{ flex: 1, minHeight: 0, width: "100%" }}>
                {body}
              </Scroll>
            )
          : body}
      </View>
      <View
        testID={props.testID === undefined ? undefined : props.testID + "WindowBorder"}
        style={{
          position: "absolute",
          left: DIALOG_WINDOW_BORDER_INSET,
          top: DIALOG_WINDOW_BORDER_INSET,
          right: DIALOG_WINDOW_BORDER_INSET,
          bottom: DIALOG_WINDOW_BORDER_INSET,
          // 日间原生窗口已沿圆角遮罩画好唯一细框线，内叠 1px 框会形成双圈；深色原生线太淡，保留内缩单框线。
          borderWidth: isLightPalette() ? 0 : 1,
          borderColor: isLightPalette() ? BORDER_EDGE : DARK_PANEL_BORDER,
          borderRadius: DIALOG_WINDOW_BORDER_RADIUS,
          pointerEvents: "none",
          zIndex: 80,
        }}
      />
    </View>
  );
}

export function TitlelessWindow(props: TitlelessWindowProps): JSX.Element {
  let ref: WindowRef | null = null;
  effect(() => {
    const open = props.open ?? true;
    if (!open) return;
    const title = untracked(() => props.title);
    const id = untracked(() => props.id);
    ref = Window.open(
      () => (
        <WindowContent
          id={id}
          title={title}
          testID={untracked(() => props.testID)}
          titleTestID={untracked(() => props.titleTestID)}
          closeTestID={untracked(() => props.closeTestID)}
          scroll={untracked(() => props.scroll !== false)}
          flush={untracked(() => props.flush === true)}
          titleDivider={untracked(() => props.titleDivider === true)}
          onClose={() => props.onClose()}
        >
          {untracked(() => props.children)}
        </WindowContent>
      ),
      {
        id,
        title,
        titleBar: TITLELESS_TITLE_BAR,
        defaultSize: {
          width: untracked(() => props.width ?? 560),
          height: untracked(() => props.height ?? 480),
        },
        minSize: {
          width: untracked(() => props.minWidth ?? 420),
          height: untracked(() => props.minHeight ?? 280),
        },
        defaultPosition: "parentCenter",
        parent: "main",
        closeOnEscape: false,
      },
    );
    return () => {
      if (ref !== null) {
        const current = ref;
        ref = null;
        current.close();
      }
    };
  });
  effect(() => {
    const h = props.height;
    if (h === undefined || h <= 0) return;
    const current = ref;
    if (current !== null) {
      try { current.setBounds({ size: { height: h }, animated: false }); } catch { /* 窗口关闭中忽略 */ }
    }
  });
  return <></>;
}
