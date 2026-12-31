/**
 * 关于弹窗：应用图标居中置于顶部，下方依次居中显示产品名称、版本、协议名与版权名。
 * 版本号优先取已安装包的版本，开发运行时回落到 nsh.json 的版本常量。
 */
import type { JSX } from "nsh";
import { Image, Text, View } from "nsh";
import { shellInfo } from "nsh/updater";
import APP_ICON from "../../assets/icon.png";
import { TitlelessWindow } from "./TitlelessWindow";
import { closePanelIf, panel } from "../store/ui";
import { APP_VERSION } from "../data/runtime.js";
import { FONT_MD, INK_PRIMARY, INK_SECONDARY, LH_MD, UI_FONT } from "./ui-tokens";

const aboutLineStyle = () => ({
  fontFamily: UI_FONT,
  fontSize: FONT_MD,
  lineHeight: LH_MD,
  fontWeight: 400,
  color: INK_SECONDARY,
  textAlign: "center" as const,
  numberOfLines: 1,
});

export function AboutDialog(): JSX.Element {
  const version = (): string => {
    try {
      const installed = shellInfo()?.version;
      return typeof installed === "string" && installed !== "" ? installed : APP_VERSION;
    } catch {
      return APP_VERSION;
    }
  };
  return (
    <TitlelessWindow
      id="dialog-about"
      testID="aboutDialog"
      open={panel() === "about"}
      title="关于"
      width={360}
      height={360}
      scroll={false}
      onClose={() => closePanelIf("about")}
    >
      <View style={{ width: "100%", flexDirection: "column", alignItems: "center", minWidth: 0 }}>
        <Image testID="aboutLogo" src={APP_ICON} style={{ width: 96, height: 96 }} />
        <Text
          testID="aboutProductName"
          style={{
            fontFamily: UI_FONT,
            fontSize: 22,
            lineHeight: 28,
            fontWeight: 400,
            color: INK_PRIMARY,
            textAlign: "center",
            marginTop: 16,
            numberOfLines: 1,
          }}
        >
          Planar Aviation
        </Text>
        <Text testID="aboutVersion" style={{ ...aboutLineStyle(), marginTop: 8 }}>{"版本 " + version()}</Text>
        <Text testID="aboutLicense" style={{ ...aboutLineStyle(), marginTop: 8 }}>{"MIT + NO CLAUDE（MITNC-1.0）"}</Text>
        <Text testID="aboutCopyright" style={{ ...aboutLineStyle(), marginTop: 8 }}>{`© ${new Date().getFullYear()} flyingludens`}</Text>
      </View>
    </TitlelessWindow>
  );
}