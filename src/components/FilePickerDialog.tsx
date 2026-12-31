/**
 * 文件/目录选择弹窗：用库内 FdFilePicker 画，自己负责一层的浏览、历史栈、面包屑与位置栏。
 *
 * 受控版本由调用方传入 open/startPath/onPick/onClose；全局包装组件 GlobalFilePicker 由 App.tsx
 * 挂一次，读取 store 里的 picker() 请求，把选中的路径 resolve 回它挂起的 Promise，Escape 或
 * 取消时 resolve(null)，Promise 永远有回音，不会泄漏悬挂请求。
 *
 * 外层骨架走统一无标题窗口 TitlelessWindow，标题与关闭钮由它提供；
 * 1040×680 默认尺寸，正文区 flush 铺满窗口且只保留 FdFilePicker 自身分隔线，不再套第二层边框；
 * 测试的 id:filePicker >> text:... 与 id:filePickerDialog 命中位置不变。
 */
import type { JSX } from "nsh";
import { View, effect, signal } from "nsh";
import { FdFilePicker } from "fang-material-style-nsh";
import { TitlelessWindow } from "./TitlelessWindow";
import { browseDirectory, createFolder, loadPlaces, picker } from "../store/ui";
import { library, resolvePicker } from "../store/book";

interface PickerCrumb {
  id: string;
  name: string;
}

interface PickerPlace {
  id: string;
  name: string;
  group?: string;
  groupName?: string;
}

function crumbsOf(path: string): PickerCrumb[] {
  const parts = path.split("/").filter((part) => part !== "");
  const rows: PickerCrumb[] = [{ id: "/", name: "根目录" }];
  let acc = "";
  for (const part of parts) {
    acc += `/${part}`;
    rows.push({ id: acc, name: part });
  }
  return rows;
}

export interface FilePickerDialogProps {
  /** 是否打开。 */
  open?: boolean;
  /** 组件配置字段。 */
  startPath?: string;
  /** 标题。 */
  title?: string;
  /** 确认按钮文案。 */
  confirmLabel?: string;
  /** 目录模式只选目录；文件模式可选中文件，读内容由调用方做。默认 directory。 */
  mode?: "directory" | "file";
  /** 选择回调。 */
  onPick?: (event: { path: string }) => void;
  /** 关闭回调。 */
  onClose?: () => void;
  /** 原生父窗口 id：从设置窗口打开时传 settings，保证选择器浮在设置上方。 */
  parentId?: string;
}

