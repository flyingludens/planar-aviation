/**
 * Writing AI actions: review, critique, suggest, continue, chat.
 */
import { buildSuggestPrompt, cleanModelText, parseSuggestion } from './llm.js'
import { assembleContext } from './overview.js'
import { chapterFinalText } from './text.js'
import { buildContext } from './context.js'
import { readBook } from './store.js'
import { promptFor } from './prompts.js'
import {
  callChat, callModel, callModelFull, cleanContinuation, continueSystem, extractProposal,
  modelMaxTokens, outputBudget, parseCritiqueBlock, parseReviewBlock, stripProposal,
} from './ai.js'
import {
  appConfig, currentLibrary, failError, logModel, modelCtx, overviewBudget, selectionFor,
} from './runtime.js'

const REVIEW_TEXT_LIMIT = 20000
const INSTRUCTION_LIMIT = 2000

const logged = (action) => (event) => logModel({ ...event, action })

export async function reviewChapter({ bookFolder, chapterId, text, signal = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  const { book } = await readBook(library, bookFolder)
  const chapter = chapterId === undefined ? undefined : book.chapters.find((row) => row.id === chapterId)
  const body = typeof text === 'string' && text.trim() !== '' ? text : (chapter === undefined ? '' : chapterFinalText(chapter))
  if (body.trim() === '') throw failError('这一节还没有内容可以审阅。')
  const section = body.slice(0, REVIEW_TEXT_LIMIT)
  const clipped = body.length > section.length
  const selection = await selectionFor('suggest')
  const { text: raw, truncated } = await callModelFull(ctx, {
    log: logged('review'),
    selection,
    system: await promptFor('review', config),
    input: `【本节】${chapter?.title ?? ''}\n\n${section}`,
    maxTokens: await modelMaxTokens(ctx, selection, outputBudget(section.length, 0.25, [900, 8000])),
    signal,
  })
  return { issues: parseReviewBlock(raw), truncated, clipped }
}

export async function critiqueChapter({ bookFolder, chapterId, before, after, text, direction, signal = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  const { book } = await readBook(library, bookFolder)
  const chapter = chapterId === undefined ? undefined : book.chapters.find((row) => row.id === chapterId)
  if (chapter === undefined) throw failError('先打开一章，再要文法锐评。')
  const leadChars = Math.max(0, Number.isFinite(config?.critiqueLeadChars) ? config.critiqueLeadChars : 1200)
  const trailChars = Math.max(0, Number.isFinite(config?.critiqueTrailChars) ? config.critiqueTrailChars : 400)
  const shown = typeof text === 'string' && text.trim() !== '' ? text : chapterFinalText(chapter)
  const lead = leadChars === 0 ? '' : (typeof before === 'string' && before !== '' ? before : shown).slice(-leadChars)
  const trail = typeof after === 'string' ? after.slice(0, trailChars) : ''
  if (lead.trim() === '') throw failError('先写一点内容，锐评才有落点。')
  const steer = typeof direction === 'string' && direction.trim() !== ''
    ? `\n\n【这次重点】\n${direction.trim()}`
    : ''
  const selection = await selectionFor('suggest')
  const { text: raw, truncated } = await callModelFull(ctx, {
    log: logged('critique'),
    selection,
    system: await promptFor('critique', config),
    input: `【本节】${chapter?.title ?? ''}\n\n${lead}${trail.trim() === '' ? '' : `\n\n【其后】\n${trail}`}${steer}`,
    maxTokens: await modelMaxTokens(ctx, selection, outputBudget(lead.length + trail.length, 0.25, [900, 6000])),
    signal,
  })
  return { critique: parseCritiqueBlock(raw), truncated }
}

/** @param {{ bookFolder: string, chapterId: string, text: string, instruction: string, role?: string, before?: string, after?: string, signal?: AbortSignal, onDelta?: (text: string) => void }} opts */
export async function suggestRewrite({ bookFolder, chapterId, text, instruction, role, before, after, signal = undefined, onDelta = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  if (typeof text !== 'string' || text.trim() === '') throw failError('先选中或写好一段文字，再要改写。')
  const { book } = await readBook(library, bookFolder)
  const { text: context } = assembleContext(book, chapterId, overviewBudget())
  const leadChars = Math.max(0, Number.isFinite(config?.suggestLeadChars) ? config.suggestLeadChars : 1200)
  const trailChars = Math.max(0, Number.isFinite(config?.suggestTrailChars) ? config.suggestTrailChars : 600)
  const lead = typeof before === 'string' && leadChars > 0 ? before.slice(-leadChars) : ''
  const trail = typeof after === 'string' && trailChars > 0 ? after.slice(0, trailChars) : ''
  const windows = [
    lead !== '' ? `【选段之前】\n${lead}` : '',
    trail !== '' ? `【选段之后】\n${trail}` : '',
  ].filter(Boolean)
  const steer = typeof instruction === 'string' ? instruction.slice(0, INSTRUCTION_LIMIT) : ''
  const raw = await callModel(ctx, {
    log: logged('rewrite'),
    selection: await selectionFor(role === 'chat' ? 'chat' : 'suggest'),
    ...buildSuggestPrompt({ text, instruction: steer, context, windows, system: await promptFor('suggest', config) }),
    signal,
    onDelta,
  })
  return { suggestion: parseSuggestion(raw, text), overviewChars: context.length }
}

export const DETAIL_LAYER_SYSTEM = [
  '你是小说描写细化助手。用户给你上一层的一段描写，请写出下一层更精细的描写和阐述。',
  '要求：忠实原文的意思、人物与叙事视角，不改变情节走向；把原文里一笔带过的动作、神态、感官细节（视觉、听觉、触觉、气味）、环境质感与细微心理写具体，让读者能看见画面。',
  '这是比上一层更细一层的扩写，不要写成摘要或提纲，篇幅可长于上一层。只输出这一层的正文本身，不要解释、不要标题、不要引号、不要 Markdown 代码块。',
].join('\n')

/** 精细度下一层 AI 生成：以 anchorText（记住的上一层选段）为依据写更精细的描写正文。 */
export async function generateDetailLayer({ bookFolder, chapterId, anchorText, parentContext = '', depth = 2, signal = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  void config
  if (typeof anchorText !== 'string' || anchorText.trim() === '') throw failError('先选中一段文字，再生成更精细的一层。')
  const { book } = await readBook(library, bookFolder)
  let context = ''
  try {
    context = assembleContext(book, chapterId, overviewBudget()).text
  } catch {
    // 刚新建尚未落盘的章节在磁盘读回里没有：回落用调用方传入的内存 parentContext 作上下文。
    context = ''
  }
  const windows = []
  if (context) windows.push(`【全书与章节背景】\n${context}`)
  if (parentContext && String(parentContext).trim() !== '') windows.push(`【上一层完整上下文（参照，不要整段复述）】\n${String(parentContext).slice(0, 1200)}`)
  windows.push(`【需要细化的上一层原文】\n${anchorText}`)
  windows.push(`【本次要求】\n写出第 ${depth} 层（比上一层更精细）的描写与阐述，聚焦上面这一段。`)
  const raw = await callModel(ctx, {
    log: logged('detail-layer'),
    selection: await selectionFor('suggest'),
    system: DETAIL_LAYER_SYSTEM,
    input: windows.join('\n\n'),
    signal,
  })
  return { text: cleanModelText(raw) }
}

/** @param {{ bookFolder: string, chapterId: string, text: string, before?: string, after?: string, role?: string, signal?: AbortSignal, onDelta?: (text: string) => void }} opts */
export async function continueWriting({ bookFolder, chapterId, text, before, after, role, signal = undefined, onDelta = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  const head = typeof before === 'string' ? before : text
  const tailAfter = typeof after === 'string' ? after : ''
  if (typeof head !== 'string' || head.trim() === '') return { continuation: '' }
  const { book } = await readBook(library, bookFolder)
  const leadChars = Math.max(0, Number.isFinite(config?.continueLeadChars) ? config.continueLeadChars : 400)
  const trailChars = Math.max(0, Number.isFinite(config?.continueTrailChars) ? config.continueTrailChars : 200)
  const contextChars = Math.max(0, Number.isFinite(config?.continueContextChars) ? config.continueContextChars : 200)
  const lead = leadChars === 0 ? '' : head.slice(-leadChars)
  const trail = trailChars === 0 ? '' : tailAfter.slice(0, trailChars)
  const budget = overviewBudget()
  const { text: context } = contextChars === 0
    ? { text: '' }
    : assembleContext(book, chapterId, Math.min(budget, contextChars))
  const raw = await callModel(ctx, {
    log: logged('continue'),
    selection: await selectionFor(role === 'chat' ? 'chat' : 'continue'),
    system: continueSystem(lead || head.slice(-400), trail),
    input: [
      context ? `【上下文】\n${context}` : '',
      lead === '' ? '' : `【光标之前】\n${lead}`,
      trail.trim() === '' ? '' : `【光标之后】\n${trail}`,
    ].filter(Boolean).join('\n\n'),
    maxTokens: 120,
    signal,
    onDelta,
  })
  return { continuation: cleanContinuation(raw, lead) }
}

/** @param {{ bookFolder: string, history?: any[], message: string, chapterId?: string, before?: string, after?: string, selection?: string, signal?: AbortSignal, onDelta?: (text: string) => void }} opts */
export async function chatAboutBook({ bookFolder, history, message, chapterId, before, after, selection, signal = undefined, onDelta = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  if (typeof message !== 'string' || message.trim() === '') throw failError('chat 需要一句话。')
  if (history !== undefined && history !== null && !Array.isArray(history)) {
    throw failError('chat 的历史必须是数组。')
  }
  const { book } = await readBook(library, bookFolder)
  const assembled = buildContext('chat', book, {
    chapterId, before, after, selection,
    overrides: book.contextOverrides?.chat ?? {},
    config: { chatLeadChars: config?.chatLeadChars, chatTrailChars: config?.chatTrailChars },
  })
  const board = assembled.parts.boardDigest ?? ''
  const digest = [
    [assembled.parts.bookMeta, assembled.parts.chapterList, assembled.parts.chapterCast, assembled.parts.settingCards]
      .filter((part) => part !== undefined && part !== '').join('\n'),
    board === '' ? '' : `【调查板】\n${board}`,
    assembled.parts.suspectFacts ?? '',
  ].filter((part) => part !== '').join('\n\n')
  const chapter = chapterId === undefined ? undefined : book.chapters.find((row) => row.id === chapterId)
  const where = chapter === undefined
    ? ''
    : `【本章】${chapter.title || '未命名'}（共 ${(chapter.text ?? '').length} 字）`
  const context = [where, assembled.parts.caretWindows ?? ''].filter((part) => part !== '').join('\n\n')
  const raw = await callChat(ctx, {
    log: logged('chat'),
    selection: await selectionFor('chat'),
    digest,
    history,
    input: message,
    context,
    allowSearch: config?.webSearch !== false,
    chatSystem: await promptFor('chat', config),
    signal,
    onDelta,
  })
  return { reply: stripProposal(raw.text), proposal: extractProposal(raw.text), truncated: raw.truncated === true }
}
