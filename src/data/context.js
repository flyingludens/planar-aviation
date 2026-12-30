import { chapterFinalText, wholeFinalText } from './text.js'
import { hashText } from './hash.js'
import { factStatuses } from './facts.js'
import { mosaicDigest } from './mosaic.js'

/**
 * 统一的上下文组装层：section 构建函数 + 每个消费场景的配方（RECIPES）+ buildContext 入口。
 *
 * 判断「我改的是配置还是逻辑」的标尺（改配方表不该需要写新测试）：
 * - 配方级调整（加/删/拆/排序 section、改预算）只动 RECIPES，锁 section 文本格式的测试应原样通过。
 * - 新增 section 或修改裁剪规则，才需要动 builder 或写新测试。
 *
 * 三条命名规则：
 * 1. 前缀表归属——`chapter*` 按当前章过滤；`global`/`other` 是全书视角；`board*` 是板面原样；
 *    无前缀的 book 级 section（bookMeta/chapterList/previousChapterText…）不过滤。
 * 2. section 构建函数与键同名——`sectionBookMeta` 对应配方里的 `'bookMeta'`，
 *    每个 builder 吃 (book, options) 吐文本，空字符串 = 该 section 自动缺席。
 * 3. 请求携带的 section 不碰 book——caretWindows/chapterText 的数据来自 options，
 *    与 book 派生的 section 的边界一眼可辨。
 *
 * 扩展方式：
 * - 新增 section：写 sectionXxx + 在需要的配方数组里加一个词。空返回自动缺席，无需特判。
 * - 拆分 section：与新增等价（两个新函数，替换配方里那一个词）。
 * - 调优先级：改数组顺序即改优先级——裁剪从尾部丢，排前面的先保住。
 * - 同一 section 在不同场景要不同参数时，才把数组元素升级为 { section, ...参数 } 对象；
 *    目前没有 section 需要它，等第一个真实需求出现再加。
 */

/**
 * 逐键续写的默认预算（字）。`lib/overview.js` 也用它判断「这个预算该走续写还是改写配方」，
 * 两边共用一个数字，改一处即两处同步。
 */
export const CONTINUE_BUDGET_DEFAULT = 200
/** 选段改写的默认预算（字）。 */
export const SUGGEST_BUDGET_DEFAULT = 2000

/** 每个消费场景的上下文配方。sections 按优先级排列，超预算时从尾部丢（pinned 的除外）。 */
const RECIPES = {
  // 逐键续写：预算刻意压小（默认 CONTINUE_BUDGET_DEFAULT），这句话要跟的是光标前的段落，不是全书。
  //
  // 前后章原文刻意不在这里：它们各是一整章，而 PINNED 让它们永不丢弃、第一条又永远保留，
  // 于是 200 字的预算对它们从来不起作用——每次 Tab 都附带两章正文，而这正是路由那边说了
  // 「没用」的东西（续写要接的是光标前的段落）。需要整章锚点的是改写，不是续写。
  continue: {
    sections: ['bookMeta', 'writingStyle', 'chapterSummary', 'chapterCast', 'chapterRelations',
      'globalSummary', 'otherSummaries', 'suspectFacts'],
    budget: (config) => Math.max(0, Number.isFinite(config?.continueContextChars) ? config.continueContextChars : CONTINUE_BUDGET_DEFAULT),
  },
  // 选段改写：用满 overviewBudget——改写必须知道这句在整章里的位置。
  suggest: {
    sections: ['previousChapterText', 'nextChapterText', 'bookMeta', 'writingStyle', 'chapterSummary',
      'chapterCast', 'chapterRelations', 'globalSummary', 'otherSummaries', 'settingCards', 'suspectFacts'],
    budget: (config) => Math.max(0, Number.isFinite(config?.overviewBudget) ? config.overviewBudget : SUGGEST_BUDGET_DEFAULT),
  },
  // 侧栏聊天：不设预算。boardDigest 带 id，追问才能指向具体一条边。
  chat: {
    sections: ['bookMeta', 'writingStyle', 'chapterList', 'chapterCast', 'settingCards', 'boardDigest',
      'suspectFacts', 'caretWindows'],
    budget: () => Infinity,
  },
  // 板面问答：问题关于板面，但「这条关系还成立吗」需要章的内容才能回答。
  // globalSummary 沿用旧 describeStory 的行为：梗概存在就随故事一起给。
  mosaicAsk: {
    sections: ['bookMeta', 'writingStyle', 'chapterList', 'chapterCast', 'settingCards', 'globalSummary', 'boardDigest'],
    budget: () => Infinity,
  },
  // 检查本章：唯一从正文里「读出」提案的场景，所以正文给得足。
  mosaicCheck: {
    sections: ['boardDigest', 'chapterText'],
    budget: () => 20000,
  },
  // Harness 会话开场（同步路径，readBookSync 喂同一入口）：静态的 L1 层，细节留给 story_read。
  // 两个 style 选项沿用旧提示词的格式（单行章节清单、带占位的元信息行），迁移不改样式。
  harness: {
    sections: ['bookMeta', 'chapterList', 'chapterCast', 'settingCards', 'boardDigest',
      'globalSummary', 'chapterSummaryLines', 'toolHints'],
    budget: () => Infinity,
    options: { chapterListStyle: 'inline', bookMetaStyle: 'harness', castStyle: 'harness' },
  },
}

