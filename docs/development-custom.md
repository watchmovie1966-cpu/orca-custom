# Orca 三栏界面定制开发

本分支基于 Orca 1.4.312，基础提交为 `9e391d93703592dabfb638e4a057bd48c2c52d3e`。完整保留上游源码，包含网页版和 Windows 桌面版的左右侧栏交换，以及 VS Code Workbench 原型。

## 当前功能

- 默认排列：项目栏、主工作区、工具栏。项目栏顶部的双向箭头按钮用于交换两侧栏。
- 交换时保留内容挂载、侧栏宽度和折叠状态。网页与桌面端分别保存排列顺序。
- 两侧拖动缩放、工具侧栏分隔线的方向键缩放及开关图标随位置调整。
- Windows 桌面模式为右上角原生窗口按钮保留空间。设置等独立页面沿用原布局。

## 在另一台电脑继续开发

将源码克隆到新目录，并切换到 `ui/customize-1.4.312` 分支。已有同一仓库时先确认工作区干净，再执行 `git pull --ff-only`。

需要 Node.js 24。pnpm 固定版本由 `package.json` 指定，Bun 固定版本由 `config/.bun-version` 指定。PowerShell 构建入口会把 pnpm 安装到当前仓库的 `.cache/custom-tooling/`，不会修改全局包管理器。

从仓库根目录构建和预览网页版：

```powershell
.\config\scripts\development\custom-build\Build-Custom.ps1 -Target web
.\config\scripts\development\custom-build\Start-Web.ps1
```

默认预览地址为 `http://127.0.0.1:6778/web-index.html`，网页产物在 `out/web/`。首次访问新地址时输入自己的 Orca 配对链接。账号凭据、配对链接、聊天数据、依赖和构建输出均不属于源码提交内容。

依赖需要重装时给构建命令增加 `-InstallDependencies`。

## Windows 安装包

本次安装包重新编译桌面界面，并复用官方 Orca 1.4.312、提交 `9e391d9` 的已安装运行组件。后端和原生模块保持该版本；这是一条针对界面改动的构建路径。修改后端或原生模块时，应按 [完整开发文档](development.md) 安装 Rust、Visual Studio C++ Build Tools 等工具后使用上游构建流程。

另一台 Windows x64 电脑需先安装同一版官方 Orca，再从仓库根目录运行：

```powershell
.\config\scripts\development\custom-build\Build-Custom.ps1 -Target windows
```

默认读取 `%LOCALAPPDATA%/Programs/orca`；自定义安装位置可以通过当前进程的 `ORCA_INSTALLED_APP_DIR` 指定。脚本会校验版本和运行组件的基础提交，只修改仓库下的生成目录。

输出位于 `dist/custom-windows/installer/Orca-1.4.312-custom-setup.exe`。本地构建不签名、不发布。安装包沿用 Orca 的应用身份和配置位置；需要保留官方安装时，先使用 `dist/custom-windows/Orca-custom-win-x64/` 中的程序在隔离配置下验收。

## VS Code Workbench 原型

源码位于 `src/packages/vscode-extension/`，当前版本为 `0.8.15`。它连接现有的本机 Orca 后端，在侧边栏或编辑区的 Webview 中运行完整 Orca 网页客户端。项目栏、聊天、Agent、终端、文件、Git、工具栏和状态栏均复用现有 React 界面，保留侧栏互换、缩放、折叠及网页端已有的功能。

0.8.12 将独立项目列表的小铃铛恢复为直接切换项目树与会话列表；进入会话列表后，在铃铛左侧提供单独的状态筛选菜单。切换保留当前状态筛选，沿用已有的默认开启、分视图记忆及会话跳转。

0.8.11 为独立“项目与会话”视图接入默认开启的状态筛选，小铃铛菜单提供全部、活跃、运行中、等待我及返回项目树。视图通过局部上下文启用共享智能体列表，沿用规范状态分类、按状态分组及原来的会话跳转；活动中心和应用栏不会隐藏此入口。首次进入默认活跃，后续选择按视图及配对环境保存在本机；完整工作区维持原有设置。公开扩展使用 `aiself.orca-workbench`；旧本地版本可使用保留 `orca-local` 身份的兼容安装包升级，以沿用配对与恢复记录。

