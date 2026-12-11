/**
 * Host half of the lmw-plugin bundle.
 *
 * Scans stored Sessions that no Workspace accounts for, assigns selected
 * Sessions the way DSH itself would (create or reuse a Workspace over the
 * Session's recorded cwd, then attach it), and reports/creates the default
 * skills directory. The browser half (`client.js`) renders the dialog and the
 * sidebar entry; both faces share one package.
 *
 * Every route sits behind the composition's `connection` trust fence, the
 * same way the shipped open-in-app routes do, so only an authenticated page
 * of this Host can read or change anything.
 *
 * @module dsh-lmw-plugin
 */

import { copyFile, mkdir, open, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib'
import {
  assignedSessionIds, collectUnassigned, normalizeRequestedIds, planAssignment, SCAN_DEFAULTS,
} from './src/scan.js'

/** Cordis function-plugin name. */
export const name = 'lmw-plugin'

/** The route carrier, the trust fence, the workspace registry, and the Session services. */
export const inject = [
  'webServer', 'connection', 'workspaceRegistry', 'sessionQuery', 'sessionPersistence', 'sessions',
]

const STATE_PATH = '/lmw-plugin/state'
const ASSIGN_PATH = '/lmw-plugin/assign'
const SKILLS_PATH = '/lmw-plugin/skills'
const IMPORT_SCAN_PATH = '/lmw-plugin/import/scan'
const IMPORT_APPLY_PATH = '/lmw-plugin/import/apply'
const IMPORT_REPAIR_PATH = '/lmw-plugin/import/repair-source'
const EXPORT_PATH = '/lmw-plugin/export'
const EXPORT_CLEAN_PATH = '/lmw-plugin/export/clean'
const WORKSPACE_STATUS_PATH = '/lmw-plugin/workspaces/status'
const WORKSPACE_SORT_PATH = '/lmw-plugin/workspaces/sort'
const TITLES_PATH = '/lmw-plugin/titles'
const ACCOUNT_PATH = '/lmw-plugin/account'
const MAX_BODY_BYTES = 64 * 1024
/** One canonical DSH generation filename: `session.v4.jsonl.zstd` (or plain JSONL). */
const SESSION_FILE_NAME = /^session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/
/** Current Session format version this bundle understands. */
const SESSION_FORMAT_VERSION = 4
/** Zstandard frame magic, used to locate frame boundaries without decompressing. */
const ZSTD_MAGIC = 0xfd2fb528
/** A session event line that proves the session holds a real conversation. */
const USER_MESSAGE_PREFIX = '{"type":"user/message"'
/** Compressed bytes read to look for the first user message; leftovers stay conservative. */
const EMPTY_SESSION_PROBE_BYTES = 128 * 1024
/** Emptiness cache for assignment scans: session id -> { key, empty }. */
const EMPTY_SESSION_CACHE = new Map()
const EMPTY_SESSION_CACHE_LIMIT = 5000
/** New file probes one assignment scan may run; cached ids do not count. */
const EMPTY_SESSION_CHECK_LIMIT = 500

/** Bundle defaults; a profile patch row may override any of them. */
const DEFAULTS = {
  ...SCAN_DEFAULTS,
  autoOpenOnStartup: true,
  dshHome: undefined,
  /** Warm missing projection-cache title rows for accounted Sessions. */
  warmTitleCache: true,
  /** Maximum Sessions warmed per scan; the rest warm on a later scan. */
  warmTitleLimit: 100,
  /** Skip Sessions with more events than this; their fold would stall the Host. */
  warmMaxEvents: 20_000,
  /** Maximum session files one import scan collects. */
  importMaxFiles: 2000,
  /** Refuse a source session file larger than this. */
  importMaxFileBytes: 512 * 1024 * 1024,
}

/**
 * Merge the row config over the bundle defaults.
 * @param {Record<string, unknown> | undefined} config - the row's `config` mapping.
 * @returns {typeof DEFAULTS} effective settings.
 */
function resolveSettings(config) {
  const merged = { ...DEFAULTS }
  if (config && typeof config === 'object') {
    for (const key of Object.keys(DEFAULTS)) {
      if (config[key] !== undefined) merged[key] = config[key]
    }
  }
  return merged
}

/** Expand the `~` prefixes DSH accepts for a configured home. */
function expandHomePath(path) {
  if (path === '~') return homedir()
  if (path.startsWith('~/') || path.startsWith('~\\')) return join(homedir(), path.slice(2))
  return path
}

/**
 * Resolve the DSH home exactly as `@deepseek-ai/dsh-home-paths` does: explicit
 * config, then `$DSH_HOME`, then `~/.dsh`.
 * @param {typeof DEFAULTS} settings - effective settings.
 * @returns {string} absolute home.
 */
function resolveDshHome(settings) {
  const configured = typeof settings.dshHome === 'string' ? settings.dshHome.trim() : ''
  if (configured.length > 0) return resolve(expandHomePath(configured))
  // An installed profile path is the most reliable identity: the process may
  // run under another user or inherit a stale DSH_HOME.
  const fromModule = moduleDshHome()
  if (fromModule !== undefined) return fromModule
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.trim().length > 0) return resolve(expandHomePath(fromEnv))
  return join(homedir(), '.dsh')
}

/** Derive the DSH home from this installed module path when it sits in a profile. */
function moduleDshHome() {
  try {
    const parts = fileURLToPath(import.meta.url).split(/[\\/]+/)
    const profileIndex = parts.lastIndexOf('profiles')
    if (profileIndex > 1) return parts.slice(0, profileIndex).join(sep)
  } catch {
    // A bundled or virtual URL falls back to the environment.
  }
  return undefined
}

/** @returns {Promise<boolean>} whether the path is an existing directory. */
async function isDirectory(path) {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    // Any stat failure means "not a usable directory" for this check.
    return false
  }
}

/** Human-facing failure text. */
function errorMessage(error) {
  if (error instanceof Error && error.message.length > 0) return error.message
  return String(error)
}

/** JSON response; live facts are never cached. */
function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/** 405 with the one supported method. */
function sendMethodNotAllowed(res, allow) {
  res.statusCode = 405
  res.setHeader('allow', allow)
  res.end()
}

/** Collect a bounded JSON body; `{ ok: false }` carries the refusal status. */
async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const part = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
    size += part.byteLength
    if (size > MAX_BODY_BYTES) {
      req.resume()
      return { ok: false, status: 413 }
    }
    chunks.push(part)
  }
  const text = Buffer.concat(chunks, size).toString('utf8')
  if (text.trim().length === 0) return { ok: true, value: {} }
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false, status: 400 }
  }
}

/** True when the request declares exactly an `application/json` essence. */
function isJsonRequest(req) {
  const essence = String(req.headers['content-type']).split(';', 1)[0]?.trim().toLowerCase()
  return essence === 'application/json'
}

/**
 * Headers of accounted Sessions whose title projection has no cache row yet.
 * The sidebar lists cold Sessions from that cache alone, so a missing row
 * shows as "untitled" until the Session is opened; these are the rows to warm.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 * @param {readonly { header?: Record<string, unknown>, formatStatus?: string }[]} records - session corpus rows.
 * @param {ReadonlySet<string>} accounted - ids owned by some Workspace.
 * @returns {Record<string, unknown>[]} headers to warm.
 */
function missingTitleCacheHeaders(ctx, records, accounted) {
  const cache = typeof ctx.get === 'function' ? ctx.get('sessionProjectionCache') : undefined
  if (cache === undefined || typeof cache.cachedSnapshot !== 'function') return []
  const headers = []
  for (const record of records) {
    const header = record?.header
    if (!header || typeof header.id !== 'string') continue
    if (!accounted.has(String(header.id))) continue
    if (record.formatStatus === 'migration-required') continue
    let cached
    try {
      cached = cache.cachedSnapshot(header, ['title'])
    } catch {
      cached = undefined
    }
    const hasTitleRow = cached !== undefined && cached.values !== undefined && cached.values.title !== undefined
    if (!hasTitleRow) headers.push(header)
  }
  return headers
}

/**
 * Fold and persist the projection cache for the listed Sessions, one at a
 * time, so `session.list` can serve their titles without opening them. The
 * work runs in the background after the HTTP response; per-Session failures
 * are logged and never fail the scan.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 * @param {readonly Record<string, unknown>[]} headers - headers to warm.
 * @param {typeof DEFAULTS} settings - effective settings.
 */
