/**
 * Writing AI actions: review, critique, suggest, continue, chat.
 */
import { buildSuggestPrompt, parseSuggestion } from './llm.js'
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

export async function suggestRewrite({ bookFolder, chapterId, text, instruction, role, before, after, signal = undefined }) {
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
  })
  return { suggestion: parseSuggestion(raw, text), overviewChars: context.length }
}

export async function continueWriting({ bookFolder, chapterId, text, before, after, role, signal = undefined }) {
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
  })
  return { continuation: cleanContinuation(raw, lead) }
}

export async function chatAboutBook({ bookFolder, history, message, chapterId, before, after, selection, signal = undefined }) {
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
  })
  return { reply: stripProposal(raw.text), proposal: extractProposal(raw.text), truncated: raw.truncated === true }
}
