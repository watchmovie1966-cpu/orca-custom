# Orca Workbench 0.5.1

在 VS Code 编辑区的一个 Webview 中运行完整 Orca 工作区，连接现有的本机 Orca 1.4.312 后端。

界面直接复用网页版的入口、React 组件、主题、设置和运行时 API。项目与工作区、聊天、Agent、终端、文件、Git、工具侧栏和状态栏均由 Orca 自身界面提供，左右侧栏的互换、缩放与折叠沿用现有实现。功能可用范围仍取决于所连接后端及网页版已有支持。

## 安装与使用

1. 使用 VS Code **1.100.0 或更新版本**，先启动本机 Orca。
2. 在 VS Code 扩展页面的“…”菜单选择“从 VSIX 安装”，选择 `orca-workbench-0.5.1.vsix`。
3. 打开一个可信的本地目录，运行命令 **Orca: 连接本机后端**。
4. 点击左侧活动栏的 **Orca** 图标，在主侧栏选择 **打开 Orca 工作区**；也可使用命令 **Orca: 打开工作区** 或状态栏的 **Orca** 入口。
5. 在 Webview 内使用 Orca 原有的项目栏选择工作区、操作终端和聊天；文件和 Git 视图也保留在 Orca 中。

主侧栏还提供打开本机文件/文件夹、连接本机后端、使用配对链接连接和插件设置入口，顶部可打开或重新加载 Orca 界面。各入口复用编辑区中的同一个完整 Orca Webview 工作区。侧栏位置遵循 VS Code 的主侧栏布局设置，默认位于左边。

## 会话独立编辑区标签页

右键 Orca 聊天会话标签，选择 **移到新的 VS Code 标签页**。所选会话会在 VS Code 中间编辑区的新 Webview 标签页中显示，可使用 VS Code 的编辑器分组并排排列。继续使用同一后端会话及原有聊天组件，不重建会话或终止运行中的任务。

新标签页确认能读取会话后才完成交接；原位置保留“前往会话 / 移回此处”入口。关闭独立标签页或点击 **移回 Orca 工作区**会恢复原位置显示，并交回最新输入草稿。重复打开同一会话会定位到已有标签页。面板恢复状态只包含会话身份和展示信息，配对凭据仍来自 SecretStorage；独立标签页的选择及工作区 UI 存储按标签页隔离。

本版支持当前配对后端中的 Orca 结构化聊天会话。终端、浏览器、编辑器、整个分组及机器人锁定的 Home 标签不经此入口迁移；跨会话的窗口目的地菜单仍沿用原有桌面能力范围。

切换到其他 VS Code 编辑器标签时保留 Webview 上下文。重启或重新加载 VS Code 后，可通过 Webview 序列化机制恢复原先打开的 Orca 面板，并使用 SecretStorage 中的配对重新连接；恢复依赖 VS Code 自身的编辑器恢复设置和后端可用性。**Orca: 重新加载界面**会主动重新加载 Webview。左右侧栏、主题和工作区等状态由现有 Web 客户端机制管理。

默认寻找 Orca 标准安装位置。Windows 默认路径为 `%LOCALAPPDATA%/Programs/orca/resources/bin/orca.exe`。找不到时，在扩展设置中填写 `orca.cliPath`；使用独立后端数据目录时填写 `orca.backendDataPath`。更改后重新连接。

也可以运行 **Orca: 使用配对链接连接**，粘贴指向 `127.0.0.1`、`localhost` 或 `::1` 的运行时配对链接。不要使用手机配对码。

## 本机文件与资源管理器

- 在 VS Code 资源管理器中右键文件、文件夹，或右键本机文件的编辑器标签，选择 **用 Orca 打开**。也可运行 **Orca: 打开本机文件夹** / **Orca: 打开本机文件**，使用本机选择窗口。
- Windows 上运行 **Orca: 安装 Windows 资源管理器右键菜单**，随后可在系统资源管理器的文件、文件夹、文件夹空白处和磁盘上选择 **用 Orca（VS Code）打开**。Windows 11 中该入口位于 **显示更多选项**。注册仅写当前用户，无需管理员权限；可用 **Orca: 移除 Windows 资源管理器右键菜单**移除。卸载扩展前请先移除该菜单。
- 右键入口复用当前 Orca 面板。连接尚未就绪时保留待打开项；已有项目直接切换，新的 Git 目录按 Git 项目添加，普通目录按文件夹项目添加，文件会在 Orca 编辑器中打开。中文、空格、`&`、`#`、`%` 等路径字符原样传递。
- Orca 内 **在资源管理器中显示**现在调用本机文件管理器；目录选择使用 VS Code 宿主窗口。本机文档、图片、音视频可交给系统默认程序，文本与脚本在 VS Code 中打开，不执行文件；外部编辑器入口目前支持 VS Code。
- 本机打开只接受本机与当前已配对本机运行时的路径，SSH、其他运行时、相对路径和设备路径不会经此入口交给本机系统。
- 添加附件、选择图片或音频使用本机选择窗口；附件保留图片、音频 MIME 类型，继续通过原有上传机制送至所选运行时。单文件最大 24 MiB，单次最大 48 MiB。
- 拖入项带有 VS Code 文件元数据或文件 URI 时，验证本机路径后使用原路径。系统资源管理器拖拽若仅提供文件内容，则沿用浏览器附件上传，无法保证保留原始绝对路径。