async function warmTitleCache(ctx, headers, settings) {
  const cache = typeof ctx.get === 'function' ? ctx.get('sessionProjectionCache') : undefined
  if (cache === undefined || typeof cache.coldSnapshot !== 'function') return
  let budget = Math.max(0, Number(settings.warmTitleLimit) || 0)
  for (const header of headers) {
    if (budget <= 0) return
    budget -= 1
    try {
      const log = await ctx.sessionQuery.readSession(header.id)
      const events = Array.isArray(log?.events) ? log.events : []
      if (events.length <= settings.warmMaxEvents) {
        cache.coldSnapshot(log.session, log.inheritedEventCount, events)
      }
    } catch (error) {
      ctx.logger?.warn?.(`lmw-plugin: warming title cache for "${header.id}" failed: ${errorMessage(error)}`)
    }
    // Yield so a warm pass never monopolizes the Host event loop.
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/**
 * Build the scan response the dialog renders.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 * @param {typeof DEFAULTS} settings - effective settings.
 * @returns {Promise<{ body: Record<string, unknown>, warm: Record<string, unknown>[] }>} response body and title-cache warm list.
 */
async function buildState(ctx, settings) {
  const home = resolveDshHome(settings)
  const sessionsDir = join(home, 'sessions')
  const skillDir = join(home, 'skills')
  const [records, sessionsDirExists, skillDirExists] = await Promise.all([
    ctx.sessionQuery.listSessions(),
    isDirectory(sessionsDir),
    isDirectory(skillDir),
  ])
  const workspaces = ctx.workspaceRegistry.list()
  const assigned = assignedSessionIds(workspaces)
  const candidates = collectUnassigned(records, assigned, settings)
  const scan = withoutEmptySessions(candidates, await findEmptySessions(ctx, candidates))

  const titleIds = []
  for (const group of scan.groups) {
    for (const session of group.sessions) {
      if (titleIds.length >= settings.titleLimit) break
      titleIds.push(session.id)
    }
  }
  if (titleIds.length > 0 && typeof ctx.sessionQuery.readTitleSnapshots === 'function') {
    try {
      const observations = await ctx.sessionQuery.readTitleSnapshots(titleIds)
      const titles = new Map()
      for (const observation of observations ?? []) {
        if (observation?.status !== 'fulfilled') continue
        const title = observation.value?.title?.title
        if (typeof title === 'string' && title.length > 0) titles.set(observation.sessionId, title)
      }
      for (const group of scan.groups) {
        for (const session of group.sessions) {
          const title = titles.get(session.id)
          if (title !== undefined) session.title = title
        }
      }
    } catch (error) {
      ctx.logger?.warn?.(`lmw-plugin: reading session titles failed: ${errorMessage(error)}`)
    }
  }

  const groups = []
  for (const group of scan.groups) {
    groups.push({
      cwd: group.cwd,
      exists: await isDirectory(group.cwd),
      sessionCount: group.sessions.length,
      sessions: group.sessions,
    })
  }

  const warm = missingTitleCacheHeaders(ctx, records, assigned)

  return {
    body: {
      ok: true,
      home,
      sessionsDir: { path: sessionsDir, exists: sessionsDirExists },
      skillDir: { path: skillDir, exists: skillDirExists },
      counts: {
        workspaces: workspaces.length,
        assignedSessions: assigned.size,
        unassignedSessions: scan.total,
        unassignedDirectories: groups.length,
      },
      unassignable: scan.unassignable,
      groups,
      titleWarm: { pending: warm.length },
      config: {
        autoOpenOnStartup: settings.autoOpenOnStartup !== false,
        includeSubagentSessions: settings.includeSubagentSessions === true,
        includeArchivedSessions: true,
      },
      generatedAt: new Date().toISOString(),
    },
    warm,
  }
}

/**
 * Apply one assignment request. The client never supplies a path: the Host
 * re-derives every cwd from the current session corpus, so a stale or hostile
 * body can only name Session ids.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 * @param {typeof DEFAULTS} settings - effective settings.
 * @param {unknown} body - parsed request body.
 * @returns {Promise<{ status: number, payload: Record<string, unknown> }>} HTTP status and body.
 */
async function applyAssignment(ctx, settings, body) {
  const requested = normalizeRequestedIds(body?.sessionIds, settings.maxSessions)
  if (requested.length === 0) {
    return {
      status: 400,
      payload: { ok: false, error: { code: 'no-sessions', message: 'the request selected no sessions' } },
    }
  }
  const records = await ctx.sessionQuery.listSessions()
  const assigned = assignedSessionIds(ctx.workspaceRegistry.list())
  const plan = planAssignment(records, assigned, requested, settings)

  const failed = []
  const skipped = plan.alreadyAssigned.map((sessionId) => ({ sessionId, code: 'already-assigned' }))
  for (const sessionId of plan.unknown) {
    failed.push({
      sessionId,
      code: 'not-assignable',
      message: 'the stored session has no usable cwd, is a subagent session, or is no longer stored',
    })
  }

  const touched = []
  let attached = 0
  const cwds = [...plan.byCwd.keys()].sort((left, right) => left.localeCompare(right))
  for (const cwd of cwds) {
    const sessionIds = plan.byCwd.get(cwd) ?? []
    let canonical
    try {
      canonical = await realpath(cwd)
    } catch (error) {
      for (const sessionId of sessionIds) {
        failed.push({ sessionId, code: 'cwd-unresolvable', message: errorMessage(error) })
      }
      continue
    }
    if (!(await isDirectory(canonical))) {
      for (const sessionId of sessionIds) {
        failed.push({ sessionId, code: 'cwd-not-directory', message: `'${cwd}' is not a directory` })
      }
      continue
    }
    let existing
    try {
      existing = await ctx.workspaceRegistry.resolveByPath(canonical)
    } catch {
      existing = undefined
    }
    let workspace
    try {
      workspace = await ctx.workspaceRegistry.create(canonical)
    } catch (error) {
      for (const sessionId of sessionIds) {
        failed.push({ sessionId, code: 'workspace-create-failed', message: errorMessage(error) })
      }
      continue
    }
    touched.push({
      workspaceId: workspace.id,
      path: workspace.path,
      title: workspace.title,
      created: existing === undefined,
    })
    for (const sessionId of sessionIds) {
      try {
        await workspace.attachSession(sessionId)
        attached += 1
      } catch (error) {
        failed.push({ sessionId, code: 'attach-failed', message: errorMessage(error) })
      }
    }
  }

  return {
    status: 200,
    payload: {
      ok: true,
      assigned: attached,
      workspaces: touched,
      skipped,
      failed,
    },
  }
}

/* ------------------------------------------------------------------ */
/* Session import                                                      */
/* ------------------------------------------------------------------ */

/** Path-safe single segment for a Session id (mirrors the JSONL backend). */
function encodeSegment(raw) {
  if (raw.length === 0) throw new Error('cannot encode an empty path segment')
  if (raw === '.') return '~002E'
  if (raw === '..') return '~002E~002E'
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) out += ch
    else out += `~${code.toString(16).toUpperCase().padStart(4, '0')}`
  }
  return out
}

/** Human-navigable project folder for one cwd (mirrors the JSONL backend). */
function projectKey(cwd) {
  let readable = ''
  let separatorRun = false
  for (let i = 0; i < cwd.length; i++) {
    const code = cwd.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch === '/' || ch === '\\' || ch === ':') {
      if (!separatorRun) readable += '-'
      separatorRun = true
    } else if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
      readable += ch
      separatorRun = false
    } else {
      readable += `~${code.toString(16).toUpperCase().padStart(4, '0')}`
      separatorRun = false
    }
  }
  const slug = readable.replace(/^-+/, '') || 'root'
  return `--${slug.slice(0, 251)}--`
}

/** The canonical generation path a stored Session with this header occupies. */
function targetSessionPath(root, cwd, id, compression) {
  const project = cwd === undefined ? '_no-cwd' : projectKey(cwd)
  const suffix = compression === 'zstd' ? '.jsonl.zstd' : '.jsonl'
  return join(root, project, encodeSegment(id), `session.v${SESSION_FORMAT_VERSION}${suffix}`)
}

/** Parse and validate one DSH session header line (the first JSONL record). */
function parseSessionHeaderLine(text) {
  const line = text.split('\n', 1)[0]
  let header
  try {
    header = JSON.parse(line)
  } catch {
    throw new Error('会话文件首行不是合法的 JSON 头')
  }
  if (header === null || typeof header !== 'object' || Array.isArray(header)) {
    throw new Error('会话文件首行不是会话头')
  }
  if (header.type !== 'session') throw new Error('会话文件首行缺少 type: session')
  if (header.version !== SESSION_FORMAT_VERSION) {
    throw new Error(`不支持的会话格式版本 v${String(header.version)}（需要 v${SESSION_FORMAT_VERSION}）`)
  }
  if (typeof header.id !== 'string' || header.id.length === 0) throw new Error('会话头缺少 id')
  if (typeof header.createdAt !== 'number') throw new Error('会话头缺少 createdAt')
  if (header.cwd !== undefined && (typeof header.cwd !== 'string' || !isAbsolute(header.cwd))) {
    throw new Error('会话头的 cwd 不是绝对路径')
  }
  return header
}

