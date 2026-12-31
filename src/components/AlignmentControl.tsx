/**
 * 按钮区对齐方式控件：收起为当前对齐图标胶囊，点击横向展开成左/中/右/两端对齐 segmented，
 * 选中立即写入 store 并实时应用到编辑器。
 */
import type { JSX } from "nsh";
import { ExpandableSegmented, type ExpandableSegmentedOption } from "../../ui/ExpandableSegmented";
import type { EditorAlign } from "../store/base";
import { editorAlign, setEditorAlign } from "../store/ui";
import {
  GLYPH_ALIGN_CENTER,
  GLYPH_ALIGN_JUSTIFY,
  GLYPH_ALIGN_LEFT,
  GLYPH_ALIGN_RIGHT,
} from "./chrome-glyphs";

const ALIGN_OPTIONS: readonly ExpandableSegmentedOption[] = [
  { value: "left", label: "左对齐", glyph: GLYPH_ALIGN_LEFT, testID: "align-left" },
  { value: "center", label: "居中", glyph: GLYPH_ALIGN_CENTER, testID: "align-center" },
  { value: "right", label: "右对齐", glyph: GLYPH_ALIGN_RIGHT, testID: "align-right" },
  { value: "justify", label: "两端对齐", glyph: GLYPH_ALIGN_JUSTIFY, testID: "align-justify" },
];

export function AlignmentControl(): JSX.Element {
  return (
    <ExpandableSegmented
      testID="alignControl"
      accessibilityLabel="对齐方式"
      value={editorAlign()}
      options={ALIGN_OPTIONS}
      onChange={(value) => setEditorAlign(value as EditorAlign)}
    />
  );
}
