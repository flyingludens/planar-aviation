/**
 * 应用内统一的可调整分栏入口：直接复用 NSH 原生 ResizablePanelGroup / ResizablePanel，
 * 页面不自行实现拖拽或尺寸约束。
 */
export {
  ResizablePanel as AppResizablePanel,
  ResizablePanelGroup as AppResizablePanelGroup,
} from "nsh/base";
export type {
  ResizablePanelProps as AppResizablePanelProps,
  ResizablePanelGroupProps as AppResizablePanelGroupProps,
} from "nsh/base";