/** Read one session file's header without decoding its event body. */
async function readSessionHeaderFromFile(file) {
  const info = await stat(file)
  if (info.size === 0) throw new Error('会话文件为空')
  if (!file.endsWith('.zstd')) {
    const handle = await open(file, 'r')
    try {
      const buffer = Buffer.alloc(Math.min(info.size, 64 * 1024))
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
      return parseSessionHeaderLine(buffer.subarray(0, bytesRead).toString('utf8'))
    } finally {
      await handle.close()
    }
  }
  let length = Math.min(info.size, 64 * 1024)
  for (;;) {
    const handle = await open(file, 'r')
    try {
      const buffer = Buffer.alloc(length)
      const { bytesRead } = await handle.read(buffer, 0, length, 0)
      try {
        return parseSessionHeaderLine(zstdDecompressSync(buffer.subarray(0, bytesRead)).toString('utf8'))
      } catch (error) {
        if (length >= info.size) throw error
      }
    } finally {
      await handle.close()
    }
    length = Math.min(info.size, length * 8)
  }
}

/**
 * Locate complete Zstandard frames in a concatenated session container without
 * decompressing their blocks. Mirrors the persistence backend's frame scan so a
 * bounded prefix can be decoded frame by frame.
 * @param {Buffer} buffer - bytes read from the session file.
 * @returns {{ frames: { start: number, end: number }[], tornStart?: number }} frame ranges.
 */
function scanZstdFrameRanges(buffer) {
  const frames = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) return { frames, tornStart: start }
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) throw new Error('会话文件包含损坏的 zstd 帧')
    offset += 4
    if (offset === buffer.length) return { frames, tornStart: start }
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 0x18) !== 0) throw new Error('会话文件包含保留位的 zstd 帧')
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictionaryFlag = descriptor & 0x03
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    offset += (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    if (offset > buffer.length) return { frames, tornStart: start }
    for (;;) {
      if (buffer.length - offset < 3) return { frames, tornStart: start }
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 0x03
      if (blockType === 0x03) throw new Error('会话文件包含保留类型的 zstd 块')
      const payloadBytes = blockType === 0x01 ? 1 : blockHeader >>> 3
      if (buffer.length - offset < payloadBytes) return { frames, tornStart: start }
      offset += payloadBytes
      if (lastBlock) break
    }
    if (checksum) {
      if (buffer.length - offset < 4) return { frames, tornStart: start }
      offset += 4
    }
    frames.push({ start, end: offset })
  }
  return { frames }
}

/** @returns {boolean} whether decoded JSONL text holds a user message. */
function textHasUserMessage(text) {
  for (const line of text.split('\n')) {
    if (line.startsWith(USER_MESSAGE_PREFIX)) return true
  }
  return false
}

/**
 * Whether a session file holds at least one user message. Sessions created but
 * never used store only setup events (permission/sandbox/approval) and DSH shows
 * them as untitled ("未命名"); importing them adds nothing. A file larger than
 * the probe window, a torn frame, a corrupt frame, or a seeded header is treated
 * as non-empty so a real session is never excluded by mistake.
 * @param {string} file - absolute session file path.
 * @param {number} size - file size in bytes.
 * @returns {Promise<boolean>} true when the session has conversation content.
 */
async function sessionHasUserMessage(file, size) {
  if (size <= 0) return false
  const limit = Math.min(size, EMPTY_SESSION_PROBE_BYTES)
  const handle = await open(file, 'r')
  let buffer
  try {
    buffer = Buffer.alloc(limit)
    const { bytesRead } = await handle.read(buffer, 0, limit, 0)
    buffer = buffer.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
  if (!file.endsWith('.zstd')) {
    if (textHasUserMessage(buffer.toString('utf8'))) return true
    return buffer.length < size
  }
  let scan
  try {
    scan = scanZstdFrameRanges(buffer)
  } catch {
    return true
  }
  for (const range of scan.frames) {
    let text
    try {
      text = zstdDecompressSync(buffer.subarray(range.start, range.end)).toString('utf8')
    } catch {
      return true
    }
    if (textHasUserMessage(text)) return true
  }
  if (buffer.length < size || scan.tornStart !== undefined) return true
  return false
}

/**
 * Locate the scan's Sessions that hold no user message: created but never
 * used, shown by DSH as untitled. Assigning them would add a Workspace whose
 * only members are blank, so the assignment dialog hides them. Snapshots come
 * from the persistence index; the probe is bounded and cached by size+mtime.
 * @returns {Promise<Set<string>>} ids of empty Sessions.
 */
async function findEmptySessions(ctx, scan) {
  const empty = new Set()
  let snapshots
  try {
    snapshots = await ctx.sessionPersistence.list()
  } catch {
    return empty
  }
  const byId = new Map()
  for (const snapshot of snapshots) byId.set(String(snapshot.header.id), snapshot)
  let probes = 0
  for (const group of scan.groups) {
    for (const session of group.sessions) {
      const snapshot = byId.get(session.id)
      const path = snapshot?.location?.path
      if (typeof path !== 'string') continue
      let info
      try {
        info = await stat(path)
      } catch {
        continue
      }
      const key = `${info.size}:${info.mtimeMs}`
      const cached = EMPTY_SESSION_CACHE.get(session.id)
      if (cached !== undefined && cached.key === key) {
        if (cached.empty) empty.add(session.id)
        continue
      }
      if (probes >= EMPTY_SESSION_CHECK_LIMIT) continue
      probes += 1
      let hasMessage = true
      try {
        hasMessage = await sessionHasUserMessage(path, info.size)
      } catch {
        hasMessage = true
      }
      if (EMPTY_SESSION_CACHE.size >= EMPTY_SESSION_CACHE_LIMIT) EMPTY_SESSION_CACHE.clear()
      EMPTY_SESSION_CACHE.set(session.id, { key, empty: !hasMessage })
      if (!hasMessage) empty.add(session.id)
    }
  }
  return empty
}

/** Drop empty Sessions from a scan and report how many were hidden. */
function withoutEmptySessions(scan, emptyIds) {
  if (emptyIds.size === 0) return scan
  const groups = []
  let total = 0
  for (const group of scan.groups) {
    const sessions = group.sessions.filter((session) => !emptyIds.has(session.id))
    if (sessions.length === 0) continue
    groups.push({ cwd: group.cwd, sessions })
    total += sessions.length
  }
  return { groups, total, unassignable: { ...scan.unassignable, empty: emptyIds.size } }
}

/** Collect canonical session files under a user-selected directory (bounded). */async function collectSessionFiles(dir, limit, depth = 0) {
  if (limit <= 0 || depth > 3) return []
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }
  const files = []
  for (const entry of entries) {
    if (files.length >= limit) return files
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...await collectSessionFiles(path, limit - files.length, depth + 1))
    } else if (entry.isFile() && SESSION_FILE_NAME.test(entry.name)) {
      files.push(path)
    }
  }
  return files
}

/** The artifact encoding in use, inferred from the stored sessions. */
function targetCompression(snapshots) {
  for (const snapshot of snapshots) {
    const path = snapshot.location?.path
    if (typeof path !== 'string') continue
    if (path.endsWith('.jsonl.zstd')) return 'zstd'
    if (path.endsWith('.jsonl')) return 'none'
  }
  return 'zstd'
}

/**
 * Scan an import source and classify every session against the stored corpus.
 * @returns {{ status: number, payload: Record<string, unknown> }} HTTP status and body.
 */
