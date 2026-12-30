/**
 * 项目统一的弹窗（AppDialog）与抽屉（AppDrawer）骨架：
 * - AppDialog：基于 nsh/base 的 Dialog（自带背板淡入、Escape 与点背板关闭、焦点圈定），
 *   面板绝对定位居中（left/top 按窗口尺寸计算，marginTop 随实测高调整），
 *   圆角 28、底 #2c2c2e、背板 rgba(0,0,0,0.4)、头部 24/32 字重 400 标题 + 36×36 正圆关闭钮。
 * - AppDrawer：基于 nsh/base 的 Sheet（自带右缘滑入滑出），默认宽 400、顶距 68（让开顶栏）、
 *   底 #1c1c1e、左圆角 28 右直角、60 高头部（15/20 字重 500 标题 + 36×36 关闭钮）、背板全透明。
 */
import { AnimatedValue, Easing, effect, signal, Text, View, windowSize } from "nsh";
import type { KeyEvent } from "nsh";
import type { JSX, StyleProp, ViewStyle } from "nsh";
import { Dialog, Sheet } from "nsh/base";
import { BORDER_EDGE, DARK_PANEL_BORDER, isLightPalette } from "./ui-tokens";
import { AppButton, IconButton } from "./ui-buttons";
import {
  BORDER_DIVIDER,
  DIALOG_ACTION_PB,
  DIALOG_ACTION_PT,
  DIALOG_BACKDROP,
  DIALOG_BG,
  DIALOG_HEAD_H,
  DIALOG_HEAD_PB,
  DIALOG_HEAD_PT,
  DIALOG_PAD_X,
  DIALOG_RADIUS,
  DIALOG_TITLE_LH,
  DIALOG_TITLE_SIZE,
  DIALOG_TITLE_WEIGHT,
  DRAWER_HEAD_H,
  DRAWER_TITLE_LH,
  DRAWER_TITLE_SIZE,
  DRAWER_TOP,
  DRAWER_W,
  FONT_LG,
  HAIRLINE_W,
  INK_PRIMARY,
  INK_SECONDARY,
  SHADOW_DIALOG,
  SHADOW_DRAWER_RIGHT,
  SPACE_3,
  SPACE_4,
  SPACE_5,
  SURFACE_PANEL,
} from "./ui-tokens";

export interface DialogActionSpec {
  testID?: string;
  label: string;
  variant?: "text" | "filled" | "danger";
  disabled?: boolean;
  onPress: () => void;
}

export interface AppDialogProps {
  /** 是否打开。 */
  open: boolean;
  /** 标题。 */
  title?: string;
  /** 弹窗面板的 testID（app.shows / app.layout 直接命中面板本身）。 */
  testID?: string;
  /** 无障碍名称。 */
  accessibilityLabel?: string;
  /** 固定宽度。 */
  width?: number;
  /** 固定高：给了就精确按它定高并居中；不给则按内容自适应并用实测高度居中。 */
  height?: number;
  /** 内容区撑满面板剩余高度（定高弹窗/内滚列表用）。 */
  fill?: boolean;
  /** 组件配置字段。 */
  showClose?: boolean;
  /** 组件配置字段。 */
  closeTestID?: string;
  /** 组件配置字段。 */
  closeLabel?: string;
  /** 组件配置字段。 */
  closeOnBackdropPress?: boolean;
  /** 组件配置字段。 */
  closeOnEscape?: boolean;
  /** 底部动作行自定义节点（原版内嵌动作行请直接放在 children 末尾，不传 actions）。 */
  actions?: JSX.Element;
  /** 或用规格数组声明标准按钮（自动套用原版 40 高 text/filled 样式）。 */
  actionsSpec?: DialogActionSpec[];
  /** 组件配置字段。 */
  actionsDivider?: boolean;
  /** 正文区内距（默认左右 24）。 */
  contentStyle?: StyleProp<ViewStyle>;
  /** 标题头样式覆盖（默认 76 高；原版 medium 弹窗传 60 高、底内距 0）。 */
  headerStyle?: StyleProp<ViewStyle>;
  /** 组件配置字段。 */
  footerSpacer?: boolean;
  /** 组件配置字段。 */
  style?: StyleProp<ViewStyle>;
  /** 组件配置字段。 */
  backdropStyle?: StyleProp<ViewStyle>;
  /** 内容。 */
  children?: JSX.Element;
  /** 关闭回调。 */
  onClose: () => void;
}

/** 当前挂载中的 AppDialog 令牌栈（只增删、不渲染 UI）：供 BoardSheet 等底层浮层判断上方是否有对话框压着。 */
const openDialogTokens: object[] = [];

/** 是否还有 AppDialog 处于挂载状态（调查板弹窗打开时按 Escape 不应连带关闭调查板）。 */
export function hasOpenAppDialog(): boolean {
  return openDialogTokens.length > 0;
}

