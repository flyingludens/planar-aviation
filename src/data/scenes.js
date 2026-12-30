/**
 * The model-calling scenes, in the order a writer meets them.
 *
 * A scene is one kind of model call, not one chapter: continuation and rewrite see different
 * context, and a continuity check sees another. The page draws each scene's composition from
 * this list, so a new route that calls a model belongs here or it is invisible to the writer.
 *
 * Three combinations exist:
 *  - a `recipe` and a `promptKey` (`suggest`, `chat`, `mosaic.check`, …): the page shows the
 *    assembled context and the official system prompt, and the writer may replace either;
 *  - a `recipe` and NO `promptKey` (`continue`, `harness`): the system prompt is built in code
 *    (`continueSystem`, the harness opener), so it is neither shown nor replaceable here;
 *  - a `promptKey` and NO `recipe` (`review`, `critique`, …): only the system prompt is sent
 *    alongside the request's own text, so there are no context parts to show.
 *
 * `validateScenes()` runs when this module loads: a duplicated id, a `promptKey` no prompt owns,
 * or a `recipe` no context layer knows would otherwise surface as "the prompt is missing" or a
 * 500 on the context page, at some later moment, in somebody's session.
 */
import { PROMPTS } from './prompts.js'
import { contextCatalog } from './context.js'

export const SCENES = [
  { id: 'continue', recipe: 'continue' },
  { id: 'suggest', promptKey: 'suggest', recipe: 'suggest' },
  { id: 'chat', promptKey: 'chat', recipe: 'chat' },
  { id: 'review', promptKey: 'review' },
  { id: 'critique', promptKey: 'critique' },
  { id: 'consistency', promptKey: 'consistency' },
  { id: 'overview.chapter', promptKey: 'overview.chapter' },
  { id: 'overview.global', promptKey: 'overview.global' },
  { id: 'mosaic.check', promptKey: 'mosaic.check', recipe: 'mosaicCheck' },
  { id: 'mosaic.ask', promptKey: 'mosaic.ask', recipe: 'mosaicAsk' },
  { id: 'mosaic.relate', promptKey: 'mosaic.relate' },
  { id: 'writingStyle', promptKey: 'writingStyle' },
  { id: 'harness', recipe: 'harness' },
]

/**
 * Sections a writer may replace with a copy.
 *
 * Defined in `context.js` — which sections do not depend on the open chapter is a property of the
 * section builders — and handed on from here because this is where the route looks for the
 * scene list beside it. It is a read-only `has` interface, not a `Set`: an exported set could be
 * extended or cleared by any caller, and the route's "这一部分不能替换" would silently lose.
 */
export { REPLACEABLE_SECTIONS } from './context.js'

/** Every way the table above can be wrong, checked once at load. */
export function validateScenes() {
  const promptKeys = new Set(PROMPTS.map((row) => row.key))
  const { recipes, sections } = contextCatalog()
  const ids = new Set()
  for (const scene of SCENES) {
    if (ids.has(scene.id)) throw new Error(`duplicate scene id: ${scene.id}`)
    ids.add(scene.id)
    if (scene.promptKey !== undefined && !promptKeys.has(scene.promptKey)) {
      throw new Error(`scene ${scene.id} names unknown prompt: ${scene.promptKey}`)
    }
    if (scene.recipe !== undefined && recipes[scene.recipe] === undefined) {
      throw new Error(`scene ${scene.id} names unknown context recipe: ${scene.recipe}`)
    }
    for (const key of recipes[scene.recipe] ?? []) {
      if (!sections.includes(key)) throw new Error(`recipe ${scene.recipe} names unknown section: ${key}`)
    }
  }
  return true
}

validateScenes()
