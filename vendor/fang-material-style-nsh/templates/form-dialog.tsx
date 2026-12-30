/**
 * FdFormDialog — 表单 / 确认弹窗模板（组合 FdDialog + FdButton，统一动作契约）。
 *
 * 契约来自各项目手写表单弹窗的共识：
 * - 底部走 FdDialog 自带 actions 槽（固定底栏，不混在正文里）；
 * - 左端 leftActions 放辅助跳出动作（测试连接/打开目录），右端依次是取消(text)、确认(filled 最右)；
 * - busy 同时禁用取消与确认并切换 busyLabel，防重复提交；
 * - error 画在正文顶部（字段内部提示由 FdFormField 负责），不在弹窗外的页面顶部另画一条。
 */
import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { FdButton } from "../components/button";
import { FdDialog, type FdDialogSize } from "../components/dialog";
import { classNames } from "../components/class-names";
import { subTestID } from "./sub-test-id";

export interface FdFormDialogProps {
  /** 是否打开弹层。 */
  open?: boolean;
  /** 标题文案。 */
  title?: string;
  /** 尺寸档位。 */
  size?: FdDialogSize;
  /** 关闭按钮的无障碍文案。 */
  closeLabel?: string;
  /** 关闭动作回调。 */
  onClose?: () => void;
  /** 取消按钮文案，默认「取消」。 */
  cancelLabel?: string;
  /** 主按钮文案，默认「保存」。 */
  submitLabel?: string;
  /** 提交中状态：两个按钮都禁用，主按钮显示 busyLabel（若提供）。 */
  busy?: boolean;
  /** 忙碌时主按钮显示的文案。 */
  busyLabel?: string;
  /** 额外地禁用主按钮（如必填名称为空）。 */
  submitDisabled?: boolean;
  /** 取消回调；不传时调用 onClose。 */
  onCancel?: () => void;
  /** 提交动作回调。 */
  onSubmit?: () => void;
  /** 弹窗正文顶部的表单级错误摘要（红色 body 字）。 */
  error?: string;
  /** 左下角辅助动作（测试连接等）。 */
  leftActions?: JSX.Element;
  /** 正文是否占满弹层剩余高度。 */
  fill?: boolean;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdFormDialog(props: FdFormDialogProps): JSX.Element {
  const handleCancel = (): void => {
    if (props.onCancel !== undefined) props.onCancel();
    else props.onClose?.();
  };
  return (
    <FdDialog
      open={props.open}
      title={props.title}
      size={props.size}
      closeLabel={props.closeLabel}
      onClose={props.onClose}
      fill={props.fill}
      testID={props.testID}
      class={props.class}
      actions={(
        <View class="w-full flex-row items-center gap-(--fd-space-8) min-w-0">
          {props.leftActions}
          <View class="ml-auto flex-none flex-row items-center gap-(--fd-space-8)">
            <FdButton
              testID={subTestID(props.testID, "Cancel")}
              variant="text"
              disabled={props.busy}
              onPress={handleCancel}
            >
              {props.cancelLabel ?? "取消"}
            </FdButton>
            <FdButton
              testID={subTestID(props.testID, "Submit")}
              variant="filled"
              disabled={props.busy === true || props.submitDisabled === true}
              onPress={props.onSubmit}
            >
              {props.busy === true && props.busyLabel !== undefined ? props.busyLabel : props.submitLabel ?? "保存"}
            </FdButton>
          </View>
        </View>
      )}
    >
      <View class={classNames("flex-col gap-(--fd-space-12) min-w-0", props.fill === true ? "flex-1 min-h-0" : "")}>
        {props.error !== undefined && props.error !== ""
          ? (
              <Text
                style={{ fontWeight: token("fd-type-body-weight") }}
                class="text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-error"
              >
                {props.error}
              </Text>
            )
          : null}
        {props.children}
      </View>
    </FdDialog>
  );
}