async function scanImportSource(ctx, settings, rawPath) {
  const source = typeof rawPath === 'string' ? rawPath.trim() : ''
  if (source.length === 0) {
    return { status: 400, payload: { ok: false, error: { code: 'no-path', message: '请填写要导入的目录' } } }
  }
  if (!isAbsolute(source)) {
    return { status: 400, payload: { ok: false, error: { code: 'relative-path', message: '目录必须是绝对路径' } } }
  }
  let info
  try {
    info = await stat(source)
  } catch {
    return { status: 400, payload: { ok: false, error: { code: 'missing-dir', message: `目录不存在或无法访问：${source}` } } }
  }
  if (!info.isDirectory()) {
    return { status: 400, payload: { ok: false, error: { code: 'not-dir', message: '目标不是目录' } } }
  }
  const root = join(resolveDshHome(settings), 'sessions')
  const snapshots = await ctx.sessionPersistence.list()
  const existing = new Map()
  for (const snapshot of snapshots) existing.set(String(snapshot.header.id), snapshot)
  const compression = targetCompression(snapshots)
  const files = await collectSessionFiles(source, settings.importMaxFiles)
  if (files.length === 0) {
    return {
      status: 422,
      payload: {
        ok: false,
        error: { code: 'no-sessions', message: '目录下没有找到 DSH 会话文件（session.v4.jsonl.zstd）' },
        source,
      },
    }
  }

  const entries = []
  const seen = new Map()
  let skippedSubagent = 0
  let skippedLarge = 0
  for (const file of files) {
    let header
    let size = 0
    let mtime = 0
    try {
      const fileStat = await stat(file)
      size = fileStat.size
      mtime = fileStat.mtimeMs
      if (size > settings.importMaxFileBytes) {
        skippedLarge += 1
        continue
      }
      header = await readSessionHeaderFromFile(file)
    } catch (error) {
      entries.push({
        id: file,
        cwd: undefined,
        createdAt: 0,
        status: 'invalid',
        warning: null,
        reason: errorMessage(error),
        sourceFile: file,
        sourceBytes: size,
        sourceMtime: mtime,
      })
      continue
    }
    if (header.origin === 'subagent') {
      skippedSubagent += 1
      continue
    }
    const sourceIsZstd = file.endsWith('.zstd')
    if (sourceIsZstd !== (compression === 'zstd')) {
      entries.push({
        id: String(header.id),
        cwd: header.cwd,
        createdAt: header.createdAt,
        status: 'invalid',
        warning: null,
        reason: `会话文件的压缩格式（${sourceIsZstd ? 'zstd' : 'plain'}）与当前会话目录（${compression}）不一致`,
        sourceFile: file,
        sourceBytes: size,
        sourceMtime: mtime,
      })
      continue
    }
    const id = String(header.id)
    // A session created but never used stores only setup events and renders as
    // "未命名" in DSH; it carries nothing worth importing, so it is never
    // addable. Seeded logs inherit a predecessor's content and are exempt.
    if (header.isSeeded !== true) {
      let hasConversation = true
      try {
        hasConversation = await sessionHasUserMessage(file, size)
      } catch {
        hasConversation = true
      }
      if (!hasConversation) {
        entries.push({
          id,
          cwd: header.cwd,
          createdAt: header.createdAt,
          status: 'empty',
          warning: null,
          reason: '空会话：没有任何对话消息，DSH 中显示为「未命名」',
          sourceFile: file,
          sourceBytes: size,
          sourceMtime: mtime,
        })
        continue
      }
    }
    if (seen.has(id)) {
      entries.push({
        id,
        cwd: header.cwd,
        createdAt: header.createdAt,
        status: 'duplicate',
        warning: null,
        reason: '同一会话在该目录中出现了多次，已跳过后续副本',
        sourceFile: file,
        sourceBytes: size,
        sourceMtime: mtime,
      })
      continue
    }
    seen.set(id, file)
    const snapshot = existing.get(id)
    const entry = {
      id,
      cwd: header.cwd,
      createdAt: header.createdAt,
      sourceFile: file,
      sourceBytes: size,
      sourceMtime: mtime,
      existingBytes: snapshot?.sizeBytes,
      existingMtime: undefined,
      existingPath: snapshot?.location?.path,
      status: 'new',
      warning: null,
      reason: undefined,
    }
    if (snapshot === undefined) {
      entries.push(entry)
      continue
    }
    const live = typeof ctx.sessions?.get === 'function' ? ctx.sessions.get(id) : undefined
    if (live !== undefined) {
      // A retained but idle Session may be replaced after the client confirms;
      // only a running Session stays blocked here. The apply route still
      // refuses open tabs and asks for confirmation on idle live Sessions.
      const agents = typeof ctx.get === 'function' ? ctx.get('agents') : undefined
      const running = agents !== undefined && typeof agents.get === 'function' && agents.get(id)?.status === 'running'
      if (running) {
        entry.status = 'live'
        entry.reason = '该会话正在执行任务，不能替换'
        entries.push(entry)
        continue
      }
    }
    if ((snapshot.header.cwd ?? '') !== (header.cwd ?? '')) {
      entry.status = 'conflict'
      entry.reason = '同一会话 ID 的工作区不一致，不能替换'
      entries.push(entry)
      continue
    }
    if (typeof snapshot.location?.path === 'string') {
      try {
        entry.existingMtime = (await stat(snapshot.location.path)).mtimeMs
      } catch {
        entry.existingMtime = undefined
      }
    }
    const larger = size > (snapshot.sizeBytes ?? 0)
    const newer = entry.existingMtime !== undefined && mtime > entry.existingMtime
    if (!larger && !newer) {
      entry.status = 'unchanged'
      entry.reason = '目录内副本不比现有会话更大或更新'
      entries.push(entry)
      continue
    }
    entry.status = 'replace'
    entry.warning = larger && newer ? null : (larger ? 'larger-only' : 'newer-only')
    entries.push(entry)
  }

  const addable = entries.filter((entry) => entry.status === 'new' || entry.status === 'replace')
  return {
    status: 200,
    payload: {
      ok: true,
      source,
      root,
      compression,
      entries,
      scannedFiles: files.length,
      counts: {
        total: entries.length,
        addable: addable.length,
        new: entries.filter((entry) => entry.status === 'new').length,
        replace: entries.filter((entry) => entry.status === 'replace').length,
        unchanged: entries.filter((entry) => entry.status === 'unchanged').length,
        empty: entries.filter((entry) => entry.status === 'empty').length,
        blocked: entries.filter((entry) => entry.status === 'live' || entry.status === 'conflict'
          || entry.status === 'empty').length,
        invalid: entries.filter((entry) => entry.status === 'invalid' || entry.status === 'duplicate').length,
        skippedSubagent,
        skippedLarge,
      },
      generatedAt: new Date().toISOString(),
    },
  }
}

/** Report each Workspace's directory state; sessions of a missing directory are offline. */
async function collectWorkspaceStatus(ctx) {
  const rows = []
  for (const workspace of ctx.workspaceRegistry.list()) {
    let missing = false
    try {
      missing = typeof workspace.status === 'function'
        ? (await workspace.status()) === 'missing-dir'
        : !(await isDirectory(workspace.path))
    } catch {
      missing = !(await isDirectory(workspace.path))
    }
    rows.push({
      id: String(workspace.id),
      path: workspace.path,
      title: workspace.title,
      missing,
      sessionIds: (workspace.sessionIds ?? []).map(String),
    })
  }
  return rows
}

/** Cache of a session's conversation time, keyed by id and file revision. */
const SESSION_ACTIVITY_CACHE = new Map()
/** Largest log window scanned for the latest user message. */
const SESSION_ACTIVITY_SCAN_BYTES = 16 * 1024 * 1024

/**
 * The time of a Session's latest conversation activity: its last `user/message`
 * event, which is the prompt/steer time DSH sorts by. A copied log's mtime and
 * later housekeeping events (`session/end-seed`, `session/title`) are ignored.
 * Falls back to the log's last event time, then to `undefined`.
 */
async function sessionLastUserMessageTime(file, size) {
  if (size === 0) return undefined
  const length = Math.min(size, SESSION_ACTIVITY_SCAN_BYTES)
  const offset = Math.max(0, size - length)
  let buffer
  try {
    const handle = await open(file, 'r')
    try {
      buffer = Buffer.alloc(length)
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, offset)
      buffer = buffer.subarray(0, bytesRead)
    } finally {
      await handle.close()
    }
  } catch {
    return undefined
  }
  const latestOf = (text, onlyUser) => {
    const lines = text.split('\n')
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const line = lines[index].trim()
      if (line.length === 0) continue
      try {
        const row = JSON.parse(line)
        if (typeof row?.time !== 'number') continue
        if (!onlyUser || row.type === 'user/message') return row.time
      } catch {
        // A torn or non-JSON line is skipped.
      }
    }
    return undefined
  }
  if (!file.endsWith('.zstd')) {
    const text = buffer.toString('utf8')
    return latestOf(text, true) ?? latestOf(text, false)
  }
  const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
  let fallback
  let index = buffer.lastIndexOf(magic)
  while (index !== -1) {
    try {
      const scan = scanZstdFrameRanges(buffer.subarray(index))
      const first = scan.frames[0]
      if (first !== undefined && first.start === 0) {
        const text = zstdDecompressSync(buffer.subarray(index, index + first.end)).toString('utf8')
        const userTime = latestOf(text, true)
        if (userTime !== undefined) return userTime
        if (fallback === undefined) fallback = latestOf(text, false)
      }
    } catch {
      // Not a real frame start; keep looking further back.
    }
    if (index === 0) break
    index = buffer.lastIndexOf(magic, index - 1)
  }
  return fallback
}