/**
 * 裁剪时永不丢弃的 section：改写要看这句在整章里的位置，前后章原文就是那个位置。
 * 只有带前后章原文的配方（suggest）受影响；continue 不带它们，见上面的配方注释。
 */
const PINNED = new Set(['previousChapterText', 'nextChapterText'])

/** 章节清单最多列多少行、每行梗概最多多少字——长书的开场块不能撑爆一次请求。 */
const CHAPTER_LIST_MAX = 40
const CHAPTER_SUMMARY_LINE_CHARS = 80

// ---------------------------------------------------------------------------
// Section 构建函数。每个吃 (book, options)，吐文本；空字符串 = 自动缺席。
// ---------------------------------------------------------------------------

/**
 * 书的元信息一行。options.bookMetaStyle === 'harness' 沿用旧提示词的格式
 * （《书名》 · 体裁，视角/时态缺位用 — 占位）；默认是 prose 路由的紧凑版，
 * 全空的字段直接省略、整行为空时缺席。
 */
function sectionBookMeta(book, options = {}) {
  if (options.bookMetaStyle === 'harness') {
    const lines = [`《${book.title || '未命名'}》${book.genre ? ` · ${book.genre}` : ''}`]
    if (book.pov || book.tense) lines.push(`视角：${book.pov || '—'}；时态：${book.tense || '—'}`)
    return lines.join('\n')
  }
  const parts = [book.title ? `《${book.title}》` : '', book.genre ? `体裁：${book.genre}` : '',
    book.pov ? `视角：${book.pov}` : '', book.tense ? `时态：${book.tense}` : ''].filter(Boolean)
  return parts.join(' ')
}

/**
 * 章节标题+字数的清单。默认多行编号列表；options.chapterListStyle === 'inline' 时
 * 单行顿号连接（story_read 渲染与旧 harness 提示词的既有格式，迁移不改样式）。
 */
function sectionChapterList(book, options = {}) {
  // 字数只取一次正文：`chapterFinalText` 要拼整章，两次调用在长书上就是两遍。
  const size = (c) => {
    const text = chapterFinalText(c)
    return text === '' ? '空' : `${text.length} 字`
  }
  if (options.chapterListStyle === 'inline') {
    const rows = book.chapters.map((c) => `${c.title || '未命名'}（${size(c)}）`).join('、')
    return `章节：${rows || '暂无'}`
  }
  const rows = book.chapters.map((c, i) => `${i + 1}. ${c.title || '未命名'}（${size(c)}）`)
  return rows.length === 0 ? '' : `章节：\n${rows.join('\n')}`
}

