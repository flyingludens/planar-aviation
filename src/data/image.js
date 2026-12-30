/**
 * Character portraits: asking an image model for one, and keeping it beside the book.
 *
 * The panel is a writing tool, so a portrait is not decoration — it is the writer's answer to "who
 * is this person", and it belongs to the manuscript the way a name and a summary do. That decides
 * where it lives: inside the book's own directory, next to book.json, so moving or copying the book
 * carries the pictures with it. A copy in browser storage would vanish with a cache clear, and a
 * base64 string inside book.json would turn a readable manuscript file into a blob.
 *
 * The provider is Agnes, reached over plain HTTP rather than through `ctx.llm`: the host's model
 * service speaks the chat-completions shape only, and an image call is a different endpoint with a
 * different response. The credential is not a second key to configure — it is the SAME key the
 * writer already gave dsh for the text models, read from the environment variable the host's own
 * provider entry declares, so there is one place to set it and no place to leak it.
 */
import { join } from 'path'
import { ensureDir, listDir, readBytesFile, removePath, writeFileAtomic } from './io.js'
import { AGNES_IMAGE_MODEL, AGNES_PROVIDER, resolveAgnesKey } from './agnes.js'

/** The built-in image endpoint; kept as exports because callers and tests named them here. */
export const IMAGE_PROVIDER = AGNES_PROVIDER
export const resolveImageKey = resolveAgnesKey

/**
 * The image model. One name here, used by the route and shown in the failure message: when a
 * generation fails because the account has no access, the writer needs to know WHICH model was
 * asked for, or the error reads as "the feature is broken".
 */
const IMAGE_MODEL = AGNES_IMAGE_MODEL

/**
 * A portrait is square, and 1K is the smallest output the model offers.
 *
 * Ratio 1:1 and size 1K are the model's own vocabulary (see the API reference: size takes 1K/2K/
 * 3K/4K and ratio takes 1:1, 3:4, …). A portrait card is square on the board, so anything other
 * than 1:1 would be cropped by the frame it is drawn in.
 */
export const IMAGE_REQUEST_SHAPE = { size: '1K', ratio: '1:1' }

/** Where portraits live inside a book directory. */
const PORTRAIT_DIR = 'portraits'

/**
 * How large one picture may be, in bytes.
 *
 * A 1K square PNG is a few hundred KB. The limit exists because both paths (`b64_json` in the
 * response, and the download behind `url`) are unbounded by the API contract: a huge body is read
 * into memory whole and then copied again by `Buffer.from`, which is how a single request takes the
 * process down.
 */
const MAX_IMAGE_BYTES = 20 * 1024 * 1024

/** How long a picture download may take before it is abandoned. */
const DOWNLOAD_TIMEOUT_MS = 30000

/** Refuse a body that is already over the limit, before decoding or copying it. */
function assertImageSize(bytes, what) {
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw new Error(`${what}超过上限（${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MB）。`)
  }
  return bytes
}

/**
 * Whether a URL points somewhere this process should be fetching from.
 *
 * The image URL comes from the provider's RESPONSE, and the provider can be one the writer
 * configured. Downloading it unchecked turns a malicious endpoint into a reader of whatever the
 * machine can reach — a router page, a metadata service — and hands the bytes back to the client.
 * Only http(s) is accepted, and loopback/private/link-local hosts are refused; a picture host is
 * on the public internet, unlike a model endpoint on 127.0.0.1 (which is why `custom-provider.js`
 * deliberately allows those).
 */
function allowedImageUrl(raw) {
  let url
  try { url = new URL(String(raw)) } catch { return undefined }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
  // `URL` keeps the brackets on an IPv6 literal: `[::1]`, not `::1`. A trailing dot is the same
  // name in DNS (`localhost.` resolves like `localhost`), so it is stripped before comparing.
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
  if (host === '' || host === 'localhost' || host.endsWith('.localhost')) return undefined
  if (isPrivateIpv4(host)) return undefined
  if (host.includes(':')) return isPrivateIpv6(host) ? undefined : url
  return url
}