/** Latest Session-log activity per Workspace, used by the activity sort. */
async function workspaceActivity(ctx) {
  let snapshots = []
  try {
    snapshots = await ctx.sessionPersistence.list()
  } catch {
    return new Map()
  }
  const sessionTime = new Map()
  for (const snapshot of snapshots) {
    const rawId = snapshot?.header?.id
    if (typeof rawId !== 'string') continue
    const createdAt = typeof snapshot.header.createdAt === 'number' ? snapshot.header.createdAt : 0
    const path = snapshot.location?.path
    if (typeof path !== 'string') {
      sessionTime.set(rawId, createdAt)
      continue
    }
    let info
    try {
      info = await stat(path)
    } catch {
      info = undefined
    }
    const key = `${info?.size ?? 0}:${info?.mtimeMs ?? 0}:${createdAt}`
    const cached = SESSION_ACTIVITY_CACHE.get(rawId)
    if (cached !== undefined && cached.key === key) {
      sessionTime.set(rawId, cached.time)
      continue
    }
    const parsed = info === undefined ? undefined : await sessionLastUserMessageTime(path, info.size)
    const time = parsed ?? info?.mtimeMs ?? createdAt
    if (SESSION_ACTIVITY_CACHE.size >= 5000) SESSION_ACTIVITY_CACHE.clear()
    SESSION_ACTIVITY_CACHE.set(rawId, { key, time })
    sessionTime.set(rawId, time)
  }
  const activity = new Map()
  for (const workspace of ctx.workspaceRegistry.list()) {
    let latest = 0
    for (const id of workspace.sessionIds ?? []) latest = Math.max(latest, sessionTime.get(String(id)) ?? 0)
    if (latest === 0) {
      const updated = Date.parse(workspace.updatedAt ?? '')
      if (Number.isFinite(updated)) latest = updated
    }
    activity.set(String(workspace.id), latest)
  }
  return activity
}

/** Normalize a Workspace path for ancestry comparison. */
function normalizedPath(path) {
  return String(path ?? '').replace(/[\\/]+$/, '').toLowerCase()
}

/**
 * Tree activity: a Workspace also inherits the newest activity of every
 * registered descendant Workspace, so a parent group sorts by its whole tree.
 * Processing deepest paths first makes each node's value final before it feeds
 * its ancestors.
 */
function subtreeActivity(workspaces, own) {
  const values = new Map()
  for (const workspace of workspaces) values.set(String(workspace.id), own.get(String(workspace.id)) ?? 0)
  const deepestFirst = [...workspaces].sort(
    (left, right) => normalizedPath(right.path).length - normalizedPath(left.path).length,
  )
  for (const node of deepestFirst) {
    const nodePath = normalizedPath(node.path)
    const nodeValue = values.get(String(node.id)) ?? 0
    for (const ancestor of workspaces) {
      if (ancestor === node) continue
      const ancestorPath = normalizedPath(ancestor.path)
      if (ancestorPath.length === 0) continue
      if (nodePath.startsWith(`${ancestorPath}\\`) || nodePath.startsWith(`${ancestorPath}/`)) {
        const current = values.get(String(ancestor.id)) ?? 0
        if (nodeValue > current) values.set(String(ancestor.id), nodeValue)
      }
    }
  }
  return values
}

/** Order workspaces by path, title, or latest session activity, then persist via insertBefore. */
async function sortWorkspaceOrder(ctx, mode, tree = false) {
  const workspaces = ctx.workspaceRegistry.list()
  const ownActivity = mode === 'activity' ? await workspaceActivity(ctx) : undefined
  // Tree grouping ranks a parent by its whole subtree; flat workspace grouping
  // ranks each workspace by its own newest Session.
  const activity = mode === 'activity'
    ? (tree ? subtreeActivity(workspaces, ownActivity) : ownActivity)
    : undefined
  const compare = (left, right) => {
    if (mode === 'activity') {
      const a = activity?.get(String(left.id)) ?? 0
      const b = activity?.get(String(right.id)) ?? 0
      if (a !== b) return b - a
      return left.path.localeCompare(right.path)
    }
    if (mode === 'title') {
      const a = (left.title ?? '').toLowerCase()
      const b = (right.title ?? '').toLowerCase()
      if (a !== b) return a < b ? -1 : 1
    }
    return left.path.localeCompare(right.path)
  }
  const ordered = [...workspaces].sort(compare)
  // Move through the official controller so its follow stream publishes the
  // `order` increment; mutating the registry directly leaves open Clients on
  // their stale display order until they reload.
  const controller = typeof ctx.get === 'function' ? ctx.get('workspaceController') : undefined
  let anchor
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const id = ordered[index].id
    if (controller !== undefined && typeof controller.insertBefore === 'function') {
      await controller.insertBefore({
        workspaceId: id,
        ...anchor === undefined ? {} : { beforeWorkspaceId: anchor },
      })
    } else {
      await ctx.workspaceRegistry.insertBefore(id, anchor)
    }
    anchor = id
  }
  return ordered.map((workspace) => ({
    id: String(workspace.id),
    path: workspace.path,
    title: workspace.title,
    activity: activity?.get(String(workspace.id)) ?? 0,
    ownActivity: ownActivity?.get(String(workspace.id)) ?? 0,
  }))
}

/** Fold and persist one session's projection cache (fail-soft). */
async function warmOneSession(ctx, id, settings) {
  const cache = typeof ctx.get === 'function' ? ctx.get('sessionProjectionCache') : undefined
  if (cache === undefined || typeof cache.coldSnapshot !== 'function') return
  try {
    const log = await ctx.sessionQuery.readSession(id)
    const events = Array.isArray(log?.events) ? log.events : []
    if (events.length <= settings.warmMaxEvents) {
      cache.coldSnapshot(log.session, log.inheritedEventCount, events)
    }
  } catch (error) {
    ctx.logger?.warn?.(`lmw-plugin: warming title cache for "${id}" failed: ${errorMessage(error)}`)
  }
}

const SURFACE_TYPES = new Set(['user/message', 'assistant/message', 'tool/result', 'system/message'])

/** Decode a stored session log (zstd frames or plain JSONL) into its events. */
function decodeSessionEvents(buffer) {
  const events = []
  const push = (text) => {
    for (const line of text.split('\n')) {
      if (line.trim().length === 0) continue
      events.push(JSON.parse(line))
    }
  }
  const scan = scanZstdFrameRanges(buffer)
  const ranges = Array.isArray(scan) ? scan : scan.frames
  if (ranges.length === 0) {
    push(buffer.toString('utf8'))
    return events
  }
  for (const range of ranges) {
    push(zstdDecompressSync(buffer.subarray(range.start, range.end)).toString('utf8'))
  }
  return events
}

/** Encode events like the JSONL backend in either configured compression. */
function encodeSessionEvents(events, compression = 'zstd') {
  const text = `${events.map((event) => JSON.stringify(event)).join('\n')}\n`
  if (compression !== 'zstd') return Buffer.from(text, 'utf8')
  const options = { params: { [constants.ZSTD_c_checksumFlag]: 1 } }
  const frame = (event) => zstdCompressSync(Buffer.from(`${JSON.stringify(event)}\n`, 'utf8'), options)
  return Buffer.concat([frame(events[0]), ...events.slice(1).map(frame)])
}

/**
 * Current DSH readers reject a `system/message` that follows surface content
 * when no protected system head opened the surface. Logs produced by older
 * builds or converted from other harnesses can lack that head; when the log
 * still carries a system message, insert it (with renumbered seq references)
 * so the session opens here.
 * @param {Buffer} buffer - stored log bytes.
 * @returns {Buffer} the repaired log, or the original buffer when no repair is needed.
 */
function repairSessionLog(buffer, synthetic, compression = 'zstd') {
  let events
  try {
    events = decodeSessionEvents(buffer)
  } catch {
    return buffer
  }
  if (events.length < 2 || events[0]?.type !== 'session') return buffer
  const firstSurface = events.find((event) => SURFACE_TYPES.has(event.type))
  if (firstSurface === undefined) return buffer
  if (firstSurface.type === 'system/message' && firstSurface.surfaceOp === 'append') return buffer
  const logTemplate = [...events].reverse().find((event) => event.type === 'system/message')
  const message = logTemplate?.data?.message ?? synthetic
  if (message === undefined || message === null) return buffer
  const head = {
    type: 'system/message',
    seq: firstSurface.seq,
    time: firstSurface.time,
    surfaceOp: 'append',
    data: {
      turn: firstSurface.data?.turn ?? 1,
      step: firstSurface.data?.step ?? 1,
      message: JSON.parse(JSON.stringify(message)),
    },
  }
  const insertIndex = events.indexOf(firstSurface)
  events.splice(insertIndex, 0, head)
  for (let index = insertIndex + 1; index < events.length; index += 1) {
    if (typeof events[index].seq === 'number') events[index].seq += 1
  }
  const shift = (value) => (typeof value === 'number' && value >= head.seq ? value + 1 : value)
  for (const event of events) {
    const data = event.data
    if (data === undefined || typeof data !== 'object') continue
    if (Array.isArray(data.sourceEventSeqs)) data.sourceEventSeqs = data.sourceEventSeqs.map(shift)
    if (Array.isArray(data.messageSeqs)) data.messageSeqs = data.messageSeqs.map(shift)
    if (typeof data.throughSeq === 'number') data.throughSeq = shift(data.throughSeq)
  }
  return encodeSessionEvents(events, compression)
}

