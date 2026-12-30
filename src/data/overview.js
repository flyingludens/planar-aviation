import { buildContext, CONTINUE_BUDGET_DEFAULT, SUGGEST_BUDGET_DEFAULT } from './context.js'
import { hashText } from './hash.js'
import { chapterFinalText, wholeFinalText } from './text.js'

// Kept on this module's surface: the summary code is where callers expect them, and moving the
// definitions must not move every import.
export { hashText } from './hash.js'
export { chapterFinalText, wholeFinalText } from './text.js'

/**
 * Which cached summaries no longer match the prose they were written from.
 *
 * The only analysis left in this module: the per-chapter cast/relations/settings lists that used to
 * live beside it were a second copy of the context layer's sections (`sectionChapterCast` and
 * friends), and two copies of the same filter drift — the copy here answered a NON-EXISTENT chapter
 * with the whole-book cast, while `buildContext` throws `unknown chapter` for the same input.
 */
export function staleEntries(book) {
  const stale = []
  const globalText = wholeFinalText(book)
  const globalHash = hashText(globalText)
  if (globalText !== '' && (!book.overview?.global || book.overview.global.basedOn !== globalHash)) stale.push('global')
  for (const chapter of book.chapters) {
    const text = chapterFinalText(chapter)
    if (text === '') continue
    const cached = book.overview?.chapters?.[chapter.id]
    if (!cached || cached.basedOn !== hashText(text)) stale.push(chapter.id)
  }
  return stale
}

/**
 * Thin wrapper over buildContext, kept for the existing callers/tests until every route has
 * migrated to a recipe. `budget` caps the assembled text; the recipe decides everything else.
 *
 * The recipe is chosen by the same number that caps it: a tight budget is a keystroke-time
 * continuation, a generous one is a deliberate rewrite. Both thresholds live in `context.js`
 * beside the budgets themselves — this file used to hardcode 200 and 2000, so changing the
 * recipes' defaults would have silently left this decision behind.
 */
export function assembleContext(book, chapterId, budget = SUGGEST_BUDGET_DEFAULT) {
  const recipeName = budget <= CONTINUE_BUDGET_DEFAULT ? 'continue' : 'suggest'
  const out = buildContext(recipeName, book, {
    chapterId,
    config: { continueContextChars: budget, overviewBudget: budget },
    // The copies are stored per scene and then per part; the context layer wants the flat
    // part → text layer of the recipe being assembled. Passing the whole two-level object made
    // every copy read as a scene object instead of a string, so a saved override was silently
    // ignored on this path.
    overrides: book.contextOverrides?.[recipeName] ?? {},
  })
  return { ...out, injectedChars: out.text.length }
}