/**
 * Whether a dotted-quad literal is loopback, private, link-local or unspecified.
 *
 * `169.254.0.0/16` is the one that matters most: every cloud's metadata service lives there, and
 * an image URL is the one place a third party gets to name an address the server will fetch.
 */
function isPrivateIpv4(host) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (match === null) return false
  const [a, b] = [Number(match[1]), Number(match[2])]
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  return false
}

/**
 * Whether an IPv6 literal is local, loopback, or an IPv4 address in disguise.
 *
 * The disguise is the point. `::ffff:169.254.169.254` — and its hex spelling
 * `::ffff:a9fe:a9fe` — reaches the metadata service, and the old check compared the whole string
 * against `::1`/`fe80`/`fc*` and let it through: the address was fetched for real. So an
 * IPv4-mapped or IPv4-compatible address is decoded and judged by the IPv4 rule.
 */
function isPrivateIpv6(host) {
  const value = host.split('%')[0]
  if (value === '::1' || value === '::') return true
  if (/^fe[89ab]/.test(value)) return true
  if (/^f[cd]/.test(value)) return true
  // IPv4-mapped (`::ffff:`) and IPv4-compatible (`::`) forms, in dotted or hex spelling.
  const dotted = /^::(?:ffff:)?(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(value)
  if (dotted !== null) return isPrivateIpv4(dotted[1])
  const hex = /^::(?:ffff:)?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(value)
  if (hex !== null) {
    const high = parseInt(hex[1], 16)
    const low = parseInt(hex[2], 16)
    const quad = [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.')
    return isPrivateIpv4(quad)
  }
  return false
}

/**
 * What each style asks the model for.
 *
 * One clause per style rather than a word, because "anime" alone produces several different
 * pictures: the aim here is four looks a writer can tell apart and keep consistent across a cast.
 * Both languages are written out — a Chinese prompt with an English style clause reads as two
 * instructions and the model obeys the one it likes.
 */
const STYLE_CLAUSES = {
  realistic: {
    zh: '写实油画质感，克制的色彩，柔和自然光',
    en: 'painterly realism, restrained palette, soft natural light',
  },
  anime: {
    zh: '日式动画风格，干净线条，明快配色，赛璐璐上色',
    en: 'japanese animation style, clean linework, bright palette, cel shading',
  },
  pixel: {
    zh: '像素画风格，有限色板，清晰像素边缘，复古电子游戏美术',
    en: 'pixel art, limited palette, crisp pixel edges, retro game art',
  },
  sketch: {
    zh: '铅笔素描风格，单色，交叉排线，纸张质感',
    en: 'pencil sketch, monochrome, cross hatching, paper texture',
  },
}

/**
 * What kind of picture each kind of card wants.
 *
 * A card is a character, an item or a place, and the three are photographed differently: a person
 * is a portrait with a face in frame, an object is a still life with the object filling the frame,
 * a place is a scene with no subject in front of it. One shared "character portrait of …" opening
 * meant an item called 停摆的怀表 came back as a picture of a person holding a watch, which is a
 * picture of nobody the writer knows.
 *
 * `framing` and `subject` are both per kind: the constraint that keeps a head in frame is wrong for
 * a watch, and "centred, facing the viewer" is meaningless for a warehouse.
 */
const KIND_CLAUSES = {
  character: {
    subject: { zh: '人物', en: 'character' },
    framing: {
      zh: '整个头部完整入画，头顶留出空隙，头肩居中，面向观者，眼睛看向镜头',
      en: 'Full head visible in frame with space above the hair, head and shoulders centred, facing the viewer, looking at the camera',
    },
    rules: {
      zh: '简洁背景，画面中不要出现文字或水印，不要裁掉脸部',
      en: 'Plain background, no text, no watermark, no cropped face',
    },
  },
  item: {
    subject: { zh: '物品', en: 'object' },
    framing: {
      zh: '物品完整入画并占据画面主体，静物特写，交代材质与磨损，不需要人物',
      en: 'The object fills and dominates the frame, still-life close-up, showing material and wear, no people',
    },
    rules: {
      zh: '简洁背景，画面中不要出现文字或水印，不要出现人物',
      en: 'Plain background, no text, no watermark, no people',
    },
  },
  place: {
    subject: { zh: '场景', en: 'place' },
    framing: {
      zh: '场景全景，交代空间结构与光线，作为背景环境呈现，画面中没有需要辨认的人物',
      en: 'A wide view of the place showing its structure and light, presented as an environment, with no one in the foreground to identify',
    },
    rules: {
      zh: '画面中不要出现文字或水印，不要出现正脸人物',
      en: 'No text, no watermark, no identifiable faces',
    },
  },
}

/**
 * Which of the three pictures a card asks for: a portrait, a still life, or a scene.
 *
 * The card's own kind decides now that there are five of them. A person gets a portrait; an object
 * gets a still life; a place, an organisation and an event all get a scene — an organisation has no
 * single face, and its emblem or its room is a truer picture than an invented member. An unknown
 * kind is treated as a scene: a room with nobody in it is a harmless picture, whereas a portrait of
 * an unknown thing is a picture of a made-up stranger.
 */
export function pictureKindOf({ kind }) {
  if (kind === 'character') return 'character'
  if (kind === 'item') return 'item'
  return 'place'
}

/**
 * The prompt for one card.
 *
 * The writer's own words come first — name, role, summary, status chips — because a portrait that
 * ignores the summary is a picture of a different character. The rest is craft the writer should
 * not have to type every time: it asks for a picture of the KIND, and it keeps the style neutral
 * enough to sit beside the others on the board.
 *
 * The language is passed in: a Chinese book's names and summaries are in Chinese, and a prompt
 * half in each produces a mismatched picture — down to the punctuation, so the joining marks are
 * chosen per language too.
 */
export function buildPortraitPrompt({ name, role, summary, statuses, category, language, style, kind }) {
  const parts = []
  const who = String(name ?? '').trim()
  if (who !== '') parts.push(who)
  const roleText = String(role ?? '').trim()
  if (roleText !== '') parts.push(roleText)
  const summaryText = String(summary ?? '').trim()
  if (summaryText !== '') parts.push(summaryText)
  const en = language === 'en'
  // The joining mark follows the language: a Chinese 、 inside an English prompt reads as a typo to
  // the model, and the point of writing the English clause set separately was to not do that.
  const listSep = en ? ', ' : '、'
  const partSep = en ? ', ' : '，'
  const chips = (Array.isArray(statuses) ? statuses : [])
    .map((status) => String(status?.label ?? '').trim())
    .filter((label) => label !== '')
  if (chips.length > 0) parts.push(chips.join(listSep))
  const categoryText = String(category ?? '').trim()
  if (categoryText !== '') parts.push(categoryText)
  const subject = parts.join(partSep)
  // An unknown style falls back to the default rather than producing a prompt with no style clause
  // at all, which the model would fill in with whatever it likes most.
  const look = STYLE_CLAUSES[style] ?? STYLE_CLAUSES.realistic
  // `pictureKindOf` answers one of the three keys of KIND_CLAUSES, so a second fallback here was
  // unreachable code that read as if a fourth picture kind existed.
  const shape = KIND_CLAUSES[pictureKindOf({ kind })]
  // The opening names the KIND first, then the card's own words: the model weights the opening
  // most heavily, and getting "this is an object" wrong at that point cannot be undone later in
  // the sentence.
  const head = en
    ? `${shape.subject.en} picture: ${subject || 'a subject from a novel'}`
    : `${shape.subject.zh}配图：${subject || '一部小说中的一个对象'}`
  // The STYLE clause comes before the kind's framing clause. The framing lines for objects and
  // places are strong photographic directives ("still-life close-up", "a wide view"), and when
  // they led, the style clause behind them lost: the writer saw a style change land on
  // characters (whose framing is about head placement and competes with nothing) and nowhere
  // else. Style first — it is the look of the whole picture, and the framing refines within it.
  // One sentence per clause, closed the way the language closes one: four clauses, four marks.
  const clauses = [head, en ? look.en : look.zh, en ? shape.framing.en : shape.framing.zh, en ? shape.rules.en : shape.rules.zh]
  return `${clauses.join(en ? '. ' : '。')}${en ? '.' : '。'}`
}

/**
 * Ask the model for one image, and return its bytes.
 *
 * The response carries either a URL or a base64 payload depending on the account, so both are
 * handled: a URL is downloaded here (the panel never talks to the storage host), base64 is decoded.
 * Returning BYTES rather than a URL is what lets the caller decide where they are kept.
 */
export async function requestPortrait({ prompt, model, apiKey, baseURL = IMAGE_PROVIDER.baseURL, fetchImpl = fetch, signal }) {
  if (typeof apiKey !== 'string' || apiKey === '') {
    throw new Error(`no image credential: set ${IMAGE_PROVIDER.apiKeyEnv}, the same key the agnes provider already uses`)
  }
  let response
  try {
    response = await fetchImpl(`${baseURL}/images/generations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model ?? IMAGE_MODEL,
        prompt,
        size: IMAGE_REQUEST_SHAPE.size,
        ratio: IMAGE_REQUEST_SHAPE.ratio,
      }),
      signal,
    })
  } catch (error) {
    throw new Error(`图像接口连接失败：${error?.message ?? error}`, { cause: error })
  }
  if (!response.ok) {
    // The body carries the provider's own reason (quota, unknown model, moderation). It is more
    // useful than the status code, so it is read and passed on rather than swallowed.
    const detail = await response.text().catch(() => '')
    throw new Error(`image request failed: HTTP ${response.status}${detail === '' ? '' : ` ${detail.slice(0, 400)}`}`)
  }
  const payload = await response.json()
  const first = Array.isArray(payload?.data) ? payload.data[0] : undefined
  if (first === undefined || first === null) throw new Error('image request returned no image')
  if (typeof first.b64_json === 'string' && first.b64_json !== '') {
    // Every base64 character is at most one byte, so the encoded length is a usable ceiling
    // checked BEFORE decoding.
    if (first.b64_json.length > MAX_IMAGE_BYTES) throw new Error('图片过大，已放弃保存。')
    return assertImageSize(Buffer.from(first.b64_json, 'base64'), '图片')
  }
  if (typeof first.url === 'string' && first.url !== '') {
    const target = allowedImageUrl(first.url)
    if (target === undefined) throw new Error('图片地址不可用：只接受公网 http/https 地址。')
    const controller = new globalThis.AbortController()
    const timer = globalThis.setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS)
    // The caller's own signal (a cancelled generation) still cancels the download.
    if (signal !== undefined) signal.addEventListener('abort', () => controller.abort(), { once: true })
    try {
      const download = await fetchImpl(target.href, { signal: controller.signal })
      if (!download.ok) throw new Error(`image download failed: HTTP ${download.status}`)
      // A declared length over the cap is refused before the body is read at all.
      const declared = Number(download.headers?.get?.('content-length'))
      if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES) throw new Error('图片过大，已放弃保存。')
      return assertImageSize(Buffer.from(await download.arrayBuffer()), '图片')
    } catch (error) {
      if (error?.name === 'AbortError') throw new Error('下载图片超时。', { cause: error })
      throw error
    } finally {
      globalThis.clearTimeout(timer)
    }
  }
  throw new Error('image request returned no image data')
}

/**
 * The base name a portrait is stored under, extension aside.
 *
 * The id is NOT cleaned up into a safe name: `a b`, `a/b` and `ab` all collapsed to `ab.png`, so the
 * second picture silently overwrote the first while the comment claimed "one per entity". An id is
 * generated by `domain/ids.js` (`<prefix>-<uuid>`), so an id that needs cleaning is not one of
 * ours — it is refused, and the caller sees why.
 */
function portraitBaseName(entityId) {
  const id = String(entityId ?? '')
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('invalid entity id for a portrait')
  return id
}

/**
 * The type of an image from its first bytes.
 *
 * The model returns PNG in practice, but the account may be served WebP or JPEG, and a file saved
 * with the wrong extension is a file the browser will not display. So the extension follows the
 * bytes rather than being assumed.
 */
export function imageExtension(bytes) {
  const buffer = Buffer.from(bytes)
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50) return 'png'
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpg'
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  // An unknown container is still worth keeping: the panel shows it if the browser can, and the
  // bytes are the model's answer either way.
  return 'png'
}

/** Save one portrait inside the book, replacing any earlier one for the same entity. */
export async function savePortrait(bookDirPath, entityId, bytes) {
  const dir = join(bookDirPath, PORTRAIT_DIR)
  await ensureDir(dir)
  const base = portraitBaseName(entityId)
  const extension = imageExtension(bytes)
  const name = `${base}.${extension}`
  // Write the new picture FIRST, under a temporary name, and only then remove the old one.
  //
  // The order used to be reversed, and that was a way to lose a portrait outright: the old files
  // were deleted before the new bytes were written, so an error in between — a full disk, a
  // killed process — left the card with no picture at all and nothing to recover from. The
  // atomic write makes the new image appear in one step, so at every moment the card has either
  // the picture it had or the picture that was just made.
  const target = join(dir, name)
  await writeFileAtomic(target, Buffer.from(bytes))
  // The previous file may have a different extension (png today, webp yesterday), and leaving it
  // behind would give the reader two portraits for one card. Done after the new file is in place,
  // and told which name to keep so it cannot delete what was just written.
  await removePortraits(bookDirPath, entityId, name)
  return `${PORTRAIT_DIR}/${name}`
}

/**
 * Every file that is a portrait of this entity, whatever extension it was saved under.
 *
 * `keep` is the name that was just written. It is excluded because the same entity id produces
 * the same base name for every extension: without this, saving a new picture deleted it a moment
 * after it landed, which looked exactly like "the portrait never saved".
 */
async function removePortraits(bookDirPath, entityId, keep) {
  const dir = join(bookDirPath, PORTRAIT_DIR)
  const base = portraitBaseName(entityId)
  // Nothing saved yet is the normal first case, not a failure: a missing directory reads as none.
  const entries = await listDir(dir) ?? []
  for (const entry of entries) {
    const name = entry.name
    if (name === keep) continue
    if (name === base || name.startsWith(`${base}.`)) {
      await removePath(join(dir, name)).catch(() => {})
    }
  }
}

/**
 * Read a stored portrait back as a data URI.
 *
 * The panel cannot fetch the file directly: the host's route surface is POST-only, so there is no
 * static path to point an img at. Handing the bytes back inline keeps the picture and the book in
 * one place while still letting the page draw it.
 */
export async function readPortrait(bookDirPath, relativePath) {
  if (typeof relativePath !== 'string' || relativePath === '') return null
  // Only the portraits directory may be read: the relative path travels from the client, and a
  // path that could name book.json or anything above it must not be followed.
  if (!relativePath.startsWith(`${PORTRAIT_DIR}/`) || relativePath.includes('..')) return null
  // A DIRECTORY path (`portraits/`) reads as EISDIR, not ENOENT: the miss would surface as a 500.
  // Only one concrete file with a known extension may be read.
  const fileName = relativePath.slice(PORTRAIT_DIR.length + 1)
  if (fileName === '' || fileName.includes('/') || !/^[A-Za-z0-9_-]+\.(png|jpg|webp)$/.test(fileName)) return null
  const file = join(bookDirPath, relativePath)
  // A portrait that was never generated (or is already gone) reads as no bytes, and no bytes is
  // `null` — a miss, not an error.
  const bytes = await readBytesFile(file)
  if (bytes === undefined) return null
  const extension = relativePath.slice(relativePath.lastIndexOf('.') + 1)
  const type = extension === 'jpg' ? 'image/jpeg' : extension === 'webp' ? 'image/webp' : 'image/png'
  return `data:${type};base64,${bytes.toString('base64')}`
}