0.3.0 通过 VS Code 宿主接入本机文件打开、文件管理器定位与原生目录选择，并增加 VS Code 资源管理器及 Windows 系统资源管理器右键入口。Windows 菜单仅注册当前用户，使用随包编译的小型 .NET 启动器传递编码后的路径，可从命令面板安装或移除；SSH 与其他运行时路径不会被当成本机路径打开。

0.4.0 增加面板重启恢复、原生附件选择与文件拖入适配、Windows 图片/文件剪贴板、通知及系统提示音、基于本机 Edge/Chrome 的 PDF 导出、Claude/Codex 新增账号登录终端，以及通过既有 RPC 实现的核心插件管理。剪贴板和通知使用随包编译的隐藏 .NET 辅助服务；PDF 和 Git 来源解析由打包后的宿主服务处理。凭据仍保存在 SecretStorage，Webview 恢复状态只包含版本标记。

0.4.1 在 VS Code 左侧活动栏增加 Orca 图标及主侧栏入口，提供工作区、文件/文件夹、连接与设置快捷操作，继续复用同一个完整工作区 Webview。原生侧栏由 `sidebar.cjs` 注册。

0.5.0 增加结构化会话的独立 VS Code 编辑区标签页。`session-editors.cjs` 管理就绪确认、去重和恢复，前端继续使用原有 NativeChatView；原位置保留返回入口，草稿经宿主内存交接，独立标签页的工作区 UI 存储隔离。此迁移不调用桌面窗口归属 RPC，也不关闭或重建后端会话。

0.6.1 保留左侧活动栏的快捷入口、默认在编辑区打开的行为和图标形式的标签/底部入口，另以 `secondarySidebar` 原生容器注册独立的辅助侧边栏图标和 WebviewView。点击新增图标只展开辅助侧边栏，未配对时的连接也留在此处。`workbench-views.cjs` 分别管理两处页面的通道、就绪状态和生命周期；辅助侧边栏使用独立的重新加载命令。窄辅助侧栏加载或切换工作区时收起应用内部面板。此容器已在 VS Code 1.151.1 验证，扩展最低版本相应设为 1.151.0。

0.7.0 新增独立的“项目与会话”辅助侧栏，只挂载原始 Sidebar 项目树，使用 `standaloneWidth` 适配宿主宽度，不挂载工作区主体。`ProjectNavigator.tsx` 复用搜索、项目、工作区和会话条目，项目视图使用独立 UI 存储命名空间，保留完整工作区入口。

0.7.1 将通知 ID、来源与执行主机传给扩展宿主，集中处理通知去重。宿主在异步原生提交前预留事件身份，避免多个 Webview 同时弹出同一条通知；提交失败释放身份以允许重试。不同配对环境、执行主机与事件仍可分别通知。

0.7.2 通过稳定的 `editor/title` 菜单贡献复用 `orca.openProjects` 命令与项目图标。编辑器操作区位于标题栏时，窗口顶部出现项目入口；点击后打开原有项目与会话辅助侧栏，保持当前编辑器。

0.7.3 通过 VS Code Webview 的 `getState`/`setState` 单独保存和恢复工作区导航，避免配对客户端分区保存的空全局选择使扩展重开后回到首页。恢复绑定原后端，等待启动与目录就绪，使用既有工作区/会话激活接口，并保留独立会话标签的版本 2 序列化状态。

0.7.4 以 `orca.vscode.chatDefaults.v1` 标记迁移插件本地的新建界面偏好，默认使用聊天，并将当前配对连接的显示名称设为 `vscode`。通用网页和桌面端的默认设置保持各自配置。

0.8.0 新增编辑区的项目与会话列表，以及通知打开位置、项目聊天条目打开位置两项配置。`navigation-router.cjs` 将请求发送给明确指定的工作区视图，处理就绪、重载和交接；`navigation-store.cjs` 在工作区 Memento 中备份经验证的导航记录，并按时间与 Webview 原生状态合并恢复，分别绑定后端与视图。恢复控制器区分启动自动更新和用户输入，避免自动标签加载使侧栏回到首页。

