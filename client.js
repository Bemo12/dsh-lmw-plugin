/**
 * Client half of the lmw-plugin bundle (display name: LMW-DSH 基础功能).
 *
 * One self-contained artifact for the browser module table:
 * - a left-sidebar footer action ("会话分配检查") that opens the assignment
 *   check without touching the skills directory,
 * - the dialog itself: clearly separated session-assignment and skills panels,
 *   a checkable "create skills directory" row, one "确认执行" action, a
 *   confirm/cancel prompt, and a combined result,
 * - a renderless decorator that appends each Workspace's full directory path
 *   under its name in the sidebar.
 *
 * Visible text goes through the Client locale service. Styling uses the host's
 * `--dsw-alias-*` tokens; the scrims use a fixed translucent black because no
 * token describes a modal scrim.
 *
 * @module dsh-lmw-plugin/client
 */

window.__ModuleLoader__.load({
  id: 'dsh-lmw-plugin',
  factory(require) {
    'use strict'
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    const NS = 'lmw'
    const CLIENT_VERSION = '1.5.0'
    const ROUTE = 'lmw-plugin'

    /* ------------------------------------------------------------------ */
    /* Dictionaries                                                        */
    /* ------------------------------------------------------------------ */

    const DICTIONARIES = {
      en: {
        'footer.label': 'Check session assignment',
        'footer.aria': 'Check session assignment',
        'dialog.title': 'LMW-DSH basics',
        'dialog.description': 'Two basic features: session assignment (list sessions without a workspace by directory, then create or reuse a workspace and attach them) and the skills directory (check the default skills directory and create it when missing). Check what you want, then press "Confirm and run".',
        'dialog.titleAssign': 'Session assignment',
        'dialog.descriptionAssign': 'Session assignment only: list sessions without a workspace by their directory, then create or reuse a workspace and attach them.',
        'dialog.loading': 'Reading sessions…',
        'dialog.error': 'Reading failed: {message}',
        'dialog.refreshFailed': 'Refresh failed; showing the previous result: {message}',
        'dialog.retry': 'Retry',
        'dialog.close': 'Close',
        'toolbar.all': 'Select all',
        'toolbar.none': 'Select none',
        'panel.sessions': 'Session assignment',
        'panel.sessionsMeta': '{sessions} sessions / {dirs} directories',
        'panel.skill': 'Skills directory',
        'empty': 'No session is missing a workspace.',
        'group.aria': 'Select directory {path}',
        'group.count': '{n} sessions',
        'group.missing': 'Directory missing — cannot assign',
        'session.aria': 'Select session {title}',
        'session.untitled': 'Untitled session',
        'session.archived': 'Archived',
        'summary': 'Selected {sessions} sessions in {dirs} directories',
        'action.cancel': 'Cancel',
        'action.execute': 'Confirm and run',
        'confirm.title': 'Confirm execution',
        'confirm.text': 'This assigns {sessions} sessions in {dirs} directories. Continue?',
        'confirm.textSkill': 'This assigns {sessions} sessions in {dirs} directories and creates the skills directory. Continue?',
        'confirm.textSkillOnly': 'This creates the skills directory. Continue?',
        'confirm.textNothing': 'Nothing is selected.',
        'confirm.go': 'Confirm',
        'confirm.back': 'Cancel',
        'executing': 'Running…',
        'skill.exists': 'Present',
        'skill.create': 'Create the skills directory',
        'skill.createAria': 'Create the skills directory {path}',
        'result.title': 'Execution complete',
        'result.titlePartial': 'Execution finished with failures',
        'result.summary': 'Assigned {assigned} sessions across {workspaces} workspaces.',
        'result.created': 'created',
        'result.reused': 'reused',
        'result.skipped': '{n} sessions were already assigned and were skipped.',
        'result.failed': '{n} sessions could not be assigned:',
        'result.skillCreated': 'Skills directory created: {path}',
        'result.skillExists': 'Skills directory already present: {path}',
        'result.skillFailed': 'Skills directory creation failed: {message}',
        'result.assignmentFailed': 'Session assignment request failed: {message}',
        'result.rescan': 'Scan again',
        'result.close': 'Close',
        'unassignable': '{n} more sessions cannot be assigned (no cwd or outdated log format).',
        'unassignableEmpty': '{n} empty sessions (no conversation yet) are hidden.',
        'reload.action': 'Reload the page',
        'import.footer': 'Import sessions',
        'import.footerAria': 'Import sessions from a directory',
        'import.title': 'Import sessions',
        'import.subtitle': 'Copy DSH session files from another directory into the default sessions directory. Identical sessions are replaced, new sessions get a workspace automatically.',
        'import.pathLabel': 'Sessions directory',
        'import.pathPlaceholder': 'e.g. X:\\AI\\_Agent\\DSH\\session-pi',
        'import.browse': 'Browse…',
        'import.scan': 'Scan',
        'import.scanning': 'Scanning…',
        'import.empty': 'Enter a directory, then press Scan.',
        'import.summary': 'New {added} / replaceable {replace} / skipped {skipped} / blocked {blocked}',
        'import.status.new': 'New',
        'import.status.replace': 'Replace',
        'import.status.unchanged': 'Unchanged',
        'import.status.live': 'In use',
        'import.status.conflict': 'Conflict',
        'import.status.invalid': 'Invalid',
        'import.status.duplicate': 'Duplicate',
        'import.status.empty': 'Empty',
        'import.warning.largerOnly': 'File is larger, but its modification time is not newer',
        'import.warning.newerOnly': 'Modification time is newer, but the file is smaller',
        'import.entry.source': 'Source: {size} · {time}',
        'import.entry.existing': 'Current: {size} · {time}',
        'import.selected': 'Selected {sessions} sessions',
        'import.action': 'Add selected',
        'import.confirm.title': 'Confirm import',
        'import.confirm.text': 'This adds {added} new sessions, replaces {replaced} identical ones, and assigns workspaces to the new sessions. Continue?',
        'import.confirm.go': 'Add now',
        'import.confirm.back': 'Cancel',
        'import.applying': 'Importing…',
        'import.result.title': 'Import complete',
        'import.result.summary': 'Added {added}, replaced {replaced}, failed {failed}, skipped {skipped}.',
        'import.result.added': 'added',
        'import.result.replaced': 'replaced',
        'import.result.failed': 'failed',
        'import.result.skipped': 'skipped',
        'import.result.rescan': 'Scan again',
        'import.result.close': 'Close',
        'import.result.confirm': 'Needs confirmation',
        'import.repair.body': 'Import added the missing system head to {count} source log(s). Repair the original files in the source directory too?',
        'import.repair.source': 'Repair source files',
        'import.repair.skip': 'Keep source unchanged',
        'import.repair.done': 'Source repair: {repaired} repaired, {failed} failed',
        'import.attachments': 'Attachments: {attachments} copied, {missing} missing.',
        'import.open.body': '{n} session(s) are open but idle. Replacing them overwrites their logs; restart DSH after the import before reopening them. Continue?',
        'import.open.continue': 'Replace anyway',
        'import.open.cancel': 'Cancel',
        'export.footer': 'Export sessions',
        'export.title': 'Export sessions',
        'export.hint': 'Pick sessions and a directory; each session exports its log plus its attachments folder.',
        'export.pathLabel': 'Directory',
        'export.pathPlaceholder': 'e.g. X:/AI/_Agent/DSH/_Sessions',
        'export.run': 'Export',
        'export.result': 'Export result',
        'export.done': 'Exported {exported} session(s); {attachments} attachment(s) copied.',
        'export.missing': '{n} attachment(s) were missing from the local store and were not exported.',
        'export.attachmentsNote': 'An attachments folder was created inside each exported session directory.',
        'export.noSessions': 'No sessions to export.',
        'export.includeAttachments': 'Also export referenced attachments (recommended)',
        'export.attachmentsSkipped': 'Attachments were not exported; another machine will replace them with placeholders.',
        'export.again': 'Continue exporting',
        'export.stale.body': '{n} attachment object(s) in the target are no longer referenced by their session. Select the sessions whose stale objects should be deleted.',
        'export.stale.clean': 'Delete stale attachments',
        'export.stale.done': 'Removed {removed} stale object(s).',
        'skill.footer': 'Skill directory check',
        'skill.title': 'Skill directory check',
        'skill.hint': 'Checks the default Skill directory and can create it when missing.',
        'skill.path': 'Directory',
        'skill.missing': 'Missing',
        'skill.refresh': 'Refresh',
        'skill.checking': 'Checking…',
        'skill.createDone': 'Skill directory created: {path}',
        'skill.existsDone': 'Skill directory already present: {path}',
        'import.error.noPath': 'Enter a directory first',
        'import.error.scan': 'Scan failed: {message}',
        'import.error.apply': 'Import failed: {message}',
        'import.note.subagent': '{n} subagent sessions skipped',
        'import.note.large': '{n} oversized files skipped',
        'import.blocked.title': 'Not addable ({n})',
        'import.none': 'No addable sessions.',
        'import.count': '{n} sessions',
        'sort.footer': 'Sort workspaces',
        'sort.title': 'Sort workspaces',
        'sort.hint': 'Reorders the sidebar groups when DSH starts or the page reloads; the order is saved for this profile.',
        'sort.byPath': 'By path name',
        'sort.byName': 'By workspace name',
        'sort.byActivity': 'By session activity',
        'sort.applying': 'Reordering…',
        'sort.manual': 'Manual (no auto sort)',
        'sort.noteTree': '"Workspace tree" grouping keeps its own sidebar order inside DSH; changes may need a page reload.',
        'tabs.untitled': 'Session',
        'tabs.close': 'Close tab',
        'tabs.offline': 'Workspace directory is missing; this tab cannot be opened',
        'usage.signedOut': 'Signed out',
        'usage.balance': 'Balance',
        'usage.bonus': 'Bonus',
        'usage.view': 'View official usage',
        'usage.updated': 'Updated {time}',
        'usage.refresh': 'Refresh',
        'offline.workspace': 'Workspace directory is missing (its drive may be unplugged)',
        'offline.session': 'The workspace directory of this session is missing (its drive may be unplugged)',
        'offline.input': 'This workspace directory is missing, so input is disabled',
      },
      zh: {
        'footer.label': '会话分配检查',
        'footer.aria': '检查会话分配',
        'dialog.title': 'LMW-DSH基础功能',
        'dialog.description': '本插件包含两项基础功能：会话分配——按会话目录列出未分配工作区的会话，勾选后创建或复用工作区并挂载会话；Skill 目录——检查默认 Skill 目录，缺失时可一并创建。勾选后点「确认执行」一次完成。',
        'dialog.titleAssign': '会话分配',
        'dialog.descriptionAssign': '仅运行会话分配功能：按会话目录列出未分配工作区的会话，勾选后创建或复用工作区并挂载会话。',
        'dialog.loading': '正在读取会话…',
        'dialog.error': '读取失败：{message}',
        'dialog.refreshFailed': '刷新失败，显示的是上次结果：{message}',
        'dialog.retry': '重试',
        'dialog.close': '关闭',
        'toolbar.all': '全选',
        'toolbar.none': '全不选',
        'panel.sessions': '会话分配',
        'panel.sessionsMeta': '{sessions} 个会话 / {dirs} 个目录',
        'panel.skill': 'Skill 目录',
        'empty': '没有未分配工作区的会话。',
        'group.aria': '选择目录 {path}',
        'group.count': '{n} 个会话',
        'group.missing': '目录不存在，无法分配',
        'session.aria': '选择会话 {title}',
        'session.untitled': '未命名会话',
        'session.archived': '已归档',
        'summary': '已选 {sessions} 个会话 / {dirs} 个目录',
        'action.cancel': '取消',
        'action.execute': '确认执行',
        'confirm.title': '确认执行',
        'confirm.text': '将分配 {sessions} 个会话（{dirs} 个目录）。是否继续？',
        'confirm.textSkill': '将分配 {sessions} 个会话（{dirs} 个目录），并创建 Skill 目录。是否继续？',
        'confirm.textSkillOnly': '将创建 Skill 目录。是否继续？',
        'confirm.textNothing': '没有勾选任何可执行项。',
        'confirm.go': '确认',
        'confirm.back': '取消',
        'executing': '正在执行…',
        'skill.exists': '已存在',
        'skill.create': '创建 Skill 目录',
        'skill.createAria': '勾选创建 Skill 目录 {path}',
        'result.title': '执行完成',
        'result.titlePartial': '执行完成，存在失败项',
        'result.summary': '成功分配 {assigned} 个会话，涉及 {workspaces} 个工作区。',
        'result.created': '新建',
        'result.reused': '复用',
        'result.skipped': '{n} 个会话原本已分配，已跳过。',
        'result.failed': '{n} 个会话未能分配：',
        'result.skillCreated': 'Skill 目录已创建：{path}',
        'result.skillExists': 'Skill 目录已存在：{path}',
        'result.skillFailed': 'Skill 目录创建失败：{message}',
        'result.assignmentFailed': '会话分配请求失败：{message}',
        'result.rescan': '重新扫描',
        'result.close': '关闭',
        'unassignable': '另有 {n} 个会话无法分配（无 cwd 或旧格式日志）。',
        'unassignableEmpty': '另有 {n} 个空会话（尚无对话内容）未列出。',
        'reload.action': '重新加载页面',
        'import.footer': '导入会话',
        'import.footerAria': '从目录导入会话',
        'import.title': '导入会话',
        'import.subtitle': '把其它目录中的 DSH 会话文件复制到本机默认会话目录：相同会话直接替换，新会话自动分配工作区。',
        'import.pathLabel': '会话目录',
        'import.pathPlaceholder': '例如 X:\\AI\\_Agent\\DSH\\session-pi',
        'import.browse': '浏览…',
        'import.scan': '识别',
        'import.scanning': '识别中…',
        'import.empty': '填写目录后点击「识别」。',
        'import.summary': '新增 {added} / 可替换 {replace} / 跳过 {skipped} / 阻止 {blocked}',
        'import.status.new': '新增',
        'import.status.replace': '替换',
        'import.status.unchanged': '不变',
        'import.status.live': '使用中',
        'import.status.conflict': '冲突',
        'import.status.invalid': '无效',
        'import.status.duplicate': '重复',
        'import.status.empty': '空会话',
        'import.warning.largerOnly': '文件更大，但修改时间不更新',
        'import.warning.newerOnly': '修改时间更新，但文件更小',
        'import.entry.source': '目录副本：{size} · {time}',
        'import.entry.existing': '现有：{size} · {time}',
        'import.selected': '已选 {sessions} 个会话',
        'import.action': '添加所选',
        'import.confirm.title': '确认添加',
        'import.confirm.text': '将添加 {added} 个新会话、替换 {replaced} 个相同会话，并为新会话自动分配工作区。是否继续？',
        'import.confirm.go': '确认添加',
        'import.confirm.back': '取消',
        'import.applying': '正在添加…',
        'import.result.title': '添加完成',
        'import.result.summary': '新增 {added} 个，替换 {replaced} 个，失败 {failed} 个，跳过 {skipped} 个。',
        'import.result.added': '新增',
        'import.result.replaced': '替换',
        'import.result.failed': '失败',
        'import.result.skipped': '跳过',
        'import.result.rescan': '重新识别',
        'import.result.close': '关闭',
        'import.result.confirm': '需要确认',
        'import.repair.body': '{count} 个源日志在导入时补齐了系统头。是否同时修正源目录中的原文件？',
        'import.repair.source': '修正源文件',
        'import.repair.skip': '保持源文件不变',
        'import.repair.done': '源文件修复：成功 {repaired} 个，失败 {failed} 个',
        'import.attachments': '附件：复制 {attachments} 个，缺失 {missing} 个。',
        'import.open.body': '{n} 个会话已打开但未在运行，替换会覆盖其日志；替换后请重启 DSH 再打开该会话。是否继续？',
        'import.open.continue': '继续替换',
        'import.open.cancel': '取消',
        'export.footer': '导出会话',
        'export.title': '导出会话',
        'export.hint': '选择会话与导出目录；每个会话会连同附件仓库一起导出。',
        'export.pathLabel': '导出目录',
        'export.pathPlaceholder': '例如 X:/AI/_Agent/DSH/_Sessions',
        'export.run': '导出',
        'export.result': '导出结果',
        'export.done': '已导出 {exported} 个会话，复制附件 {attachments} 个。',
        'export.missing': '{n} 个附件在本机仓库缺失，未能导出。',
        'export.attachmentsNote': '已在每个导出的会话目录内创建附件仓库文件夹。',
        'export.noSessions': '没有可导出的会话。',
        'export.includeAttachments': '同时导出引用的附件（推荐）',
        'export.attachmentsSkipped': '未导出附件；在其他机器导入时，缺失的图片会以占位文本替代。',
        'export.again': '继续导出',
        'export.stale.body': '{n} 个附件对象在导出目标中已不被会话引用。请勾选要清理失效附件的会话。',
        'export.stale.clean': '删除失效附件',
        'export.stale.done': '已删除 {removed} 个失效附件对象。',
        'skill.footer': 'Skill 目录检查',
        'skill.title': 'Skill 目录检查',
        'skill.hint': '检查默认 Skill 目录，缺失时可创建。',
        'skill.path': '目录',
        'skill.missing': '缺失',
        'skill.refresh': '刷新',
        'skill.checking': '检查中…',
        'skill.createDone': 'Skill 目录已创建：{path}',
        'skill.existsDone': 'Skill 目录已存在：{path}',
        'import.error.noPath': '请填写目录',
        'import.error.scan': '识别失败：{message}',
        'import.error.apply': '添加失败：{message}',
        'import.note.subagent': '已跳过 {n} 个子代理会话',
        'import.note.large': '已跳过 {n} 个过大的文件',
        'import.blocked.title': '不可添加的会话（{n}）',
        'import.none': '没有可添加的会话。',
        'import.count': '{n} 个会话',
        'sort.footer': '工作区排序',
        'sort.title': '工作区排序',
        'sort.hint': '在 DSH 启动或重新加载页面时应用；顺序会保存到当前 profile。',
        'sort.byPath': '按路径名',
        'sort.byName': '按工作区名',
        'sort.byActivity': '按会话活跃度',
        'sort.applying': '正在调整…',
        'sort.manual': '手动（不自动排序）',
        'sort.noteTree': '「按工作区树」分组时，侧栏顺序由 DSH 客户端自行维护，调整后可能需要重新加载页面。',
        'tabs.untitled': '会话',
        'tabs.close': '关闭标签页',
        'tabs.offline': '工作区目录不存在，无法打开该标签页',
        'usage.signedOut': '未登录',
        'usage.balance': '余额',
        'usage.bonus': '赠金',
        'usage.view': '查看官方用量',
        'usage.updated': '更新于 {time}',
        'usage.refresh': '刷新',
        'offline.workspace': '工作区目录不存在（可能所在磁盘已拔出）',
        'offline.session': '该会话所属工作区目录不存在（可能所在磁盘已拔出）',
        'offline.input': '该会话所属工作区目录不存在，无法输入',
      },
    }

    /** Fallback translate that never throws and always returns a string. */
    function makeT(t) {
      return (key, params) => {
        if (typeof t !== 'function') return key
        try {
          return t(key, params)
        } catch {
          return key
        }
      }
    }

    function messageOf(error) {
      return error instanceof Error ? error.message : String(error)
    }

    /* ------------------------------------------------------------------ */
    /* Host transport                                                      */
    /* ------------------------------------------------------------------ */

    async function requestJson(method, path, body) {
      const init = { method, credentials: 'same-origin' }
      if (body !== undefined) {
        init.headers = { 'content-type': 'application/json' }
        init.body = JSON.stringify(body)
      }
      const response = await fetch(`${ROUTE}/${path}`, init)
      const text = await response.text()
      let payload = null
      if (text.trim().length > 0) {
        try {
          payload = JSON.parse(text)
        } catch {
          payload = null
        }
      }
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? `HTTP ${response.status}`)
      }
      return payload
    }

    /* ------------------------------------------------------------------ */
    /* Store                                                               */
    /* ------------------------------------------------------------------ */

    function createStore(options = {}) {
      const refreshSessions = typeof options.refreshSessions === 'function' ? options.refreshSessions : undefined
      let snapshot = {
        data: null,
        error: null,
        dialogOpen: false,
        mode: 'assign',
        executing: false,
        result: null,
      }
      const listeners = new Set()
      const publish = (patch) => {
        snapshot = { ...snapshot, ...patch }
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('[lmw-plugin] listener failed:', error)
          }
        }
      }
      let loading = null
      let autoOpened = false
      let titleTimers = null

      // The Host warms missing title-cache rows after answering the scan; the
      // sidebar's session list only re-reads titles on a pull, so pull it a few
      // times while the background warm settles.
      const scheduleTitleRefresh = (pending) => {
        if (pending <= 0 || refreshSessions === undefined || titleTimers !== null) return
        const delays = [1500, 5000, 12000, 25000]
        titleTimers = delays.map((delay, index) => window.setTimeout(() => {
          void refreshSessions().catch((error) => {
            console.error('[lmw-plugin] session list refresh failed:', error)
          })
          if (index === delays.length - 1) titleTimers = null
        }, delay))
      }

      const refresh = async () => {
        if (loading !== null) return loading
        loading = (async () => {
          if (snapshot.data === null) publish({ error: null })
          try {
            const data = await requestJson('GET', 'state')
            publish({ data, error: null })
            scheduleTitleRefresh(data?.titleWarm?.pending ?? 0)
            return data
          } catch (error) {
            publish({ error: messageOf(error) })
            return null
          } finally {
            loading = null
          }
        })()
        return loading
      }

      const boot = async () => {
        const data = await refresh()
        if (data === null || autoOpened) return
        const unassigned = data.counts?.unassignedSessions ?? 0
        if (data.config?.autoOpenOnStartup !== false && unassigned > 0) {
          autoOpened = true
          publish({ dialogOpen: true, mode: 'assign', result: null })
        }
      }

      const open = (mode = 'assign') => {
        publish({ dialogOpen: true, mode, result: null })
        void refresh()
      }
      const close = () => {
        publish({ dialogOpen: false, result: null })
      }
      const toggle = () => {
        if (snapshot.dialogOpen) close()
        else open('assign')
      }

      const execute = async (request) => {
        if (snapshot.executing) return snapshot.result
        publish({ executing: true, result: null })
        const failures = []
        let assignment = null
        let skill = null
        if (request.sessionIds.length > 0) {
          try {
            assignment = await requestJson('POST', 'assign', { sessionIds: request.sessionIds })
          } catch (error) {
            failures.push({ part: 'assignment', message: messageOf(error) })
          }
        }
        if (request.createSkillDir) {
          try {
            skill = await requestJson('POST', 'skills', { action: 'create' })
          } catch (error) {
            failures.push({ part: 'skill', message: messageOf(error) })
          }
        }
        const result = { assignment, skill, failures }
        publish({ executing: false, result })
        void refresh()
        return result
      }

      const dispose = () => {
        if (titleTimers === null) return
        for (const timer of titleTimers) window.clearTimeout(timer)
        titleTimers = null
      }

      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        boot,
        open,
        close,
        toggle,
        refresh,
        execute,
        dispose,
      }
    }

    /* ------------------------------------------------------------------ */
    /* Shared helpers                                                      */
    /* ------------------------------------------------------------------ */

    function formatBytes(bytes) {
      if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—'
      if (bytes < 1024) return `${bytes} B`
      const units = ['KB', 'MB', 'GB', 'TB']
      let value = bytes / 1024
      let index = 0
      while (value >= 1024 && index < units.length - 1) {
        value /= 1024
        index += 1
      }
      return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[index]}`
    }

    function formatTime(ms) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—'
      try {
        return new Date(ms).toLocaleString()
      } catch {
        return '—'
      }
    }

    /** Expand the given Workspace groups if the sidebar renders them folded. */
    function expandWorkspaceRows(workspaceIds) {
      const ids = (workspaceIds ?? []).map((id) => String(id)).filter((id) => id.length > 0)
      if (ids.length === 0) return undefined
      const expand = () => {
        for (const id of ids) {
          let row = null
          try {
            row = document.querySelector(`[data-row-key="workspace:${id}"]`)
          } catch {
            row = null
          }
          if (row instanceof HTMLElement && row.getAttribute('aria-expanded') === 'false') row.click()
        }
      }
      const timers = [window.setTimeout(expand, 300), window.setTimeout(expand, 1200)]
      return () => {
        for (const timer of timers) window.clearTimeout(timer)
      }
    }

    /* ------------------------------------------------------------------ */
    /* Import store                                                        */
    /* ------------------------------------------------------------------ */

    function createImportStore(options = {}) {
      const refreshSessions = typeof options.refreshSessions === 'function' ? options.refreshSessions : undefined
      let snapshot = {
        dialogOpen: false,
        path: '',
        scanning: false,
        scan: null,
        error: null,
        applying: false,
        result: null,
        applyError: null,
        repairPrompt: null,
        repairing: false,
        repairResult: null,
      }
      const listeners = new Set()
      const publish = (patch) => {
        snapshot = { ...snapshot, ...patch }
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('[lmw-plugin] import listener failed:', error)
          }
        }
      }

      const open = () => publish({ dialogOpen: true })
      const close = () => publish({ dialogOpen: false, result: null, applyError: null, error: null, repairPrompt: null, repairResult: null })
      const toggle = () => {
        if (snapshot.dialogOpen) close()
        else open()
      }
      const setPath = (path) => publish({ path })
      const reset = () => publish({ scan: null, result: null, error: null, applyError: null, repairPrompt: null, repairResult: null })

      const scanNow = async () => {
        const path = snapshot.path.trim()
        if (path.length === 0) {
          publish({ error: 'no-path' })
          return null
        }
        publish({ scanning: true, error: null, scan: null, result: null, applyError: null, repairPrompt: null, repairResult: null })
        try {
          const data = await requestJson('POST', 'import/scan', { path })
          publish({ scanning: false, scan: data })
          return data
        } catch (error) {
          publish({ scanning: false, error: messageOf(error) })
          return null
        }
      }

      const apply = async (sessionIds, force = false) => {
        if (snapshot.applying) return null
        if (sessionIds.length === 0) return null
        publish({ applying: true, result: null, applyError: null, repairPrompt: null, repairResult: null })
        try {
          const data = await requestJson('POST', 'import/apply', {
            path: snapshot.path.trim(),
            sessionIds,
            force: force === true,
            openTabs: typeof options.openTabIds === 'function' ? options.openTabIds() : [],
          })
          const repairedSources = Array.isArray(data?.repairedSources) ? data.repairedSources : []
          publish({
            applying: false,
            result: data,
            repairPrompt: repairedSources.length > 0 ? repairedSources : null,
          })
          const workspaceIds = (data?.results ?? [])
            .map((entry) => entry?.workspace?.workspaceId)
            .filter((id) => typeof id === 'string' && id.length > 0)
          expandWorkspaceRows(workspaceIds)
          if (typeof options.refreshAssignment === 'function') {
            try {
              options.refreshAssignment()
            } catch (error) {
              console.error('[lmw-plugin] refreshing the assignment scan failed:', error)
            }
          }
          if (refreshSessions !== undefined) {
            for (const delay of [1200, 4000]) {
              window.setTimeout(() => {
                void refreshSessions().catch((error) => {
                  console.error('[lmw-plugin] session list refresh failed:', error)
                })
              }, delay)
            }
          }
          return data
        } catch (error) {
          publish({ applying: false, applyError: messageOf(error) })
          return null
        }
      }

      const repairSource = async () => {
        const files = snapshot.repairPrompt
        if (!Array.isArray(files) || files.length === 0 || snapshot.repairing) return null
        publish({ repairing: true, repairResult: null })
        try {
          const data = await requestJson('POST', 'import/repair-source', { files })
          publish({ repairing: false, repairPrompt: null, repairResult: data })
          return data
        } catch (error) {
          publish({ repairing: false, repairResult: { repaired: 0, failed: files.length, error: messageOf(error) } })
          return null
        }
      }
      const dismissRepair = () => publish({ repairPrompt: null })

      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        open,
        close,
        toggle,
        setPath,
        reset,
        scanNow,
        apply,
        repairSource,
        dismissRepair,
      }
    }

    /* ------------------------------------------------------------------ */
    /* Shared UI atoms                                                     */
    /* ------------------------------------------------------------------ */

    const GLYPH = h(
      'svg',
      { width: 16, height: 16, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
      h('path', {
        d: 'M4.5 11.75A2.75 2.75 0 0 1 7.25 9h6.1c.73 0 1.43.29 1.94.8l1.6 1.6h10.36A2.75 2.75 0 0 1 30 14.15v11.1A2.75 2.75 0 0 1 27.25 28H7.25A2.75 2.75 0 0 1 4.5 25.25V11.75Z',
        fill: 'currentColor',
        opacity: 0.9,
      }),
      h('path', { d: 'M17.25 14.2v7.2', stroke: 'var(--dsw-alias-bg-base)', 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
      h('path', { d: 'm13.6 18.2 3.65 3.65L20.9 18.2', stroke: 'var(--dsw-alias-bg-base)', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    )

    const CHECK_GLYPH = h(
      'svg',
      { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
      h('circle', { cx: 7, cy: 7, r: 6.3, stroke: 'currentColor', 'stroke-width': 1.3 }),
      h('path', {
        d: 'M4.1 7.2l2 2 3.8-4',
        stroke: 'currentColor',
        'stroke-width': 1.6,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    )

    function Checkbox({ checked, indeterminate, disabled, onChange, label }) {
      const ref = useRef(null)
      useEffect(() => {
        if (ref.current !== null) ref.current.indeterminate = indeterminate === true
      }, [indeterminate])
      return h('input', {
        ref,
        type: 'checkbox',
        className: 'lmw-check',
        checked: checked === true,
        disabled: disabled === true,
        'aria-label': label,
        onChange: () => onChange(),
      })
    }

    function shortId(id) {
      const text = String(id)
      return text.length > 15 ? `${text.slice(0, 12)}…` : text
    }

    /* ------------------------------------------------------------------ */
    /* Assignment dialog                                                   */
    /* ------------------------------------------------------------------ */

    function AssignDialog(props) {
      const { store, workspaces } = props
      const tr = makeT(props.translate ?? props.t)
      const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const dialogRef = useRef(null)
      const [selected, setSelected] = useState(() => new Set())
      const [createSkill, setCreateSkill] = useState(false)
      const [confirming, setConfirming] = useState(false)

      const open = snapshot.dialogOpen
      const data = snapshot.data
      const groups = data?.groups ?? []
      const result = snapshot.result
      const showSkill = false
      const skillDir = data?.skillDir
      const skillExists = skillDir?.exists === true

      const subscribeWorkspaces = useCallback((listener) => workspaces.list.subscribe(listener), [workspaces])
      const readWorkspaces = useCallback(() => workspaces.list.getSnapshot(), [workspaces])
      const workspaceSnapshot = useSyncExternalStore(subscribeWorkspaces, readWorkspaces)
      const archived = useMemo(
        () => new Set((workspaceSnapshot.archivedSessionIds ?? []).map((id) => String(id))),
        [workspaceSnapshot.archivedSessionIds],
      )

      const assignableIds = useMemo(() => {
        const ids = []
        for (const group of groups) {
          if (group.exists === false) continue
          for (const session of group.sessions) ids.push(session.id)
        }
        return ids
      }, [groups])

      useEffect(() => {
        if (!open) return
        setSelected(new Set(assignableIds))
        setCreateSkill(showSkill && data?.skillDir?.exists === false)
        setConfirming(false)
      }, [open, data?.generatedAt, showSkill])

      useEffect(() => {
        if (!open) return undefined
        const timer = window.setTimeout(() => {
          dialogRef.current?.querySelector('[data-lmw-autofocus]')?.focus()
        }, 40)
        return () => {
          window.clearTimeout(timer)
          try {
            document.querySelector('[data-lmw-foot-button]')?.focus()
          } catch {
            // A detached trigger is not worth reporting.
          }
        }
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          if (confirming) setConfirming(false)
          else store.close()
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open, confirming, store])

      useEffect(() => {
        if (!open || !confirming) return undefined
        const timer = window.setTimeout(() => {
          dialogRef.current?.querySelector('[data-lmw-confirm-go]')?.focus()
        }, 30)
        return () => {
          window.clearTimeout(timer)
        }
      }, [open, confirming])

      // While the confirm layer is up, the dialog content behind it must not
      // take focus or clicks (inert also hides it from assistive technology).
      useEffect(() => {
        if (!open || !confirming) return undefined
        const root = dialogRef.current
        if (root === null) return undefined
        const parts = [...root.querySelectorAll(':scope > .lmw-header, :scope > .lmw-body, :scope > .lmw-footbar')]
        for (const part of parts) part.setAttribute('inert', '')
        return () => {
          for (const part of parts) part.removeAttribute('inert')
        }
      }, [open, confirming])

      // DSH renders every Workspace group folded unless it was expanded
      // before, so a freshly assigned Workspace would show its name with no
      // visible sessions. Expand the groups this run touched so the result is
      // visible immediately; the user can fold them again as usual.
      useEffect(() => {
        if (result === null) return undefined
        return expandWorkspaceRows((result.assignment?.workspaces ?? []).map((workspace) => workspace.workspaceId))
      }, [result])

      const toggleSession = (id) => {
        setSelected((current) => {
          const next = new Set(current)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      const toggleGroup = (group) => {
        setSelected((current) => {
          const next = new Set(current)
          const ids = group.sessions.map((session) => session.id)
          const all = ids.length > 0 && ids.every((id) => next.has(id))
          for (const id of ids) {
            if (all) next.delete(id)
            else next.add(id)
          }
          return next
        })
      }

      const selectedCount = selected.size
      const selectedDirs = groups.filter(
        (group) => group.exists !== false && group.sessions.some((session) => selected.has(session.id)),
      ).length
      const skillWillCreate = showSkill && !skillExists && createSkill
      const actionable = selectedCount > 0 || skillWillCreate

      const runExecute = async () => {
        if (snapshot.executing || !actionable) return
        setConfirming(false)
        await store.execute({
          sessionIds: [...selected],
          createSkillDir: skillWillCreate,
        })
      }

      if (!open) return null

      const subtitle = () => tr(showSkill ? 'dialog.description' : 'dialog.descriptionAssign')

      const header = h(
        'header',
        { className: 'lmw-header' },
        h(
          'div',
          { className: 'lmw-header-text' },
          h('div', { className: 'lmw-title' }, tr(showSkill ? 'dialog.title' : 'dialog.titleAssign')),
          h('div', { className: 'lmw-subtitle' }, subtitle()),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'lmw-close',
            'aria-label': tr('dialog.close'),
            'data-lmw-autofocus': '',
            onClick: () => store.close(),
          },
          h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' },
            h('path', { d: 'M3 3l8 8M11 3l-8 8', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' })),
        ),
      )

      const renderGroup = (group) => {
        const ids = group.sessions.map((session) => session.id)
        const chosen = ids.filter((id) => selected.has(id)).length
        const all = ids.length > 0 && chosen === ids.length
        const some = chosen > 0 && !all
        const missing = group.exists === false
        return h(
          'section',
          { className: 'lmw-group', 'data-missing': missing ? '1' : undefined, key: group.cwd },
          h(
            'label',
            { className: 'lmw-group-head' },
            h(Checkbox, {
              checked: all,
              indeterminate: some,
              disabled: missing || snapshot.executing === true,
              label: tr('group.aria', { path: group.cwd }),
              onChange: () => toggleGroup(group),
            }),
            h('span', { className: 'lmw-group-path' }, group.cwd),
            missing
              ? h('span', { className: 'lmw-badge lmw-badge-warn' }, tr('group.missing'))
              : h('span', { className: 'lmw-count' }, tr('group.count', { n: group.sessions.length })),
          ),
          h(
            'ul',
            { className: 'lmw-sessions' },
            group.sessions.map((session) => {
              const isArchived = archived.has(session.id)
              const title = session.title.length > 0 ? session.title : tr('session.untitled')
              return h(
                'li',
                { className: 'lmw-session', key: session.id },
                h(
                  'label',
                  { className: 'lmw-session-label' },
                  h(Checkbox, {
                    checked: selected.has(session.id),
                    disabled: missing || snapshot.executing === true,
                    label: tr('session.aria', { title }),
                    onChange: () => toggleSession(session.id),
                  }),
                  h('span', { className: 'lmw-session-title' }, title),
                  isArchived ? h('span', { className: 'lmw-badge' }, tr('session.archived')) : null,
                  h('span', { className: 'lmw-session-id' }, shortId(session.id)),
                ),
              )
            }),
          ),
        )
      }

      const renderSkillPanel = () => {
        if (!showSkill || !skillDir) return null
        return h(
          'section',
          { className: 'lmw-panel' },
          h('div', { className: 'lmw-panel-head' },
            h('span', { className: 'lmw-panel-title' }, tr('panel.skill'))),
          skillExists
            ? h('div', { className: 'lmw-skill-line' },
              h('code', { className: 'lmw-path' }, skillDir.path),
              h('span', { className: 'lmw-skill-state' }, tr('skill.exists')),
              h('span', {
                className: 'lmw-check-ok',
                role: 'img',
                'aria-label': tr('skill.exists'),
              }, CHECK_GLYPH))
            : h('label', { className: 'lmw-skill-line lmw-skill-check' },
              h(Checkbox, {
                checked: createSkill,
                disabled: snapshot.executing === true,
                label: tr('skill.createAria', { path: skillDir.path }),
                onChange: () => setCreateSkill((value) => !value),
              }),
              h('span', { className: 'lmw-skill-label' }, tr('skill.create')),
              h('code', { className: 'lmw-path' }, skillDir.path)),
        )
      }

      const renderResult = () => {
        const assignment = result.assignment
        const failed = assignment && Array.isArray(assignment.failed) ? assignment.failed : []
        const skipped = assignment && Array.isArray(assignment.skipped) ? assignment.skipped : []
        const workspacesTouched = assignment && Array.isArray(assignment.workspaces) ? assignment.workspaces : []
        const skill = result.skill
        const failures = Array.isArray(result.failures) ? result.failures : []
        const hasFailure = failures.length > 0 || failed.length > 0
        const items = []
        if (assignment !== null) {
          items.push(h('p', { className: 'lmw-result-text', key: 'summary' },
            tr('result.summary', { assigned: assignment.assigned ?? 0, workspaces: workspacesTouched.length })))
          if (workspacesTouched.length > 0) {
            items.push(h('ul', { className: 'lmw-list', key: 'workspaces' },
              workspacesTouched.map((workspace) => h('li', { key: workspace.workspaceId },
                `${workspace.created ? tr('result.created') : tr('result.reused')} · ${workspace.path}`))))
          }
          if (skipped.length > 0) {
            items.push(h('p', { className: 'lmw-result-text', key: 'skipped' }, tr('result.skipped', { n: skipped.length })))
          }
          if (failed.length > 0) {
            items.push(h('div', { className: 'lmw-result-fail', key: 'failed' },
              h('p', { className: 'lmw-error' }, tr('result.failed', { n: failed.length })),
              h('ul', { className: 'lmw-list' }, failed.slice(0, 12).map((item, index) =>
                h('li', { key: `${item.sessionId}:${index}` }, `${shortId(item.sessionId)} — ${item.code}: ${item.message}`)))))
          }
        }
        if (skill !== null) {
          items.push(h('p', {
            className: skill.created ? 'lmw-result-text lmw-ok' : 'lmw-result-text',
            key: 'skill',
          }, tr(skill.created ? 'result.skillCreated' : 'result.skillExists', { path: skill.path })))
        }
        for (const failure of failures) {
          items.push(h('p', { className: 'lmw-error', key: `failure:${failure.part}` },
            tr(failure.part === 'skill' ? 'result.skillFailed' : 'result.assignmentFailed', { message: failure.message })))
        }
        return h(
          'div',
          { className: 'lmw-result' },
          h('div', { className: hasFailure ? 'lmw-result-title lmw-warn' : 'lmw-result-title lmw-ok' },
            tr(hasFailure ? 'result.titlePartial' : 'result.title')),
          ...items,
          h('div', { className: 'lmw-result-actions' },
            h('button', {
              type: 'button',
              className: 'lmw-button',
              onClick: () => {
                store.close()
                store.open(snapshot.mode)
              },
            }, tr('result.rescan')),
            h('button', { type: 'button', className: 'lmw-button lmw-primary', onClick: () => store.close() }, tr('result.close'))),
        )
      }

      const body = () => {
        if (result !== null) return renderResult()
        if (snapshot.error !== null && data === null) {
          return h('div', { className: 'lmw-state' },
            h('p', { className: 'lmw-error' }, tr('dialog.error', { message: snapshot.error })),
            h('button', { type: 'button', className: 'lmw-button', onClick: () => { void store.refresh() } }, tr('dialog.retry')))
        }
        if (data === null) {
          return h('div', { className: 'lmw-state' }, h('p', { className: 'lmw-note' }, tr('dialog.loading')))
        }
        const staleError = snapshot.error !== null && snapshot.error !== undefined
          ? h('p', { className: 'lmw-error' }, tr('dialog.refreshFailed', { message: snapshot.error }))
          : null
        const extra = (data.unassignable?.noCwd ?? 0) + (data.unassignable?.legacyFormat ?? 0)
        const extraNote = extra > 0 ? h('p', { className: 'lmw-note' }, tr('unassignable', { n: extra })) : null
        const emptyCount = data.unassignable?.empty ?? 0
        const emptyNote = emptyCount > 0
          ? h('p', { className: 'lmw-note' }, tr('unassignableEmpty', { n: emptyCount }))
          : null
        const sessionsPanel = h('section', { className: 'lmw-panel' },
          h('div', { className: 'lmw-panel-head' },
            h('span', { className: 'lmw-panel-title' }, tr('panel.sessions')),
            h('span', { className: 'lmw-panel-meta' },
              tr('panel.sessionsMeta', {
                sessions: groups.reduce((total, group) => total + group.sessions.length, 0),
                dirs: groups.length,
              }))),
          groups.length === 0
            ? h('p', { className: 'lmw-note lmw-note-flush' }, tr('empty'))
            : h('div', null,
              h('div', { className: 'lmw-toolbar' },
                h('button', { type: 'button', className: 'lmw-link', onClick: () => setSelected(new Set(assignableIds)) }, tr('toolbar.all')),
                h('button', { type: 'button', className: 'lmw-link', onClick: () => setSelected(new Set()) }, tr('toolbar.none'))),
              h('div', { className: 'lmw-groups' }, groups.map(renderGroup))),
          extraNote,
          emptyNote)
        return h('div', { className: 'lmw-panels' },
          staleError,
          sessionsPanel,
          renderSkillPanel())
      }

      const executeText = () => {
        if (selectedCount === 0 && !skillWillCreate) return tr('confirm.textNothing')
        if (selectedCount === 0) return tr('confirm.textSkillOnly')
        if (skillWillCreate) return tr('confirm.textSkill', { sessions: selectedCount, dirs: selectedDirs })
        return tr('confirm.text', { sessions: selectedCount, dirs: selectedDirs })
      }

      const footer = () => {
        if (result !== null) return null
        return h('div', { className: 'lmw-footbar' },
          h('span', { className: 'lmw-summary' },
            actionable ? tr('summary', { sessions: selectedCount, dirs: selectedDirs }) : tr('confirm.textNothing')),
          h('button', { type: 'button', className: 'lmw-button', onClick: () => store.close() }, tr('action.cancel')),
          h('button', {
            type: 'button',
            className: 'lmw-button lmw-primary',
            disabled: snapshot.executing === true || !actionable,
            onClick: () => setConfirming(true),
          }, snapshot.executing ? tr('executing') : tr('action.execute')))
      }

      const confirmLayer = confirming
        ? h('div', { className: 'lmw-confirm-layer' },
          h('div', {
            className: 'lmw-confirm-card',
            role: 'alertdialog',
            'aria-modal': 'true',
            'aria-label': tr('confirm.title'),
          },
            h('div', { className: 'lmw-confirm-title' }, tr('confirm.title')),
            h('p', { className: 'lmw-confirm-text' }, executeText()),
            h('div', { className: 'lmw-confirm-actions' },
              h('button', { type: 'button', className: 'lmw-button', onClick: () => setConfirming(false) }, tr('confirm.back')),
              h('button', {
                type: 'button',
                className: 'lmw-button lmw-primary',
                'data-lmw-confirm-go': '',
                disabled: !actionable,
                onClick: () => { void runExecute() },
              }, tr('confirm.go')))))
        : null

      return h('div', {
        className: 'lmw-backdrop',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget) store.close()
        },
      },
        h('section', {
          ref: dialogRef,
          className: 'lmw-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': tr(showSkill ? 'dialog.title' : 'dialog.titleAssign'),
        },
          header,
          h('div', { className: 'lmw-body' }, body()),
          footer(),
          confirmLayer,
        ),
      )
    }

    /* ------------------------------------------------------------------ */
    /* Sidebar reload and import actions                                   */
    /* ------------------------------------------------------------------ */

    const RELOAD_GLYPH = h(
      'svg',
      { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
      h('path', { d: 'M13 8a5 5 0 1 1-1.46-3.54', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
      h('path', { d: 'M13 3.55v3.2h-3.2', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    )

    const IMPORT_GLYPH = h(
      'svg',
      { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
      h('path', { d: 'M8 3v6.1', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
      h('path', { d: 'M5.5 6.7 8 9.2l2.5-2.5', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      h('path', { d: 'M3.2 10.5v1.3A1.2 1.2 0 0 0 4.4 13h7.2a1.2 1.2 0 0 0 1.2-1.2v-1.3', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
    )

    const EXPORT_GLYPH = h(
      'svg',
      { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
      h('path', { d: 'M8 12V4', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
      h('path', { d: 'M5.2 6.8 8 4l2.8 2.8', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      h('path', { d: 'M3 13h10', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
    )

    function FootRow(props) {
      const { wide, glyph, label, aria, expanded, onClick, badge, badgeAlert } = props
      return h(
        'div',
        { className: 'lmw-foot' },
        h(
          'button',
          {
            type: 'button',
            className: 'lmw-foot-button',
            'data-lmw-foot-button': '',
            'data-wide': wide ? '1' : '0',
            'aria-label': aria,
            'aria-expanded': expanded === undefined ? undefined : (expanded ? 'true' : 'false'),
            title: aria,
            onClick,
          },
          h('span', { className: 'lmw-foot-glyph', 'aria-hidden': 'true' }, glyph),
          wide ? h('span', { className: 'lmw-foot-text' }, label) : null,
          badge !== undefined && badge.length > 0
            ? h('span', { className: 'lmw-foot-count', 'data-alert': badgeAlert === true ? '1' : undefined }, badge)
            : null,
        ),
      )
    }

    /** One footer seat holding the three actions stacked, so labels stay readable. */
    function FooterActionsPanel(props) {
      const { wide } = props
      const tr = makeT(props.translate ?? props.t)
      return h(
        'div',
        { className: 'lmw-foot-stack' },
        h(FootRow, {
          wide,
          glyph: RELOAD_GLYPH,
          label: tr('reload.action'),
          aria: tr('reload.action'),
          onClick: () => {
            try {
              window.location.reload()
            } catch {
              // A context that cannot reload simply stays as it is.
            }
          },
        }),
      )
    }

    /** The three feature entries live in the sidebar panel list's More menu. */
    const EMPTY_SUBSCRIBE = () => () => {}
    const EMPTY_SNAPSHOT = () => ({})

    function createExportStore() {
      let snapshot = { open: false, path: '', selected: [], includeAttachments: true, busy: false, result: null, error: null, cleaning: false, cleanResult: null }
      const listeners = new Set()
      const publish = (patch) => {
        snapshot = { ...snapshot, ...patch }
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('[lmw-plugin] export listener failed:', error)
          }
        }
      }
      const open = () => publish({ open: true, error: null, result: null })
      const close = () => publish({ open: false, result: null, error: null })
      const setPath = (path) => publish({ path })
      const setAttachments = (includeAttachments) => publish({ includeAttachments })
      const toggle = (id) => {
        const set = new Set(snapshot.selected)
        if (set.has(id)) set.delete(id)
        else set.add(id)
        publish({ selected: [...set] })
      }
      const apply = async () => {
        if (snapshot.busy) return null
        if (snapshot.selected.length === 0) {
          publish({ error: 'no-sessions' })
          return null
        }
        publish({ busy: true, error: null, result: null })
        try {
          const data = await requestJson('POST', 'export', {
            path: snapshot.path.trim(),
            sessionIds: snapshot.selected,
            attachments: snapshot.includeAttachments,
          })
          publish({ busy: false, result: data })
          return data
        } catch (error) {
          publish({ busy: false, error: messageOf(error) })
          return null
        }
      }
      const resetResult = () => publish({ result: null, error: null, cleanResult: null })
      const cleanStale = async (paths) => {
        if (!Array.isArray(paths) || paths.length === 0 || snapshot.cleaning) return null
        publish({ cleaning: true, cleanResult: null })
        try {
          const data = await requestJson('POST', 'export/clean', { paths })
          publish({ cleaning: false, cleanResult: data })
          return data
        } catch (error) {
          publish({ cleaning: false, cleanResult: { removed: 0, failed: paths.length, error: messageOf(error) } })
          return null
        }
      }
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        open,
        close,
        setPath,
        setAttachments,
        toggle,
        apply,
        resetResult,
        cleanStale,
      }
    }

    function ExportDialog(props) {
      const { store, sessions, pickDirectory } = props
      const tr = makeT(props.translate ?? props.t)
      const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const list = useSyncExternalStore(sessions?.subscribe ?? EMPTY_SUBSCRIBE, sessions?.getSnapshot ?? EMPTY_SNAPSHOT)
      const dialogRef = useRef(null)
      const [browsing, setBrowsing] = useState(false)
      const [staleSelected, setStaleSelected] = useState(() => new Set())
      useEffect(() => {
        setStaleSelected(new Set())
      }, [snapshot.result])
      useEffect(() => {
        if (!snapshot.open) return undefined
        const timer = window.setTimeout(() => {
          dialogRef.current?.querySelector('[data-lmw-autofocus]')?.focus()
        }, 40)
        return () => window.clearTimeout(timer)
      }, [snapshot.open])
      useEffect(() => {
        if (!snapshot.open) return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          store.close()
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [snapshot.open, store])
      if (!snapshot.open) return null
      const items = Object.values(list?.byId ?? {}).map((item) => {
        const raw = item?.title
        const title = typeof raw === 'string'
          ? raw
          : (typeof raw?.title === 'string' ? raw.title : String(item?.id ?? ''))
        return {
          id: String(item?.id ?? ''),
          title,
          updatedAt: typeof item?.updatedAt === 'number' ? item.updatedAt : 0,
        }
      }).filter((item) => item.id.length > 0).sort((a, b) => (b.updatedAt - a.updatedAt) || a.title.localeCompare(b.title))
      const selected = new Set(snapshot.selected)
      const result = snapshot.result
      const staleEntries = (result?.results ?? []).filter((entry) => (entry.staleAttachments ?? 0) > 0)
      const stalePaths = staleEntries
        .filter((entry) => staleSelected.has(entry.sessionId))
        .flatMap((entry) => entry.stalePaths ?? [])
      const toggleStale = (id) => setStaleSelected((current) => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
      return h('div', {
        className: 'lmw-backdrop',
        onMouseDown: (event) => { if (event.target === event.currentTarget) store.close() },
      },
        h('section', { ref: dialogRef, className: 'lmw-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('export.title') },
          h('header', { className: 'lmw-header' },
            h('div', { className: 'lmw-header-text' },
              h('div', { className: 'lmw-title' }, tr('export.title')),
              h('div', { className: 'lmw-subtitle' }, tr('export.hint'))),
            h('button', { type: 'button', className: 'lmw-close', 'aria-label': tr('dialog.close'), onClick: () => store.close() },
              h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' },
                h('path', { d: 'M3 3l8 8M11 3l-8 8', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' })))),
          h('div', { className: 'lmw-body' },
            result === null ? h('div', { className: 'lmw-export-form' },
            h('div', { className: 'lmw-import-path' },
              h('label', { className: 'lmw-import-label' }, tr('export.pathLabel')),
              h('input', {
                className: 'lmw-input',
                'data-lmw-autofocus': true,
                value: snapshot.path,
                placeholder: tr('export.pathPlaceholder'),
                onChange: (event) => store.setPath(event.target.value),
              }),
              h('button', {
                type: 'button',
                className: 'lmw-button',
                disabled: browsing || typeof pickDirectory !== 'function',
                onClick: async () => {
                  setBrowsing(true)
                  try {
                    const picked = await pickDirectory()
                    if (typeof picked === 'string' && picked.length > 0) store.setPath(picked)
                  } catch {
                    // A cancelled or unavailable chooser leaves the field as it is.
                  } finally {
                    setBrowsing(false)
                  }
                },
              }, browsing ? tr('import.scanning') : tr('import.browse'))),
            h('label', { className: 'lmw-import-path' },
              h('input', {
                type: 'checkbox',
                checked: snapshot.includeAttachments !== false,
                onChange: (event) => store.setAttachments(event.target.checked),
              }),
              h('span', { className: 'lmw-import-label' }, tr('export.includeAttachments'))),
            items.length === 0
              ? h('p', { className: 'lmw-note lmw-note-flush' }, tr('export.noSessions'))
              : h('div', { className: 'lmw-import-scroll' },
                h('ul', { className: 'lmw-import-entries' }, items.map((item) => h('li', { className: 'lmw-entry', key: item.id },
                  h('label', { className: 'lmw-entry-label' },
                    h('input', {
                      type: 'checkbox',
                      checked: selected.has(item.id),
                      onChange: () => store.toggle(item.id),
                    }),
                    h('span', { className: 'lmw-entry-main' },
                      h('span', { className: 'lmw-entry-title' }, item.title),
                      h('span', { className: 'lmw-entry-meta' }, item.id))))))),
            snapshot.error !== null && snapshot.error !== undefined
              ? h('p', { className: 'lmw-error' }, snapshot.error === 'no-sessions' ? tr('export.noSessions') : snapshot.error)
              : null,
            ) : null,
            result !== null
              ? h('div', { className: 'lmw-result' },
                h('div', { className: 'lmw-result-title lmw-ok' }, tr('export.result')),
                h('p', { className: 'lmw-result-text' }, tr('export.done', {
                  exported: result.counts?.exported ?? 0,
                  attachments: result.counts?.attachments ?? 0,
                })),
                (result.counts?.missingAttachments ?? 0) > 0
                  ? h('p', { className: 'lmw-note lmw-note-flush lmw-warn' }, tr('export.missing', { n: result.counts.missingAttachments }))
                  : null,
                result.counts?.attachmentsSkipped === true
                  ? h('p', { className: 'lmw-note lmw-note-flush' }, tr('export.attachmentsSkipped'))
                  : null,
                staleEntries.length > 0
                  ? h('div', { className: 'lmw-note-block' },
                    h('p', { className: 'lmw-note lmw-note-flush' }, tr('export.stale.body', {
                      n: staleEntries.reduce((sum, entry) => sum + (entry.staleAttachments ?? 0), 0),
                    })),
                    staleEntries.map((entry) => h('label', { key: entry.sessionId, className: 'lmw-import-path' },
                      h('input', {
                        type: 'checkbox',
                        checked: staleSelected.has(entry.sessionId),
                        onChange: () => toggleStale(entry.sessionId),
                      }),
                      h('span', { className: 'lmw-import-label' }, `${shortId(entry.sessionId)} · ${entry.target}`))),
                    h('button', {
                      type: 'button',
                      className: 'lmw-button',
                      disabled: snapshot.cleaning === true || stalePaths.length === 0,
                      onClick: () => { void store.cleanStale(stalePaths) },
                    }, tr('export.stale.clean')),
                    snapshot.cleanResult !== null && snapshot.cleanResult !== undefined
                      ? h('p', { className: 'lmw-note lmw-note-flush' }, tr('export.stale.done', { removed: snapshot.cleanResult.removed ?? 0 }))
                      : null)
                  : null,
                h('p', { className: 'lmw-note lmw-note-flush' }, tr('export.attachmentsNote')))
              : null),
          h('div', { className: 'lmw-footbar' },
            result === null
              ? [
                h('button', { type: 'button', className: 'lmw-button', onClick: () => store.close() }, tr('action.cancel')),
                h('button', {
                  type: 'button',
                  className: 'lmw-button lmw-primary',
                  disabled: snapshot.busy === true || snapshot.selected.length === 0,
                  onClick: () => { void store.apply() },
                }, snapshot.busy === true ? tr('import.applying') : tr('export.run')),
              ]
              : [
                h('button', { type: 'button', className: 'lmw-button', onClick: () => store.resetResult() }, tr('export.again')),
                h('button', { type: 'button', className: 'lmw-button lmw-primary', onClick: () => store.close() }, tr('dialog.close')),
              ])))
    }

    const SKILL_GLYPH = h(
      'svg',
      { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
      h('path', { d: 'M2.5 5.2V4a1.2 1.2 0 0 1 1.2-1.2h2.1l1.1 1.1h4.4A1.2 1.2 0 0 1 12.5 4v1.2', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }),
      h('path', { d: 'M2.5 5.2h10l-1 7.3a1.2 1.2 0 0 1-1.2 1H4.7a1.2 1.2 0 0 1-1.2-1l-1-7.3Z', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }),
      h('path', { d: 'm6.2 9.6 1.2 1.2 2.4-2.6', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    )

    function createSkillStore() {
      let snapshot = { open: false, busy: false, dir: null, error: null, result: null }
      const listeners = new Set()
      const publish = (patch) => {
        snapshot = { ...snapshot, ...patch }
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('[lmw-plugin] skill listener failed:', error)
          }
        }
      }
      const refresh = async () => {
        publish({ busy: true, error: null })
        try {
          const data = await requestJson('GET', 'state')
          publish({ busy: false, dir: data?.skillDir ?? null })
        } catch (error) {
          publish({ busy: false, error: messageOf(error) })
        }
      }
      const open = () => {
        publish({ open: true, result: null, error: null })
        void refresh()
      }
      const close = () => publish({ open: false })
      const create = async () => {
        if (snapshot.busy) return null
        publish({ busy: true, error: null })
        try {
          const data = await requestJson('POST', 'skills', { action: 'create' })
          publish({
            busy: false,
            result: data,
            dir: typeof data?.path === 'string' ? { path: data.path, exists: true } : snapshot.dir,
          })
          return data
        } catch (error) {
          publish({ busy: false, error: messageOf(error) })
          return null
        }
      }
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        open,
        close,
        refresh,
        create,
      }
    }

    function SkillDialog(props) {
      const { store } = props
      const tr = makeT(props.translate ?? props.t)
      const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const dialogRef = useRef(null)
      useEffect(() => {
        if (!snapshot.open) return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          store.close()
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [snapshot.open, store])
      if (!snapshot.open) return null
      const exists = snapshot.dir?.exists === true
      const path = snapshot.dir?.path ?? '—'
      const result = snapshot.result
      return h('div', {
        className: 'lmw-backdrop',
        onMouseDown: (event) => { if (event.target === event.currentTarget) store.close() },
      },
        h('section', { ref: dialogRef, className: 'lmw-dialog lmw-dialog-sm', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('skill.title') },
          h('header', { className: 'lmw-header' },
            h('div', { className: 'lmw-header-text' },
              h('div', { className: 'lmw-title' }, tr('skill.title')),
              h('div', { className: 'lmw-subtitle' }, tr('skill.hint'))),
            h('button', { type: 'button', className: 'lmw-close', 'aria-label': tr('dialog.close'), onClick: () => store.close() },
              h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' },
                h('path', { d: 'M3 3l8 8M11 3l-8 8', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' })))),
          h('div', { className: 'lmw-body' },
            snapshot.error !== null && snapshot.error !== undefined ? h('p', { className: 'lmw-error' }, snapshot.error) : null,
            h('div', { className: 'lmw-import-path' },
              h('span', { className: 'lmw-import-label' }, tr('skill.path')),
              h('span', { className: 'lmw-entry-id', title: path }, path)),
            h('p', { className: 'lmw-note lmw-note-flush' }, exists ? tr('skill.exists') : tr('skill.missing')),
            result !== null
              ? h('p', { className: 'lmw-note lmw-note-flush' },
                tr(result.created === true ? 'skill.createDone' : 'skill.existsDone', { path: result.path ?? path }))
              : null),
          h('div', { className: 'lmw-footbar' },
            h('button', { type: 'button', className: 'lmw-button', disabled: snapshot.busy === true, onClick: () => { void store.refresh() } },
              snapshot.busy === true ? tr('skill.checking') : tr('skill.refresh')),
            h('button', { type: 'button', className: 'lmw-button lmw-primary', disabled: snapshot.busy === true || exists, onClick: () => { void store.create() } },
              tr('skill.create')),
            h('button', { type: 'button', className: 'lmw-button', onClick: () => store.close() }, tr('dialog.close')))))
    }

    function LmwMenuActions(props) {
      const { onDismiss, store, importStore, sortStore, exportStore, skillStore } = props
      const tr = makeT(props.translate ?? props.t)
      const row = (key, glyph, label, run) => h('button', {
        type: 'button',
        className: 'lmw-menu-row',
        key,
        onClick: () => {
          try {
            onDismiss?.()
          } catch {
            // A menu that already closed is not an error.
          }
          run()
        },
      }, h('span', { className: 'lmw-menu-glyph', 'aria-hidden': 'true' }, glyph), h('span', { className: 'lmw-menu-text' }, label))
      return h('div', { className: 'lmw-menu-group' },
        row('export', EXPORT_GLYPH, tr('export.footer'), () => exportStore.open()),
        row('import', IMPORT_GLYPH, tr('import.footer'), () => importStore.open()),
        row('assign', GLYPH, tr('footer.label'), () => store.open('assign')),
        row('skill', SKILL_GLYPH, tr('skill.footer'), () => skillStore.open()),
        row('sort', SORT_GLYPH, tr('sort.footer'), () => sortStore.open()))
    }

    /* ------------------------------------------------------------------ */
    /* Import dialog                                                       */
    /* ------------------------------------------------------------------ */

    function ImportDialog(props) {
      const { store, pickDirectory } = props
      const tr = makeT(props.translate ?? props.t)
      const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const dialogRef = useRef(null)
      const [selected, setSelected] = useState(() => new Set())
      const [confirming, setConfirming] = useState(false)
      const [browsing, setBrowsing] = useState(false)
      const [showBlocked, setShowBlocked] = useState(false)

      const open = snapshot.dialogOpen
      const scan = snapshot.scan
      const result = snapshot.result
      const entries = scan?.entries ?? []
      const addable = useMemo(
        () => entries.filter((entry) => entry.status === 'new' || entry.status === 'replace'),
        [entries],
      )
      const blockedEntries = useMemo(
        () => entries.filter((entry) => entry.status !== 'new' && entry.status !== 'replace'),
        [entries],
      )
      const addableIds = useMemo(() => addable.map((entry) => entry.id), [addable])
      const addableGroups = useMemo(() => {
        const map = new Map()
        for (const entry of addable) {
          const key = typeof entry.cwd === 'string' && entry.cwd.length > 0 ? entry.cwd : '—'
          let list = map.get(key)
          if (list === undefined) {
            list = []
            map.set(key, list)
          }
          list.push(entry)
        }
        return [...map.entries()]
          .map(([cwd, list]) => ({
            cwd,
            entries: list.sort((left, right) => (right.createdAt ?? 0) - (left.createdAt ?? 0)),
          }))
          .sort((left, right) => left.cwd.localeCompare(right.cwd))
      }, [addable])

      useEffect(() => {
        if (!open) return
        setSelected(new Set())
        setConfirming(false)
        setBrowsing(false)
        setShowBlocked(false)
      }, [open])

      useEffect(() => {
        if (!open || scan === null) return
        setSelected(new Set(addableIds))
        setShowBlocked(false)
      }, [open, scan?.generatedAt])

      useEffect(() => {
        if (!open) return undefined
        const timer = window.setTimeout(() => {
          dialogRef.current?.querySelector('[data-lmw-autofocus]')?.focus()
        }, 40)
        return () => {
          window.clearTimeout(timer)
          try {
            document.querySelector('[data-lmw-foot-button]')?.focus()
          } catch {
            // A detached trigger is not worth reporting.
          }
        }
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          if (confirming) setConfirming(false)
          else store.close()
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open, confirming, store])

      useEffect(() => {
        if (!open || !confirming) return undefined
        const timer = window.setTimeout(() => {
          dialogRef.current?.querySelector('[data-lmw-confirm-go]')?.focus()
        }, 30)
        return () => {
          window.clearTimeout(timer)
        }
      }, [open, confirming])

      const toggleEntry = (entry) => {
        if (entry.status !== 'new' && entry.status !== 'replace') return
        setSelected((current) => {
          const next = new Set(current)
          if (next.has(entry.id)) next.delete(entry.id)
          else next.add(entry.id)
          return next
        })
      }

      const selectedEntries = addable.filter((entry) => selected.has(entry.id))
      const addedCount = selectedEntries.filter((entry) => entry.status === 'new').length
      const replacedCount = selectedEntries.filter((entry) => entry.status === 'replace').length

      const runApply = async () => {
        if (snapshot.applying || selected.size === 0) return
        setConfirming(false)
        await store.apply([...selected])
      }

      if (!open) return null

      const statusBadge = (entry) => {
        const cls = entry.status === 'new'
          ? 'lmw-badge lmw-badge-new'
          : entry.status === 'replace'
            ? 'lmw-badge lmw-badge-replace'
            : entry.status === 'live' || entry.status === 'conflict'
              ? 'lmw-badge lmw-badge-block'
              : 'lmw-badge'
        return h('span', { className: cls }, tr(`import.status.${entry.status}`))
      }

      const renderEntry = (entry) => {
        const checkable = entry.status === 'new' || entry.status === 'replace'
        return h(
          'li',
          { className: 'lmw-entry', key: `${entry.id}:${entry.sourceFile}` },
          h(
            'label',
            { className: 'lmw-entry-label' },
            h(Checkbox, {
              checked: checkable && selected.has(entry.id),
              disabled: !checkable || snapshot.applying === true,
              label: shortId(entry.id),
              onChange: () => toggleEntry(entry),
            }),
            h(
              'div',
              { className: 'lmw-entry-main' },
              h('div', { className: 'lmw-entry-title' },
                h('span', { className: 'lmw-entry-id', title: entry.id }, shortId(entry.id)),
                ' ',
                statusBadge(entry)),
              h('div', { className: 'lmw-entry-meta' },
                tr('import.entry.source', {
                  size: formatBytes(entry.sourceBytes),
                  time: formatTime(entry.sourceMtime),
                })),
              checkable && entry.existingPath
                ? h('div', { className: 'lmw-entry-meta' },
                  tr('import.entry.existing', {
                    size: formatBytes(entry.existingBytes),
                    time: formatTime(entry.existingMtime),
                  }))
                : null,
              entry.warning !== null && entry.warning !== undefined
                ? h('div', { className: 'lmw-warn-text' },
                  tr(entry.warning === 'larger-only' ? 'import.warning.largerOnly' : 'import.warning.newerOnly'))
                : null,
              !checkable && entry.reason !== undefined
                ? h('div', { className: 'lmw-entry-reason' }, entry.reason)
                : null,
            ),
          ),
        )
      }

      const renderScanTop = () => {
        if (scan === null) return null
        const blocked = (scan.counts?.blocked ?? 0) + (scan.counts?.invalid ?? 0)
        return h(
          'div',
          { className: 'lmw-import-top' },
          h('div', { className: 'lmw-import-summary' },
            tr('import.summary', {
              added: scan.counts?.new ?? 0,
              replace: scan.counts?.replace ?? 0,
              skipped: scan.counts?.unchanged ?? 0,
              blocked,
            })),
          (scan.counts?.skippedSubagent ?? 0) > 0
            ? h('p', { className: 'lmw-note lmw-note-flush' },
              tr('import.note.subagent', { n: scan.counts.skippedSubagent }))
            : null,
          (scan.counts?.skippedLarge ?? 0) > 0
            ? h('p', { className: 'lmw-note lmw-note-flush' },
              tr('import.note.large', { n: scan.counts.skippedLarge }))
            : null,
          h('div', { className: 'lmw-toolbar' },
            h('button', { type: 'button', className: 'lmw-link', onClick: () => setSelected(new Set(addableIds)) }, tr('toolbar.all')),
            h('button', { type: 'button', className: 'lmw-link', onClick: () => setSelected(new Set()) }, tr('toolbar.none'))),
        )
      }

      const renderScanLists = () => {
        if (scan === null) return null
        const blocked = blockedEntries.length
        return h(
          'div',
          { className: 'lmw-import-scroll' },
          addableGroups.length === 0
            ? h('p', { className: 'lmw-note lmw-note-flush' }, tr('import.none'))
            : addableGroups.map((group) => h(
              'section',
              { className: 'lmw-group', key: group.cwd },
              h('div', { className: 'lmw-group-head' },
                h('span', { className: 'lmw-group-path' }, group.cwd),
                h('span', { className: 'lmw-count' }, tr('import.count', { n: group.entries.length }))),
              h('ul', { className: 'lmw-import-entries' }, group.entries.map(renderEntry)),
            )),
          blocked > 0
            ? h(
              'section',
              { className: 'lmw-import-blocked' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'lmw-import-blocked-head',
                  'aria-expanded': showBlocked ? 'true' : 'false',
                  onClick: () => setShowBlocked((value) => !value),
                },
                h(
                  'svg',
                  {
                    width: 10,
                    height: 10,
                    viewBox: '0 0 10 10',
                    'aria-hidden': 'true',
                    className: showBlocked ? 'lmw-chev lmw-chev-open' : 'lmw-chev',
                  },
                  h('path', {
                    d: 'M3 1.5 6.5 5 3 8.5',
                    fill: 'none',
                    stroke: 'currentColor',
                    'stroke-width': 1.4,
                    'stroke-linecap': 'round',
                    'stroke-linejoin': 'round',
                  }),
                ),
                h('span', null, tr('import.blocked.title', { n: blocked })),
              ),
              showBlocked
                ? h('ul', { className: 'lmw-import-entries' }, blockedEntries.map(renderEntry))
                : null,
            )
            : null,
        )
      }

      const renderResult = () => {
        const counts = result?.counts ?? {}
        const list = Array.isArray(result?.results) ? result.results : []
        return h(
          'div',
          { className: 'lmw-result' },
          h('div', { className: 'lmw-result-title lmw-ok' }, tr('import.result.title')),
          h('p', { className: 'lmw-result-text' },
            tr('import.result.summary', {
              added: counts.added ?? 0,
              replaced: counts.replaced ?? 0,
              failed: counts.failed ?? 0,
              skipped: counts.skipped ?? 0,
            })),
          h('p', { className: 'lmw-result-text' }, tr('import.attachments', {
            attachments: counts.attachments ?? 0,
            missing: counts.missingAttachments ?? 0,
          })),
          Array.isArray(result?.confirmations) && result.confirmations.length > 0
            ? h('div', { className: 'lmw-note-block' },
              h('p', { className: 'lmw-note lmw-note-flush lmw-warn' }, tr('import.open.body', { n: result.confirmations.length })),
              h('div', { className: 'lmw-result-actions' },
                h('button', {
                  type: 'button',
                  className: 'lmw-button lmw-primary',
                  onClick: () => { void store.apply(result.confirmations, true) },
                }, tr('import.open.continue')),
                h('button', { type: 'button', className: 'lmw-button', onClick: () => store.close() }, tr('import.open.cancel'))))
            : null,
          list.length > 0
            ? h('ul', { className: 'lmw-list' }, list.map((entry, index) => h(
              'li',
              { key: `${entry.sessionId}:${index}` },
              `${shortId(entry.sessionId)} — ${tr(`import.result.${entry.action}`)}`
              + (entry.workspace === undefined ? '' : ` · ${entry.workspace.path}`)
              + (entry.message === undefined ? '' : ` · ${entry.message}`),
            )))
            : null,
          snapshot.repairPrompt !== null && snapshot.repairPrompt !== undefined
            ? h('div', { className: 'lmw-note-block' },              h('p', { className: 'lmw-note lmw-note-flush' }, tr('import.repair.body', { count: snapshot.repairPrompt.length })),
              h('div', { className: 'lmw-result-actions' },
                h('button', {
                  type: 'button',
                  className: 'lmw-button lmw-primary',
                  disabled: snapshot.repairing === true,
                  onClick: () => { void store.repairSource() },
                }, snapshot.repairing === true ? tr('import.scanning') : tr('import.repair.source')),
                h('button', { type: 'button', className: 'lmw-button', onClick: () => store.dismissRepair() }, tr('import.repair.skip'))))
            : null,
          snapshot.repairResult !== null && snapshot.repairResult !== undefined
            ? h('p', { className: 'lmw-note lmw-note-flush' },
              tr('import.repair.done', {
                repaired: snapshot.repairResult.repaired ?? 0,
                failed: snapshot.repairResult.failed ?? 0,
              }))
            : null,
          h('div', { className: 'lmw-result-actions' },
            h('button', { type: 'button', className: 'lmw-button', onClick: () => { void store.scanNow() } }, tr('import.result.rescan')),
            h('button', { type: 'button', className: 'lmw-button lmw-primary', onClick: () => store.close() }, tr('import.result.close'))),
        )
      }

      const header = h(
        'header',
        { className: 'lmw-header' },
        h(
          'div',
          { className: 'lmw-header-text' },
          h('div', { className: 'lmw-title' }, tr('import.title')),
          h('div', { className: 'lmw-subtitle' }, tr('import.subtitle')),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'lmw-close',
            'aria-label': tr('dialog.close'),
            'data-lmw-autofocus': '',
            onClick: () => store.close(),
          },
          h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' },
            h('path', { d: 'M3 3l8 8M11 3l-8 8', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' })),
        ),
      )

      const body = () => {
        if (result !== null) return h('div', { className: 'lmw-import-scroll' }, renderResult())
        return h(
          'div',
          { className: 'lmw-import-body' },
          h(
            'div',
            { className: 'lmw-import-top' },
            h(
              'div',
              { className: 'lmw-import-path' },
              h('label', { className: 'lmw-import-label' }, tr('import.pathLabel')),
              h('input', {
                className: 'lmw-input',
                type: 'text',
                spellCheck: false,
                value: snapshot.path,
                placeholder: tr('import.pathPlaceholder'),
                onChange: (event) => store.setPath(event.target.value),
                onKeyDown: (event) => {
                  if (event.key !== 'Enter' || snapshot.scanning) return
                  event.preventDefault()
                  void store.scanNow()
                },
              }),
              h('button', {
                type: 'button',
                className: 'lmw-button',
                disabled: browsing || typeof pickDirectory !== 'function',
                onClick: async () => {
                  setBrowsing(true)
                  try {
                    const picked = await pickDirectory()
                    if (typeof picked === 'string' && picked.length > 0) store.setPath(picked)
                  } catch {
                    // A cancelled or unavailable chooser leaves the field as it is.
                  } finally {
                    setBrowsing(false)
                  }
                },
              }, browsing ? tr('import.scanning') : tr('import.browse')),
              h('button', {
                type: 'button',
                className: 'lmw-button lmw-primary',
                disabled: snapshot.scanning === true,
                onClick: () => { void store.scanNow() },
              }, snapshot.scanning ? tr('import.scanning') : tr('import.scan')),
            ),
            snapshot.error === 'no-path'
              ? h('p', { className: 'lmw-error' }, tr('import.error.noPath'))
              : snapshot.error !== null && snapshot.error !== undefined
                ? h('p', { className: 'lmw-error' }, tr('import.error.scan', { message: snapshot.error }))
                : null,
            snapshot.applyError !== null && snapshot.applyError !== undefined
              ? h('p', { className: 'lmw-error' }, tr('import.error.apply', { message: snapshot.applyError }))
              : null,
            scan === null && (snapshot.error === null || snapshot.error === undefined)
              ? h('p', { className: 'lmw-note lmw-note-flush' }, tr('import.empty'))
              : null,
            renderScanTop(),
          ),
          renderScanLists(),
        )
      }

      const footer = () => {
        if (result !== null) return null
        return h(
          'div',
          { className: 'lmw-footbar' },
          h('span', { className: 'lmw-summary' }, tr('import.selected', { sessions: selected.size })),
          h('button', { type: 'button', className: 'lmw-button', onClick: () => store.close() }, tr('action.cancel')),
          h('button', {
            type: 'button',
            className: 'lmw-button lmw-primary',
            disabled: snapshot.applying === true || selected.size === 0,
            onClick: () => setConfirming(true),
          }, snapshot.applying ? tr('import.applying') : tr('import.action')),
        )
      }

      const confirmLayer = confirming
        ? h('div', { className: 'lmw-confirm-layer' },
          h('div', {
            className: 'lmw-confirm-card',
            role: 'alertdialog',
            'aria-modal': 'true',
            'aria-label': tr('import.confirm.title'),
          },
            h('div', { className: 'lmw-confirm-title' }, tr('import.confirm.title')),
            h('p', { className: 'lmw-confirm-text' }, tr('import.confirm.text', { added: addedCount, replaced: replacedCount })),
            h('div', { className: 'lmw-confirm-actions' },
              h('button', { type: 'button', className: 'lmw-button', onClick: () => setConfirming(false) }, tr('import.confirm.back')),
              h('button', {
                type: 'button',
                className: 'lmw-button lmw-primary',
                'data-lmw-confirm-go': '',
                onClick: () => { void runApply() },
              }, tr('import.confirm.go')))))
        : null

      return h('div', {
        className: 'lmw-backdrop',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget) store.close()
        },
      },
        h('section', {
          ref: dialogRef,
          className: 'lmw-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': tr('import.title'),
        },
          header,
          h('div', { className: 'lmw-body lmw-body-fixed' }, body()),
          footer(),
          confirmLayer,
        ),
      )
    }

    /* ------------------------------------------------------------------ */
    /* Workspace sort and offline guard                                    */
    /* ------------------------------------------------------------------ */

    const SORT_GLYPH = h(
      'svg',
      { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
      h('path', { d: 'M3 4.5h10M3 8h7M3 11.5h4', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
    )

    const SORT_STORAGE_KEY = 'lmw.workspaceSortMode'
    const VIEW_STORAGE_KEY = 'dsh.workspace.view.v5'

    /** The sidebar stores its grouping choice with the rest of the view state. */
    function readGroupIsTree() {
      try {
        const view = JSON.parse(window.localStorage.getItem(VIEW_STORAGE_KEY) ?? 'null')
        return view?.groupBy === 'workspace-tree'
      } catch {
        return false
      }
    }
    const SORT_MODES = ['path', 'title', 'activity']

    function readStoredSortMode() {
      try {
        const mode = window.localStorage.getItem(SORT_STORAGE_KEY)
        return SORT_MODES.includes(mode) ? mode : null
      } catch {
        return null
      }
    }

    function createSortStore() {
      let snapshot = { open: false, busy: false, error: null, mode: readStoredSortMode() }
      const listeners = new Set()
      const publish = (patch) => {
        snapshot = { ...snapshot, ...patch }
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('[lmw-plugin] sort listener failed:', error)
          }
        }
      }
      const apply = async (mode) => {
        if (snapshot.busy) return
        if (mode === 'manual') {
          try {
            window.localStorage.removeItem(SORT_STORAGE_KEY)
          } catch {
            // A browser that refuses storage simply forgets the preference.
          }
          publish({ mode: null, open: false, error: null })
          return
        }
        publish({ busy: true, error: null })
        try {
          const result = await requestJson('POST', 'workspaces/sort', { mode, tree: readGroupIsTree() })
          try {
            window.localStorage.setItem(SORT_STORAGE_KEY, mode)
          } catch {
            // A browser that refuses storage simply forgets the preference.
          }
          publish({ busy: false, open: false, mode })
          document.body.setAttribute('data-lmw-sort', JSON.stringify({ mode, at: Date.now(), order: result?.order ?? [] }))
        } catch (error) {
          document.body.setAttribute('data-lmw-sort', JSON.stringify({ mode, at: Date.now(), error: messageOf(error) }))
          publish({ busy: false, error: messageOf(error) })
        }
      }
      /** Re-apply the remembered mode at startup and after a page reload. */
      const autoApply = async () => {
        const mode = snapshot.mode
        if (mode === null) return
        try {
          const result = await requestJson('POST', 'workspaces/sort', { mode, tree: readGroupIsTree() })
          document.body.setAttribute('data-lmw-sort', JSON.stringify({ mode, auto: true, at: Date.now(), order: result?.order ?? [] }))
        } catch (error) {
          document.body.setAttribute('data-lmw-sort', JSON.stringify({ mode, auto: true, at: Date.now(), error: messageOf(error) }))
          console.error('[lmw-plugin] applying the remembered workspace sort failed:', error)
        }
      }
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        open: () => publish({ open: true, error: null }),
        close: () => publish({ open: false, error: null }),
        toggle: () => publish({ open: !snapshot.open, error: null }),
        apply,
        autoApply,
      }
    }

    /** Offline styling owned by the guard itself, so it never depends on another entry. */
    const OFFLINE_CSS = [
      '[data-lmw-offline]{opacity:.45;filter:grayscale(1);cursor:not-allowed!important}',
      '[data-lmw-offline] *{cursor:not-allowed!important}',
      '[data-lmw-offline-composer]{opacity:.55;cursor:not-allowed!important}',
    ].join('\n')

    function createOfflineStore() {
      let snapshot = { workspaces: {}, sessions: {} }
      const listeners = new Set()
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        publish: (next) => {
          snapshot = next
          for (const listener of [...listeners]) {
            try {
              listener()
            } catch (error) {
              console.error('[lmw-plugin] offline listener failed:', error)
            }
          }
        },
      }
    }

    const offlineStore = createOfflineStore()

    /** Plugin-lifetime guard: mark Workspaces whose directory vanished and block them. */
    function startWorkspaceGuard(translate) {
      const tr = makeT(translate)
      document.body.setAttribute('data-lmw-guard', JSON.stringify({ mounted: true }))
      document.documentElement.setAttribute('data-lmw-version', CLIENT_VERSION)
      const style = document.createElement('style')
      style.setAttribute('data-lmw-offline-style', '')
      style.textContent = OFFLINE_CSS
      document.head.appendChild(style)
      let statuses = { workspaces: {}, sessions: {} }
      let disposed = false
      let timer = 0

        const mark = () => {
          try {
          for (const row of document.querySelectorAll('[data-row-key^="workspace:"]')) {
            const id = row.getAttribute('data-row-key').slice('workspace:'.length)
            const missing = statuses.workspaces[id] === true
            row.toggleAttribute('data-lmw-offline', missing)
            if (missing) {
              row.setAttribute('title', tr('offline.workspace'))
              row.setAttribute('aria-disabled', 'true')
            } else {
              row.removeAttribute('title')
              row.removeAttribute('aria-disabled')
            }
          }
          for (const row of document.querySelectorAll('[data-row-key^="session:"]')) {
            const id = row.getAttribute('data-row-key').slice('session:'.length)
            const missing = statuses.sessions[id] === true
            row.toggleAttribute('data-lmw-offline', missing)
            if (missing) {
              row.setAttribute('title', tr('offline.session'))
              row.setAttribute('aria-disabled', 'true')
            } else {
              row.removeAttribute('title')
              row.removeAttribute('aria-disabled')
            }
          }
          const selected = document.querySelector('[data-row-key^="session:"][aria-selected="true"]')
          const sessionId = selected?.getAttribute('data-row-key')?.slice('session:'.length)
          const offlineActive = sessionId !== undefined && statuses.sessions[sessionId] === true
          const composer = document.querySelector('[data-lmw-composer]')
            ?? document.querySelector('[contenteditable="true"]')
          if (composer !== null) {
            composer.setAttribute('data-lmw-composer', '')
            composer.toggleAttribute('data-lmw-offline-composer', offlineActive)
            if (offlineActive) {
              composer.setAttribute('title', tr('offline.input'))
              composer.setAttribute('aria-disabled', 'true')
            } else {
              composer.removeAttribute('title')
              composer.removeAttribute('aria-disabled')
            }
          }
          } catch (error) {
            console.error('[lmw-plugin] offline marking failed:', error)
            document.body.setAttribute('data-lmw-guard', JSON.stringify({ markError: messageOf(error) }))
          }
        }

        const schedule = () => {
          if (timer !== 0) return
          timer = window.setTimeout(() => {
            timer = 0
            mark()
          }, 120)
        }

        const load = async () => {
          try {
            const data = await requestJson('GET', 'workspaces/status')
            const workspaces = {}
            const sessions = {}
            for (const workspace of data.workspaces ?? []) {
              workspaces[workspace.id] = workspace.missing === true
              for (const sid of workspace.sessionIds ?? []) sessions[sid] = workspace.missing === true
            }
            if (!disposed) {
              statuses = { workspaces, sessions }
              offlineStore.publish({ workspaces, sessions })
              mark()
              document.body.setAttribute('data-lmw-guard', JSON.stringify({
                loaded: true,
                workspaces: Object.keys(workspaces).length,
                missing: Object.values(workspaces).filter(Boolean).length,
                rows: document.querySelectorAll('[data-row-key^="workspace:"]').length,
                offline: document.querySelectorAll('[data-lmw-offline]').length,
              }))
            }
          } catch (error) {
            if (!disposed) {
              document.body.setAttribute('data-lmw-guard', JSON.stringify({ loaded: false, error: messageOf(error) }))
            }
            console.error('[lmw-plugin] workspace status failed:', error)
          }
        }

        const blockRow = (event) => {
          const row = event.target instanceof Element ? event.target.closest('[data-lmw-offline]') : null
          if (row === null) return
          event.preventDefault()
          event.stopPropagation()
        }
        const blockInput = (event) => {
          const target = event.target instanceof Element ? event.target : null
          if (target === null || target.closest('[data-lmw-offline-composer]') === null) return
          event.preventDefault()
          event.stopPropagation()
        }

        const observer = new MutationObserver(schedule)
        observer.observe(document.body, { childList: true, subtree: true })
        document.addEventListener('click', blockRow, true)
        document.addEventListener('keydown', blockRow, true)
        for (const type of ['keydown', 'beforeinput', 'paste', 'drop']) document.addEventListener(type, blockInput, true)
        const interval = window.setInterval(() => { void load() }, 20000)
        void load()

        return () => {
          disposed = true
          observer.disconnect()
          window.clearInterval(interval)
          document.removeEventListener('click', blockRow, true)
          document.removeEventListener('keydown', blockRow, true)
          for (const type of ['keydown', 'beforeinput', 'paste', 'drop']) document.removeEventListener(type, blockInput, true)
          if (timer !== 0) window.clearTimeout(timer)
          for (const row of document.querySelectorAll('[data-lmw-offline]')) {
            row.removeAttribute('data-lmw-offline')
            row.removeAttribute('aria-disabled')
          }
          style.remove()
        }
    }

    function SortDialog(props) {
      const { store } = props
      const tr = makeT(props.translate ?? props.t)
      const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const dialogRef = useRef(null)
      useEffect(() => {
        if (!snapshot.open) return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          store.close()
        }
        document.addEventListener('keydown', onKeyDown, true)
        const timer = window.setTimeout(() => dialogRef.current?.querySelector('button')?.focus(), 30)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          window.clearTimeout(timer)
        }
      }, [snapshot.open, store])
      if (!snapshot.open) return null
      const option = (mode, label) => {
        const active = (snapshot.mode ?? 'manual') === mode
        return h('button', {
          type: 'button',
          className: active ? 'lmw-button lmw-sort-option lmw-sort-active' : 'lmw-button lmw-sort-option',
          disabled: snapshot.busy,
          'aria-pressed': active ? 'true' : 'false',
          onClick: () => { void store.apply(mode) },
        }, label, active ? h('span', { className: 'lmw-sort-check', 'aria-hidden': 'true' }, '✓') : null)
      }
      return h('div', {
        className: 'lmw-backdrop',
        onMouseDown: (event) => { if (event.target === event.currentTarget) store.close() },
      },
        h('section', { ref: dialogRef, className: 'lmw-dialog lmw-dialog-sm', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('sort.title') },
          h('header', { className: 'lmw-header' },
            h('div', { className: 'lmw-header-text' },
              h('div', { className: 'lmw-title' }, tr('sort.title')),
              h('div', { className: 'lmw-subtitle' }, tr('sort.hint'))),
            h('button', { type: 'button', className: 'lmw-close', 'aria-label': tr('dialog.close'), onClick: () => store.close() },
              h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' },
                h('path', { d: 'M3 3l8 8M11 3l-8 8', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' })))),
          h('div', { className: 'lmw-body lmw-sort-body' },
            snapshot.error !== null ? h('p', { className: 'lmw-error' }, snapshot.error) : null,
            option('path', tr('sort.byPath')),
            option('title', tr('sort.byName')),
            option('activity', tr('sort.byActivity')),
            option('manual', tr('sort.manual')),
            snapshot.busy ? h('p', { className: 'lmw-note lmw-note-flush' }, tr('sort.applying')) : null,
            h('p', { className: 'lmw-note lmw-note-flush' }, tr('sort.noteTree'))),
          h('div', { className: 'lmw-footbar' },
            h('button', { type: 'button', className: 'lmw-button', onClick: () => store.close() }, tr('dialog.close')))))
    }

    /* ------------------------------------------------------------------ */
    /* Session tabs                                                        */
    /* ------------------------------------------------------------------ */

    const TABS_STORAGE_KEY = 'lmw.sessionTabs'
    const ACTIVE_TAB_KEY = 'lmw.activeSessionTab'
    const TABS_LIMIT = 20

    function readStoredTabs() {
      try {
        const raw = JSON.parse(window.localStorage.getItem(TABS_STORAGE_KEY) ?? '[]')
        if (!Array.isArray(raw)) return []
        return raw
          .filter((tab) => tab && typeof tab.id === 'string' && tab.id.length > 0)
          .slice(-TABS_LIMIT)
          .map((tab) => ({ id: tab.id, title: typeof tab.title === 'string' ? tab.title : '' }))
      } catch {
        return []
      }
    }

    function readStoredActiveTab() {
      try {
        const id = window.localStorage.getItem(ACTIVE_TAB_KEY)
        return typeof id === 'string' && id.length > 0 ? id : null
      } catch {
        return null
      }
    }

    function createTabsStore(actions) {
      let snapshot = { tabs: readStoredTabs(), activeId: readStoredActiveTab() }
      const listeners = new Set()
      const persist = () => {
        try {
          window.localStorage.setItem(TABS_STORAGE_KEY, JSON.stringify(snapshot.tabs))
          if (snapshot.activeId === null) window.localStorage.removeItem(ACTIVE_TAB_KEY)
          else window.localStorage.setItem(ACTIVE_TAB_KEY, snapshot.activeId)
        } catch {
          // Storage refusal only loses restoration.
        }
      }
      const publish = (patch) => {
        snapshot = { ...snapshot, ...patch }
        persist()
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('[lmw-plugin] tabs listener failed:', error)
          }
        }
      }
      const setTitle = (id, title) => {
        if (typeof title !== 'string' || title.length === 0) return
        if (!snapshot.tabs.some((tab) => tab.id === id && tab.title !== title)) return
        publish({ tabs: snapshot.tabs.map((tab) => (tab.id === id ? { ...tab, title } : tab)) })
      }
      const fetchTitles = async (ids) => {
        if (ids.length === 0) return
        try {
          const data = await requestJson('POST', 'titles', { ids })
          for (const [id, title] of Object.entries(data?.titles ?? {})) setTitle(id, title)
        } catch (error) {
          console.error('[lmw-plugin] reading tab titles failed:', error)
        }
      }
      const add = (id, title) => {
        if (snapshot.tabs.some((tab) => tab.id === id)) return
        const tabs = [...snapshot.tabs, { id, title: typeof title === 'string' ? title : '' }].slice(-TABS_LIMIT)
        publish({ tabs })
        void fetchTitles([id])
      }
      const activate = (id) => {
        add(id)
        if (snapshot.activeId !== id) publish({ activeId: id })
        try {
          actions.openSession?.(id)
        } catch (error) {
          console.error('[lmw-plugin] opening a tab session failed:', error)
        }
      }
      const sync = (id) => {
        add(id)
        if (snapshot.activeId !== id) publish({ activeId: id })
      }
      const close = (id) => {
        const index = snapshot.tabs.findIndex((tab) => tab.id === id)
        if (index === -1) return
        const tabs = snapshot.tabs.filter((tab) => tab.id !== id)
        let activeId = snapshot.activeId
        if (activeId === id) {
          const next = tabs[Math.min(index, tabs.length - 1)]
          activeId = next === undefined ? null : next.id
          try {
            if (next === undefined) actions.startSession?.()
            else actions.openSession?.(next.id)
          } catch (error) {
            console.error('[lmw-plugin] switching after closing a tab failed:', error)
          }
        }
        publish({ tabs, activeId })
      }
      const restore = async () => {
        if (snapshot.tabs.length > 0) void fetchTitles(snapshot.tabs.map((tab) => tab.id))
        const active = snapshot.activeId
        if (active === null) return
        const row = document.querySelector('[data-row-key^="session:"][aria-selected="true"]')
        const current = row?.getAttribute('data-row-key')?.slice('session:'.length)
        if (current === active) return
        if (offlineStore.getSnapshot().sessions[active] === true) return
        try {
          actions.openSession?.(active)
        } catch (error) {
          console.error('[lmw-plugin] restoring the active tab failed:', error)
        }
      }
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        add,
        activate,
        sync,
        close,
        restore,
      }
    }

    /** Watch which Session is current and keep the tab list in step. */
    function startTabsSync(store, sessions) {
      let timer = 0
      let listTimer = 0
      const dumpList = () => {
        try {
          const snapshot = sessions?.list?.getSnapshot?.()
          const byId = snapshot?.byId ?? {}
          const items = Object.keys(byId).map((id) => {
            const item = byId[id] ?? {}
            const title = item.title?.title ?? item.title ?? item.displayTitle ?? null
            return {
              id,
              updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : null,
              createdAt: typeof item.createdAt === 'number' ? item.createdAt : null,
              title,
            }
          }).sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0)).slice(0, 40)
          document.body.setAttribute('data-lmw-sessions', JSON.stringify({ at: Date.now(), items }))
        } catch (error) {
          document.body.setAttribute('data-lmw-sessions', JSON.stringify({ at: Date.now(), error: String(error) }))
        }
      }
      const currentId = () => {
        const row = document.querySelector('[data-row-key^="session:"][aria-selected="true"]')
        const id = row?.getAttribute('data-row-key')?.slice('session:'.length)
        return typeof id === 'string' && id.length > 0 ? id : null
      }
      const schedule = () => {
        if (timer !== 0) return
        timer = window.setTimeout(() => {
          timer = 0
          const id = currentId()
          if (id !== null) store.sync(id)
        }, 150)
      }
      const onSessionClick = (event) => {
        const target = event.target instanceof Element ? event.target : null
        const row = target === null ? null : target.closest('[data-row-key^="session:"]')
        if (row === null) return
        const id = row.getAttribute('data-row-key').slice('session:'.length)
        if (offlineStore.getSnapshot().sessions[id] === true) return
        store.sync(id)
      }
      document.addEventListener('click', onSessionClick, true)
      const observer = new MutationObserver(schedule)
      observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] })
      const initial = window.setTimeout(schedule, 600)
      listTimer = window.setInterval(dumpList, 5000)
      dumpList()
      return () => {
        document.removeEventListener('click', onSessionClick, true)
        observer.disconnect()
        window.clearTimeout(initial)
        window.clearInterval(listTimer)
        if (timer !== 0) window.clearTimeout(timer)
      }
    }

    function TabsBar(props) {
      const { store, offline } = props
      if (store === undefined || offline === undefined) return null
      return h(TabsBarInner, { store, offline, translate: props.translate })
    }

    function TabsBarInner(props) {
      const { store, offline } = props
      const tr = makeT(props.translate ?? props.t)
      const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const offlineSnapshot = useSyncExternalStore(offline.subscribe, offline.getSnapshot)
      useEffect(() => {
        const leading = document.querySelector('[data-conversation-header-leading]')
        const header = leading === null ? null : leading.closest('header')
        if (header === null) return undefined
        header.toggleAttribute('data-lmw-tabs-row', snapshot.tabs.length > 0)
        return () => {
          header.removeAttribute('data-lmw-tabs-row')
        }
      }, [snapshot.tabs.length])
      if (snapshot.tabs.length === 0) return null
      return h('div', { className: 'lmw-tabs', role: 'tablist' },
        snapshot.tabs.map((tab) => {
          const missing = offlineSnapshot.sessions[tab.id] === true
          const active = tab.id === snapshot.activeId
          return h('div', {
            key: tab.id,
            className: `lmw-tab${active ? ' lmw-tab-active' : ''}${missing ? ' lmw-tab-offline' : ''}`,
          },
            h('button', {
              type: 'button',
              className: 'lmw-tab-label',
              role: 'tab',
              'aria-selected': active ? 'true' : 'false',
              disabled: missing,
              title: missing ? tr('tabs.offline') : (tab.title || tab.id),
              onClick: () => {
                if (!missing) store.activate(tab.id)
              },
            }, tab.title || tr('tabs.untitled')),
            h('button', {
              type: 'button',
              className: 'lmw-tab-close',
              'aria-label': tr('tabs.close'),
              title: tr('tabs.close'),
              onClick: (event) => {
                event.stopPropagation()
                store.close(tab.id)
              },
            }, '×'))
        }))
    }

    /* ------------------------------------------------------------------ */
    /* Balance pill (composer statistics row)                              */
    /* ------------------------------------------------------------------ */

    const USAGE_REFRESH_MS = 180000

    function createUsageStore() {
      let snapshot = { loading: false, signedIn: false, balance: null, links: null, error: null, updatedAt: 0 }
      const listeners = new Set()
      const publish = (patch) => {
        snapshot = { ...snapshot, ...patch }
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('[lmw-plugin] usage listener failed:', error)
          }
        }
      }
      const refresh = async () => {
        publish({ loading: true })
        try {
          const data = await requestJson('GET', 'account')
          publish({
            loading: false,
            error: null,
            signedIn: data?.signedIn === true,
            balance: data?.balance ?? null,
            links: data?.links ?? null,
            updatedAt: Date.now(),
          })
        } catch (error) {
          publish({ loading: false, error: messageOf(error) })
        }
      }
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        refresh,
      }
    }

    /** Two decimals for every money reading; a non-numeric value stays as given. */
    function formatMoney(wallet) {
      if (wallet === undefined || wallet === null) return null
      const value = Number(wallet.balance)
      const amount = Number.isFinite(value) ? value.toFixed(2) : String(wallet.balance)
      return `${wallet.currency === 'USD' ? '$' : '¥'}${amount}`
    }

    function BalancePill(props) {
      const { store } = props
      const tr = makeT(props.translate ?? props.t)
      const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const ready = snapshot.balance?.status === 'ready' ? snapshot.balance : null
      const primary = ready === null ? undefined : ready.value[0]
      const bonus = ready === null ? undefined : ready.bonusWallets[0]
      const amount = formatMoney(primary)
      const label = snapshot.signedIn ? (amount ?? '—') : tr('usage.signedOut')
      const usageUrl = snapshot.links?.usageUrl
      const titleParts = [snapshot.signedIn ? tr('usage.balance') : tr('usage.signedOut')]
      if (bonus !== undefined) titleParts.push(`${tr('usage.bonus')} ${formatMoney(bonus)}`)
      if (snapshot.signedIn && typeof usageUrl === 'string' && usageUrl.length > 0) titleParts.push(tr('usage.view'))
      const title = titleParts.join(' · ')
      const children = [
        h('span', { className: 'lmw-balance-label' }, tr('usage.balance')),
        h('span', { className: 'lmw-balance-amount' }, label),
      ]
      if (snapshot.signedIn && typeof usageUrl === 'string' && usageUrl.length > 0) {
        return h('a', {
          className: 'lmw-balance lmw-balance-link',
          href: usageUrl,
          target: '_blank',
          rel: 'noreferrer',
          title,
        }, ...children)
      }
      return h('span', { className: 'lmw-balance', title }, ...children)
    }

    /* ------------------------------------------------------------------ */
    /* Workspace path subtitle decorator                                   */
    /* ------------------------------------------------------------------ */

    function WorkspacePathDecorator(props) {
      const { workspaces } = props
      useEffect(() => {
        const paths = new Map()
        const apply = () => {
          const rows = document.querySelectorAll('[data-row-key^="workspace:"]')
          if (rows.length === 0) return
          for (const row of rows) {
            const key = row.getAttribute('data-row-key') ?? ''
            const workspaceId = key.slice('workspace:'.length)
            const path = paths.get(workspaceId)
            let anchor = null
            for (const child of row.children) {
              if (child.tagName !== 'SPAN') continue
              if (child.querySelector('svg') !== null) continue
              const inner = child.firstElementChild
              if (inner !== null && inner.tagName === 'SPAN') {
                anchor = inner
                break
              }
            }
            let node = row.querySelector('[data-lmw-ws-path]')
            if (path === undefined || anchor === null) {
              if (node !== null) node.remove()
              row.removeAttribute('data-lmw-ws-row')
              continue
            }
            row.setAttribute('data-lmw-ws-row', '')
            if (node === null) {
              node = document.createElement('span')
              node.setAttribute('data-lmw-ws-path', '')
              anchor.parentElement.appendChild(node)
            }
            if (node.textContent !== path) node.textContent = path
          }
        }
        const readPaths = () => {
          const snapshot = workspaces.list.getSnapshot()
          paths.clear()
          for (const item of snapshot.items ?? []) paths.set(String(item.workspaceId), item.path)
          apply()
        }
        let scheduled = 0
        const schedule = () => {
          if (scheduled !== 0) return
          scheduled = window.setTimeout(() => {
            scheduled = 0
            apply()
          }, 120)
        }
        const observer = new MutationObserver(schedule)
        observer.observe(document.body, { childList: true, subtree: true })
        // The Workspace baseline usually lands after this entry mounts, and an
        // execution adds more rows later: rebuild the id -> path map on every
        // Workspace snapshot change, not only once at mount.
        const unsubscribe = workspaces.list.subscribe(readPaths)
        readPaths()
        return () => {
          observer.disconnect()
          unsubscribe()
          if (scheduled !== 0) window.clearTimeout(scheduled)
          for (const node of document.querySelectorAll('[data-lmw-ws-path]')) node.remove()
          for (const row of document.querySelectorAll('[data-lmw-ws-row]')) row.removeAttribute('data-lmw-ws-row')
        }
      }, [workspaces])
      return h('style', { 'data-lmw-style': 'base' }, BASE_CSS)
    }

    /* ------------------------------------------------------------------ */
    /* Styles                                                              */
    /* ------------------------------------------------------------------ */

    const DIALOG_CSS = [
      '.lmw-foot{display:flex;align-items:center;width:100%;min-width:0}',
      '.lmw-foot-stack{display:flex;flex-direction:column;gap:2px;flex:1 1 auto;min-width:0}',
      '.lmw-foot-button{display:flex;align-items:center;gap:8px;width:100%;min-width:0;min-height:32px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;cursor:pointer;font-family:inherit}',
      '.lmw-foot-button:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary)}',
      '.lmw-foot-button[data-wide="0"]{justify-content:center;padding:0}',
      '.lmw-foot-glyph{display:inline-flex;flex:none;color:inherit}',
      '.lmw-foot-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}',
      '.lmw-foot-count{flex:none;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,#fff);font-size:11px;line-height:18px;text-align:center}',
      '.lmw-backdrop{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.32);pointer-events:auto}',
      '.lmw-dialog{position:relative;display:flex;flex-direction:column;width:min(760px,100%);max-height:min(86vh,760px);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:0.5px solid var(--dsw-alias-border-l2);border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,.2);overflow:hidden;font-size:13px;line-height:20px}',
      '.lmw-header{display:flex;align-items:flex-start;gap:12px;padding:16px 18px 12px;border-bottom:0.5px solid var(--dsw-alias-border-l1)}',
      '.lmw-header-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}',
      '.lmw-title{font-size:15px;font-weight:600;line-height:20px}',
      '.lmw-subtitle{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px;overflow-wrap:anywhere}',
      '.lmw-close{flex:none;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:0}',
      '.lmw-close:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary)}',
      '.lmw-body{flex:1;min-height:0;overflow-y:auto;padding:14px 18px 4px}',
      '.lmw-panels{display:flex;flex-direction:column}',
      '.lmw-panel{display:flex;flex-direction:column;gap:8px;padding-bottom:14px}',
      '.lmw-panel + .lmw-panel{border-top:1px solid var(--dsw-alias-border-l2);padding-top:14px}',
      '.lmw-panel-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}',
      '.lmw-panel-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.lmw-panel-meta{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px}',
      '.lmw-toolbar{display:flex;align-items:center;gap:14px}',
      '.lmw-link{appearance:none;border:0;background:transparent;color:var(--dsw-alias-brand-primary);font-size:12px;line-height:18px;padding:0;cursor:pointer;font-family:inherit}',
      '.lmw-link:hover{text-decoration:underline}',
      '.lmw-group{background:var(--dsw-alias-bg-layer-1);border:0.5px solid var(--dsw-alias-border-l1);border-radius:8px;margin:0 0 8px;overflow:hidden}',
      '.lmw-group[data-missing="1"]{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l1))}',
      '.lmw-group-head{display:flex;align-items:flex-start;gap:8px;padding:9px 10px;background:var(--dsw-alias-bg-layer-2);cursor:pointer}',
      '.lmw-group-path{flex:1;min-width:0;font-size:12.5px;line-height:17px;font-weight:600;overflow-wrap:anywhere;word-break:break-word}',
      '.lmw-count{flex:none;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px;white-space:nowrap}',
      '.lmw-sessions{list-style:none;margin:0;padding:5px 8px 7px 30px;display:flex;flex-direction:column;gap:2px}',
      '.lmw-session{min-width:0}',
      '.lmw-groups{display:flex;flex-direction:column;gap:12px}',
      '.lmw-note-block{display:flex;flex-direction:column;gap:6px;margin-top:6px}',
      '.lmw-export-form{display:flex;flex-direction:column;gap:8px;min-height:0}',
      '.lmw-warn{color:var(--dsw-alias-state-warning-primary,var(--dsw-alias-state-error-primary))}',
      '.lmw-session-label{display:flex;align-items:center;gap:8px;min-height:26px;padding:2px 6px;border-radius:6px;cursor:pointer}',
      '.lmw-session-label:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}',
      '.lmw-session-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.lmw-session-id{flex:none;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
      '.lmw-check{flex:none;width:14px;height:14px;margin:0;accent-color:var(--dsw-alias-brand-primary)}',
      '.lmw-badge{flex:none;padding:1px 6px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 12%,transparent);color:var(--dsw-alias-state-warn-primary);font-size:11px;line-height:16px;white-space:nowrap}',
      '.lmw-badge-warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent)}',
      '.lmw-skill-line{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 10px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}',
      '.lmw-skill-check{cursor:pointer}',
      '.lmw-skill-label{flex:0 1 auto;min-width:0;font-size:12.5px;color:var(--dsw-alias-label-primary)}',
      '.lmw-skill-state{flex:none;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.lmw-check-ok{flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-state-success-primary)}',
      '.lmw-path{flex:1 1 160px;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;word-break:break-word}',
      '.lmw-footbar{display:flex;align-items:center;flex-wrap:wrap;gap:8px;row-gap:8px;padding:12px 18px;border-top:0.5px solid var(--dsw-alias-border-l1)}',
      '.lmw-summary{flex:1;min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px}',
      '.lmw-button{appearance:none;flex:none;border:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-button-elevated-fill,transparent);color:var(--dsw-alias-label-primary);font-size:13px;line-height:18px;padding:5px 12px;border-radius:8px;cursor:pointer;font-family:inherit}',
      '.lmw-button:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}',
      '.lmw-button:disabled{opacity:.5;cursor:default}',
      '.lmw-primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff)}',
      '.lmw-primary:hover{background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary))}',
      '.lmw-state{display:flex;flex-direction:column;align-items:stretch;gap:10px;padding:4px 0}',
      '.lmw-note{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px;margin:6px 0 0}',
      '.lmw-note-flush{margin:0}',
      '.lmw-warn{color:var(--dsw-alias-state-warn-primary);font-size:12px;font-weight:400}',
      '.lmw-ok{color:var(--dsw-alias-state-success-primary);font-size:12px;font-weight:400}',
      '.lmw-error{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:17px;margin:6px 0 0;overflow-wrap:anywhere}',
      '.lmw-result{display:flex;flex-direction:column;gap:8px}',
      '.lmw-result-title{font-size:13px;font-weight:600}',
      '.lmw-result-text{margin:0;font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.lmw-list{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:3px;font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.lmw-result-fail{display:flex;flex-direction:column;gap:2px}',
      '.lmw-result-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}',
      '.lmw-confirm-layer{position:absolute;inset:0;z-index:2;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.32)}',
      '.lmw-confirm-card{width:min(440px,100%);display:flex;flex-direction:column;gap:10px;padding:16px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 12px 32px rgba(0,0,0,.22)}',
      '.lmw-confirm-title{font-size:14px;font-weight:600}',
      '.lmw-confirm-text{margin:0;font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.lmw-confirm-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}',
      '.lmw-body-fixed{display:flex;flex-direction:column;overflow:hidden}',
      '.lmw-dialog-sm{width:min(440px,100%)}',
      '.lmw-sort-body{display:flex;flex-direction:column;gap:8px}',
      '.lmw-sort-option{justify-content:flex-start;width:100%}',
      '.lmw-sort-active{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,var(--dsw-alias-border-l2))}',
      '.lmw-sort-check{margin-left:auto;font-size:12px}',
      '.lmw-menu-group{display:flex;flex-direction:column;gap:2px;padding:4px 0;margin-top:4px;border-top:0.5px solid var(--dsw-alias-border-l1)}',
      '.lmw-menu-row{display:flex;align-items:center;gap:8px;width:100%;min-height:32px;padding:0 10px;border:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-family:inherit;text-align:left;cursor:pointer;border-radius:6px}',
      '.lmw-menu-row:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}',
      '.lmw-menu-glyph{display:inline-flex;flex:none;color:var(--dsw-alias-label-secondary)}',
      '.lmw-menu-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.lmw-tabs{display:flex;align-items:center;gap:2px;height:30px;width:100%;max-width:none;min-width:0;overflow-x:auto;overflow-y:hidden;-webkit-app-region:no-drag}',
      'header[data-lmw-tabs-row]{display:flex!important;flex-direction:column;gap:6px;padding-bottom:8px}',
      'header[data-lmw-tabs-row]>*{width:100%;min-width:0}',
      '.lmw-tab{display:flex;align-items:center;flex:none;max-width:200px;height:24px;border:0.5px solid transparent;border-radius:6px;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.lmw-tab-active{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}',
      '.lmw-tab-offline{opacity:.45;filter:grayscale(1)}',
      '.lmw-tab-label{min-width:0;max-width:170px;height:100%;padding:0 6px;border:0;background:transparent;color:inherit;font:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}',
      '.lmw-tab-label:disabled{cursor:not-allowed}',
      '.lmw-tab-close{height:100%;padding:0 5px;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer;opacity:.65}',
      '.lmw-tab-close:hover{opacity:1}',
      '.lmw-balance{order:1;display:inline-flex;align-items:center;gap:4px;min-height:20px;padding:0 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;text-decoration:none;cursor:default}',
      '.lmw-balance-link{cursor:pointer}',
      '.lmw-balance-link:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary)}',
      '.lmw-balance-label{color:inherit;opacity:.8}',
      '.lmw-balance-amount{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dsw-alias-label-primary)}',
      '[data-lmw-offline]{opacity:.45;filter:grayscale(1);cursor:not-allowed!important}',
      '[data-lmw-offline] *{cursor:not-allowed!important}',
      '[data-lmw-offline-composer]{opacity:.55;cursor:not-allowed!important}',
      '.lmw-import-body{display:flex;flex-direction:column;flex:1;min-height:0;gap:10px}',
      '.lmw-import-top{display:flex;flex-direction:column;gap:8px;flex:none;min-width:0}',
      '.lmw-import-scroll{flex:1;min-height:0;overflow-y:auto;padding-right:2px}',
      '.lmw-import-path{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.lmw-import-label{flex:none;font-size:12.5px;color:var(--dsw-alias-label-secondary)}',
      '.lmw-input{flex:1 1 260px;min-width:0;height:30px;padding:0 9px;box-sizing:border-box;border:0.5px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12.5px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;outline:none}',
      '.lmw-input:focus{border-color:var(--dsw-alias-brand-primary)}',
      '.lmw-import-summary{font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary)}',
      '.lmw-import-blocked{margin-top:12px;border-top:1px solid var(--dsw-alias-border-l2);padding-top:8px}',
      '.lmw-import-blocked-head{display:flex;align-items:center;gap:6px;width:100%;border:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:17px;padding:5px 4px;cursor:pointer;font-family:inherit;text-align:left;border-radius:6px}',
      '.lmw-import-blocked-head:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}',
      '.lmw-chev{flex:none;color:var(--dsw-alias-label-secondary);transition:transform 120ms ease}',
      '.lmw-chev-open{transform:rotate(90deg)}',
      '.lmw-import-entries{list-style:none;margin:0;padding:5px 8px 7px 10px;display:flex;flex-direction:column;gap:2px}',
      '.lmw-entry{min-width:0}',
      '.lmw-entry-label{display:flex;align-items:flex-start;gap:8px;padding:5px 6px;border-radius:6px;cursor:pointer}',
      '.lmw-entry-label:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}',
      '.lmw-entry-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}',
      '.lmw-entry-title{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px;line-height:17px}',
      '.lmw-entry-id{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px}',
      '.lmw-entry-meta{font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.lmw-entry-reason{font-size:11px;line-height:15px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}',
      '.lmw-warn-text{font-size:11px;line-height:15px;color:var(--dsw-alias-state-warn-primary);overflow-wrap:anywhere}',
      '.lmw-badge-new{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.lmw-badge-replace{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);color:var(--dsw-alias-brand-primary)}',
      '.lmw-badge-block{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--dsw-alias-state-error-primary)}',
    ].join('\n')

    const PATH_CSS = [
      '[data-lmw-ws-row]{height:auto!important;min-height:32px;padding-top:3px!important;padding-bottom:3px!important}',
      '[data-lmw-ws-path]{display:block;min-width:0;max-width:100%;font-size:11px;line-height:14px;font-weight:400;color:var(--dsw-alias-label-secondary);white-space:normal;overflow-wrap:anywhere;word-break:break-word;direction:ltr;unicode-bidi:plaintext;-webkit-user-select:text;user-select:text;cursor:text}',
      '[data-lmw-ws-path]:hover{color:var(--dsw-alias-label-primary)}',
    ].join('\n')

    // One always-mounted stylesheet: the sidebar footer action must look right
    // before the dialog ever opens, so its rules cannot live in the dialog.
    const BASE_CSS = DIALOG_CSS + '\n' + PATH_CSS

    /* ------------------------------------------------------------------ */
    /* Plugin                                                              */
    /* ------------------------------------------------------------------ */

    return {
      inject: ['slots', 'locale', 'workspaces', 'sessions', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, { en: DICTIONARIES.en, zh: DICTIONARIES.zh }),
          'lmw: locale dictionaries',
        )
        const t = ctx.locale.bind(NS)
        const refreshSessionList = typeof ctx.sessions?.refresh === 'function'
          ? () => ctx.sessions.refresh()
          : undefined
        const store = createStore({ refreshSessions: refreshSessionList })
        ctx.effect(() => () => store.dispose(), 'lmw: title refresh timers')
        let openTabIds = () => []
        const importStore = createImportStore({
          refreshAssignment: () => {
            void store.refresh()
          },
          refreshSessions: refreshSessionList,
          openTabIds: () => openTabIds(),
        })
        const sortStore = createSortStore()
        // Re-apply the remembered arrangement at startup and after a page reload;
        // the route can still be starting when the client loads, so retry.
        void sortStore.autoApply()
        ctx.effect(() => {
          const timers = [3000, 10000].map((delay) => window.setTimeout(() => {
            void sortStore.autoApply()
          }, delay))
          return () => {
            for (const timer of timers) window.clearTimeout(timer)
          }
        }, 'lmw: workspace sort retries')
        // The sidebar stores the grouping choice itself, so switching between
        // "Workspace" and "Workspace tree" needs a fresh sort under the new
        // ancestry rule; poll the stored view and re-apply on change.
        ctx.effect(() => {
          let lastTree = readGroupIsTree()
          const check = () => {
            const nextTree = readGroupIsTree()
            if (nextTree === lastTree) return
            lastTree = nextTree
            void sortStore.autoApply()
          }
          const timer = window.setInterval(check, 1500)
          const onStorage = (event) => {
            if (event.key === VIEW_STORAGE_KEY) check()
          }
          window.addEventListener('storage', onStorage)
          return () => {
            window.clearInterval(timer)
            window.removeEventListener('storage', onStorage)
          }
        }, 'lmw: workspace grouping watcher')

        const tabsStore = createTabsStore({
          openSession: (id) => { ctx.uiWorkspace?.openSession?.(id) },
          startSession: () => { ctx.uiWorkspace?.startSession?.() },
        })
        openTabIds = () => tabsStore.getSnapshot().tabs.map((tab) => tab.id)
        ctx.effect(() => startTabsSync(tabsStore, ctx.sessions), 'lmw: session tabs sync')
        ctx.effect(() => {
          const timer = window.setTimeout(() => { void tabsStore.restore() }, 700)
          return () => window.clearTimeout(timer)
        }, 'lmw: session tabs restore')

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'lmw-footer',
          order: 250,
          locale: NS,
          inject: () => ({ store, importStore, sortStore, translate: t }),
        }, FooterActionsPanel))

        const exportStore = createExportStore()
        const skillStore = createSkillStore()

        ctx.slots.inject('sidebar.panellist.actions', () => ctx.slots.register({
          name: 'sidebar.panellist.actions',
          id: 'lmw-actions',
          order: 100,
          locale: NS,
          inject: () => ({ store, importStore, sortStore, exportStore, skillStore, translate: t }),
        }, LmwMenuActions))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'lmw-session-assign-dialog',
          order: 600,
          locale: NS,
          inject: () => ({ store, workspaces: ctx.workspaces, translate: t }),
        }, AssignDialog))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'lmw-import-dialog',
          order: 610,
          locale: NS,
          inject: () => ({
            store: importStore,
            translate: t,
            pickDirectory: typeof ctx.uiWorkspace?.pickDirectory === 'function'
              ? () => ctx.uiWorkspace.pickDirectory()
              : undefined,
          }),
        }, ImportDialog))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'lmw-export-dialog',
          order: 615,
          locale: NS,
          inject: () => ({
            store: exportStore,
            sessions: ctx.sessions?.list,
            translate: t,
            pickDirectory: typeof ctx.uiWorkspace?.pickDirectory === 'function'
              ? () => ctx.uiWorkspace.pickDirectory()
              : undefined,
          }),
        }, ExportDialog))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'lmw-skill-dialog',
          order: 616,
          locale: NS,
          inject: () => ({ store: skillStore, translate: t }),
        }, SkillDialog))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'lmw-sort-dialog',
          order: 620,
          locale: NS,
          inject: () => ({ store: sortStore, translate: t }),
        }, SortDialog))

        ctx.effect(() => startWorkspaceGuard(t), 'lmw: workspace offline guard')

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'lmw-workspace-path',
          order: 900,
          inject: () => ({ workspaces: ctx.workspaces }),
        }, WorkspacePathDecorator))

        try {
          ctx.slots.inject('conversation.header.leading', () => ctx.slots.register({
            name: 'conversation.header.leading',
            inject: () => ({ store: tabsStore, offline: offlineStore, translate: t }),
          }, TabsBar))
        } catch (error) {
          console.error('[lmw-plugin] registering the tab bar failed:', error)
        }

        const usageStore = createUsageStore()
        ctx.effect(() => {
          void usageStore.refresh()
          const timer = window.setInterval(() => { void usageStore.refresh() }, USAGE_REFRESH_MS)
          return () => window.clearInterval(timer)
        }, 'lmw: balance refresh')
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'lmw-balance',
          order: 0.5,
          locale: NS,
          inject: () => ({ store: usageStore, translate: t }),
        }, BalancePill))

        // Defer the first unassigned-session scan so startup dialogs (the
        // directory picker) stay responsive while the Host warms up.
        ctx.effect(() => {
          const timer = window.setTimeout(() => {
            store.boot().catch((error) => {
              console.error('[lmw-plugin] startup scan failed:', error)
            })
          }, 2500)
          return () => window.clearTimeout(timer)
        }, 'lmw: startup scan')
      },
    }
  },
})