/** Repair one copied session file in place; returns whether it changed. */
async function repairSessionFile(file, synthetic, compression = 'zstd') {
  try {
    const bytes = await readFile(file)
    const repaired = repairSessionLog(bytes, synthetic, compression)
    if (repaired === bytes) return false
    await writeFile(file, repaired)
    return true
  } catch {
    return false
  }
}

/** DSH home resolved at activation; attachment and skill paths share it. */
let resolvedDshHome

/** Local content-addressed attachment store root. */
function attachmentsRoot() {
  return join(resolvedDshHome ?? resolveDshHome({}), 'attachments', 'v1', 'objects')
}

/** Every attachment reference in a stored log, keyed by id with its recorded byte size. */
function collectAttachmentIds(buffer) {
  const refs = new Map()
  const visit = (value) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (value === null || typeof value !== 'object') return
    const attachment = value.attachment
    if (attachment !== null && typeof attachment === 'object'
      && typeof attachment.attachmentId === 'string'
      && attachment.attachmentId.startsWith('sha256:')) {
      refs.set(attachment.attachmentId, typeof attachment.bytes === 'number' ? attachment.bytes : undefined)
    }
    for (const key of Object.keys(value)) visit(value[key])
  }
  try {
    for (const event of decodeSessionEvents(buffer)) visit(event)
  } catch {
    // An undecodable log has no resolvable attachments.
  }
  return refs
}

/** List every file under a directory (empty when it is missing). */
async function listFiles(dir) {
  const files = []
  const walk = async (current) => {
    let entries
    try {
      entries = await readdir(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) await walk(full)
      else files.push(full)
    }
  }
  await walk(dir)
  return files
}

function attachmentPath(root, id) {
  const hex = id.slice('sha256:'.length)
  return join(root, hex.slice(0, 2), hex)
}

/** Copy the export attachment tree (v1/objects) into the local store. */
async function copyAttachmentTree(sourceRoot) {
  const objects = join(sourceRoot, 'v1', 'objects')
  if (!(await isDirectory(objects))) return 0
  let copied = 0
  const walk = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        await walk(full)
        continue
      }
      const relative = full.slice(objects.length + 1)
      const target = join(attachmentsRoot(), relative)
      await mkdir(dirname(target), { recursive: true })
      try {
        await copyFile(full, target)
      } catch {
        continue
      }
      copied += 1
    }
  }
  await walk(objects)
  return copied
}

/** Replace image items whose attachment object is missing; returns the count. */
async function replaceMissingAttachments(file, compression = 'zstd') {
  try {
    const bytes = await readFile(file)
    const events = decodeSessionEvents(bytes)
    let missing = 0
    for (const event of events) {
      const message = event.data?.message
      const content = event.data?.content ?? message?.content
      if (!Array.isArray(content)) continue
      for (let index = 0; index < content.length; index += 1) {
        const item = content[index]
        if (item?.type !== 'image') continue
        const id = item.attachment?.attachmentId
        if (typeof id !== 'string' || !id.startsWith('sha256:')) continue
        try {
          await stat(attachmentPath(attachmentsRoot(), id))
        } catch {
          const name = item.attachment?.name ?? id
          content[index] = { type: 'text', text: `[image attachment omitted: ${name}]` }
          missing += 1
        }
      }
    }
    if (missing > 0) await writeFile(file, encodeSessionEvents(events, compression))
    return missing
  } catch {
    return 0
  }
}

/** Whether a path is one content-addressed object inside an attachments export. */
function isAttachmentObjectPath(file) {
  return isAbsolute(file) && /[\\/]attachments[\\/]v1[\\/]objects[\\/][0-9a-f]{2}[\\/][0-9a-f]{64}$/i.test(file)
}

/**
 * Resolve the export target for one session from the selected root. Only the
 * session's own directory or its own project directory receives the session
 * directly; any other directory (a foreign project, a sessions root) is used
 * as a parent, so the session's own project directory is always preserved.
 */
function resolveExportTarget(rawPath, projectDir, sessionDir) {
  const base = basename(rawPath)
  if (base === sessionDir) return rawPath
  if (base === projectDir) return join(rawPath, sessionDir)
  return join(rawPath, projectDir, sessionDir)
}

/** Export the selected sessions (log plus referenced attachments). */
async function exportSessions(ctx, rawPath, requestedIds, includeAttachments = true) {
  if (typeof rawPath !== 'string' || rawPath.trim().length === 0) {
    return { status: 400, payload: { ok: false, error: { code: 'no-path', message: '请选择导出目录' } } }
  }
  const ids = normalizeRequestedIds(requestedIds, 100)
  if (ids.length === 0) {
    return { status: 400, payload: { ok: false, error: { code: 'no-sessions', message: '未选择要导出的会话' } } }
  }
  const root = resolve(rawPath.trim())
  const list = await ctx.sessionPersistence.list()
  const byId = new Map(list.map((snapshot) => [String(snapshot.header.id), snapshot]))
  const results = []
  let exported = 0
  let attachments = 0
  let missingAttachments = 0
  for (const id of ids) {
    const snapshot = byId.get(id)
    const source = snapshot?.location?.path
    if (typeof source !== 'string') {
      results.push({ sessionId: id, action: 'failed', message: '找不到该会话的日志文件' })
      continue
    }
    try {
      const projectDir = basename(dirname(dirname(source)))
      const sessionDir = basename(dirname(source))
      const targetDir = resolveExportTarget(root, projectDir, sessionDir)
      await mkdir(targetDir, { recursive: true })
      await copyFile(source, join(targetDir, basename(source)))
      const referenced = includeAttachments ? collectAttachmentIds(await readFile(source)) : new Map()
      let copied = 0
      let missing = 0
      for (const [attachmentId, bytes] of referenced) {
        const from = attachmentPath(attachmentsRoot(), attachmentId)
        const to = join(targetDir, 'attachments', 'v1', 'objects', attachmentId.slice(7, 9), attachmentId.slice(7))
        let present = false
        try {
          const info = await stat(to)
          present = bytes === undefined || info.size === bytes
        } catch {
          // Missing or unreadable; copy from the local store below.
        }
        if (present) {
          copied += 1
          continue
        }
        try {
          await mkdir(dirname(to), { recursive: true })
          await copyFile(from, to)
          copied += 1
        } catch {
          missing += 1
        }
      }
      const stale = []
      if (includeAttachments) {
        const objectsDir = join(targetDir, 'attachments', 'v1', 'objects')
        for (const file of await listFiles(objectsDir)) {
          const name = basename(file)
          if (!/^[0-9a-f]{64}$/.test(name)) continue
          if (!referenced.has(`sha256:${name}`)) stale.push(file)
        }
      }
      exported += 1
      attachments += copied
      missingAttachments += missing
      results.push({
        sessionId: id,
        action: 'exported',
        target: targetDir,
        attachments: copied,
        missing,
        staleAttachments: stale.length,
        stalePaths: stale,
      })
    } catch (error) {
      results.push({ sessionId: id, action: 'failed', message: errorMessage(error) })
    }
  }
  return {
    status: 200,
    payload: {
      ok: true,
      root,
      results,
      counts: { exported, failed: results.length - exported, attachments, missingAttachments, attachmentsSkipped: !includeAttachments },
      generatedAt: new Date().toISOString(),
    },
  }
}

/** Reuse the current build's own system prompt as a synthetic head. */
let SYSTEM_HEAD_TEMPLATE
async function systemHeadTemplate(ctx) {
  if (SYSTEM_HEAD_TEMPLATE !== undefined) return SYSTEM_HEAD_TEMPLATE
  try {
    const list = await ctx.sessionPersistence.list()
    for (const snapshot of list) {
      const file = snapshot?.location?.path
      if (typeof file !== 'string') continue
      try {
        const first = decodeSessionEvents(await readFile(file)).find((event) => SURFACE_TYPES.has(event.type))
        if (first?.type === 'system/message' && first.data?.message !== undefined) {
          SYSTEM_HEAD_TEMPLATE = first.data.message
          return SYSTEM_HEAD_TEMPLATE
        }
      } catch {
        // Try the next session.
      }
    }
  } catch {
    // No template available; the caller leaves the log unchanged.
  }
  SYSTEM_HEAD_TEMPLATE = null
  return null
}

