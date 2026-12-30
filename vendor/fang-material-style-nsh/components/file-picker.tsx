/**
 * FdFilePicker — 文件 / 目录选择器（web 的 <fd-file-picker> 的 NSH 版，受控）。
 *
 * 形态对齐 web：左位置栏 / 面包屑 / 工具栏（前进后退、网格与列表切换、位置下拉、搜索）/
 * 内容区（图标网格或列表、本地搜索、新建文件夹命名行）/ 选中路径读数 / 底栏（新建文件夹、
 * 取消、打开）。元素不碰文件系统、不拆路径、不替调用方维护历史栈：
 *   - nodes / crumbs / path / parent / places / value / view / query 都由调用方给；
 *   - 选中只在它属于当前 nodes 时成立；目录模式（directory / both）没有选中时，
 *     当前 path 本身就是一个可确认的答案；
 *   - 换目录（path 改变）时收起命名行，并在搜索词非空时派 onQueryChange("")；
 *   - 一切文案由 label* / confirmLabel / cancelLabel 传入，元素不内嵌语言。
 */
import type { ImageAsset, JSX } from "nsh";
import { Image, Scroll, Text, View, effect, signal, token } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { FdButton } from "./button";
import { FdNote } from "./note";
import { FdSegmented } from "./segmented";
import type { FdSegmentedOption } from "./segmented";
import { FdSelect } from "./select";
import type { FdSelectOption } from "./select";
import { FdTextField } from "./text-field";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";
import chevronLeftIcon from "./icons/chevron-left.svg";
import chevronRightIcon from "./icons/chevron-right.svg";
import fileArchiveIcon from "./icons/file-archive.svg";
import fileCodeIcon from "./icons/file-code.svg";
import fileImageIcon from "./icons/file-image.svg";
import fileTextIcon from "./icons/file-text.svg";
import fileIcon from "./icons/file.svg";
import folderIcon from "./icons/folder.svg";
import layoutGridIcon from "./icons/layout-grid.svg";
import listIcon from "./icons/list.svg";
export interface FdFileNode {
  id: string;
  name: string;
  kind: "file" | "directory";
  parentId?: string;
  size?: number;
  modified?: number;
}

export interface FdFilePlace {
  name: string;
  id: string;
  /** 分组键；相邻且同键的位置归入一组。 */
  group?: string;
  /** 分组标题；空串表示这一组不画标题。 */
  groupName?: string;
  /** 位置图标（调用方给元素；不给画文件夹）。 */
  icon?: JSX.Element;
}

export interface FdFileCrumb {
  id: string;
  name: string;
}

export type FdFilePickerMode = "file" | "directory" | "both";
export type FdFilePickerView = "grid" | "list";