## 新增的桌面能力

- **Windows 剪贴板**：通过随扩展构建的隐藏 .NET 辅助进程读取、复制图片，以及读取、复制本机文件列表；文字剪贴板继续使用 VS Code API。辅助进程按需启动，扩展退出时关闭。
- **通知**：按通知开关、来源开关、聚焦抑制和去重规则提交 Windows 系统通知，并支持系统提示音及打开通知设置。通知使用独立的“Orca（Visual Studio Code）”应用标识；点击后通过 VS Code 协议打开原会话，已移到编辑区的会话优先复用原标签。每条通知单独保存目标，重新加载扩展后仍可解析，保留最近 512 条、最多七天；连接已切换或目标失效时给出提示。其他平台使用带“打开会话”操作的 VS Code 消息提示。系统是否实际展示通知由操作系统决定，扩展不声称已确认送达；通知中心逐条撤回和自定义声音尚未对齐。
- **PDF 导出**：在原 Markdown 导出入口选择本机保存位置，使用隐藏的 Edge/Chrome 生成 PDF。支持中文、表格、内嵌图片、基本静态 SVG 和 MathML；脚本、外部文件和网络资源被禁用，SVG `foreignObject`、动画及依赖外部资源的内容不在支持范围。需要已安装 Edge 或 Chrome。
- **新增账号登录**：Claude/Codex 新增账号入口打开 VS Code 原生终端，运行本机 Orca CLI 的官方登录流程。启动前核对配对运行时与 CLI 数据目录一致，不捕获或记录账号凭据。当前 Windows 后端没有保留账号 ID 的重新认证接口，该操作和 WSL 账号登录需到 Orca 桌面版完成。
- **核心插件管理**：接入已有插件列表、启停、刷新、日志、卸载、命令、面板以及本地目录/Git 安装。Git 来源解析到提交后安装；后端要求授权时，原生确认窗口展示权限和内容身份，并仅对该指纹重试。插件市场浏览、语言包/主题/图标目录及自动更新尚未接入。

## Webview 适配与边界

- Webview 与网页版使用同一个应用入口；只去除 VS Code 已经提供的操作系统窗口控制留白。
- 剪贴板、外链、本机文件打开、文件管理器定位与文件/目录选择经 VS Code 宿主处理。编辑器、代码高亮、Markdown 预览和差异视图的 Worker 单独打包，通过 Blob 加载。
- HTML、可视化和插件预览继续使用原有不透明来源的 sandbox iframe，不授予 `allow-same-origin`。外层 CSP、内层 CSP 与 Webview 权限会共同限制嵌入内容；需要任意外部脚本或网络来源的内容尚未验证。
- 快捷键沿用 Orca 的应用内实现；VS Code 优先处理的工作台快捷键仍由宿主决定。
- Electron 专属的独立窗口、系统托盘、原生权限以及 VS Code 未开放的浏览器能力，不属于完整兼容承诺。
- 当前连接入口仅支持本机后端。WSL、SSH、浏览器版 VS Code 和异机后端尚未完成验证。
- 扩展不包含后端，不负责升级或关闭后端。连接同一后端会共享会话，避免同时控制同一个交互式终端。

配对凭据保存在 VS Code SecretStorage，加载 Webview 时仅传入内存，不写入网页地址、构建产物、Webview state 或 localStorage。Webview state 仅保存版本标记。宿主通信使用每次加载新建的随机通道，隔离预览不能伪造宿主响应。**Orca: 断开连接**会清除扩展保存的凭据；撤销后端授权需在 Orca 的已配对设备管理中操作。

## 从源码构建

先完成仓库根目录依赖安装，在根目录运行：

```powershell
node src/packages/vscode-extension/scripts/build.mjs
node src/packages/vscode-extension/scripts/validate-build.mjs
node --test src/packages/vscode-extension/security.test.cjs src/packages/vscode-extension/session-editor-state.test.cjs src/packages/vscode-extension/services/pdf.test.mjs
```

然后在扩展目录使用 `@vscode/vsce` 打包：

```powershell
vsce package --no-dependencies --allow-missing-repository --out ../../../dist/orca-workbench-0.5.1.vsix
```

Windows 构建使用系统 .NET Framework C# 编译器生成资源管理器启动器和剪贴板/通知辅助服务；通知构建还需要 Windows 10/11 SDK 和 .NET Framework 4.7.2 或更新版本的引用程序集。宿主 PDF/Git 服务通过 Rolldown 打包。Windows 原生能力仅在 Windows 构建中提供，使用者无需安装 SDK。

本项目使用 MIT 许可证；扩展尚未发布到扩展市场。
