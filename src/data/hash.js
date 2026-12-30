/**
 * The hash a cached summary and a provenance fact are stamped with.
 *
 * The implementation lives in `domain/hash.js` and is re-exported here, because the browser stamps
 * the same facts: the client hashes the chapter a proposal came from, and `lib/facts.js` later
 * decides whether the prose still matches. One implementation means the two can never disagree
 * about the bytes.
 *
 * This module stays as the server's name for it — `overview.js`, `context.js`, `facts.js` and
 * `store.js` all ask for `./hash.js`, and keeping that name means the split between "the digest"
 * and "what it is for" stays where those modules already look.
 */
export { hashText } from '../../domain/hash.js'