export function FilePickerDialog(props: FilePickerDialogProps): JSX.Element {
  // 起点在挂载时求值一次：每次打开都是新的挂载，访问器包 props 读取兼容复用实例。
  const start = (): string => props.startPath ?? "";
  const mode = (): "directory" | "file" => props.mode ?? "directory";
  const title = (): string => props.title ?? (mode() === "file" ? "选择文件" : "选择目录");
  const confirmLabel = (): string => props.confirmLabel ?? "打开";
  const path = signal("");
  const parent = signal("");
  const nodes = signal<any[]>([]);
  const crumbs = signal<PickerCrumb[]>([]);
  const places = signal<PickerPlace[]>([]);
  const value = signal("");
  const query = signal("");
  const view = signal<"grid" | "list">("grid");
  const busy = signal(false);
  const error = signal("");
  const past: string[] = [];
  const future: string[] = [];

  const load = async (target: string, push: boolean): Promise<void> => {
    busy.set(true);
    error.set("");
    try {
      const listing = await browseDirectory(target);
      const nextPath = typeof listing.path === "string" ? listing.path : target;
      if (push && nextPath !== path()) {
        past.push(path());
        future.length = 0;
      }
      path.set(nextPath);
      parent.set(typeof listing.parent === "string" ? listing.parent : "");
      nodes.set(Array.isArray(listing.nodes) ? listing.nodes : []);
      crumbs.set(crumbsOf(nextPath));
      value.set("");
    } catch (failure: unknown) {
      error.set(failure instanceof Error ? failure.message : String(failure ?? ""));
    } finally {
      busy.set(false);
    }
  };

  effect(() => {
    void (async () => {
      try {
        const rows = await loadPlaces();
        places.set(rows.map((row: any) => ({
          id: String(row.path ?? row.name ?? ""),
          name: String(row.name ?? row.path ?? ""),
          group: typeof row.group === "string" ? row.group : "places",
          groupName: row.group === "machine" ? "系统" : "位置",
        })));
      } catch {
        places.set([]);
      }
      await load(start(), true);
    })();
  });

  const goBack = (): void => {
    if (past.length === 0) return;
    const target = past.pop() as string;
    future.push(path());
    void load(target, false);
  };

  const goForward = (): void => {
    if (future.length === 0) return;
    const target = future.pop() as string;
    past.push(path());
    void load(target, false);
  };

  const newFolder = async (name: string): Promise<void> => {
    try {
      await createFolder(path(), name);
      await load(path(), true);
    } catch (failure: unknown) {
      error.set(failure instanceof Error ? failure.message : String(failure ?? ""));
    }
  };

  const confirm = (id: string): void => {
    props.onPick?.({ path: id === "" ? path() : id });
  };

  return (
    <TitlelessWindow
      id="dialog-file-picker"
      testID="filePickerDialog"
      open={props.open ?? true}
      title={title()}
      width={840}
      height={540}
      minWidth={680}
      minHeight={420}
      scroll={false}
      flush
      titleDivider
      parentId={props.parentId}
      onClose={() => props.onClose?.()}
    >
      <View style={{ flex: 1, minHeight: 0, flexDirection: "column" }}>
      <FdFilePicker
        testID="filePicker"
        mode={mode()}
        nodes={nodes()}
        places={places()}
        crumbs={crumbs()}
        path={path()}
        parent={parent()}
        value={value()}
        view={view()}
        query={query()}
        busy={busy()}
        backEnabled={past.length > 0}
        forwardEnabled={future.length > 0}
        heading={title()}
        labelName="名称"
        labelSize="大小"
        labelKind="类型"
        labelBack="后退"
        labelForward="前进"
        labelSearch="搜索"
        labelEmpty="这个文件夹是空的。"
        labelGridView="图标"
        labelListView="列表"
        labelNewFolder="新建文件夹"
        labelFolderName="文件夹名"
        labelSelected="已选"
        confirmLabel={confirmLabel()}
        cancelLabel="取消"
        onChange={({ value: id }) => value.set(id)}
        onEnter={({ path: id }) => { void load(id, true); }}
        onConfirm={({ value: id }) => confirm(id)}
        onCancel={() => props.onClose?.()}
        onBack={goBack}
        onForward={goForward}
        onViewChange={({ view: next }) => view.set(next)}
        onQueryChange={({ query: next }) => query.set(next)}
        onNewFolder={({ name }) => { void newFolder(name); }}
      />
      </View>
    </TitlelessWindow>
  );
}

/**
 * 全局选择器：App.tsx 条件挂载 <If when={Boolean(picker() !== null)}><GlobalFilePicker /></If>。
 *
 * 读取 store 里的当前请求，把选中的路径 resolve 回它挂起的 Promise；取消（含 Escape）resolve
 * null。这样 pickDirectory / pickFile 无论走哪条关闭路径，Promise 都会被兑现。
 */
export function GlobalFilePicker(): JSX.Element {
  return (
    <FilePickerDialog
      open={true}
      mode={picker()?.mode ?? "directory"}
      startPath={library()}
      title={(picker()?.mode ?? "directory") === "file" ? "选择文件" : "选择目录"}
      confirmLabel="打开"
      parentId={picker()?.surface === "settings" ? "settings" : "main"}
      onPick={({ path }) => resolvePicker(path)}
      onClose={() => resolvePicker(null)}
    />
  );
}

export const GlobalPickerDialog = GlobalFilePicker;
