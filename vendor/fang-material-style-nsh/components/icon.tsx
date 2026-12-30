/** FdIcon — 基于 nsh Image 的统一 SVG 图标组件；图标资源随组件库打包，不依赖调用方路径。 */
import type { ImageAsset, JSX } from "nsh";
import { Image } from "nsh";
import { classNames } from "./class-names";
import chevronDownIcon from "./icons/chevron-down.svg";
import chevronLeftIcon from "./icons/chevron-left.svg";
import chevronRightIcon from "./icons/chevron-right.svg";
import fileArchiveIcon from "./icons/file-archive.svg";
import fileCodeIcon from "./icons/file-code.svg";
import fileImageIcon from "./icons/file-image.svg";
import fileTextIcon from "./icons/file-text.svg";
import fileIcon from "./icons/file.svg";
import folderIcon from "./icons/folder.svg";
import layoutGridIcon from "./icons/layout-grid.svg";
import listIcon from "./icons/list.svg";
import xIcon from "./icons/x.svg";
import menuIcon from "./icons/menu.svg";
import plusIcon from "./icons/plus.svg";

export type FdIconName =
  | "chevron-down" | "chevron-left" | "chevron-right"
  | "file-archive" | "file-code" | "file-image" | "file-text" | "file"
  | "folder" | "layout-grid" | "list" | "x" | "menu" | "plus";

const ICONS: Record<FdIconName, ImageAsset> = {
  "chevron-down": chevronDownIcon,
  "chevron-left": chevronLeftIcon,
  "chevron-right": chevronRightIcon,
  "file-archive": fileArchiveIcon,
  "file-code": fileCodeIcon,
  "file-image": fileImageIcon,
  "file-text": fileTextIcon,
  "file": fileIcon,
  "folder": folderIcon,
  "layout-grid": layoutGridIcon,
  "list": listIcon,
  "x": xIcon,
  "menu": menuIcon,
  "plus": plusIcon,
};

export interface FdIconProps {
  /** 图标名称，取自库内置的 Lucide 图标集。 */
  name: FdIconName;
  /** 无障碍名称；省略时作为装饰图标隐藏。 */
  label?: string;
  /** 附加布局或尺寸类名。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdIcon(props: FdIconProps): JSX.Element {
  return (
    <Image
      src={ICONS[props.name]}
      testID={props.testID}
      accessibilityLabel={props.label}
      accessibilityElementsHidden={props.label === undefined}
      class={classNames("flex-none size-(--fd-icon-md)", props.class)}
    />
  );
}
