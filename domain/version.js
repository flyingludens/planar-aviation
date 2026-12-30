/**
 * Which of two versions is newer, for the update check.
 *
 * Pure value work, so both halves can ask the same question and get the same answer: the panel
 * decides whether to offer an update, and the Electron app decides whether to download one. Two
 * comparators would be two opinions about what "newer" means, and the day they disagree is the day
 * one of them tells the writer they are up to date while the other is offering an install.
 *
 * The version strings here are semver-shaped (`0.1.0-beta.10`), not arbitrary text. A prerelease
 * segment is compared the way semver compares it: `beta.10` sorts after `beta.9` because the
 * numeric tail is numeric, not a string — string comparison puts `beta.10` BEFORE `beta.9`, which
 * would make every tenth release look older than the one before it.
 *
 * A version that does not parse is never treated as newer. Reporting "you are up to date" is a
 * worse outcome than reporting nothing, and a malformed tag in the registry should not be able to
 * tell every writer to upgrade to it.
 */

const NUMERIC = /^\d+$/

/**
 * Split a version into its comparable parts.
 *
 * @returns `{ major, minor, patch, pre }` where `pre` is the list of prerelease identifiers,
 *          or `undefined` when the string is not a version this comparator understands.
 */
export function parseVersion(value) {
  const text = typeof value === 'string' ? value.trim().replace(/^v/, '') : ''
  if (text === '') return undefined
  // Build metadata (`+abc`) is not ordered by semver and does not participate in comparison.
  const withoutBuild = text.split('+')[0]
  // Only the FIRST hyphen separates the core from the prerelease: a prerelease identifier may
  // contain hyphens of its own (`0.1.0-beta-1`), and splitting on every hyphen would read
  // `beta-1` and `beta-2` both as `beta` — two different versions answering "no update".
  const dash = withoutBuild.indexOf('-')
  const core = dash === -1 ? withoutBuild : withoutBuild.slice(0, dash)
  const pre = dash === -1 ? undefined : withoutBuild.slice(dash + 1)
  const parts = core.split('.')
  if (parts.length !== 3) return undefined
  const numbers = parts.map((part) => {
    if (!NUMERIC.test(part)) return undefined
    const value = Number(part)
    // A leading zero (`01`) is not a semver number, and a value past the safe-integer range
    // loses precision in a double — two different versions would then compare as equal. Neither
    // is comparable, so neither is reported as a version.
    if (!Number.isSafeInteger(value) || (part.length > 1 && part.startsWith('0'))) return undefined
    return value
  })
  if (numbers.some((number) => number === undefined)) return undefined
  const identifiers = pre === undefined ? [] : pre.split('.')
  if (identifiers.some((id) => id === '')) return undefined
  return { major: numbers[0], minor: numbers[1], patch: numbers[2], pre: identifiers }
}

/** One prerelease identifier compared by semver's rule: numeric ones numerically, the rest as text. */
function compareIdentifier(left, right) {
  const leftNumeric = NUMERIC.test(left)
  const rightNumeric = NUMERIC.test(right)
  // A numeric identifier always sorts before an alphanumeric one.
  if (leftNumeric && !rightNumeric) return -1
  if (!leftNumeric && rightNumeric) return 1
  if (left === right) return 0
  if (leftNumeric && rightNumeric) {
    // Numeric identifiers have no leading zeros, so the longer one is strictly larger: comparing
    // through `Number` would make two long identifiers above the safe-integer range equal.
    if (left.length !== right.length) return left.length < right.length ? -1 : 1
  }
  return left < right ? -1 : 1
}

/**
 * Compare two versions.
 *
 * @returns `1` when `left` is newer, `-1` when `right` is newer, `0` when they are equal, and
 *          `undefined` when either string is not a version this comparator understands.
 */
export function compareVersions(left, right) {
  const a = parseVersion(left)
  const b = parseVersion(right)
  if (a === undefined || b === undefined) return undefined
  for (const field of ['major', 'minor', 'patch']) {
    if (a[field] !== b[field]) return a[field] < b[field] ? -1 : 1
  }
  // A version with a prerelease sorts BEFORE the same version without one: `0.1.0-beta.1` is
  // older than `0.1.0`, which is what makes a release supersede its betas.
  if (a.pre.length === 0 && b.pre.length === 0) return 0
  if (a.pre.length === 0) return 1
  if (b.pre.length === 0) return -1
  const length = Math.min(a.pre.length, b.pre.length)
  for (let index = 0; index < length; index += 1) {
    const order = compareIdentifier(a.pre[index], b.pre[index])
    if (order !== 0) return order
  }
  // A longer prerelease sorts after a shorter one that is its prefix: `beta.1.2` > `beta.1`.
  if (a.pre.length === b.pre.length) return 0
  return a.pre.length < b.pre.length ? -1 : 1
}

/**
 * The answer the panel and the app both show: what is installed, what is being offered, and
 * whether the offer is actually newer.
 *
 * `available` is `undefined` when the registry answered nothing usable, so a caller can tell
 * "no newer version" apart from "could not find out" — the two look identical in a boolean and
 * mean very different things to a writer who is trying to update.
 */
export function updateState(current, latest) {
  const order = compareVersions(latest, current)
  return {
    current: typeof current === 'string' ? current : '',
    latest: typeof latest === 'string' ? latest : '',
    // A latest that is unparseable or older than the install is not an update. Downgrades are
    // never offered automatically: a beta line can publish a lower number by mistake, and
    // silently replacing a newer install with it would be worse than doing nothing.
    newer: order === 1,
    comparable: order !== undefined,
  }
}