0.8.1 的导航栏自动隐藏根据实际鼠标/键盘输入意图判断焦点保留，避免菜单的程序恢复焦点被当成键盘导航；窗口失焦时清理悬停状态并重新检查隐藏条件。

0.8.2 按左右栏的实际位置选择导航栏浮出方向和边缘触发区。VS Code 使用显式边缘触发：启用时立即隐藏，隐藏时设置 `inert`，不再由焦点恢复或引导展开。边缘按钮提供 Enter/空格操作，激活后移入导航栏焦点；鼠标使用时从对应一侧的 8px 边缘触发，切换自动隐藏会关闭自定义菜单。

0.8.3 在同一插件设置区增加 `orca.autoSplitSecondSessionEditor`，默认关闭。开启后，仅在创建第二个独立会话标签时，通过 VS Code 原生向右移动编辑器命令形成双栏，第三个及以后仍在当前编辑组打开；工作区与项目列表不计入数量。复用标签时保留实际编辑组，序列化恢复不触发自动分栏。

0.8.4 增加 `orca.secondSessionEditorSide`，自动分栏可选左侧或右侧，默认右侧并兼容原有开关。宿主根据请求来自哪个 Webview 区分跳转：编辑区工作区与编辑区项目列表固定到编辑区工作区，只有辅助侧栏读取 `projectSessionOpenLocation`。普通列表和通知定位优先显示已存在的独立会话标签，保留栏位和草稿；明确点击移回按钮才关闭独立标签。已有编辑区工作区保持实际所在的 VS Code 编辑组。

0.8.5 允许 VS Code 当前同机运行时使用本机目录添加流程，修复菜单已经选择本机文件夹、后续却按远程运行时拒绝的路径判断。对话框内浏览使用同一规则；扫描沿用运行时能力，普通文件夹确认携带已捕获的 `runtimeEnvironmentId`，避免回落到本地 Electron 的目录处理。浏览器远程运行时与其他执行主机仍保持原来的路径边界。

0.8.6 以当前 VS Code 配对环境和工作区归属判断是否共享本机环回地址，系统浏览器在同机后端上直接打开 URL，其他服务器与嵌套 SSH 不走此分支。独立会话标签读取实际激活的浏览器工作区并复用流式 BrowserPane，聊天保持挂载并随显示状态暂停焦点；顶部会话按钮切回原聊天，序列化仍保留原会话身份。

本版没有修改已安装的桌面后端：保留账号 ID 的重新认证、WSL 登录、插件市场/主题目录、通知点击定位和自定义声音仍有缺口。系统拖入仅含文件内容时使用上传回退；PDF 不加载外部文件、网络资源、脚本或 SVG foreignObject。完整范围见扩展说明。

完成根目录依赖安装后，在仓库根目录执行：

```powershell
node src/packages/vscode-extension/scripts/build.mjs
node src/packages/vscode-extension/scripts/validate-build.mjs
node --test src/packages/vscode-extension/security.test.cjs src/packages/vscode-extension/session-editor-state.test.cjs src/packages/vscode-extension/services/pdf.test.mjs
```

安全测试也通过独立 GitHub Actions 工作流在 Windows 和 Linux 上执行。详细的 VSIX 打包、安装步骤和本机后端限制，见 [扩展说明](../src/packages/vscode-extension/README.md)。构建生成的 `dist/` 和 VSIX 文件不进入 Git，源码、入口、图标、许可证和验证脚本随提交保留。

0.8.7 通过独立的展示信息通道更新 VS Code 原生编辑器标题，按所属执行主机读取项目和工作区名称，保留会话身份与草稿交接逻辑。独立会话的项目、工作区名称可选，兼容旧版序列化数据；展示更新只能修改名称字段。编辑器图标按 VS Code 的 light/dark 图标协议选择深浅资源，“项目与会话”各入口使用统一的文件夹与对话气泡图标。

## 已有验证与边界

主工作区关闭清理保留创建时的 Webview 引用，避免访问已释放面板的 getter；初始化异步返回后检查视图和配对身份，防止关闭后的旧视图重新登记为会话主视图。

0.8.10 为新建主工作区增加 `orca.workbenchEditorPlacement`，默认右边。会话控制器仅向宿主暴露唯一独立会话的面板，主工作区新建时结合原生标签数量决定左右位置；已存在及序列化恢复的主工作区跳过自动分栏。主工作区与独立会话复用同一原生分栏执行函数，保留会话身份、草稿与既有位置设置。

