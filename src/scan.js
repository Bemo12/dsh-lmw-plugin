/**
 * Pure scan and assignment planning for the lmw-plugin bundle.
 *
 * Nothing in this module touches Node APIs, the Cordis Context, or the
 * filesystem, so the Host half and the unit test share one implementation of
 * "which stored Sessions are unassigned" and "which cwd owns each selection".
 *
 * @module @local/lmw-plugin/src/scan
 */

/** Default eligibility options for a scan. */
export const SCAN_DEFAULTS = Object.freeze({
  includeSubagentSessions: false,
  titleLimit: 200,
  maxSessions: 2000,
})

/**
 * Collect every Session id already accounted for by a Workspace projection.
 * @param {readonly { sessionIds?: readonly string[] }[]} workspaces - registry rows.
 * @returns {Set<string>} assigned Session ids.
 */
export function assignedSessionIds(workspaces) {
  const assigned = new Set()
  for (const workspace of workspaces ?? []) {
    const ids = workspace?.sessionIds
    if (!ids) continue
    for (const id of ids) assigned.add(String(id))
  }
  return assigned
}

/**
 * Group unassigned stored Sessions by their recorded cwd.
 *
 * A record qualifies when its header carries a `cwd`, the id is not accounted
 * for by a Workspace, the Session is not a subagent child, and its stored log
 * is readable in the current format.
 *
 * @param {readonly { header?: Record<string, unknown>, formatStatus?: string }[]} records - `sessionQuery.listSessions()` rows.
 * @param {ReadonlySet<string>} assigned - ids owned by some Workspace.
 * @param {{ includeSubagentSessions?: boolean }} [options] - eligibility switches.
 * @returns {{
 *   groups: { cwd: string, sessions: { id: string, title: string, createdAt: number, origin: string }[] }[],
 *   total: number,
 *   unassignable: { noCwd: number, subagent: number, legacyFormat: number },
 * }}
 */
export function collectUnassigned(records, assigned, options = {}) {
  const includeSubagent = options.includeSubagentSessions === true
  /** @type {Map<string, { cwd: string, sessions: { id: string, title: string, createdAt: number, origin: string }[] }>} */
  const groups = new Map()
  const unassignable = { noCwd: 0, subagent: 0, legacyFormat: 0 }
  let total = 0
  for (const record of records ?? []) {
    const header = record?.header
    if (!header || typeof header.id !== 'string' || header.id.length === 0) continue
    if (assigned.has(header.id)) continue
    if (typeof header.cwd !== 'string' || header.cwd.length === 0) {
      unassignable.noCwd += 1
      continue
    }
    if (header.origin === 'subagent' && !includeSubagent) {
      unassignable.subagent += 1
      continue
    }
    if (record.formatStatus === 'migration-required') {
      unassignable.legacyFormat += 1
      continue
    }
    let group = groups.get(header.cwd)
    if (group === undefined) {
      group = { cwd: header.cwd, sessions: [] }
      groups.set(header.cwd, group)
    }
    group.sessions.push({
      id: header.id,
      title: '',
      createdAt: typeof header.createdAt === 'number' ? header.createdAt : 0,
      origin: typeof header.origin === 'string' ? header.origin : 'user',
    })
    total += 1
  }
  const ordered = [...groups.values()]
    .map((group) => ({
      cwd: group.cwd,
      sessions: group.sessions.sort((left, right) =>
        right.createdAt - left.createdAt || left.id.localeCompare(right.id)),
    }))
    .sort((left, right) => left.cwd.localeCompare(right.cwd))
  return { groups: ordered, total, unassignable }
}

/**
 * Split requested Session ids into cwd work lists and the reasons some cannot
 * be planned: ids a Workspace already owns, and ids the scan cannot place.
 *
 * @param {readonly { header?: Record<string, unknown>, formatStatus?: string }[]} records - fresh `listSessions()` rows.
 * @param {ReadonlySet<string>} assigned - ids owned by some Workspace.
 * @param {readonly string[]} requestedIds - ids submitted by the caller.
 * @param {{ includeSubagentSessions?: boolean }} [options] - eligibility switches.
 * @returns {{
 *   byCwd: Map<string, string[]>,
 *   alreadyAssigned: string[],
 *   unknown: string[],
 * }}
 */
export function planAssignment(records, assigned, requestedIds, options = {}) {
  const wanted = [...new Set((requestedIds ?? []).map((id) => String(id)))]
  const scan = collectUnassigned(records, assigned, options)
  /** @type {Map<string, string>} */
  const cwdOf = new Map()
  for (const group of scan.groups) {
    for (const session of group.sessions) cwdOf.set(session.id, group.cwd)
  }
  /** @type {Map<string, string[]>} */
  const byCwd = new Map()
  const alreadyAssigned = wanted.filter((id) => assigned.has(id))
  const unknown = []
  for (const id of wanted) {
    if (assigned.has(id)) continue
    const cwd = cwdOf.get(id)
    if (cwd === undefined) {
      unknown.push(id)
      continue
    }
    const list = byCwd.get(cwd)
    if (list === undefined) byCwd.set(cwd, [id])
    else list.push(id)
  }
  return { byCwd, alreadyAssigned, unknown }
}

/**
 * Normalize a submitted id list: strings only, trimmed, deduplicated, bounded.
 * @param {unknown} value - request body field.
 * @param {number} limit - maximum accepted ids.
 * @returns {string[]} accepted ids.
 */
export function normalizeRequestedIds(value, limit = 2000) {
  if (!Array.isArray(value)) return []
  const ids = []
  const seen = new Set()
  for (const entry of value) {
    if (typeof entry !== 'string') continue
    const id = entry.trim()
    if (id.length === 0 || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
    if (ids.length >= limit) break
  }
  return ids
}