/**
 * Copy the selected sessions into the DSH session root, replacing identical
 * ones (guarded by a backup) and assigning new ones through the workspace
 * registry, then warm their titles.
 * @returns {{ status: number, payload: Record<string, unknown> }} HTTP status and body.
 */
async function applyImportSelection(ctx, settings, rawPath, requestedIds, force = false, openTabs = []) {
  const ids = normalizeRequestedIds(requestedIds, settings.importMaxFiles)
  if (ids.length === 0) {
    return { status: 400, payload: { ok: false, error: { code: 'no-sessions', message: '未选择要添加的会话' } } }
  }
  const scan = await scanImportSource(ctx, settings, rawPath)
  if (scan.status !== 200) return scan
  const root = scan.payload.root
  const compression = scan.payload.compression
  const byId = new Map()
  for (const entry of scan.payload.entries) {
    if (entry.id !== entry.sourceFile) byId.set(entry.id, entry)
  }

  const results = []
  const repairedSources = []
  const confirmations = []
  const synthetic = await systemHeadTemplate(ctx)
  let added = 0
  let replaced = 0
  let failed = 0
  let skipped = 0
  let attachmentsCopied = 0
  let attachmentsMissing = 0
  for (const id of ids) {
    const entry = byId.get(id)
    if (entry === undefined) {
      results.push({ sessionId: id, action: 'failed', message: '该会话不在本次识别结果中' })
      failed += 1
      continue
    }
    if (entry.status === 'new') {
      try {
        const target = targetSessionPath(root, entry.cwd, id, compression)
        await mkdir(dirname(target), { recursive: true })
        await copyFile(entry.sourceFile, target)
        const copiedAttachments = await copyAttachmentTree(join(dirname(entry.sourceFile), 'attachments'))
        if (await repairSessionFile(target, synthetic, compression)) repairedSources.push(entry.sourceFile)
        const missingAttachments = await replaceMissingAttachments(target, compression)
        attachmentsCopied += copiedAttachments
        attachmentsMissing += missingAttachments
        let workspace
        if (typeof entry.cwd === 'string' && entry.cwd.length > 0) {
          try {
            const canonical = await realpath(entry.cwd)
            if (await isDirectory(canonical)) {
              workspace = await ctx.workspaceRegistry.create(canonical)
              await workspace.attachSession(id)
            }
          } catch (error) {
            ctx.logger?.warn?.(`lmw-plugin: assigning imported session "${id}" failed: ${errorMessage(error)}`)
          }
        }
        await warmOneSession(ctx, id, settings)
        results.push({
          sessionId: id,
          action: 'added',
          cwd: entry.cwd,
          attachments: copiedAttachments,
          missingAttachments,
          workspace: workspace === undefined
            ? undefined
            : { workspaceId: workspace.id, path: workspace.path, title: workspace.title },
        })
        added += 1
      } catch (error) {
        results.push({ sessionId: id, action: 'failed', message: errorMessage(error) })
        failed += 1
      }
      continue
    }
    if (entry.status === 'replace') {
      const live = typeof ctx.sessions?.get === 'function' ? ctx.sessions.get(id) : undefined
      const agents = typeof ctx.get === 'function' ? ctx.get('agents') : undefined
      const running = agents !== undefined && typeof agents.get === 'function' && agents.get(id)?.status === 'running'
      if (typeof entry.existingPath !== 'string') {
        results.push({ sessionId: id, action: 'skipped', message: '找不到现有会话文件' })
        skipped += 1
        continue
      }
      if (running) {
        results.push({ sessionId: id, action: 'skipped', message: '该会话正在执行任务' })
        skipped += 1
        continue
      }
      if (Array.isArray(openTabs) && openTabs.includes(id)) {
        results.push({ sessionId: id, action: 'skipped', message: '该会话的标签页仍打开，请先关闭' })
        skipped += 1
        continue
      }
      if (live !== undefined && force !== true) {
        confirmations.push(id)
        results.push({ sessionId: id, action: 'confirm', message: '会话已打开但未运行，替换将覆盖其日志' })
        continue
      }
      const backup = `${entry.existingPath}.lmw-bak`
      let copiedAttachments = 0
      let missingAttachments = 0
      try {
        await copyFile(entry.existingPath, backup)
        try {
          await copyFile(entry.sourceFile, entry.existingPath)
          copiedAttachments = await copyAttachmentTree(join(dirname(entry.sourceFile), 'attachments'))
          if (await repairSessionFile(entry.existingPath, synthetic, compression)) repairedSources.push(entry.sourceFile)
          missingAttachments = await replaceMissingAttachments(entry.existingPath, compression)
          attachmentsCopied += copiedAttachments
          attachmentsMissing += missingAttachments
        } catch (error) {
          try {
            await copyFile(backup, entry.existingPath)
          } catch {
            // The backup file remains for manual recovery.
          }
          throw error
        }
        await warmOneSession(ctx, id, settings)
        results.push({ sessionId: id, action: 'replaced', cwd: entry.cwd, attachments: copiedAttachments, missingAttachments })
        replaced += 1
      } catch (error) {
        results.push({ sessionId: id, action: 'failed', message: errorMessage(error) })
        failed += 1
      } finally {
        await rm(backup, { force: true }).catch(() => {})
      }
      continue
    }
    results.push({ sessionId: id, action: 'skipped', message: entry.reason ?? entry.status })
    skipped += 1
  }

  return {
    status: 200,
    payload: {
      ok: true,
      source: scan.payload.source,
      results,
      repairedSources,
      confirmations,
      counts: { added, replaced, failed, skipped, confirm: confirmations.length, attachments: attachmentsCopied, missingAttachments: attachmentsMissing },
      generatedAt: new Date().toISOString(),
    },
  }
}

/**
 * Register the three routes on the composition's web server.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 * @param {typeof DEFAULTS} settings - effective settings.
 */
