# Contributing

感谢参与!本文件描述如何在本地开发、调试和验证这个 dsh 插件。

## 环境要求

- Node.js ≥ 24.9(与宿主 dsh 的 engines 一致)
- pnpm(corepack 激活):
  ```sh
  corepack enable
  corepack prepare pnpm@12.31.0 --activate
  ```
- dsh CLI(`npm i -g @deepseek-ai/dsh` 或随用 `npx`),一个能启动的 `dsh web`
- 可选:DeepSeek Harness Desktop(验证桌面端时需要;并用菜单 **Manage dsh Command…** 安装它的 `dsh` 命令)

## 插件在仓库里的形态

一个 npm 包,双端结构:

| 位置 | 角色 |
|---|---|
| `src/host/` | Node 侧 Cordis 插件:JSON 文件存储(`DeckStore`)、业务层(`StickyService`)、`sticky_notes_read` / `sticky_notes_write` 两个 tool、需认证的 `/dsh-sticky-notes/api/deck` 路由 |
| `src/client/` | 浏览器半:locale 词典 + `conversation.input.dock` 便签 HUD + host 同步(轮询/聚焦)+ localStorage 缓存 / 导出导入,构建为 `lib/client.js`(`window.__ModuleLoader__.load` 协议) |
| `src/shared/` | 双端共享的纯函数与常量:便签数据模型、默认 Git 贴士、导入解析/校验 |
| `cordis.patch.yml` | bundle patch 层,安装时把包的 main 入口插进宿主 loader 清单 |
| `locale/*.json` | 插件展示元信息(插件市场按语言读 `meta.title` / `meta.description`) |

## 日常改码三板斧

1. 改 `src/` 代码
2. `pnpm build`(tsdown:host ESM + client CJS,随后 `check-artifacts.mjs` 哨兵:`__ModuleLoader__` 前缀 + `node --check`)
3. 重启 `pnpm run web`(`dsh web --no-open`)

只改已有 patch 行的 `config` 时 cordis 会热替换该插件;`.volatile()` 字段保存后立即生效;改了代码必须重启进程。

想免手动重建:`pnpm run watch`(tsdown `--watch`,改动即重出产物),配合已在运行的 `dsh web` 的 client HMR。

## 装进本地 profile(首次一次)

```sh
pnpm run register web  # 即: dsh plugin --profile web remove ... ; dsh plugin --profile web add .
pnpm run web           # 打开终端打印的带 token URL
```

卸载:`pnpm run unregister web`。它通过 `dsh plugin --profile web remove` 移除依赖与 bundle 选择,并继续清理 node_modules/lockfile 残留、profile 与 home `cordis.patch.yml` 里该插件的配置覆盖、版本豁免和 `allowBuilds` 条目;可重复执行,清理不完整时以非零退出。

## 桌面端(DeepSeek Harness Desktop)

插件本体两端通用:Desktop 是 Electron 壳,加载的是同一套 Web 应用与 client 插件,清单里仍声明 `dsh.client.platform: "web"`,不需要单独的 desktop 构建。

前置:

- 已安装并至少打开过一次 DeepSeek Harness Desktop(初始化 `$DSH_HOME/profiles/desktop`)
- 完全退出 Desktop(⌘Q / Exit),安装期间不要运行
- `dsh` 命令来自 Desktop 菜单 **Manage dsh Command… → Install**(Linux AppImage 首次打开会提示 **将 dsh 命令添加到终端**,装到 `~/.local/bin/dsh`;若 PATH 中还有 npm 安装的 `dsh`,脚本会优先选 `~/.local/bin/dsh`,也可用 `DSH_DESKTOP_BIN` 指定);npm 安装的 `dsh` 会拒绝 `--profile desktop`

```sh
pnpm build
pnpm run register desktop     # dsh plugin --profile desktop remove ... ; add .
# 重新打开 DeepSeek Harness Desktop
```

卸载:`pnpm run unregister desktop`(Desktop 完全退出后;清理内容同 `unregister web`),或在 Desktop 的插件页移除。

不用 CLI 也可以:在 Desktop 的 **Plugins → Add plugin** 填仓库绝对路径(先 `pnpm build`)或打包后的 tgz 绝对路径。改了代码需要重新 `pnpm build`,再重新打开 Desktop(或重启 App 与 Host)加载新产物。desktop profile 由 Desktop 独占管理,没有隔离 sandbox;`pnpm run sandbox`、`pnpm run register web`、`pnpm run web` 与下方的 `dev.patch.yml` 都只用于 web。

## 免构建冒烟(dev.patch.yml)

写一份**不提交**的 `dev.patch.yml`(已在 `.gitignore`),用绝对路径直接加载 TS 源码:

```yaml
- insert:
    - id: dsh-sticky-notes
      name: /绝对路径/到/仓库根/src/host/index.ts
```

```sh
cd /path/to/deepseek-harness
pnpm dsh web --patch /绝对路径/到/仓库根/dev.patch.yml --no-open
```

本机私有配置写 `~/.dsh/profiles/web/cordis.patch.yml`,不进 git。

## 测试

```sh
pnpm test            # vitest(host / client / compat)+ per-file 100% coverage,失败时打印未覆盖点的 path:line:col
pnpm run lint        # oxlint(type-aware)
pnpm run typecheck   # tsc strict(tests 项目连带检查 src)
pnpm run duplication # jscpd 克隆检测
pnpm run publint     # npm 发布视图闭包检查(需先 build)
pnpm run check       # lint + typecheck + duplication + test 并发,提交前必须全绿
pnpm run template:check -- --template <模板仓库路径>  # 只读报告模板受管文件漂移
```

