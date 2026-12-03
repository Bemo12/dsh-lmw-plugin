# dsh-lmw-plugin

DeepSeek Harness 插件：**会话分配检查**、**导入会话**、**工作区路径副标题**。

## 安装（Git）

1. 在 GitHub / GitLab 上建一个仓库，把本目录作为**仓库根目录**推上去；
2. 取一个**完整 40 位 commit SHA**（不要用分支名，DSH 的 Git 安装按 commit 固定）；
3. 在 DSH 中安装：

   ```
   git+https://github.com/Bemo12/dsh-lmw-plugin.git#<commit-sha>
   ```

   在 **设置 → 插件 → 添加插件** 中粘贴这个 spec；或让 agent 用
   `plugin_manager` 的 `install_bundle`，`target` 传同样的字符串。
4. 启用后**重启一次 DSH**（Host 端代码需要重启加载）。

如果包不在仓库根目录，在 spec 末尾追加 `&path:/子目录`。

版本要求：DSH `0.2.2-rc.5` 或兼容的 `0.2.x`（见 `package.json` 的 `engines.dsh`）。

## 功能

- **会话分配检查**：左栏底部按钮，只检查会话——按会话目录列出未分配工作区的会话，勾选后按 DSH 自身方式创建/复用工作区并挂载。没有任何对话消息的空会话（DSH 中显示「未命名」，只含权限/沙箱等初始化事件）不会列出，避免分配出空工作区。
- **启动完整检查**：开启 DSH 时自动打开「LMW-DSH基础功能」窗口，含「会话分配」与「Skill 目录」两个分区；右下角「确认执行」先确认再一次性执行。
- **导入会话**：选择其它目录 → 「识别」→ 校验格式并与本机会话对比（相同会话按“文件更大或时间更新”判定，只满足其一给黄色警告）→ 勾选 → 添加：相同会话替换（需未打开、id/cwd 一致，自动备份），新会话自动分配工作区并预热标题。没有任何对话消息的空会话（DSH 中显示「未命名」，只含权限/沙箱等初始化事件）不会被列为可添加，会归入「不可添加」并标注「空会话」。
- **工作区路径副标题**：侧栏每个工作区名下方显示可换行的完整目录路径。
- **重新加载页面**：左栏按钮（Windows 桌面版没有 F5 重载）。
- 可配置：`autoOpenOnStartup`、`warmTitleCache`、`warmTitleLimit`、`warmMaxEvents`、`importMaxFiles`、`importMaxFileBytes`。

## 限制

- 依赖 DSH 内部接口（`workspaceRegistry`、`sessionQuery`、`sessionProjectionCache`、客户端 `ctx.sessions`/`uiWorkspace`），仅适配 0.2.x，升级 DSH 大版本可能需要更新。
- 会话记录的目录不存在时无法分配；子代理会话跳过；已归档会话带标记。
- 工作区路径副标题依赖官方工作区行结构，改版可能静默失效（其余功能不受影响）。
- 替换相同会话要求该会话未在 DSH 中打开。

## English

DeepSeek Harness plugin: session assignment check, session import with format validation and in-place replacement, workspace path subtitles, and a skills-directory check. Install from a pinned Git commit (`git+<repo>#<sha>`), enable it, then restart DSH once. Requires DSH 0.2.x.

## License

MIT
