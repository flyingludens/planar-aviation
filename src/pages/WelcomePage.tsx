/**
 * 欢迎页（原版 src/client/panel/welcome.js WelcomePage + welcome.css.js + library.css.js .st-canvas）：
 * - 深底 #0b0b0c + 24px 网格暗点（rgba(242,242,243,0.14)，圆心在 12+24k）+ 鼠标周围 160px 圆点提亮；
 * - 鼠标在欢迎页任意位置（含按钮上方，冒泡触发 onMouseMove）移动时点亮 130px 半径汉字点阵 GlyphField，
 *   标题/拉丁名/导语/按钮组外扩 6px 内的汉字模糊 4px；移出欢迎页后 380ms 淡出并恢复圆点；
 * - 右下 38%×54% 红楔；版心 max-width 780、两侧 padding clamp(28, 6vw, 96)；
 * - 衬线「位面飞行」品牌字、斜体副标 Planar Aviation、导语、48 高朱红「开始你的旅程」与 40 高流光圆环「进入书架」（books.length > 0 时显示）；
 * - 有书时左上 36×36 返回钮（welcomeBack）。
 */
import type { JSX, ViewRef } from "nsh";
import { Image, Text, View, signal } from "nsh";
import { closeStart, markWelcomeSeen, openShelf, startOpen } from "../store/ui";
import { book, books, currentFolder, openBook } from "../store/book";
import { NewBookDialog } from "../components/NewBookDialog";
import { SERIF_FONT } from "../components/serif-font";
import { dotGridUri } from "../components/canvas-svgs";
import {
  glyphUri,
  GLYPH_BACK_ICON,
} from "../components/chrome-glyphs";
import { AppButton, IconButton } from "../components/ui-buttons";
import { GlyphField, setGlyphContentBoxes, setGlyphPointer } from "../components/GlyphField";
import type { GlyphBox } from "../components/GlyphField";
import { CanvasGlowDots } from "../components/CanvasGlowDots";
import {
  ACCENT,
  BG_PAGE,
  CANVAS_DOT_COLOR,
  CANVAS_GRID,
  FONT_XL,
  INK_PRIMARY,
  INK_SECONDARY,
  SPACE_3,
  SPACE_4,
  SPACE_5,
  SPACE_6,
  WELCOME_BACK_Z,
  INK_TERTIARY,
  WELCOME_GUTTER_MAX,
  WELCOME_GUTTER_MIN,
  WELCOME_GUTTER_VW,
  WELCOME_LATIN_LEADING,
  WELCOME_LATIN_MAX,
  WELCOME_LATIN_MIN,
  WELCOME_LATIN_NUDGE,
  WELCOME_LATIN_TRACKING,
  WELCOME_LATIN_VW,
  WELCOME_LEDE_LEADING,
  WELCOME_LEDE_MAX,
  WELCOME_LEDE_MIN,
  WELCOME_LEDE_VW,
  WELCOME_MAIN_Z,
  WELCOME_MEASURE,
  WELCOME_TITLE_LEADING,
  WELCOME_TITLE_MAX,
  WELCOME_TITLE_MIN,
  WELCOME_TITLE_TRACKING,
  WELCOME_TITLE_VW,
  welcomeGutter,
} from "../components/ui-tokens";