/** 本章梗概；basedOn 与当前正文不符时标注「可能滞后」。 */
function sectionChapterSummary(book, options) {
  const chapter = chapterOf(book, options.chapterId)
  const cached = chapter === undefined ? undefined : book.overview.chapters[chapter.id]
  // 空字符串等于「这一段缺席」——与 sectionGlobalSummary 同一条规则，否则会拼出只有标题的空行。
  if (!cached?.text) return ''
  const stale = cached.basedOn !== hashText(chapterFinalText(chapter))
  return `本章梗概：${cached.text}${stale ? '（摘要可能滞后）' : ''}`
}

/** 全书梗概；同上的滞后标记。 */
function sectionGlobalSummary(book) {
  const cached = book.overview?.global
  if (!cached?.text) return ''
  const stale = cached.basedOn !== hashText(wholeFinalText(book))
  return `全书梗概：${cached.text}${stale ? '（可能滞后）' : ''}`
}

/**
 * The writer's chosen 流派: a saved prompt that all generation should follow.
 *
 * It is a section rather than a route option because it is part of the story's voice, not of one
 * action: rewrite, continuation and chat must all sound like the same book.
 */
function sectionWritingStyle(book) {
  const writingStyle = book.activeWritingStyle
  if (writingStyle === null || writingStyle === undefined || typeof writingStyle.prompt !== 'string' || writingStyle.prompt.trim() === '') return ''
  const name = typeof writingStyle.name === 'string' ? writingStyle.name.trim() : ''
  return `文风流派${name === '' ? '' : `「${name}」`}：${writingStyle.prompt.trim()}`
}

/** 其他章的梗概（当前章除外）。 */
function sectionOtherSummaries(book, options) {
  const others = book.chapters.filter((c) => c.id !== options.chapterId && book.overview?.chapters?.[c.id]?.text)
  return others.length === 0 ? '' : `其他章：${others.map((c) => `${c.title || '未命名'}——${book.overview.chapters[c.id].text}`).join('；')}`
}

/**
 * 每章一行的梗概，harness 开场用；读的是树节点的 summary 字段（概览页写进 node 的），
 * 不是 overview 缓存。上限防止长书把开场块撑爆——章数按位置走，空梗概不占行。
 */
function sectionChapterSummaryLines(book) {
  const lines = []
  for (let i = 0; i < book.chapters.length && i < CHAPTER_LIST_MAX; i += 1) {
    const c = book.chapters[i]
    const summary = (c.summary ?? '').trim()
    if (summary === '') continue
    lines.push(`第${i + 1}章 ${(c.title || '未命名').trim()}：${summary.slice(0, CHAPTER_SUMMARY_LINE_CHARS)}`)
  }
  return lines.length === 0 ? '' : `梗概：\n${lines.join('\n')}`
}

/**
 * 板面人物名单。点名规则跟着语境走：配方带着 chapterId 时只列正文出现过名字的
 * （标签「本章人物」），没有章（harness 开场、无章聊天）就是全名单（标签「人物」）。
 * options.castStyle === 'harness' 沿用旧提示词的全角括号（角色名（摄影师））。
 */
function sectionChapterCast(book, options = {}) {
  const chapter = chapterOf(book, options.chapterId)
  const scope = chapter === undefined ? '' : chapterFinalText(chapter)
  const all = (book.mosaic?.entities ?? []).filter((e) => e.kind === 'character')
  const present = castPresentIn(scope, all.map((c) => c.name ?? ''))
  const matched = all.filter((c) => c.name && present.has(c.name))
  const cast = scope === '' ? all : matched
  // 标签跟着内容走：没有这一章、或这一章还没有正文时，名单回退成全书人物，
  // 这时再写「本章人物」就是标题与内容不符。
  const label = chapter === undefined || scope === '' ? '人物' : '本章人物'
  const render = options.castStyle === 'harness'
    ? (c) => `${c.name}${c.role ? `（${c.role}）` : ''}`
    : (c) => `${c.name}(${c.role || '角色'})`
  return cast.length === 0 ? '' : `${label}：${cast.map(render).join('、')}`
}