0.8.9 将新独立会话的栏位决策集中到 `session-editor-placement.cjs`。`orca.firstSessionEditorPlacement` 默认左边，仅在尚无独立会话、原生编辑区只剩一个主工作区标签时生效；正常模式不移动编辑器。复用和恢复绕过新建分栏决策，原有第二个会话的开关与左右位置设置继续保留。

0.8.8 为主工作区编辑区标签增加 `orca.showWorkbenchEditorTitle`，默认关闭时保留图标、隐藏标题。宿主继续接收并保留展示信息，配置变动后立即更新已有主标签；独立会话和项目列表的标题不受此设置控制。

2026-12-18 的本地验证覆盖网页和桌面生产界面构建、网页类型检查（20,260 个文件）、改动文件静态检查、真实 Windows 桌面进程中的侧栏互换、内容保留、缩放、重载记忆和折叠恢复。桌面检查使用独立空配置。

Windows 安装包内容已验证，安装包内界面入口与构建结果逐字节匹配；原生 ConPTY、打包主进程、守护进程及 Rust 终端宿主检查通过。没有将定制包安装覆盖当前应用。真实账号下的聊天、终端和远程主机业务仍需在使用环境验收。

## 主要修改位置

- `src/renderer/src/app-shell/chrome/sidebar-placement.ts`：平台开关、排列状态和本地保存。
- `src/renderer/src/app-shell/chrome/SidebarSwapButton.tsx`：交换按钮。
- `src/renderer/src/app-shell/AppWorkspaceShell.tsx` 与 `src/renderer/src/assets/main.css`：三栏排列及窗口标题栏避让。
- `src/renderer/src/components/sidebar/` 与 `src/renderer/src/components/right-sidebar/`：缩放方向和开关图标。

继续开发时先阅读 `AGENTS.md` 和 `docs/STYLEGUIDE.md`。保持官方远程为 `upstream`，定制仓库为 `origin`，不要把定制改动推到官方仓库。

## VS Code 0.8.13 小铃铛自定义快捷键

新增 `orca.toggleProjectSessions`，与项目列表中的小铃铛使用同一状态入口，在项目树与会话列表之间切换并保留状态筛选。快捷键由 VS Code 原生键盘快捷方式管理，默认不绑定；`orca.configureProjectSessionsShortcut` 直接打开命令的按键配置。独立项目列表标题菜单和插件相关设置提供入口。

宿主仅向目标项目列表的既有通道发送切换事件。最近操作且可见的列表优先，另一处可见时使用另一处；两处均隐藏时打开最近操作的位置。加载前的切换按奇偶保留到客户端就绪，销毁视图时清理待处理事件，其他工作区与聊天视图不接收此命令。焦点消息仍校验当前视图、配对与随机通道。

## VS Code 0.8.14 最新回复时间

聊天外观新增 `nativeChatAppearance.latestReplyTime`，可选 `always`、`hover`、`hidden`，缺省沿用始终显示。仅 `latestResponse` 订阅该设置，历史回复保持原有整行操作栏的悬停显示。隐藏只移除最新回复操作栏的时间文字，复制、回复、分支与回到消息顶部保留。悬停模式复用消息行的鼠标与键盘焦点显示规则。

设置页和聊天顶部设置菜单共用选项与既有串行外观写入入口，网页、VS Code 和桌面源码使用同一实现。外观归一化省略默认值、拒绝无效选项、保留未知字段，重置外观恢复默认显示。

## VS Code 0.8.15 终端会话跳转

独立项目列表通过 `openProjectTerminal` 向扩展宿主发送终端所属工作区、宿主标签和分屏叶子，复用通知导航的工作区就绪与会话激活流程。覆盖会话状态列表、项目卡片中的终端智能体及未读终端入口，避免只更新没有终端面板的列表视图。辅助列表选择侧栏时打开侧栏工作区，其余选项打开编辑区工作区；编辑区项目列表始终进入编辑区工作区。连接身份和来源 Webview 均在宿主校验，聊天独立标签路由保持原样。
