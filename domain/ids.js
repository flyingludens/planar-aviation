/**
 * One id maker for both halves.
 *
 * The Node half used `randomUUID` from `node:crypto` and the browser half used a timestamp with a
 * random tail. Both produce the same kind of value — an opaque unique string — but two policies
 * meant a card made on one side and a card made on the other were addressable by different
 * conventions. `globalThis.crypto.randomUUID` exists in Node 19+ and every browser this plugin
 * runs in; the fallback keeps an old runtime working rather than failing to open a book.
 *
 * `prefix` is for readability only: `e-…` for an entity, `v-…` for a volume. Nothing parses it.
 */
export function newId(prefix = '') {
  // Named `webCrypto` rather than `crypto` so it cannot be mistaken for the global itself.
  const webCrypto = globalThis.crypto
  const uuid = typeof webCrypto?.randomUUID === 'function' ? webCrypto.randomUUID() : ''
  const body = uuid !== '' ? uuid : `${Date.now().toString(36)}-${randomTail()}`
  // A prefix is a label, not an id: `newId(null)` and `newId(0)` must not produce `null-…` or
  // `0-…`, because anything that groups records by the prefix would then see a bogus group.
  const head = prefix === null || prefix === undefined ? '' : String(prefix)
  return head === '' ? body : `${head}-${body}`
}

/**
 * Eight base-36 characters from a CSPRNG.
 *
 * `Math.random` is not a cryptographic source and only carries about 41 bits; ids here are
 * addressable (`#card/<id>`), so a predictable one is a guessable one. The host's
 * `getRandomValues` is the source whenever it exists, and `Math.random` is the last resort that
 * keeps an old runtime able to open a book.
 */
const BASE36 = '0123456789abcdefghijklmnopqrstuvwxyz'

function randomTail() {
  const webCrypto = globalThis.crypto
  if (typeof webCrypto?.getRandomValues !== 'function') {
    return Math.random().toString(36).slice(2, 10).padEnd(8, '0')
  }
  let out = ''
  // Rejection sampling: 36 * 7 = 252, so any byte below 252 maps onto a digit without bias; the
  // four bytes above it are redrawn instead of skewing the first four digits.
  while (out.length < 8) {
    for (const byte of webCrypto.getRandomValues(new Uint8Array(32))) {
      if (byte >= 252) continue
      out += BASE36[byte % 36]
      if (out.length === 8) break
    }
  }
  return out
}