function clamp(min: number, value: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function WelcomePage(): JSX.Element {
  const GLYPH_BACK = glyphUri(GLYPH_BACK_ICON, INK_TERTIARY, 1.6);
  const creating = signal(false);
  const pageW = signal(1280);
  const pageH = signal(804);

  const refs: Partial<Record<"title" | "latin" | "lede" | "actions", ViewRef>> = {};

  const measureBoxes = (): void => {
    const keys: Array<"title" | "latin" | "lede" | "actions"> = ["title", "latin", "lede", "actions"];
    const boxes: GlyphBox[] = [];
    let pending = 0;
    for (const k of keys) {
      const node = refs[k];
      if (node === undefined) continue;
      pending += 1;
      void node.measure().then((m) => {
        pending -= 1;
        if (m !== null) {
          const bw = m.bounds.size?.width ?? (m.bounds as unknown as { width: number }).width;
          const bh = m.bounds.size?.height ?? (m.bounds as unknown as { height: number }).height;
          if (Number.isFinite(bw) && Number.isFinite(bh)) {
            boxes.push({ x: m.pagePosition.x, y: m.pagePosition.y, width: bw, height: bh });
          }
        }
        if (pending === 0) setGlyphContentBoxes(boxes);
      });
    }
  };

  const titleSize = (): number => clamp(WELCOME_TITLE_MIN, pageW() * WELCOME_TITLE_VW, WELCOME_TITLE_MAX);
  const latinSize = (): number => clamp(WELCOME_LATIN_MIN, pageW() * WELCOME_LATIN_VW, WELCOME_LATIN_MAX);
  const ledeSize = (): number => clamp(WELCOME_LEDE_MIN, pageW() * WELCOME_LEDE_VW, WELCOME_LEDE_MAX);
  const contentGutter = (): number => clamp(WELCOME_GUTTER_MIN, pageW() * WELCOME_GUTTER_VW, WELCOME_GUTTER_MAX);

  const hasBook = (): boolean => book() !== null && currentFolder() !== "";

  const enterLibrary = (): void => {
    markWelcomeSeen();
    openShelf();
  };

  const goBack = (): void => {
    if (startOpen()) closeStart();
    else openShelf();
  };

  setTimeout(measureBoxes, 60);
  setTimeout(measureBoxes, 300);

  return (
    <View
      testID="welcomePage"
      desktop={{ windowDrag: true }}
      onLayout={(e) => {
        const b = e.bounds as unknown as { size?: { width: number; height: number }; width?: number; height?: number };
        const w = b.size?.width ?? b.width;
        const h = b.size?.height ?? b.height;
        if (w !== undefined && h !== undefined && Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
          pageW.set(w);
          pageH.set(h);
          setTimeout(measureBoxes, 30);
        }
      }}
      style={{
        position: "relative",
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        flexDirection: "column",
        overflow: "hidden",
        backgroundColor: BG_PAGE,
      }}
    >
      <View
        style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, zIndex: 0 }}
        onMouseMove={(e) => {
          setGlyphPointer({ x: e.position.x, y: e.position.y });
        }}
        onMouseLeave={() => {
          setGlyphPointer(null);
        }}
      >
      {/* 底层 24px 暗点阵：尺寸跟随页面实测宽高，避免旧版写死 1280×860 拉伸错位。 */}
      <Image accessibilityElementsHidden
        testID="welcomeDotGrid"
        src={dotGridUri({ width: Math.ceil(pageW()), height: Math.ceil(pageH()), step: CANVAS_GRID, color: CANVAS_DOT_COLOR })}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: Math.ceil(pageW()),
          height: Math.ceil(pageH()),
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      {/* 鼠标周围圆点提亮层（原版 .st-canvas::before 等价物，GPUI 兼容）。 */}
      <CanvasGlowDots originX={12} originY={12} />

      {/* 汉字点阵层（z-index 1）。 */}
      <GlyphField />


      </View>

      {hasBook()
        ? (
            <View style={{ position: "absolute", left: welcomeGutter(), top: SPACE_5, width: 36, height: 36, zIndex: WELCOME_BACK_Z }}>
              <IconButton
                testID="welcomeBack"
                accessibilityLabel="返回当前书"
                size={28}
                iconSize={14}
                icon={GLYPH_BACK}
                onPress={goBack}
                tooltip="返回当前书"
              />
            </View>
          )
        : null}

      {/* 对应 .st-welcome-scroll：flex:1、纵向居中、padding 16px / clamp(28,6vw,96) / 24px。 */}
      <View
        style={{
          position: "relative",
          flex: 1,
          minHeight: 0,
          flexDirection: "column",
          justifyContent: "center",
          paddingTop: SPACE_5,
          paddingBottom: SPACE_6,
          paddingLeft: contentGutter(),
          paddingRight: contentGutter(),
          zIndex: WELCOME_MAIN_Z,
          pointerEvents: "box-none",
        }}
      >
        {/* 对应 .st-welcome-main：max-width 780、align-items flex-start。 */}
        <View
          testID="welcomeMain"
          style={{
            width: "100%",
            maxWidth: WELCOME_MEASURE,
            flexDirection: "column",
            alignItems: "flex-start",
            alignSelf: "flex-start",
          }}
        >
          {/* 对应 .st-welcome-copy：列宽随内容（alignSelf flex-start），不拉满 780。 */}
          <View
            testID="welcomeCopy"
            style={{
              flexDirection: "column",
              alignItems: "flex-start",
              alignSelf: "flex-start",
              maxWidth: "100%",
            }}
          >
            <View
              ref={(node: ViewRef) => { refs.title = node; }}
              testID="welcomeTitleBox"
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                alignSelf: "flex-start",
                marginTop: SPACE_3,
              }}
            >
              <Text
                style={{
                  fontSize: titleSize(),
                  lineHeight: titleSize() * WELCOME_TITLE_LEADING,
                  letterSpacing: titleSize() * WELCOME_TITLE_TRACKING,
                  fontWeight: 400,
                  fontFamily: SERIF_FONT,
                  color: INK_PRIMARY,
                }}
              >
                位面
              </Text>
              <Text
                style={{
                  fontSize: titleSize(),
                  lineHeight: titleSize() * WELCOME_TITLE_LEADING,
                  letterSpacing: titleSize() * WELCOME_TITLE_TRACKING,
                  fontWeight: 400,
                  fontFamily: SERIF_FONT,
                  color: ACCENT,
                }}
              >
                飞行
              </Text>
            </View>

            <Text
              ref={(node: ViewRef) => { refs.latin = node as unknown as ViewRef; }}
              testID="welcomeLatin"
              style={{
                alignSelf: "flex-start",
                marginTop: SPACE_4,
                marginLeft: latinSize() * WELCOME_LATIN_NUDGE,
                fontSize: latinSize(),
                lineHeight: latinSize() * WELCOME_LATIN_LEADING,
                fontStyle: "italic",
                fontWeight: 400,
                letterSpacing: latinSize() * WELCOME_LATIN_TRACKING,
                fontFamily: SERIF_FONT,
                color: INK_TERTIARY,
                numberOfLines: 1,
              }}
            >
              Planar Aviation
            </Text>

            <Text
              testID="welcomeLede"
              style={{
                alignSelf: "flex-start",
                marginTop: SPACE_6,
                fontSize: ledeSize(),
                lineHeight: ledeSize() * WELCOME_LEDE_LEADING,
                fontWeight: 400,
                fontFamily: SERIF_FONT,
                color: INK_TERTIARY,
                numberOfLines: 1,
              }}
            >
              以字为翼，从此间飞往彼界。
            </Text>

            {/* .st-welcome-cta：列容器，marginTop 24、paddingTop 16、gap 12。 */}
            <View
              testID="welcomeCta"
              style={{
                alignSelf: "flex-start",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: SPACE_4,
                marginTop: SPACE_6,
                paddingTop: SPACE_5,
              }}
            >
              {/* .st-welcome-actions：行容器，gap 16。 */}
              <View
                ref={(node: ViewRef) => { refs.actions = node; }}
                testID="welcomeActions"
                style={{
                  alignSelf: "flex-start",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: SPACE_5,
                  flexWrap: "wrap",
                }}
              >
                <AppButton
                  testID="welcomeBegin"
                  variant="filled"
                  height={48}
                  paddingHorizontal={24}
                  fontSize={16}
                  lineHeight={24}
                  fontWeight={400}
                  onPress={() => creating.set(true)}
                >
                  开始你的旅程
                </AppButton>
                {books().length > 0
                  ? (
                      <AppButton
                        testID="welcomeLibrary"
                        accessibilityLabel="进入书架"
                        variant="outlined"
                        height={48}
                        paddingHorizontal={24}
                        fontSize={16}
                        lineHeight={24}
                        fontWeight={400}
                        borderWidth={1}
                        textColor={INK_PRIMARY}
                        onPress={enterLibrary}
                      >
                        进入书架
                      </AppButton>
                    )
                  : null}
              </View>
            </View>
          </View>
        </View>
      </View>

      <NewBookDialog
        open={creating()}
        onClose={() => creating.set(false)}
        onCreated={({ folder }) => {
          markWelcomeSeen();
          void openBook(folder).catch(() => {});
        }}
      />
    </View>
  );
}