export interface FdFilePickerProps {
  /** 当前目录的文件与目录节点。 */
  nodes: FdFileNode[];
  /** 可选位置列表。 */
  places?: FdFilePlace[];
  /** 当前路径的面包屑列表。 */
  crumbs?: FdFileCrumb[];
  /** 当前受控值。 */
  value?: string;
  /** 当前目录路径。 */
  path?: string;
  /** 父目录 id。 */
  parent?: string;
  /** 文件选择模式。 */
  mode?: FdFilePickerMode;
  /** 文件列表视图。 */
  view?: FdFilePickerView;
  /** 忙碌状态；为 true 时禁用重复提交。 */
  busy?: boolean;
  /** 是否允许后退。 */
  backEnabled?: boolean;
  /** 是否允许前进。 */
  forwardEnabled?: boolean;
  /** 当前搜索词。 */
  query?: string;
  /** 弹层或选择器的标题。 */
  heading?: string;
  /** 文件列表的分组标题。 */
  groupHeading?: string;
  /** 名称列或名称字段文案。 */
  labelName?: string;
  /** 大小列标题。 */
  labelSize?: string;
  /** 类型列标题。 */
  labelKind?: string;
  /** 后退按钮文案。 */
  labelBack?: string;
  /** 前进按钮文案。 */
  labelForward?: string;
  /** 搜索输入框文案。 */
  labelSearch?: string;
  /** 空列表提示文案。 */
  labelEmpty?: string;
  /** 网格视图文案。 */
  labelGridView?: string;
  /** 列表视图文案。 */
  labelListView?: string;
  /** 新建文件夹按钮文案。 */
  labelNewFolder?: string;
  /** 新建文件夹输入框文案。 */
  labelFolderName?: string;
  /** 已选路径标签文案。 */
  labelSelected?: string;
  /** 确认动作的按钮文案。 */
  confirmLabel?: string;
  /** 取消动作的按钮文案。 */
  cancelLabel?: string;
  /** 值变化回调，载荷为单个对象。 */
  onChange?: (event: { value: string; node?: FdFileNode }) => void;
  /** 进入目录时的回调，载荷为单个对象。 */
  onEnter?: (event: { path: string; node?: FdFileNode }) => void;
  /** 确认动作回调，载荷为单个对象。 */
  onConfirm?: (event: { value: string; node: FdFileNode }) => void;
  /** 取消动作回调。 */
  onCancel?: () => void;
  /** 后退动作回调。 */
  onBack?: () => void;
  /** 前进动作回调。 */
  onForward?: () => void;
  /** 视图变化回调，载荷为单个对象。 */
  onViewChange?: (event: { view: FdFilePickerView }) => void;
  /** 搜索词变化回调，载荷为单个对象。 */
  onQueryChange?: (event: { query: string }) => void;
  /** 新建文件夹回调，载荷为单个对象。 */
  onNewFolder?: (event: { name: string }) => void;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

function formatSize(size: number | undefined): string {
  if (typeof size !== "number" || !Number.isFinite(size) || size < 0) return ""
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`
  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "heic", "bmp", "ico"])
const ARCHIVE_EXT = new Set(["zip", "rar", "7z", "tar", "gz", "bz2", "xz"])
const TEXT_EXT = new Set(["md", "txt", "rtf", "doc", "docx", "pdf"])
const CODE_EXT = new Set(["js", "jsx", "ts", "tsx", "json", "html", "css", "scss", "sh", "py", "rs", "go", "yml", "yaml", "toml"])

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".")
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ""
}

/** 图标全部来自 Lucide 官方图标集（nsh/components/icons，ISC 许可）。 */
function nodeIcon(node: FdFileNode): ImageAsset {
  if (node.kind === "directory") return folderIcon
  const ext = extensionOf(node.name)
  if (IMAGE_EXT.has(ext)) return fileImageIcon
  if (ARCHIVE_EXT.has(ext)) return fileArchiveIcon
  if (TEXT_EXT.has(ext)) return fileTextIcon
  if (CODE_EXT.has(ext)) return fileCodeIcon
  return fileIcon
}

function nodeTint(node: FdFileNode): string {
  if (node.kind === "directory") return "tint-fd-color-primary"
  const ext = extensionOf(node.name)
  if (IMAGE_EXT.has(ext)) return "tint-fd-color-tertiary"
  if (TEXT_EXT.has(ext) || CODE_EXT.has(ext)) return "tint-fd-color-on-surface"
  return "tint-fd-color-on-surface-variant"
}

function fileExtensionLabel(node: FdFileNode): string {
  if (node.kind === "directory") return ""
  return extensionOf(node.name).toUpperCase()
}

export function FdFilePicker(props: FdFilePickerProps): JSX.Element {
  /** 命名行拆成两个信号：newFolderOpen 只管行是否存在，newFolderName 只管输入内容，敲字不重建整行。 */
  const newFolderOpen = signal(false)
  const newFolderName = signal("")
  let lastPressedId = ""
  let lastPressedAt = 0

  const list = (): FdFileNode[] => props.nodes ?? []
  const mode = (): FdFilePickerMode => props.mode ?? "file"
  const view = (): FdFilePickerView => props.view === "list" ? "list" : "grid"
  const path = (): string => props.path ?? ""
  const selectedValue = (): string => props.value ?? ""

  const selected = (): FdFileNode | undefined => {
    const id = selectedValue()
    if (id === "") return undefined
    return list().find((node) => node.id === id)
  }

  const visible = (): FdFileNode[] => {
    const all = list()
    const q = String(props.query ?? "").trim().toLowerCase()
    return q === "" ? all : all.filter((node) => node.name.toLowerCase().includes(q))
  }

  const selectable = (node: FdFileNode): boolean => {
    const m = mode()
    return m === "both" || node.kind === m
  }

  /** 确定键能给出的节点：选中的合法节点，否则目录模式下就是当前目录。 */
  const confirmTarget = (): FdFileNode | undefined => {
    const chosen = selected()
    if (chosen !== undefined && selectable(chosen)) return chosen
    const m = mode()
    const currentPath = path()
    if ((m === "directory" || m === "both") && currentPath !== "") {
      const crumbs = props.crumbs ?? []
      const last = crumbs[crumbs.length - 1]
      const name = last !== undefined && last.id === currentPath
        ? last.name
        : currentPath.slice(currentPath.lastIndexOf("/") + 1)
      return { id: currentPath, name, kind: "directory", parentId: props.parent }
    }
    return undefined
  }

  const selectionText = (): string => {
    const chosen = selected()
    if (chosen !== undefined && selectable(chosen)) return chosen.id
    const m = mode()
    return m === "directory" || m === "both" ? path() : ""
  }

  const placeGroups = (): { key: string; name: string; items: FdFilePlace[] }[] => {
    const groups: { key: string; name: string; items: FdFilePlace[] }[] = []
    for (const place of props.places ?? []) {
      const key = place.group ?? ""
      const last = groups[groups.length - 1]
      if (last !== undefined && last.key === key) last.items.push(place)
      else groups.push({ key, name: place.groupName ?? "", items: [place] })
    }
    return groups
  }

  const placeOptions = (): FdSelectOption[] =>
    (props.places ?? []).map((place) => ({ value: place.id, label: place.name }))

  const viewOptions = (): FdSegmentedOption[] => [
    {
      value: "grid",
      label: props.labelGridView ?? "",
      icon: <Image src={layoutGridIcon} accessibilityElementsHidden class="size-(--fd-icon-sm) tint-fd-color-on-surface-variant" />,
    },
    {
      value: "list",
      label: props.labelListView ?? "",
      icon: <Image src={listIcon} accessibilityElementsHidden class="size-(--fd-icon-sm) tint-fd-color-on-surface-variant" />,
    },
  ]

  /** 换目录结束命名行与搜索词：旧的选择属于旧目录。 */
  let lastPath = props.path ?? ""
  effect(() => {
    const next = props.path ?? ""
    if (next === lastPath) return
    lastPath = next
    newFolderOpen.set(false)
    if ((props.query ?? "") !== "") props.onQueryChange?.({ query: "" })
  })

  const defaultFolderName = (): string => {
    const label = props.labelNewFolder ?? ""
    const base = label === "" ? "untitled" : label
    const taken = new Set(list().map((node) => node.name))
    if (!taken.has(base)) return base
    for (let step = 2; step < 1000; step += 1) {
      const candidate = `${base} ${step}`
      if (!taken.has(candidate)) return candidate
    }
    return base
  }

  const startNewFolder = (): void => {
    if (props.busy === true) return
    newFolderName.set(defaultFolderName())
    newFolderOpen.set(true)
  }

  const submitNewFolder = (): void => {
    const name = newFolderName().trim()
    newFolderOpen.set(false)
    newFolderName.set("")
    if (name === "") return
    props.onNewFolder?.({ name })
  }

  const choose = (node: FdFileNode): void => {
    if (!selectable(node)) return
    props.onChange?.({ value: node.id, node })
  }

  const enterNode = (node: FdFileNode): void => {
    if (node.kind !== "directory") return
    if (node.id === path()) return
    props.onEnter?.({ path: node.id, node })
  }

  const goTo = (id: string): void => {
    if (id === "" || id === path()) return
    props.onEnter?.({ path: id })
  }

  const confirm = (): void => {
    const node = confirmTarget()
    if (node === undefined) return
    props.onConfirm?.({ value: node.id, node })
  }

  const onNodePress = (node: FdFileNode): void => {
    const now = Date.now()
    const isDoublePress = node.kind === "directory" && lastPressedId === node.id && now - lastPressedAt < 500
    lastPressedId = node.id
    lastPressedAt = now
    if (isDoublePress) {
      lastPressedId = ""
      enterNode(node)
      return
    }
    choose(node)
  }

  const onKeyDown = (event: { key: string }): void => {
    const key = event.key
    if (key === "Escape") {
      if (newFolderOpen()) { newFolderOpen.set(false); newFolderName.set(""); return }
      props.onCancel?.()
      return
    }
    if (key === "Enter") {
      if (newFolderOpen()) submitNewFolder()
      return
    }
    const grid = view() === "grid"
    const step = (key === "ArrowDown" || (grid && key === "ArrowRight")) ? 1
      : (key === "ArrowUp" || (grid && key === "ArrowLeft")) ? -1
        : 0
    if (step === 0) return
    const rows = visible()
    if (rows.length === 0) return
    const currentIndex = rows.findIndex((node) => node.id === selectedValue())
    const next = currentIndex === -1 ? (step > 0 ? 0 : rows.length - 1) : (currentIndex + step + rows.length) % rows.length
    choose(rows[next])
  }

  const tileClass = (node: FdFileNode): string => classNames(
    "w-(--fd-file-picker-cell-width) min-w-0 flex-col items-center gap-(--fd-space-8) px-(--fd-space-8) py-(--fd-space-12) rounded-(--fd-radius-sm) transition-colors focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
    node.id === selectedValue() ? "bg-fd-color-secondary-container text-fd-color-on-secondary-container" : "hover:bg-fd-state-hover active:bg-fd-state-pressed",
  )

  const rowClass = (node: FdFileNode): string => classNames(
    "flex-row items-center gap-(--fd-space-8) min-h-(--fd-list-item-height) px-(--fd-space-12) py-(--fd-space-8) min-w-0 border-b-(length:--fd-hairline) border-b-fd-color-outline-variant transition-colors focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
    node.id === selectedValue() ? "bg-fd-state-selected hover:bg-fd-state-selected active:bg-fd-state-selected" : "hover:bg-fd-state-hover active:bg-fd-state-pressed",
  )

  const placeClass = (place: FdFilePlace): string => classNames(
    "h-(--fd-file-picker-rail-row-height) flex-row items-center gap-(--fd-space-8) px-(--fd-space-8) min-w-0 rounded-(--fd-radius-sm) transition-colors focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
    place.id === path() ? "bg-fd-state-selected text-fd-color-on-surface hover:bg-fd-state-selected" : "text-fd-color-on-surface hover:bg-fd-state-hover active:bg-fd-state-pressed",
  )

  const historyButtonClass = (enabled: boolean): string => classNames(
    "size-(--fd-control-height) flex-row items-center justify-center rounded-(--fd-radius-sm) transition-colors focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
    enabled ? "text-fd-color-on-surface-variant hover:bg-fd-state-hover hover:text-fd-color-on-surface active:bg-fd-state-pressed" : "text-fd-color-on-surface-variant",
  )

  const crumbs = (): FdFileCrumb[] => props.crumbs ?? []

  return (
    <View
      testID={props.testID}
      role="group"
      accessibilityLabel={props.heading}
      onKeyDown={(event) => onKeyDown(event)}
      class={classNames("h-full min-h-0 min-w-0 flex-col overflow-hidden bg-fd-color-background text-fd-color-on-surface", props.class)}
    >
      <View class="flex-1 min-h-0 flex-row min-w-0">
        {/* 左栏：位置 */}
        <View class="flex-none w-(--fd-sidebar-width) min-h-0 flex-col overflow-hidden border-r-(length:--fd-hairline) border-r-fd-color-outline-variant bg-fd-color-surface-container-low">
          <Scroll class="flex-1 min-h-0">
            <View role="listbox" class="flex-col gap-(--fd-space-4) p-(--fd-space-8)">
              <Each of={placeGroups()}>
                {(group) => (
                  <View role="group" accessibilityLabel={group().name === "" ? undefined : group().name} class="flex-col">
                    {group().name !== ""
                      ? (
                          <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="truncate px-(--fd-space-8) pt-(--fd-space-12) pb-(--fd-space-4) text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface">
                            {group().name}
                          </Text>
                        )
                      : null}
                    <Each of={group().items}>
                      {(place) => (
                        <BaseButton
                          role="option"
                          selected={place().id === path()}
                          accessibilityLabel={place().name}
                          hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}
                          onPress={() => goTo(place().id)}
                          class={placeClass(place())}
                          style={FD_STATE_TRANSITION}
                        >
                          {place().icon !== undefined
                            ? <View class="flex-none flex-row items-center justify-center text-fd-color-on-surface-variant size-(--fd-icon-md)">{place().icon}</View>
                            : <Image src={folderIcon} accessibilityElementsHidden class="flex-none size-(--fd-icon-md) tint-fd-color-primary" />}
                          <Text style={{ fontWeight: token("fd-type-body-weight"), selectionColor: "transparent" }} class="flex-1 min-w-0 truncate text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking)">
                            {place().name}
                          </Text>
                        </BaseButton>
                      )}
                    </Each>
                  </View>
                )}
              </Each>
            </View>
          </Scroll>
        </View>

        {/* 右侧主列：面包屑 / 工具栏 / 内容 / 选中路径 */}
        <View class="flex-1 min-w-0 min-h-0 flex-col">
          <View class="flex-none flex-row items-center min-w-0 px-(--fd-space-12) pt-(--fd-space-12) pb-(--fd-space-4)">
            <View role="navigation" accessibilityLabel={props.heading} class="flex-row items-center gap-(--fd-space-4) min-w-0 overflow-hidden">
              <Each of={crumbs()}>
                {(crumb, index) => (
                  <View class="flex-row items-center gap-(--fd-space-4) min-w-0">
                    {index() > 0
                      ? <Image src={chevronRightIcon} accessibilityElementsHidden class="flex-none size-(--fd-icon-xs) tint-fd-color-on-surface-variant" />
                      : null}
                    {index() === crumbs().length - 1
                      ? (
                          <Text style={{ fontWeight: token("fd-type-caption-weight"), maxWidth: 180, numberOfLines: 1 }} class="truncate px-(--fd-space-4) py-(--fd-space-4) text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface">
                            {crumb().name}
                          </Text>
                        )
                      : (
                          <BaseButton
                            accessibilityLabel={crumb().name}
                            onPress={() => goTo(crumb().id)}
                            class="px-(--fd-space-4) py-(--fd-space-4) rounded-(--fd-radius-xs) max-w-(--fd-split-list-width) min-w-0 transition-colors hover:bg-fd-state-hover active:bg-fd-state-pressed focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
                          >
                            <Text style={{ fontWeight: token("fd-type-caption-weight"), maxWidth: 160, numberOfLines: 1 }} class="truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface">
                              {crumb().name}
                            </Text>
                          </BaseButton>
                        )}
                  </View>
                )}
              </Each>
            </View>
          </View>

          <View class="flex-none flex-row items-center gap-(--fd-space-8) px-(--fd-space-12) pb-(--fd-space-8) min-w-0 border-b-(length:--fd-hairline) border-b-fd-color-outline-variant">
            <View class="flex-none flex-row items-center gap-(--fd-space-4)">
              <BaseButton
                accessibilityLabel={props.labelBack}
                disabled={props.busy === true || props.backEnabled !== true}
                hitSlop={{ top: 9, bottom: 9, left: 9, right: 9 }}
                onPress={() => props.onBack?.()}
                class={historyButtonClass(props.busy !== true && props.backEnabled === true)}
                style={props.busy === true || props.backEnabled !== true ? { ...FD_STATE_TRANSITION, opacity: token("fd-opacity-disabled") } : FD_STATE_TRANSITION}
              >
                <Image src={chevronLeftIcon} accessibilityElementsHidden class="size-(--fd-icon-md) tint-fd-color-on-surface-variant" />
              </BaseButton>
              <BaseButton
                accessibilityLabel={props.labelForward}
                disabled={props.busy === true || props.forwardEnabled !== true}
                hitSlop={{ top: 9, bottom: 9, left: 9, right: 9 }}
                onPress={() => props.onForward?.()}
                class={historyButtonClass(props.busy !== true && props.forwardEnabled === true)}
                style={props.busy === true || props.forwardEnabled !== true ? { ...FD_STATE_TRANSITION, opacity: token("fd-opacity-disabled") } : FD_STATE_TRANSITION}
              >
                <Image src={chevronRightIcon} accessibilityElementsHidden class="size-(--fd-icon-md) tint-fd-color-on-surface-variant" />
              </BaseButton>
            </View>
            <FdSegmented 
              options={viewOptions()}
              value={view()}
              onChange={({ value }) => props.onViewChange?.({ view: value === "list" ? "list" : "grid" })}
              class="w-(--fd-file-picker-view-switch-width) flex-none"
            />
            <FdSelect
              options={placeOptions()}
              value={path()}
              onChange={({ value }) => { if (value !== null && value !== "") goTo(value) }} 
              class="w-(--fd-file-picker-location-width) shrink min-w-0"
            />
            <View class="flex-1 min-w-0" />
            <FdTextField
              value={props.query ?? ""}
              onChange={({ value }) => props.onQueryChange?.({ query: value })}
              placeholder={props.labelSearch}
              accessibilityLabel={props.labelSearch}
              variant="outlined"
              compact
              class="w-(--fd-file-picker-search-width) shrink min-w-0"
            />
          </View>

          <View class="flex-1 min-h-0 flex-col overflow-hidden">
            {newFolderOpen()
              ? (
                  <View class="flex-none flex-row items-center gap-(--fd-space-8) px-(--fd-space-12) py-(--fd-space-8) border-b-(length:--fd-hairline) border-b-fd-color-outline-variant">
                    <FdTextField
                      value={newFolderName()}
                      onChange={({ value }) => newFolderName.set(value)}
                      onSubmit={() => submitNewFolder()}
                      placeholder={props.labelFolderName}
                      accessibilityLabel={props.labelFolderName}
                      autoFocus
                      selectTextOnFocus
                      variant="outlined"
                      compact
                      class="flex-1 min-w-0"
                    />
                    <FdButton variant="text" compact onPress={() => submitNewFolder()}>{props.confirmLabel ?? ""}</FdButton>
                    <FdButton variant="text" compact onPress={() => { newFolderOpen.set(false); newFolderName.set("") }}>{props.cancelLabel ?? ""}</FdButton>
                  </View>
                )
              : null}
            <Scroll class="flex-1 min-h-0">
              <View class="flex-col">
                {props.groupHeading !== undefined && props.groupHeading !== ""
                  ? (
                      <Text style={{ fontWeight: token("fd-type-label-weight") }} class="px-(--fd-space-12) pt-(--fd-space-12) pb-(--fd-space-8) border-b-(length:--fd-hairline) border-b-fd-color-outline-variant text-(length:--fd-type-label) leading-(--fd-type-label-line-height) tracking-(--fd-type-label-tracking) text-fd-color-on-surface">
                        {props.groupHeading}
                      </Text>
                    )
                  : null}
                {visible().length === 0
                  ? (
                      <View class="px-(--fd-space-12) py-(--fd-space-24)">
                        <FdNote>{props.labelEmpty ?? ""}</FdNote>
                      </View>
                    )
                  : view() === "grid"
                    ? (
                        <View role="listbox" accessibilityLabel={props.heading} class="flex-row flex-wrap gap-(--fd-space-4) p-(--fd-space-12)">
                          <Each of={visible()}>
                            {(node) => (
                              <BaseButton
                                role="option"
                                selected={node().id === selectedValue()}
                                accessibilityLabel={node().name}
                                onPress={() => onNodePress(node())}
                                class={tileClass(node())}
                                style={FD_STATE_TRANSITION}
                              >
                                <View
                                  class={classNames(
                                    "flex-none flex-row items-center justify-center rounded-(--fd-radius-sm) size-(--fd-file-picker-tile-art) border-(length:--fd-hairline) bg-fd-state-hover",
                                    node().id === selectedValue()
                                      ? "border-fd-border-ink text-fd-color-on-secondary-container"
                                      : classNames("border-fd-border-ink", node().kind === "directory" ? "text-fd-color-on-surface" : "text-fd-color-on-surface-variant"),
                                  )}
                                >
                                  <Image src={nodeIcon(node())} accessibilityElementsHidden class={classNames("size-(--fd-icon-size)", nodeTint(node()))} />
                                </View>
                                <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="h-[calc(var(--fd-type-caption-line-height)*2)] w-full text-center line-clamp-2 text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking)">
                                  {node().name}
                                </Text>
                              </BaseButton>
                            )}
                          </Each>
                        </View>
                      )
                    : (
                        <View role="listbox" accessibilityLabel={props.heading} class="flex-col">
                          <View class="flex-row items-center gap-(--fd-space-8) px-(--fd-space-12) py-(--fd-space-8) border-b-(length:--fd-hairline) border-b-fd-color-outline-variant">
                            <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="flex-1 min-w-0 truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface">{props.labelName ?? ""}</Text>
                            <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="flex-none w-(--fd-file-picker-size-col-width) truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface">{props.labelSize ?? ""}</Text>
                            <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="flex-none w-(--fd-file-picker-kind-col-width) truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface">{props.labelKind ?? ""}</Text>
                          </View>
                          <Each of={visible()}>
                            {(node) => (
                              <BaseButton
                                role="option"
                                selected={node().id === selectedValue()}
                                accessibilityLabel={node().name}
                                onPress={() => onNodePress(node())}
                                class={rowClass(node())}
                                style={FD_STATE_TRANSITION}
                              >
                                <View class="flex-1 min-w-0 flex-row items-center gap-(--fd-space-8)">
                                  <Image src={nodeIcon(node())} accessibilityElementsHidden class={classNames("flex-none size-(--fd-icon-md)", nodeTint(node()))} />
                                  <Text style={{ fontWeight: token("fd-type-body-weight") }} class="flex-1 min-w-0 truncate text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface">
                                    {node().name}
                                  </Text>
                                </View>
                                <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="flex-none w-(--fd-file-picker-size-col-width) truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant">
                                  {node().kind === "directory" ? "" : formatSize(node().size)}
                                </Text>
                                <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="flex-none w-(--fd-file-picker-kind-col-width) truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant">
                                  {fileExtensionLabel(node())}
                                </Text>
                              </BaseButton>
                            )}
                          </Each>
                        </View>
                      )}
              </View>
            </Scroll>
          </View>

          {selectionText() !== "" && (props.labelSelected ?? "") !== ""
            ? (
                <View class="flex-none flex-row items-center gap-(--fd-space-8) min-w-0 px-(--fd-space-12) py-(--fd-space-8) border-t-(length:--fd-hairline) border-t-fd-color-outline-variant">
                  <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="flex-none text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface">{props.labelSelected}</Text>
                  <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="flex-1 min-w-0 truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface">{selectionText()}</Text>
                </View>
              )
            : null}
        </View>
      </View>

      <View class="flex-none flex-row items-center gap-(--fd-space-8) px-(--fd-space-12) py-(--fd-space-12) border-t-(length:--fd-hairline) border-t-fd-color-outline-variant bg-fd-color-background">
        <FdButton variant="text" compact disabled={props.busy === true} onPress={startNewFolder}>
          {props.labelNewFolder ?? ""}
        </FdButton>
        <View class="flex-1 min-w-0" />
        <FdButton variant="text" compact onPress={() => props.onCancel?.()}>
          {props.cancelLabel ?? ""}
        </FdButton>
        <FdButton variant="filled" compact disabled={props.busy === true || confirmTarget() === undefined} onPress={confirm}>
          {props.confirmLabel ?? ""}
        </FdButton>
      </View>
    </View>
  )
}
