/**
 * 分段选择的薄封装：全部外观与交互交给组件库 FdSegmented。
 * 保留原调用方的 valueOf 访问器签名，内部按受控值传给 FdSegmented。
 */
import type { JSX } from "nsh";
import { FdSegmented } from "fang-material-style-nsh";

export interface SegmentOptionItem {
  value: string;
  label: string;
  testID?: string;
}

export interface CompactSegmentedProps {
  /** 组件配置字段。 */
  options: readonly SegmentOptionItem[];
  /** 访问器形式传入当前值，保证在 JSX 内读取时建立响应式依赖。 */
  valueOf: () => string;
  /** 组件配置字段。 */
  onChange: (event: { value: string }) => void;
  /** 测试定位标识。 */
  testID?: string;
  /** 是否禁用。 */
  disabled?: boolean;
}

export function CompactSegmented(props: CompactSegmentedProps): JSX.Element {
  return (
    <FdSegmented
      testID={props.testID}
      label={props.testID ?? "选项"}
      compact
      disabled={props.disabled === true}
      options={props.options}
      value={props.valueOf()}
      onChange={({ value }) => props.onChange({ value })}
    />
  );
}