/**
 * 本章正文里出现过名字的人物。
 *
 * 逐个位置取「能匹配的最长名字」，不是裸的子串判断：`scope.includes('张三')` 曾命中
 * `张三丰` 的前两个字，于是一个从没出场的角色被写进「本章人物」，模型据此给他编了戏。
 *
 * 为什么是「最长优先」而不是「后面不能跟汉字」：中文名字直接接动词，`张三丰走进客栈` 里
 * 名字后面就是汉字，那条规则会把真正出场的人判掉。最长优先同时解决两个方向 ——
 * 正文里只有 `张三` 时匹配 `张三`，只有 `张三丰` 时只算三丰，两个名字都在书里也不会串。
 */
function castPresentIn(scope, names) {
  const present = new Set()
  // 长的在前，逐个位置试：命中就占掉这一段，短名不会再吃到长名的前缀。
  const ordered = [...new Set(names)].filter((name) => name !== '').sort((a, b) => b.length - a.length)
  if (ordered.length === 0 || scope === '') return present
  let at = 0
  while (at < scope.length) {
    const hit = ordered.find((name) => scope.startsWith(name, at))
    if (hit === undefined) { at += 1; continue }
    present.add(hit)
    at += hit.length
  }
  return present
}

/** 双端都出现在本章的关系。 */
function sectionChapterRelations(book, options) {
  const chapter = chapterOf(book, options.chapterId)
  const scope = chapter === undefined ? '' : chapterFinalText(chapter)
  const byName = new Map((book.mosaic?.entities ?? []).filter((e) => e.kind === 'character').map((c) => [c.id, c.name]))
  const characters = (book.mosaic?.entities ?? []).filter((e) => e.kind === 'character')
  const present = castPresentIn(scope, characters.map((c) => c.name ?? ''))
  const ids = new Set(characters.filter((e) => e.name && present.has(e.name)).map((e) => e.id))
  const edges = (book.mosaic?.edges ?? []).filter((e) => e.retired !== true && ids.has(e.from) && ids.has(e.to))
  return edges.length === 0 ? '' : `关系：${edges.map((r) => `${byName.get(r.from) ?? '?'}→${byName.get(r.to) ?? '?'}(${r.truth?.kind ?? ''})`).join('、')}`
}

/** 设定卡名单。 */
function sectionSettingCards(book) {
  // Every kind that is not a person: a place, an organisation, an object and an event are all
  // "设定" from the writer's point of view, and splitting them into four prompt lines would spend
  // the budget on the taxonomy instead of the story.
  const cards = (book.mosaic?.entities ?? []).filter((e) => e.kind !== 'character')
  return cards.length === 0 ? '' : `设定：${cards.map((s) => s.name).join('、')}`
}

/** 板面的 id 化清单：每张卡一行、每条边一行。数据层实现在 lib/mosaic.js。 */
function sectionBoardDigest(book) {
  return mosaicDigest(book.mosaic)
}

/**
 * 板面事实核查的非 valid 项（suspect/orphaned）。valid 不列：安静的板面是常态，
 * 逐条列出通过的检查会淹没信号。
 */
function sectionSuspectFacts(book) {
  const checked = factStatuses(book.mosaic, book).filter((row) => row.status !== 'valid')
  if (checked.length === 0) return ''
  const lines = checked.map((row) => {
    const at = row.basedOn?.chapter === undefined ? '' : '（可能滞后）'
    return row.status === 'orphaned' ? `${row.name}（原章节已删除）` : `${row.name}${at}`
  })
  return `以下板面事实可能已滞后于正文，谨慎引用：\n${lines.join('\n')}`
}

/** 上一章的正文原文（连续性锚点）。前缀是既有的 prompt 格式，迁移不改。 */
function sectionPreviousChapterText(book, options) {
  const index = chapterIndex(book, options.chapterId)
  const before = index > 0 ? book.chapters[index - 1] : undefined
  const text = chapterFinalText(before ?? {})
  return text === '' ? '' : `上一章：${text}`
}

/** 下一章的正文原文（连续性锚点）。 */
function sectionNextChapterText(book, options) {
  const index = chapterIndex(book, options.chapterId)
  const after = index >= 0 && index + 1 < book.chapters.length ? book.chapters[index + 1] : undefined
  const text = chapterFinalText(after ?? {})
  return text === '' ? '' : `下一章：${text}`
}

