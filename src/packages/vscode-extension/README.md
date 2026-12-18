# Orca Workbench 原型 0.1.0

连接已有的本机 Orca 1.4.312 后端，把 Orca 放进 VS Code 的三块原生区域。

| VS Code 区域 | 功能                                                                |
| ------------ | ------------------------------------------------------------------- |
| 主侧栏       | Orca 项目和工作区；选择后切换中间工作区                             |
| 编辑区       | 复用 Orca 网页客户端、会话、聊天、Agent 和终端能力                  |
| 辅助侧栏     | 所选工作区文件、连接状态和工具入口；文件使用 VS Code 原生编辑器打开 |

## 安装与使用

1. 安装 VS Code **1.151.0 或更新版本**，先启动本机 Orca。
2. 在 VS Code 扩展页面的 `…` 菜单选择 **从 VSIX 安装**，选择 `orca-workbench-0.1.0.vsix`。
3. 打开一个可信的本地目录，运行命令 **Orca: 连接本机后端**。
4. 首次连接会生成并保存本机运行时配对信息，随后打开三栏工作区。在左侧选择工作区即可使用。
5. 后续运行 **Orca: 打开三栏工作区**。若侧栏被折叠，可通过此命令重新打开。

默认寻找 Orca 标准安装位置。Windows 默认路径是 `%LOCALAPPDATA%\Programs\orca\resources\bin\orca.exe`。找不到时，在设置中填写 `orca.cliPath`。独立后端数据目录可填写 `orca.backendDataPath`。更换设置后重新运行连接命令。

也可运行 **Orca: 使用配对链接连接**，粘贴地址为 `127.0.0.1`、`localhost` 或 `::1` 的运行时配对链接。不要使用手机配对码。

## 本版范围

- 后端继续由现有 Orca 提供，插件不包含后端，也不负责升级或关闭它。
- 本版支持本机桌面 VS Code 与本机 Orca。尚未验证 WSL、SSH、浏览器版 VS Code 或异机后端；原生文件树拒绝异机配对。
- 右侧先提供原生文件树和工具入口；Orca 完整的 Git、插件和 Agent 右侧面板尚未迁移。
- Orca 中间保留自身的会话和工作区标签。聊天里的部分文件链接仍使用 Orca 内部编辑器；右侧文件树使用 VS Code 编辑器。
- VS Code 管理左右侧栏位置和尺寸。插件不更改全局侧栏位置设置；可使用 VS Code 的移动视图功能调整。
- Orca 的全局快捷键在插件中停用，避免占用 VS Code 的工作台快捷键；聊天输入等局部快捷键保留。
- 与桌面版连接同一后端会共享会话。避免同时操作同一运行中的交互式终端。

配对链接保存到 VS Code `SecretStorage`，只在加载界面时传入内存，不写入网页地址、构建产物或 localStorage。**Orca: 断开连接**会清除插件保存的凭据；要撤销后端授权，请在 Orca 的已配对设备管理中撤销。

## 从源码构建

在 Orca 仓库根目录完成原项目依赖安装，然后运行：

```powershell
node src/packages/vscode-extension/scripts/build.mjs
```

使用 `@vscode/vsce` 在此扩展目录打包：

```powershell
vsce package --no-dependencies --allow-missing-repository --out orca-workbench-0.1.0.vsix
```

原项目采用 MIT 许可证；此包是本地开发原型，没有发布到扩展市场。
