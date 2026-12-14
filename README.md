# 回复模型来源 · DSH Reply Source

[![DSH compatibility](https://github.com/Seraph310/dsh-reply-source/actions/workflows/compatibility.yml/badge.svg)](https://github.com/Seraph310/dsh-reply-source/actions/workflows/compatibility.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-38635f)](LICENSE)

在 DeepSeek Harness 的回复操作栏显示这条消息使用的 **服务商/模型**。中途切换模型，前面的回答仍保留当时的来源。

![同一会话中两轮回复分别标注 demo/willow-mini 和 demo/cedar-pro](docs/two-replies.png)

截图来自 DSH Web，使用两个本地模拟模型。

## 安装

在 DSH 的「插件 → 添加插件」里粘贴这一行。

```text
github:Seraph310/dsh-reply-source#v1.0.0
```

安装后打开一条有回复的会话。旧回复的操作栏通常在鼠标移入时才显示。名称过长会自动缩短，悬停可看全名。如果页面没有刷新，重新打开 DSH。

已安装「消息模型标识」的用户，建议先停用旧插件，避免同一条回复出现两份标识。两个插件有各自独立的名称和数据字段，无需迁移聊天记录。

命令行启动的 Web 版也可以在停止该实例后安装，再重新启动。

```sh
dsh plugin --profile web add github:Seraph310/dsh-reply-source#v1.0.0
```

离线安装时，从 [Releases](https://github.com/Seraph310/dsh-reply-source/releases/latest) 下载插件 ZIP，解压后在「添加插件」中选择含有 `package.json` 的文件夹。保留该文件夹供 DSH 加载。

## 显示规则

- 每轮在 DSH 提供的回复操作栏显示一次。子智能体会话独立读取自己的消息来源。
- 以 DSH 记录的 `message.source` 为准。使用中转服务时，看到的是 DSH 记录的服务商和模型 ID，无法据此核实中转服务背后实际调用的模型。
- 每个会话最多保留最近 512 条带来源的助手文本消息。纯工具和推理步骤不占名额。缺少记录或超出窗口时留空，不用当前模型回填。
- 插件只向聊天页面传递消息 ID、服务商和模型。会话列表不附带这些记录。插件不发网络请求、不读取密钥、不修改聊天日志。DSH 管理自己的会话缓存。

## 兼容性

适用于使用 DSH 聊天操作栏的 Desktop 和 Web 界面。安装范围为 `>=0.2.2-rc.5 <1.0.0-0`，包含后续 0.x 预发布版。范围表示允许安装，具体版本的实测结果见 [GitHub Actions](https://github.com/Seraph310/dsh-reply-source/actions/workflows/compatibility.yml)。

测试覆盖 DSH 0.2.2-rc.5、0.3.0-rc.1、0.3.0-rc.2 及 npm 最新版。每次推送到主分支、提交 PR 和每周一都会运行。测试使用空白 Web 配置和本地模拟模型，检查安装、对话、切换模型和刷新。桌面应用的外壳与自动更新流程不在测试范围内。

## English

DSH Reply Source displays the provider and model recorded for each reply next to the chat actions. Paste the GitHub spec above into **Plugins → Add plugin**. Disable the original Message Model Badge first if both are installed. Hover over older turns to reveal the row, or over a shortened name to see the full ID.

Each session keeps up to 512 sourced assistant text messages. Missing or evicted records stay unlabeled. A gateway may map a recorded ID to another model internally. The plugin sends no network requests and makes no changes to the chat log.

## Development

No build step or production dependencies. Run `npm test` on Node.js 22 or later. The [workflow](.github/workflows/compatibility.yml) installs DSH, pnpm and Playwright in a separate folder for browser tests. It needs Chrome and no API keys.

## 致谢 · Credits

本项目借鉴了 Jiaxin Kou 的 [dsh-plugin-message-model-badge](https://github.com/kjx-talesofai/dsh-plugin-message-model-badge)，独立实现和维护。感谢原作者的设计与开源贡献。

Inspired by [Message Model Badge](https://github.com/kjx-talesofai/dsh-plugin-message-model-badge) by Jiaxin Kou. Independently maintained. [MIT license](LICENSE).