export function AppDialog(props: AppDialogProps): JSX.Element {
  const measuredH = signal<number | null>(null);
  // 登记在打开弹窗栈中：底层外壳（如调查板 BoardSheet）据此判断上方是否还压着对话框，避免 Esc 一次连关两层。
  const token = {};
  effect(() => {
    openDialogTokens.push(token);
    return () => {
      const index = openDialogTokens.indexOf(token);
      if (index >= 0) openDialogTokens.splice(index, 1);
    };
  });
  const width = props.width ?? 560;
  const height = (): number => props.height ?? measuredH() ?? (props.title !== undefined ? 400 : 320);

  return (
    <Dialog
      open={props.open}
      animation="fade"
      accessibilityLabel={props.accessibilityLabel ?? props.title ?? ""}
      backdropStyle={[{ backgroundColor: DIALOG_BACKDROP }, props.backdropStyle]}
      closeOnEscape={props.closeOnEscape ?? true}
      closeOnBackdropPress={props.closeOnBackdropPress ?? true}
      onOpenChange={(e: { open: boolean; reason?: string }) => {
        // 忽略 inputChange（原生输入受控值变化触发的非关闭回调），只在真关闭原因时关弹窗。
        if (!e.open && e.reason !== "inputChange") props.onClose();
      }}
      style={ {
        padding: 0,
        margin: 0,
        backgroundColor: "transparent",
        borderRadius: 0,
      } }
    >
      <View
        testID={props.testID}
        onLayout={(e: { bounds: { size: { width: number; height: number } } }) => {
          if (props.height === undefined) {
            const h = Math.round(e.bounds.size.height);
            if (h > 0 && measuredH() !== h) measuredH.set(h);
          }
        } }
        style={[
          {
            position: "absolute",
            left: Math.round((windowSize().width - width) / 2),
            top: Math.round((windowSize().height - height()) / 2),
            width,
            ...(props.height !== undefined ? { height: props.height, minHeight: props.height } : {}),
            backgroundColor: DIALOG_BG,
            borderRadius: DIALOG_RADIUS,
            borderWidth: 1,
            borderColor: isLightPalette() ? BORDER_EDGE : DARK_PANEL_BORDER,
            padding: 0,
            overflow: "hidden",
            boxShadow: SHADOW_DIALOG,
            flexDirection: "column",
          },
          props.style,
        ]}
      >
        {props.title !== undefined && props.title !== "" ? (
          <View
            style={[
              {
                height: DIALOG_HEAD_H,
                minHeight: DIALOG_HEAD_H,
                paddingTop: DIALOG_HEAD_PT,
                paddingBottom: DIALOG_HEAD_PB,
                paddingHorizontal: DIALOG_PAD_X,
                flexDirection: "row",
                alignItems: "center",
                gap: SPACE_4,
                flexShrink: 0,
              },
              props.headerStyle,
            ]}
          >
            <Text
              style={ {
                flex: 1,
                minWidth: 0,
                fontSize: DIALOG_TITLE_SIZE,
                lineHeight: DIALOG_TITLE_LH,
                fontWeight: DIALOG_TITLE_WEIGHT,
                color: INK_PRIMARY,
                numberOfLines: 1,
              } }
            >
              {props.title}
            </Text>
            <If when={props.showClose !== false}>
              <IconButton
                testID={props.closeTestID}
                accessibilityLabel={props.closeLabel ?? "关闭"}
                size={28}
                glyph="✕"
                glyphSize={FONT_LG}
                glyphColor={INK_SECONDARY}
                style={{ boxShadow: [{ x: 0, y: 0, blur: 0, spread: 1, color: "rgba(242,242,243,0.45)", inset: true }] }}
                onPress={props.onClose}
              />
            </If>
          </View>
        ) : props.showClose !== false ? (
          <View
            style={ {
              position: "absolute",
              right: SPACE_4,
              top: SPACE_4,
              zIndex: 3,
              flexDirection: "row",
            } }
          >
            <IconButton
              testID={props.closeTestID}
              accessibilityLabel={props.closeLabel ?? "关闭"}
              size={28}
              glyph="✕"
              glyphSize={FONT_LG}
              glyphColor={INK_SECONDARY}
              onPress={props.onClose}
            />
          </View>
        ) : null}

        <View
          style={[
            {
              paddingHorizontal: DIALOG_PAD_X,
              flexDirection: "column",
              ...((props.height !== undefined || props.fill) ? { flex: 1, minHeight: 0 } : {}),
            },
            props.contentStyle,
          ]}
        >
          {props.children}
        </View>

        {props.footerSpacer === true
          ? <View style={{ height: 48, flexShrink: 0 }} />
          : null}
        {props.actions !== undefined || (props.actionsSpec !== undefined && props.actionsSpec.length > 0) ? (
          <View
            style={ {
              paddingTop: DIALOG_ACTION_PT,
              paddingBottom: DIALOG_ACTION_PB,
              paddingHorizontal: DIALOG_PAD_X,
              flexDirection: "row",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: SPACE_3,
              flexShrink: 0,
              ...(props.actionsDivider ? { borderTopWidth: HAIRLINE_W, borderTopColor: BORDER_DIVIDER } : {}),
            } }
          >
            {props.actions}
            <Each of={props.actionsSpec ?? []} key={(a: DialogActionSpec) => a.testID ?? a.label}>
              {(a: () => DialogActionSpec) => (
                <AppButton
                  testID={a().testID}
                  accessibilityLabel={a().label}
                  variant={a().variant ?? "text"}
                  height={28}
                  paddingHorizontal={a().variant === "filled" || a().variant === "danger" ? 12 : 8}
                  fontSize={13}
                  lineHeight={18}
                  fontWeight={400}
                  textColor={a().variant === "text" || a().variant === undefined ? INK_PRIMARY : undefined}
                  disabled={a().disabled}
                  onPress={a().onPress}
                >
                  {a().label}
                </AppButton>
              )}
            </Each>
          </View>
        ) : null}
      </View>
    </Dialog>
  );
}

