/**
 * 关于弹窗：复用统一无标题窗口 TitlelessWindow + FdRow；关闭走窗口右上角关闭钮。
 * 版本号优先取已安装包的版本，开发运行时回落到 nsh.json 的版本常量。
 */
import type { JSX } from "nsh";
import { Text, View } from "nsh";
import { openUrl } from "nsh";
import { shellInfo } from "nsh/updater";
import { FdRow } from "fang-material-style-nsh";
import { TitlelessWindow } from "./TitlelessWindow";
import { closePanelIf, notify, panel } from "../store";
import { APP_VERSION } from "../data/runtime.js";
import { ABOUT_LINK_COLOR, FONT_MD, INK_SECONDARY, LH_MD, UI_FONT } from "./ui-tokens";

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
      width={480}
      height={360}
      onClose={() => closePanelIf("about")}
    >
      <View style={{ width: "100%", flexDirection: "column", minWidth: 0 }}>
        <AboutRow label="产品" value="planar aviation" accent={false} />
        <AboutRow label="版本" value={version()} accent={false} />
        <AboutRow label="作者" value="flyingludens" accent={false} />
        <AboutRow label="GitHub" value="github.com/flyingludens/planar-aerial" accent={true} />
        <AboutRow label="协议" value="MIT" accent={true} />
        <AboutRow label="版权" value={`© ${new Date().getFullYear()} flyingludens`} accent={false} />
      </View>
    </TitlelessWindow>
  );
}

function AboutRow(props: { label: string; value: string; accent: boolean }): JSX.Element {
  const url = props.label === "GitHub"
    ? "https://github.com/flyingludens/planar-aerial"
    : props.label === "协议" ? "https://opensource.org/licenses/MIT" : "";
  const openLink = (): void => {
    void openUrl(url).then((result) => {
      if (result.opened !== true) notify("没有可打开链接的应用。", "error");
    }).catch((failure) => {
      notify(`打开链接失败：${failure instanceof Error ? failure.message : String(failure)}`, "error");
    });
  };
  return (
    <FdRow testID={`aboutRow-${props.label}`} label={props.label}>
      <Text
        onPress={url !== "" ? openLink : undefined}
        style={{
          fontFamily: UI_FONT,
          fontSize: FONT_MD,
          lineHeight: LH_MD,
          fontWeight: 400,
          color: props.accent ? ABOUT_LINK_COLOR : INK_SECONDARY,
          textDecorationLine: "none",
          minWidth: 0,
          cursor: url !== "" ? "pointer" : "default",
        }}
      >
        {props.value}
      </Text>
    </FdRow>
  );
}
