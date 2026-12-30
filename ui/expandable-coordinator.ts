/** 可展开胶囊互斥协调：同一时间只允许一个控件保持展开。 */
import { signal } from "nsh";

const activeSignal = signal<string | null>(null);

export const activeExpandable = (): string | null => activeSignal();

export function requestExpandable(id: string): void {
  if (activeSignal() !== id) activeSignal.set(id);
}

export function clearExpandable(id: string): void {
  if (activeSignal() === id) activeSignal.set(null);
}
