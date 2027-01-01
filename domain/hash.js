/**
 * SHA-256 over text, in plain JavaScript.
 *
 * Two halves of the app have to agree on this hash byte for byte: the browser stamps a fact with
 * the hash of the chapter it was read from, and the server decides later whether the prose still
 * matches. Two implementations that "should" agree is exactly the kind of agreement that silently
 * stops holding, so there is one implementation and both sides import it.
 *
 * 运行时提供同步 `crypto.createHash` 时优先用它（原生实现，大文本快两个数量级以上）；
 * 浏览器只有异步 `crypto.subtle`，这里保留纯 JS 同步实现作为回退，保证写入顺序仍在同一个 tick 里完成。
 *
 * The algorithm is the FIPS 180-4 SHA-256: pad to a 64-byte boundary with a 0x80 byte and the
 * length in bits, then run 64 rounds of the standard compression function.
 */

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]

const rotr = (value, bits) => (value >>> bits) | (value << (32 - bits))

/** The UTF-8 bytes of the text: the hash is over bytes, not over characters. */
function utf8Bytes(text) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(text)
  const out = []
  for (const char of text) {
    let code = char.codePointAt(0)
    if (code < 0x80) out.push(code)
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    else {
      out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    }
  }
  return Uint8Array.from(out)
}

/**
 * The SHA-256 of `text`, as lowercase hex.
 *
 * `text` goes through `String()` first: the callers hash whatever a chapter or a file held, and a
 * missing value hashes as the empty string rather than throwing on a half-built book.
 */
function pureHashText(value) {
  const input = utf8Bytes(value)
  // Pad: 0x80, zeros, then the message length in bits as a big-endian 64-bit integer.
  const bits = input.length * 8
  // ceil((len + 1 marker byte + 8 length bytes) / 64) blocks. A length of 55 fills a block
  // exactly, and rounding it up to two blocks would hash different bytes than everyone else.
  const padded = new Uint8Array(Math.ceil((input.length + 9) / 64) * 64)
  padded.set(input)
  padded[input.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, Math.floor(bits / 0x100000000))
  view.setUint32(padded.length - 4, bits >>> 0)

  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
  const w = new Uint32Array(64)

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4)
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + maj) >>> 0
      hh = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    h[0] = (h[0] + a) >>> 0
    h[1] = (h[1] + b) >>> 0
    h[2] = (h[2] + c) >>> 0
    h[3] = (h[3] + d) >>> 0
    h[4] = (h[4] + e) >>> 0
    h[5] = (h[5] + f) >>> 0
    h[6] = (h[6] + g) >>> 0
    h[7] = (h[7] + hh) >>> 0
  }
  return h.map((word) => word.toString(16).padStart(8, '0')).join('')
}

/**
 * 运行时带原生 crypto.createHash 时直接走原生 SHA-256（NSH 桌面端），输出与纯 JS 实现逐位一致；
 * 只有浏览器等没有同步 createHash 的环境才退回纯 JS 实现。
 */
export function hashText(text) {
  const value = text === undefined || text === null ? '' : String(text)
  const runtime = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (runtime !== undefined && runtime !== null && typeof runtime.createHash === 'function') {
    return runtime.createHash('sha256').update(value).digest('hex')
  }
  return pureHashText(value)
}