export interface AppDrawerProps {
  /** 是否打开。 */
  open: boolean;
  /** 标题。 */
  title: string;
  /** 关闭回调。 */
  onClose: () => void;
  /** 测试定位标识。 */
  testID?: string;
  /** 组件配置字段。 */
  bodyTestID?: string;
  /** 组件配置字段。 */
  closeTestID?: string;
  /** 组件配置字段。 */
  closeLabel?: string;
  /** 固定宽度。 */
  width?: number;
  /** 背板颜色：原版抽屉背板全透明 rgba(0,0,0,0)（编辑器在抽屉后面仍清晰可见）。 */
  backdropColor?: string;
  /** 组件配置字段。 */
  contentStyle?: StyleProp<ViewStyle>;
  /** 内容。 */
  children?: JSX.Element;
  /** 组件配置字段。 */
  footer?: JSX.Element;
}



export function AppDrawer(props: AppDrawerProps): JSX.Element {
  const width = props.width ?? DRAWER_W;
  // 入场对应原版 fd-drawer-slide-in：translateX(28px)→0 + opacity 0→1，240ms cubic-bezier(0.2,0,0,1)。
  const enterSlide = new AnimatedValue(28);
  const enterOpacity = new AnimatedValue(0);
  void enterSlide.timing(0, { duration: 240, easing: Easing.bezier(0.2, 0, 0, 1) });
  void enterOpacity.timing(1, { duration: 240, easing: Easing.bezier(0.2, 0, 0, 1) });
  return (
    <Sheet
      open={props.open}
      side="right"
      accessibilityLabel={props.title}
      closeOnEscape
      closeOnBackdropPress
      closeOnSwipe={false}
      onOpenChange={(e: { open: boolean; reason?: string }) => {
        // 忽略 inputChange（原生输入受控值变化触发的非关闭回调），只在真关闭原因时关弹窗。
        if (!e.open && e.reason !== "inputChange") props.onClose();
      }}
      backdropStyle={ { backgroundColor: props.backdropColor ?? "rgba(0,0,0,0)" } }
      popupStyle={ {
        width,
        marginTop: DRAWER_TOP,
        marginBottom: 0,
        backgroundColor: SURFACE_PANEL,
        borderTopLeftRadius: 28,
        borderBottomLeftRadius: 28,
        borderTopRightRadius: 0,
        borderBottomRightRadius: 0,
        padding: 0,
        boxShadow: SHADOW_DRAWER_RIGHT,
      } }
    >
      <View
        testID={props.testID}
        style={ { width: "100%", flex: 1, minHeight: 0, flexDirection: "column" } }
      >
        <View
          style={ {
            height: DRAWER_HEAD_H,
            minHeight: DRAWER_HEAD_H,
            paddingTop: SPACE_5,
            paddingBottom: SPACE_3,
            paddingHorizontal: SPACE_5,
            flexDirection: "row",
            alignItems: "center",
            gap: SPACE_3,
          } }
        >
          <Text
            style={ {
              flex: 1,
              minWidth: 0,
              fontSize: DRAWER_TITLE_SIZE,
              lineHeight: DRAWER_TITLE_LH,
              fontWeight: 400,
              color: INK_PRIMARY,
              numberOfLines: 1,
            } }
          >
            {props.title}
          </Text>
          <IconButton
            testID={props.closeTestID}
            accessibilityLabel={props.closeLabel ?? "关闭"}
            size={28}
            glyph="✕"
            glyphSize={15}
            glyphColor={INK_SECONDARY}
            onPress={props.onClose}
          />
        </View>
        <View
          testID={props.bodyTestID}
          style={[
            {
              flex: 1,
              minHeight: 0,
              paddingLeft: SPACE_5,
              paddingRight: SPACE_5,
              paddingBottom: SPACE_5,
              flexDirection: "column",
            },
            props.contentStyle,
          ]}
        >
          {props.children}
        </View>
        {props.footer !== undefined ? (
          <View
            style={ {
              paddingHorizontal: SPACE_5,
              paddingVertical: SPACE_4,
              borderTopWidth: HAIRLINE_W,
              borderTopColor: BORDER_DIVIDER,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: SPACE_3,
            } }
          >
            {props.footer}
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}