export function apply(ctx, config) {
  const settings = resolveSettings(config)
  resolvedDshHome = resolveDshHome(settings)
  const connection = Reflect.get(ctx, 'connection')
  const rejected = (req, res) => {
    let rejection
    try {
      rejection = connection?.requestRejection?.(req)
    } catch {
      rejection = 403
    }
    if (rejection === undefined) return false
    res.statusCode = rejection
    res.end()
    return true
  }
  const internalFailure = (res, error, label) => {
    ctx.logger?.warn?.(`lmw-plugin: ${label} failed: ${errorMessage(error)}`)
    sendJson(res, 500, { ok: false, error: { code: 'internal', message: errorMessage(error) } })
  }

  // One background warm pass at a time; a later scan picks up whatever it missed.
  let warming = false
  const startWarm = (headers) => {
    if (warming || headers.length === 0) return
    warming = true
    void warmTitleCache(ctx, headers, settings)
      .catch((error) => {
        ctx.logger?.warn?.(`lmw-plugin: title warm pass failed: ${errorMessage(error)}`)
      })
      .finally(() => {
        warming = false
      })
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: STATE_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'GET') {
        sendMethodNotAllowed(res, 'GET')
        return
      }
      try {
        const { body, warm } = await buildState(ctx, settings)
        sendJson(res, 200, body)
        if (settings.warmTitleCache !== false) startWarm(warm)
      } catch (error) {
        internalFailure(res, error, 'state scan')
      }
    },
  }), `lmw-plugin: GET ${STATE_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ASSIGN_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      if (!isJsonRequest(req)) {
        sendJson(res, 415, { ok: false, error: { code: 'unsupported-media-type', message: 'content-type must be application/json' } })
        return
      }
      const body = await readJsonBody(req)
      if (!body.ok) {
        sendJson(res, body.status, { ok: false, error: { code: 'bad-body', message: 'the request body was rejected' } })
        return
      }
      try {
        const result = await applyAssignment(ctx, settings, body.value)
        sendJson(res, result.status, result.payload)
      } catch (error) {
        internalFailure(res, error, 'assignment')
      }
    },
  }), `lmw-plugin: POST ${ASSIGN_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: SKILLS_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      if (!isJsonRequest(req)) {
        sendJson(res, 415, { ok: false, error: { code: 'unsupported-media-type', message: 'content-type must be application/json' } })
        return
      }
      const body = await readJsonBody(req)
      if (!body.ok) {
        sendJson(res, body.status, { ok: false, error: { code: 'bad-body', message: 'the request body was rejected' } })
        return
      }
      if (body.value?.action !== 'create') {
        sendJson(res, 400, { ok: false, error: { code: 'unsupported-action', message: 'action must be "create"' } })
        return
      }
      const skillDir = join(resolveDshHome(settings), 'skills')
      try {
        const existed = await isDirectory(skillDir)
        if (!existed) await mkdir(skillDir, { recursive: true })
        sendJson(res, 200, { ok: true, path: skillDir, exists: true, created: !existed })
      } catch (error) {
        internalFailure(res, error, 'skills directory creation')
      }
    },
  }), `lmw-plugin: POST ${SKILLS_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: IMPORT_SCAN_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      if (!isJsonRequest(req)) {
        sendJson(res, 415, { ok: false, error: { code: 'unsupported-media-type', message: 'content-type must be application/json' } })
        return
      }
      const body = await readJsonBody(req)
      if (!body.ok) {
        sendJson(res, body.status, { ok: false, error: { code: 'bad-body', message: 'the request body was rejected' } })
        return
      }
      try {
        const result = await scanImportSource(ctx, settings, body.value?.path)
        sendJson(res, result.status, result.payload)
      } catch (error) {
        internalFailure(res, error, 'import scan')
      }
    },
  }), `lmw-plugin: POST ${IMPORT_SCAN_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: IMPORT_APPLY_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      if (!isJsonRequest(req)) {
        sendJson(res, 415, { ok: false, error: { code: 'unsupported-media-type', message: 'content-type must be application/json' } })
        return
      }
      const body = await readJsonBody(req)
      if (!body.ok) {
        sendJson(res, body.status, { ok: false, error: { code: 'bad-body', message: 'the request body was rejected' } })
        return
      }
      try {
        const result = await applyImportSelection(ctx, settings, body.value?.path, body.value?.sessionIds, body.value?.force === true, body.value?.openTabs)
        sendJson(res, result.status, result.payload)
      } catch (error) {
        internalFailure(res, error, 'import apply')
      }
    },
  }), `lmw-plugin: POST ${IMPORT_APPLY_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: IMPORT_REPAIR_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      if (!isJsonRequest(req)) {
        sendJson(res, 415, { ok: false, error: { code: 'unsupported-media-type', message: 'content-type must be application/json' } })
        return
      }
      const body = await readJsonBody(req)
      if (!body.ok) {
        sendJson(res, body.status, { ok: false, error: { code: 'bad-body', message: 'the request body was rejected' } })
        return
      }
      try {
        const files = Array.isArray(body.value?.files)
          ? body.value.files.filter((file) => typeof file === 'string' && isAbsolute(file))
          : []
        const synthetic = await systemHeadTemplate(ctx)
        const results = []
        let repaired = 0
        let failed = 0
        for (const file of files) {
          try {
            const bytes = await readFile(file)
            const compression = file.endsWith('.jsonl.zstd') ? 'zstd' : 'none'
            const next = repairSessionLog(bytes, synthetic, compression)
            if (next === bytes) {
              results.push({ file, repaired: false })
              continue
            }
            await writeFile(`${file}.lmw-bak`, bytes)
            await writeFile(file, next)
            repaired += 1
            results.push({ file, repaired: true })
          } catch (error) {
            failed += 1
            results.push({ file, repaired: false, message: errorMessage(error) })
          }
        }
        sendJson(res, 200, { ok: true, repaired, failed, results })
      } catch (error) {
        internalFailure(res, error, 'import source repair')
      }
    },
  }), `lmw-plugin: POST ${IMPORT_REPAIR_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: EXPORT_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      if (!isJsonRequest(req)) {
        sendJson(res, 415, { ok: false, error: { code: 'unsupported-media-type', message: 'content-type must be application/json' } })
        return
      }
      const body = await readJsonBody(req)
      if (!body.ok) {
        sendJson(res, body.status, { ok: false, error: { code: 'bad-body', message: 'the request body was rejected' } })
        return
      }
      try {
        const result = await exportSessions(ctx, body.value?.path, body.value?.sessionIds, body.value?.attachments !== false)
        sendJson(res, result.status, result.payload)
      } catch (error) {
        internalFailure(res, error, 'session export')
      }
    },
  }), `lmw-plugin: POST ${EXPORT_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: EXPORT_CLEAN_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      if (!isJsonRequest(req)) {
        sendJson(res, 415, { ok: false, error: { code: 'unsupported-media-type', message: 'content-type must be application/json' } })
        return
      }
      const body = await readJsonBody(req)
      if (!body.ok) {
        sendJson(res, body.status, { ok: false, error: { code: 'bad-body', message: 'the request body was rejected' } })
        return
      }
      try {
        const paths = Array.isArray(body.value?.paths) ? [...new Set(body.value.paths)] : []
        let removed = 0
        let failed = 0
        for (const file of paths) {
          if (typeof file !== 'string' || !isAttachmentObjectPath(file)) {
            failed += 1
            continue
          }
          try {
            await rm(file, { force: true })
            removed += 1
          } catch {
            failed += 1
          }
        }
        sendJson(res, 200, { ok: true, removed, failed })
      } catch (error) {
        internalFailure(res, error, 'stale attachment cleanup')
      }
    },
  }), `lmw-plugin: POST ${EXPORT_CLEAN_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: WORKSPACE_STATUS_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'GET') {
        sendMethodNotAllowed(res, 'GET')
        return
      }
      try {
        const workspaces = await collectWorkspaceStatus(ctx)
        sendJson(res, 200, { ok: true, workspaces, generatedAt: new Date().toISOString() })
      } catch (error) {
        internalFailure(res, error, 'workspace status')
      }
    },
  }), `lmw-plugin: GET ${WORKSPACE_STATUS_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: WORKSPACE_SORT_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      if (!isJsonRequest(req)) {
        sendJson(res, 415, { ok: false, error: { code: 'unsupported-media-type', message: 'content-type must be application/json' } })
        return
      }
      const body = await readJsonBody(req)
      if (!body.ok) {
        sendJson(res, body.status, { ok: false, error: { code: 'bad-body', message: 'the request body was rejected' } })
        return
      }
      const mode = body.value?.mode
      if (mode !== 'path' && mode !== 'title' && mode !== 'activity') {
        sendJson(res, 400, { ok: false, error: { code: 'unsupported-mode', message: 'mode must be path, title, or activity' } })
        return
      }
      try {
        const order = await sortWorkspaceOrder(ctx, mode, body.value?.tree === true)
        sendJson(res, 200, { ok: true, mode, order })
      } catch (error) {
        internalFailure(res, error, 'workspace sort')
      }
    },
  }), `lmw-plugin: POST ${WORKSPACE_SORT_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: TITLES_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      if (!isJsonRequest(req)) {
        sendJson(res, 415, { ok: false, error: { code: 'unsupported-media-type', message: 'content-type must be application/json' } })
        return
      }
      const body = await readJsonBody(req)
      if (!body.ok) {
        sendJson(res, body.status, { ok: false, error: { code: 'bad-body', message: 'the request body was rejected' } })
        return
      }
      const ids = Array.isArray(body.value?.ids)
        ? body.value.ids.filter((id) => typeof id === 'string' && id.length > 0).slice(0, 40)
        : []
      if (ids.length === 0) {
        sendJson(res, 200, { ok: true, titles: {} })
        return
      }
      try {
        const titles = {}
        const observations = await ctx.sessionQuery.readTitleSnapshots(ids)
        for (const observation of observations ?? []) {
          if (observation?.status !== 'fulfilled') continue
          const title = observation.value?.title?.title
          if (typeof title === 'string' && title.length > 0) titles[observation.sessionId] = title
        }
        sendJson(res, 200, { ok: true, titles })
      } catch (error) {
        internalFailure(res, error, 'title read')
      }
    },
  }), `lmw-plugin: POST ${TITLES_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ACCOUNT_PATH,
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'GET') {
        sendMethodNotAllowed(res, 'GET')
        return
      }
      try {
        const account = typeof ctx.get === 'function' ? ctx.get('deepseekAccount') : undefined
        if (account === undefined || typeof account.getState !== 'function') {
          sendJson(res, 200, { ok: true, signedIn: false, links: null, balance: null })
          return
        }
        const state = await account.getState()
        if (state.status !== 'credential-stored') {
          sendJson(res, 200, { ok: true, signedIn: false, links: state.links ?? null, balance: null })
          return
        }
        const language = String(req.headers['accept-language'] ?? 'en').split(',')[0].split(';')[0].trim() || 'en'
        const client = {
          version: '1.3.0',
          locale: language,
          timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
        }
        const balance = await account.getBalance(client)
        sendJson(res, 200, { ok: true, signedIn: true, links: state.links ?? null, balance })
      } catch (error) {
        internalFailure(res, error, 'account balance')
      }
    },
  }), `lmw-plugin: GET ${ACCOUNT_PATH}`)
}