/** 光标前/后窗口与选中段落——请求携带，不碰 book。 */
function sectionCaretWindows(book, options) {
  const { before = '', after = '', selection = '' } = options
  // 顶层 options 优先，其次读 config 里的 chatLeadChars/chatTrailChars——聊天路由把作者的配置
  // 放在 config 里传进来，只读顶层会让这两个配置项彻底失效（永远是 600/300）。
  const pick = (name, key, fallback) => {
    if (Number.isFinite(options[name])) return options[name]
    return Number.isFinite(options.config?.[key]) ? options.config[key] : fallback
  }
  const leadChars = pick('leadChars', 'chatLeadChars', 600)
  const trailChars = pick('trailChars', 'chatTrailChars', 300)
  const lead = typeof before === 'string' && leadChars > 0 ? before.slice(-leadChars) : ''
  const trail = typeof after === 'string' && trailChars > 0 ? after.slice(0, trailChars) : ''
  const passage = typeof selection === 'string' ? selection : ''
  const position = lead.trim() === '' && trail.trim() === ''
    ? ''
    : `${lead.trim() === '' ? '（光标在本文开头）' : `【光标之前】\n${lead}`}\n\n${trail.trim() === '' ? '（光标在本文末尾，后面没有内容）' : `【光标之后】\n${trail}`}`
  return [passage.trim() === '' ? '' : `【已选中的段落】\n${passage}`, position].filter((part) => part !== '').join('\n\n')
}

/** 本章全文——请求优先，回退盘上正文。 */
function sectionChapterText(book, options) {
  const chapter = chapterOf(book, options.chapterId)
  return typeof options.text === 'string' && options.text.trim() !== '' ? options.text : (chapter === undefined ? '' : chapterFinalText(chapter))
}

/** harness 开场的工具指引：细节留给按需调用。 */
function sectionToolHints() {
  return [
    '需要全文时调用 story_read；需要调查板的实体、关系、信念或设定卡时调用 story_mosaic_query。',
    '用户要新增人物、关系或世界观时，走调查板自己的审核流程提出，',
    '这段对话不能直接改板面。',
  ].join('\n')
}

const BUILDERS = {
  bookMeta: sectionBookMeta,
  chapterList: sectionChapterList,
  chapterSummary: sectionChapterSummary,
  writingStyle: sectionWritingStyle,
  globalSummary: sectionGlobalSummary,
  otherSummaries: sectionOtherSummaries,
  chapterSummaryLines: sectionChapterSummaryLines,
  chapterCast: sectionChapterCast,
  chapterRelations: sectionChapterRelations,
  settingCards: sectionSettingCards,
  boardDigest: sectionBoardDigest,
  suspectFacts: sectionSuspectFacts,
  previousChapterText: sectionPreviousChapterText,
  nextChapterText: sectionNextChapterText,
  caretWindows: sectionCaretWindows,
  chapterText: sectionChapterText,
  toolHints: sectionToolHints,
}

/**
 * 作者可以用副本替换的 section。
 *
 * 只有「官方文本与当前章节、与本次请求都无关」的那些。章节级（本章人物、本章梗概、前后章原文）
 * 与请求级（光标窗口、本章正文）的 section 刻意排除：它们的副本会把一章的事实钉到每一章上。
 *
 * 已知取舍：chapterList 与 globalSummary 虽然不随章节变化，但它们的官方文本会随着写作推进而变
 * （章节清单带字数与「空」标记，全书梗概带「可能滞后」标记）。作者一旦保存副本，这一段就冻结成
 * 快照——新增章节、字数变化、梗概过期都不会再体现。这是「替换」这件事的语义，不是缺陷；
 * 想跟着正文走，就重置回官方文本。
 *
 * 定义在这里而不是 `scenes.js`：section 是上下文层的概念，哪个 section 不随章节变化是 builder
 * 自己的性质。`scenes.js` 把这个判断以 `REPLACEABLE_SECTIONS.has(key)` 的形状交给路由。
 */
const REPLACEABLE = new Set([
  'bookMeta', 'chapterList', 'globalSummary', 'settingCards', 'boardDigest', 'suspectFacts',
])

