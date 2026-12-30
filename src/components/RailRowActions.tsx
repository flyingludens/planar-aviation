/**
 * 目录行尾操作：重命名、删除、在其下新建下一级。目录条目与根书目共用同一套按钮。
 */
import type { JSX } from "nsh";
import { Image, View } from "nsh";
import { Button } from "nsh/base";
import { tipNode } from "./ui-buttons";
import { glyphUri, GLYPH_PLUS, GLYPH_RENAME, GLYPH_TRASH } from "./chrome-glyphs";
import {
  RAIL_HOVER_ACT_GAP,
  RAIL_HOVER_ACT_ICON,
  RAIL_HOVER_ACT_SIZE,
} from "./rail-layout";
import { FILL_SELECTED, INK_SECONDARY, RADIUS_PILL, STATE_TRANSITION } from "./ui-tokens";

export interface RailRowActionsProps {
  visible: () => boolean;
  height: number;
  buttonSize?: number;
  iconSize?: number;
  gap?: number;
  showRename?: boolean;
  showRemove?: boolean;
  renameTestID?: string;
  removeTestID?: string;
  addTestID: string;
  renameLabel?: string;
  removeLabel?: string;
  addLabel: string;
  onRename?: () => void;
  onRemove?: () => void;
  onAdd: () => void;
}

export function RailRowActions(props: RailRowActionsProps): JSX.Element {
  const buttonSize = (): number => props.buttonSize ?? RAIL_HOVER_ACT_SIZE;
  const iconSize = (): number => props.iconSize ?? RAIL_HOVER_ACT_ICON;
  const gap = (): number => props.gap ?? RAIL_HOVER_ACT_GAP;
  const hasRename = (): boolean => props.showRename !== false && props.renameTestID !== undefined && props.onRename !== undefined;
  const hasRemove = (): boolean => props.showRemove !== false && props.removeTestID !== undefined && props.onRemove !== undefined;
  const buttonCount = (): number => 1 + (hasRename() ? 1 : 0) + (hasRemove() ? 1 : 0);
  const reservedWidth = (): number => buttonCount() * buttonSize() + Math.max(0, buttonCount() - 1) * gap();
  const actionButton = (
    testID: string,
    label: string,
    glyph: string,
    onPress: () => void,
    hitSlop?: { top: number; bottom: number; left: number; right: number },
  ): JSX.Element => (
    <Button
      testID={testID}
      accessibilityLabel={label}
      tooltip={tipNode(label, "bottom")}
      hitSlop={hitSlop}
      onPress={onPress}
      style={{
        width: buttonSize(),
        height: buttonSize(),
        minWidth: buttonSize(),
        minHeight: buttonSize(),
        padding: 0,
        borderWidth: 0,
        borderRadius: RADIUS_PILL,
        backgroundColor: "transparent",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        cursor: "pointer",
        ...STATE_TRANSITION,
      }}
      hoverStyle={{ backgroundColor: FILL_SELECTED }}
    >
      <Image accessibilityElementsHidden src={glyphUri(glyph, INK_SECONDARY, 1.6)} style={{ width: iconSize(), height: iconSize() }} />
    </Button>
  );

  return (
    <View
      style={{
        width: reservedWidth(),
        height: props.height,
        flexShrink: 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        gap: gap(),
      }}
    >
      <If when={props.visible()}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: gap() }}>
          <If when={hasRename()}>
            {actionButton(
              props.renameTestID ?? "",
              props.renameLabel ?? "",
              GLYPH_RENAME,
              () => props.onRename?.(),
            )}
          </If>
          <If when={hasRemove()}>
            {actionButton(
              props.removeTestID ?? "",
              props.removeLabel ?? "",
              GLYPH_TRASH,
              () => props.onRemove?.(),
            )}
          </If>
          {actionButton(
            props.addTestID,
            props.addLabel,
            GLYPH_PLUS,
            props.onAdd,
            { top: 4, bottom: 4, left: 2, right: 2 },
          )}
        </View>
      </If>
    </View>
  );
}
