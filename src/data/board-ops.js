/**
 * Investigation board operations: check, ask, relate, portraits, proposals, consistency, overview.
 */
import { randomUUID } from 'crypto'
import {
  buildMosaicAskPrompt, buildMosaicCheckPrompt, buildMosaicRelatePrompt,
  buildOverviewPrompt, parseMosaicProposal, parseMosaicRelate, stripJsonBlock,
} from './llm.js'
import {
  buildPortraitPrompt, readPortrait as readPortraitImage, requestPortrait, resolveImageKey, savePortrait,
} from './image.js'
import { AGNES_PROVIDER } from './agnes.js'
import { applyMosaicProposal, applyProposalToBook, mosaicDigest } from './mosaic.js'
import { chapterFinalText, wholeFinalText } from './text.js'
import { hashText } from './hash.js'
import { staleEntries } from './overview.js'
import { buildContext } from './context.js'
import { promptFor } from './prompts.js'
import {
  bookDir, deleteProposal as deleteProposalOnDisk, listProposals as listProposalsOnDisk,
  readBook, setProposalStatus as setProposalStatusOnDisk, writeBook, writeProposal,
} from './store.js'
import { readSettings } from './settings.js'
import { normalizeBook } from './model.js'
import {
  callModel, callModelFull, modelMaxTokens, outputBudget, parseIssueBlock,
} from './ai.js'
import {
  appConfig, currentLibrary, failError, logModel, modelCtx, selectionFor,
} from './runtime.js'

const CHECK_TEXT_LIMIT = 20000
const CONSISTENCY_TEXT_LIMIT = 24000

const logged = (action) => (event) => logModel({ ...event, action })