/** 这个 section 是否允许用副本替换。 */
export function isReplaceableSection(key) {
  return REPLACEABLE.has(key)
}

/**
 * `isReplaceableSection` 的只读查询对象，给路由的 `.has(part)` 用。
 *
 * 冻结的对象而不是 Set：一个导出的 `Set` 谁都能 `add('chapterText')` 或 `clear()`，
 * 于是「这一部分不能替换」那道白名单可以被任意调用方静默改掉。
 */
export const REPLACEABLE_SECTIONS = Object.freeze({
  has: isReplaceableSection,
  size: REPLACEABLE.size,
})

// ---------------------------------------------------------------------------
// 入口与裁剪
// ---------------------------------------------------------------------------

function chapterOf(book, chapterId) {
  return chapterId === undefined ? undefined : book.chapters.find((c) => c.id === chapterId)
}

function chapterIndex(book, chapterId) {
  return chapterId === undefined ? -1 : book.chapters.findIndex((c) => c.id === chapterId)
}

/**
 * 按配方组装上下文。章节裁剪沿用 assembleContext 的规则：从尾部丢非 pinned 的 section，
 * 但第一个 section 永远保留——一个略超预算的概览好过什么都没有。
 */
export function buildContext(recipeName, book, options = {}) {
  const recipe = RECIPES[recipeName]
  if (recipe === undefined) throw new Error(`unknown context recipe: ${recipeName}`)
  // Recipe-level options come first, the caller's options win: a recipe may fix a format
  // (chapterListStyle) while the caller supplies the data (chapterId, caret windows).
  const opts = { ...recipe.options, ...options }
  if (opts.chapterId !== undefined && !book.chapters.some((c) => c.id === opts.chapterId)) {
    throw new Error('unknown chapter')
  }
  const budget = recipe.budget(opts.config)
  const sections = []
  let total = 0
  for (let index = 0; index < recipe.sections.length; index += 1) {
    const name = recipe.sections[index]
    // Everything left would be dropped by the trim below (already over budget, and no pinned
    // section among them), so building it is wasted work — and for `globalSummary` that work is a
    // sha256 over the whole book, paid on every keystroke for a section nobody receives.
    if (total > budget && index > 0 && !recipe.sections.slice(index).some((rest) => PINNED.has(rest))) break
    const build = BUILDERS[name]
    if (build === undefined) throw new Error(`unknown context section: ${name}`)
    // The writer's copy for THIS scene wins over the builder — but only for a section that is
    // allowed to be replaced. The route refuses the rest, and this is the second lock on the same
    // door: a caller passing a whole book's overrides cannot pin one chapter's cast onto another.
    const copy = isReplaceableSection(name) ? opts.overrides?.[name] : undefined
    const text = typeof copy === 'string' && copy !== '' ? copy : build(book, opts)
    if (text === '') continue
    sections.push({ key: name, text })
    total += text.length
  }
  const pinned = new Set(sections.filter((s) => PINNED.has(s.key)).map((s) => s.key))
  if (sections.length > 0) pinned.add(sections[0].key)
  // A running total, not a re-sum per dropped section: the loop used to be O(n²) over the
  // assembled text, and every section carries a whole chapter on the long recipes.
  while (total > budget) {
    let dropAt = -1
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      if (!pinned.has(sections[i].key)) { dropAt = i; break }
    }
    if (dropAt < 0) break
    total -= sections[dropAt].text.length
    sections.splice(dropAt, 1)
  }
  return { text: sections.map((s) => s.text).join('\n'), sections: sections.map((s) => s.key), budget,
    // `parts` lets a route place one section in a specific prompt slot (e.g. the board under its
    // own 【调查板】 heading) without re-deriving it.
    parts: Object.fromEntries(sections.map((s) => [s.key, s.text])) }
}

/** 头注释里承诺的：配方名与 section 名的可查清单。 */
export function contextCatalog() {
  return {
    recipes: Object.fromEntries(Object.entries(RECIPES).map(([name, r]) => [name, [...r.sections]])),
    sections: Object.keys(BUILDERS),
  }
}
