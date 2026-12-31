/** 工作区当前外层 <Scroll> 的原生 ref 信号：供放在页面侧边的 <Scrollbar> 跟随同一个滚动视图。 */
import type { ViewRef } from "nsh";
import { signal } from "nsh";

export const workspaceScrollNode = signal<ViewRef | null>(null);