export async function mosaicCheck({ bookFolder, chapterId, text, signal = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  const { book } = await readBook(library, bookFolder)
  const chapter = book.chapters.find((row) => row.id === chapterId)
  const digest = buildContext('mosaicCheck', book, {
    chapterId, config, overrides: book.contextOverrides?.['mosaic.check'] ?? {},
  }).parts.boardDigest ?? ''
  const body = typeof text === 'string' && text.trim() !== '' ? text : (chapter === undefined ? '' : chapterFinalText(chapter))
  if (body.trim() === '') throw failError('这一章还没有内容可以检查。')
  const seen = body.slice(0, CHECK_TEXT_LIMIT)
  const clipped = body.length > seen.length
  const prompt = buildMosaicCheckPrompt({ digest, chapterTitle: chapter?.title ?? '', text: seen, system: await promptFor('mosaic.check', config) })
  const selection = await selectionFor('mosaic')
  const { text: raw, truncated } = await callModelFull(ctx, {
    log: logged('board.check'),
    selection,
    system: prompt.system,
    input: prompt.input,
    maxTokens: await modelMaxTokens(ctx, selection, outputBudget(body.length, 0.3, [900, 8000])),
    signal,
  })
  const proposal = parseMosaicProposal(raw, chapterId)
  if (proposal === null) throw failError(truncated ? '模型输出被截断，请重试。' : '模型没有返回可解析的提案，请重试。')
  if ((proposal.changes ?? []).length === 0) {
    return {
      proposal: null, truncated, clipped,
      message: truncated ? '模型输出被截断，没有读出可用的变化。'
        : clipped ? `这一章太长，只检查了前 ${CHECK_TEXT_LIMIT} 字，没有读出可用的变化。`
          : '没有发现需要记录的变化。',
    }
  }
  const stored = await writeProposal(library, bookFolder, { ...proposal, source: 'check' })
  return { proposal: stored, truncated, clipped }
}

export async function mosaicAsk({ bookFolder, question, signal = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  const q = typeof question === 'string' ? question.trim() : ''
  if (q === '') throw failError('先写下问题。')
  const { book } = await readBook(library, bookFolder)
  const digest = mosaicDigest(book.mosaic)
  const story = buildContext('mosaicAsk', book, { chapterId: undefined, config, overrides: book.contextOverrides?.mosaicAsk ?? {} }).text
  const prompt = buildMosaicAskPrompt({ digest, question: q, story, system: await promptFor('mosaic.ask', config) })
  const selection = await selectionFor('mosaic')
  const { text: raw } = await callModelFull(ctx, {
    log: logged('board.ask'),
    selection,
    system: prompt.system,
    input: prompt.input,
    maxTokens: await modelMaxTokens(ctx, selection, 1800),
    signal,
  })
  return { answer: raw.trim() }
}

export async function mosaicRelate({ cards, edges, bookFolder, signal = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  if (!Array.isArray(cards)) throw failError('没收到卡片，无法读关系。')
  if (cards.length < 2) throw failError('这张板上只有一张卡片，还不成其为关系。')
  const byId = new Map(cards.map((entity) => [entity.id, entity]))
  const live = (Array.isArray(edges) ? edges : []).filter((edge) => edge !== null && typeof edge === 'object'
    && typeof edge.from === 'string' && typeof edge.to === 'string' && edge.retired !== true)
  const kindOf = (edge) => (typeof edge.truth?.kind === 'string' ? edge.truth.kind : '')
  const prompt = buildMosaicRelatePrompt({
    cards,
    system: await promptFor('mosaic.relate', config),
    edges: live.map((edge) => ({
      from: edge.from, to: edge.to, kind: kindOf(edge),
      fromName: byId.get(edge.from)?.name ?? '?', toName: byId.get(edge.to)?.name ?? '?',
    })),
  })
  const selection = await selectionFor('mosaic')
  const answer = await callModelFull(ctx, {
    log: logged('board.relate'),
    selection,
    system: prompt.system,
    input: prompt.input,
    maxTokens: await modelMaxTokens(ctx, selection, 12000),
    signal,
  })
  const raw = answer.text ?? ''
  if (answer.truncated === true && raw.trim() === '') {
    throw failError('模型没能给出结果（推理占满了额度）。再点一次，或在设置里换一个模型。')
  }
  const valid = new Set(cards.map((entity) => entity.id))
  const pairKey = (from, to, kind) => `${[from, to].sort().join('|')}|${kind}`
  const drawn = new Set(live.map((edge) => pairKey(edge.from, edge.to, kindOf(edge))))
  const changes = parseMosaicRelate(raw, valid)
    .filter((change) => !drawn.has(pairKey(change.from, change.to, change.kind)))
  if (changes.length === 0) {
    return {
      proposal: null,
      truncated: answer.truncated === true,
      message: answer.truncated === true
        ? '模型输出被截断，没有读出可用的关系。再点一次，或在设置里换一个模型。'
        : '卡片简介里没有读出新的关系。',
    }
  }
  const stored = await writeProposal(library, bookFolder, {
    id: randomUUID(),
    source: 'relate',
    sourceChapterId: null,
    evidence: changes.map((change) => change.note).filter((note) => note !== ''),
    changes,
  })
  return { proposal: stored, truncated: answer.truncated === true }
}

export async function mosaicPortrait({ bookFolder, entity, language, signal = undefined }) {
  const library = await currentLibrary()
  if (entity === null || entity === undefined || typeof entity.id !== 'string') throw failError('no card to draw')
  const stored = await readSettings(appConfig().settingsPath)
  const settings = stored.image
  const providerId = settings.provider === AGNES_PROVIDER.id ? AGNES_PROVIDER.id : settings.provider
  const provider = providerId === AGNES_PROVIDER.id
    ? undefined
    : stored.providers.find((row) => row.id === providerId && row.kind === 'image')
  if (providerId !== AGNES_PROVIDER.id && provider === undefined) throw failError('图像生成使用的生图模型已不存在')
  if (provider !== undefined && (typeof provider.apiKey !== 'string' || provider.apiKey.trim() === '')) {
    throw failError('生图模型还没有 API Key')
  }
  const startedAt = Date.now()
  let relative
  try {
    const prompt = buildPortraitPrompt({
      kind: entity.kind,
      name: entity.name, role: entity.role, summary: entity.summary,
      statuses: entity.statuses, category: entity.category, language,
      style: settings.style,
    })
    const bytes = await requestPortrait({
      prompt,
      model: settings.model,
      apiKey: provider === undefined ? await resolveImageKey() : provider.apiKey.trim(),
      ...(provider === undefined ? {} : { baseURL: provider.baseURL }),
      signal,
    })
    relative = await savePortrait(bookDir(library, bookFolder), entity.id, bytes)
    await logModel({ ok: true, action: 'portrait', provider: providerId, model: settings.model, ms: Date.now() - startedAt })
  } catch (error) {
    await logModel({
      ok: false, action: 'portrait', provider: providerId, model: settings.model,
      error: String(error?.message ?? error), ms: Date.now() - startedAt,
    })
    throw error
  }
  const dataUri = await readPortraitImage(bookDir(library, bookFolder), relative)
  if (dataUri === null) throw failError('画像已保存但读不出来，请重新打开面板再试。')
  return { path: relative, dataUri }
}

export async function mosaicPortraitRead({ bookFolder, path }) {
  const library = await currentLibrary()
  const dataUri = await readPortraitImage(bookDir(library, bookFolder), path)
  if (dataUri === null) throw failError('no such portrait')
  return { dataUri }
}

export async function mosaicApply({ bookFolder, changes, proposalId, provenance }) {
  const library = await currentLibrary()
  if (!Array.isArray(changes) || changes.length === 0) throw failError('没有要应用的变更。')
  const { book, token, boardToken } = await readBook(library, bookFolder)
  const from = provenance && typeof provenance.chapterId === 'string' && provenance.chapterId !== ''
    ? { chapterId: provenance.chapterId, hash: provenance.hash }
    : undefined
  const { mosaic, applied, skipped } = applyMosaicProposal(book.mosaic, { changes }, from)
  book.mosaic = mosaic
  const written = await writeBook(library, book, { expectedToken: token, folder: bookFolder, expectedBoardToken: boardToken })
  if (typeof proposalId === 'string' && proposalId !== '') {
    await setProposalStatusOnDisk(library, bookFolder, { id: proposalId, status: 'accepted' })
  }
  return {
    applied, skipped, book: written.book,
    token: written.token, boardToken: written.boardToken, savedAt: written.savedAt,
  }
}

export async function applyProposal({ bookFolder, proposal }) {
  const library = await currentLibrary()
  if (proposal === null || typeof proposal !== 'object') throw failError('applyProposal requires a proposal')
  const { book, token, boardToken } = await readBook(library, bookFolder)
  const applied = applyProposalToBook(book, proposal)
  const written = await writeBook(library, book, { expectedToken: token, folder: bookFolder, expectedBoardToken: boardToken })
  return {
    applied, book: written.book,
    token: written.token, boardToken: written.boardToken, savedAt: written.savedAt,
  }
}

export async function listProposals({ bookFolder }) {
  const library = await currentLibrary()
  const rows = await listProposalsOnDisk(library, bookFolder)
  return { proposals: rows.filter((row) => Array.isArray(row.changes) && row.changes.length > 0) }
}

export async function setProposalStatus({ bookFolder, id, status }) {
  const library = await currentLibrary()
  if (!['pending', 'accepted', 'rejected'].includes(status)) throw failError('未知的提案状态。')
  const record = await setProposalStatusOnDisk(library, bookFolder, { id, status })
  if (record === null) throw failError('这份提案已经不在了。')
  return { proposal: record }
}

export async function deleteProposal({ bookFolder, id }) {
  const library = await currentLibrary()
  const gone = await deleteProposalOnDisk(library, bookFolder, id)
  if (!gone) throw failError('这份提案已经不在了。')
  return {}
}

export async function checkConsistency({ bookFolder, signal = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  const { book } = await readBook(library, bookFolder)
  const text = wholeFinalText(book)
  if (text.length < 200) throw failError('先写几章，再做连续性检查。')
  const selection = await selectionFor('chat')
  const joined = book.chapters
    .filter((c) => chapterFinalText(c) !== '')
    .map((c) => `## ${c.title}\n${chapterFinalText(c)}`)
    .join('\n\n')
  const input = joined.slice(0, CONSISTENCY_TEXT_LIMIT)
  const clipped = joined.length > input.length
  const { text: raw, truncated } = await callModelFull(ctx, {
    log: logged('consistency'),
    selection,
    system: await promptFor('consistency', config),
    input,
    maxTokens: await modelMaxTokens(ctx, selection, 900),
    signal,
  })
  return { issues: parseIssueBlock(raw), text: stripJsonBlock(raw), truncated, clipped }
}

export async function overview({ bookFolder, refresh, signal = undefined }) {
  const library = await currentLibrary()
  const config = appConfig()
  const ctx = modelCtx()
  const { book, token } = await readBook(library, bookFolder)
  const stale = refresh === true ? ['global', ...book.chapters.map((c) => c.id)] : staleEntries(book)
  const refreshed = []
  const selection = await selectionFor('suggest')
  const globalText = stale.includes('global') ? wholeFinalText(book) : ''
  const pending = book.chapters.filter((chapter) => stale.includes(chapter.id) && chapterFinalText(chapter) !== '')
  const [globalSummary, chapterSummaries] = await Promise.all([
    globalText === ''
      ? undefined
      : callModel(ctx, {
        log: logged('overview'),
        selection,
        ...buildOverviewPrompt({
          kind: 'global', title: book.title, text: globalText,
          system: await promptFor('overview.global', config),
        }),
        maxTokens: 256,
        signal,
      }),
    Promise.all(pending.map(async (chapter) => {
      const text = chapterFinalText(chapter)
      const summary = await callModel(ctx, {
        log: logged('overview'),
        selection,
        ...buildOverviewPrompt({
          kind: 'chapter', title: chapter.title, text,
          system: await promptFor('overview.chapter', config),
        }),
        maxTokens: 400,
        signal,
      })
      return { id: chapter.id, text: summary.trim(), basedOn: hashText(text) }
    })),
  ])
  if (globalSummary !== undefined) {
    book.overview.global = { text: globalSummary.trim(), basedOn: hashText(globalText) }
    refreshed.push('global')
  }
  for (const summary of chapterSummaries) {
    book.overview.chapters[summary.id] = { text: summary.text, basedOn: summary.basedOn }
    refreshed.push(summary.id)
  }
  const written = refreshed.length > 0 ? await writeBook(library, book, { expectedToken: token, folder: bookFolder }) : undefined
  return {
    overview: book.overview, refreshed,
    book: normalizeBook(book),
    ...(written === undefined ? {} : { token: written.token, boardToken: written.boardToken, savedAt: written.savedAt }),
  }
}