`check` 绿跑会把 worktree tree-hash 盖进 `.tmp/check.stamp`(60 分钟 TTL):内容未变时跳过,`--full` 强制重跑。`tests/compat/manifest.spec.ts` 是发布 lockstep 门禁:`@deepseek-ai/*` 精确钉版、`engines.dsh` 严格等于 `compatibility.json` 的闭合分线 union、peer/pin 一致、probes 准入/拒绝、每条支持线的源码标记、`files` 白名单覆盖全部 exports 目标。新增 dsh 版本线按 [UPGRADING.md](UPGRADING.md) 执行。

测试策略:

- specs 直接 import `src/`,不 import `lib/`,无需先 build
- host:真 `DeckStore` 临时目录 + `StickyService` + route/tool 单测,以及真 cordis `Context` 挂载插件断言两个 tool 与路由的注册/清理
- client:jsdom + 自建 mount/click/setValue/chooseFile kit(`tests/client/harness.ts`)与 `TestApi`,覆盖 HUD 翻页、折叠、增删改、导入导出、剪贴板、localStorage 降级与 host 同步(加载/保存/重置/轮询/迁移/失败回退);i18n 做四重断言(key 一致 / 无死 key / 无 typo / 占位符一致)

本地调试默认走 sandbox:`bash scripts/dev-sandbox.sh`(或 `pnpm run sandbox`)在隔离 `DSH_HOME`(`.tmp/dsh-home`)里装插件并启动,永不触碰 `~/.dsh`;仅当要把插件装进日常使用的 dsh web 验收时,才用 `pnpm run register web` + `pnpm run web`。桌面端用 `pnpm run register desktop` 或 Desktop 插件页,直接写入真实的 `desktop` profile(先退出 Desktop),没有隔离沙盒。

## 提交规范

- Conventional Commits(`feat:` / `fix:` / `chore:`),一次提交只做一件事,不带 emoji
- 提交前 `pnpm run check` 全绿;lefthook 在 pre-commit 重跑 staged lint(`.oxlintrc.staged.json`,免 type-aware 保速度)+ whitespace,pre-push 跑 typecheck;穷尽检查归 CI
- 多个不相关改动分开提交,可用 `git commit --only -m "msg" -- <path>...`

## 发布

### 首次创建 GitHub 仓库

本地至少有一个提交后,用 `gh` 创建同名公开仓库并把当前分支推上去:

```sh
gh repo create dsh-sticky-notes --public --source=. --remote=origin --push
```

之后 `git push --follow-tags`、`gh release ...` 默认作用于 `Zephyruston/dsh-sticky-notes`。当前通过以下渠道分发(暂不发布 npm;dsh-plugin-publish skill 要求发版前先确认渠道):

- GitHub Release:`dsh plugin --profile web add <tgz 资产 URL 或本地路径>`
- GitHub 源码:`dsh plugin --profile web add github:Zephyruston/dsh-sticky-notes#<40 位 commit SHA>`(安装时执行 `prepare` 构建;pnpm ≥ 10 首次需按报错在 profile 的 `pnpm-workspace.yaml` 写 `allowBuilds` key 后重试)

### 打 tag 发布

```sh
pnpm run check
npm version patch              # 或 minor / prerelease --preid=rc
git push --follow-tags         # tag 触发 release.yml
```

CI 校验 tag 与 package.json 一致后构建,并把 `pnpm pack` 出的 tgz 挂到 GitHub Release;当前不配置 `NPM_TOKEN`,因此只产出 Release 资产,不发布 npm(以后配置该 secret 才会继续发 npm,带 `-` 的版本发 `next` dist-tag)。

本地手动发布:先 `pnpm pack --pack-destination dist`,再 `gh release create vX.Y.Z dist/dsh-sticky-notes-X.Y.Z.tgz --title vX.Y.Z --notes-file .tmp/release-notes.md`(预发布加 `--prerelease`;资产名带版本号,不要覆盖已发布资产)。notes 建议分 Install / What's New / Commits 三节。详见 `.github/workflows/release.yml` 与 dsh-plugin-publish skill。

tgz 是单包自包含的;monorepo 那个 `bundleDependencies` 闸门不适用(本模板没有 workspace 依赖)。

## 数据与分享格式

便签的持久化源是 host 文件 `$DSH_HOME/dsh-sticky-notes/deck.json`(未设置 `DSH_HOME` 时为 `~/.dsh/dsh-sticky-notes/deck.json`),通过需认证的 `GET/PUT/DELETE /dsh-sticky-notes/api/deck` 读写;浏览器 `localStorage`(`dsh-sticky-notes:deck:v1`)只作为缓存与离线回退,首次加载时若 host 没有文件会把旧的本地缓存迁移上去,没有自定义便签时使用随界面语言切换的内置贴士。翻页位置与折叠状态存在 `dsh-sticky-notes:state:v1`。导出文件固定名为 `dsh-sticky-notes.json`,内容为 `{ format: 'dsh-sticky-notes', version: 1, notes: [...] }`,每条便签带 `category`(`git` | `github` | `other`,缺失时按 `git` 归一化);导入和 host PUT 走同一套校验(`src/shared/notes.ts` 的 `parseDeckFile`)。
