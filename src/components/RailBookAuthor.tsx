/**
 * 书目作者副标题：独立组件，放在书目行下方，不影响标题行 logo 与按钮布局。
 */
import type { JSX } from "nsh";
import { Text, View } from "nsh";
import { SERIF_FONT } from "./serif-font";
import {
  RAIL_BOOK_AUTHOR_H,
  RAIL_BOOK_TITLE_INSET,
  RAIL_ROW_PR,
  railLevelFontSize,
  railLevelLineHeight,
} from "./rail-layout";
import { INK_TERTIARY } from "./ui-tokens";

export interface RailBookAuthorProps {
  author: () => string;
}

export function RailBookAuthor(props: RailBookAuthorProps): JSX.Element {
  return (
    <View
      testID="railBookAuthorRow"
      style={{
        width: "100%",
        minWidth: 0,
        height: RAIL_BOOK_AUTHOR_H,
        paddingLeft: RAIL_BOOK_TITLE_INSET,
        paddingRight: RAIL_ROW_PR,
        justifyContent: "center",
        marginBottom: 4,
        flexShrink: 0,
      }}
    >
      <Text
        testID="railBookAuthor"
        style={{
          fontFamily: SERIF_FONT,
          numberOfLines: 1,
          textOverflow: "ellipsis",
          fontSize: railLevelFontSize(1),
          lineHeight: railLevelLineHeight(1),
          fontWeight: 400,
          color: INK_TERTIARY,
        }}
      >
        {"作者：" + props.author()}
      </Text>
    </View>
  );
}
