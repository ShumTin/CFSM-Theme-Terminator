# Terminator · 晨昏线

适配 [CF Server Monitor](https://github.com/huilang-me/CF-Server-Monitor/) 2.8.7 的 Vue 3 + Vite 主题。首页支持自动旋转的地球、平面地图、节点卡片与列表。详情页同时展示机器信息、流量、资源曲线和 Ping / 丢包。主题只使用 CF 探针的公开数据接口和主题配置接口。

## 接入现有 CF 探针

**推荐由 Worker 同域托管**，尤其是私有站点。使用这一方式无需开通 Pages。

1. 保持 `API_BASE` 为空，在自己的主题仓库运行构建。可推送源码到 `main` 或 `master`，也可手动运行「构建 Terminator」工作流。工作流会在 `dist` 分支根目录放置 `index.html` 和 `assets/`。
2. 确认 Worker 能通过 GitHub Raw 读取这两个条目。使用现成构建包时，解压后将两个条目放到同一分支根目录。不要在外层再套一层 `dist` 目录。
3. 在 CF 探针内置后台的主题商店中，展开「自定义主题 URL」，填写 `https://github.com/<所有者>/<仓库名>/tree/dist`。也可以将 `dist` 替换为某次构建的完整提交 SHA 来固定版本。
4. 打开站点首页，核对节点和实时数据。右上角的后台入口始终指向该 Worker 的 `/admin#/admin`。回退时可在内置后台换回之前的主题地址。

同域模式读取当前页面的 origin。站点标题、偏好深浅色、语言、线路名称、主题参数和连接时限来自首次配置。Worker 在返回 HTML 时插入后台的桌面及移动背景、自定义 head 和脚本。请只启用自己信任的主题及脚本。

## 独立静态站与 GitHub Pages

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 添加需要的 Secrets。相同变量可放在未纳入版本管理的 `.env.local` 供本地开发使用。构建写入 HTML 的值可被访客读取，只能填写可公开的地址和外观参数。切勿填入 JWT、密码或 Turnstile 私钥。

| 变量 | 说明 |
| --- | --- |
| `API_BASE` | 独立托管时填写 Worker 的 HTTPS origin。多站用英文逗号分隔，首个为主站。留空使用同域。 |
| `TITLE` | 后台站点标题为空时使用的标题。 |
| `BACKGROUND_IMAGE` | 静态站的公开 HTTPS 背景图地址，或已存在于成品中的 `./assets/` 相对路径。 |
| `CSP_API` | 可额外连接的 HTTPS origin，逗号分隔。构建会加入相应的 WSS 地址。 |
| `CSP_STATIC` | 额外可信静态资源的 HTTPS origin，逗号分隔。仅填写实际需要的源。 |

- 在仓库 **Settings → Actions → General** 允许工作流写入。工作流声明了 `contents: write` 和 `pages: write`。首次构建生成分支后，在 **Settings → Pages** 选择 **Deploy from a branch → dist → / (root)** 并保存。
- 触发构建的源码提交说明会完整保留在对应的产物提交中。工作流按顺序追加构建，禁止强制推送。使用内置令牌推送后，工作流会在 Pages 已选中 `dist` 根目录时额外[请求一次 Pages 构建](https://docs.github.com/en/rest/pages/pages#request-a-github-pages-build)。[GitHub Pages 发布源说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
- **每个 Worker 均需配置 `CORS_ALLOWED_ORIGINS`**，填写访问主题的前端纯 origin，多个地址用英文逗号分隔。保留协议、主机、必要的端口，去掉仓库路径、末尾斜杠、查询参数和哈希。开启 Turnstile 时，还要允许实际的前端域名。
- 独立静态托管仍从后台读取标题、语言及颜色偏好。CF 探针 2.8.7 通过 Worker HTML 注入的自定义 head、脚本及背景不会随配置 JSON 返回。独立站可使用 `BACKGROUND_IMAGE`，需要完整后台外观时请选择同域方式。
- 浏览器按 origin 隔离存储。跨域私有站的前端必须已有该 Worker 签发的有效登录态。仅在另一域打开后台登录，无法将该域的本地存储自动同步到静态站。主题不提供自建登录页，也不在站点间转发主站凭证。

## 本地开发

使用 Node.js 22.12 以上版本，工作流使用 Node.js 24。先执行 `npm ci`。开发时在 `.env.local` 配置 `API_BASE`，并将开发服务器实际的 origin 加入对应 Worker 的跨域白名单。仅本机回环地址允许 HTTP。

```sh
npm run dev
```

验收前依次执行以下命令。

```sh
npm run check
npm test
npm run build
npm run test:browser
```

浏览器测试启动隔离的本机站点和 WebSocket，默认使用本机 Chrome。可设置 `WEBKIT_PATH` 指向与 Playwright 匹配的 WebKit 可执行文件。测试数据和测试服务器均不打入成品。使用 `npm run preview` 查看构建结果时也需可用的 CF 后端。直接双击 HTML 无法运行探针。

## 运行约定

- 首页路由为 `/#/`，详情为 `/#/server/:id`。多站中从第二个站点起使用 `?site=序号` 区分相同 ID。站点独立加载配置、保存偏好及管理订阅。首页使用主站外观，详情使用节点所属站点外观。
- 设置修改后自动保存。登录用户的偏好写入该站点的 `theme_options.terminator`，保留其他键。这是站点范围的默认值。访客只在本机保存覆盖项。访客重置后恢复站点设置，登录用户重置会将该主题恢复为内置默认值。
- 支持简体中文、繁體中文、英语、日语、印尼语、法语和西班牙语。后台设为自动时跟随浏览器。图表、事件和日期按北京时间显示。
- 三网卡片默认自动选择前四条可用线路。「全部」与「自选」支持后端提供的全部八条线路，可拖动排序。无窗口数据或后台关闭三网小图时，不补拉历史。未采样、超时和零值分别处理。
- 地球和地图按 `region` 对应的地区中心点标注，位置仅供参考。同位置节点可展开选择。自动避让时离线节点优先。事件记录仅包含当前页面会话中观测到的状态变化。
- 流量按后端统计周期和原始字节数展示。每月 1 日重置时显示本月流量，其他周期显示本期流量。费用按原币种分别合计，月均支出按 30 天估算，剩余价值依据到期日与付费周期估算。主要货币只影响排序，不请求汇率。
- 详情默认显示最近 10 分钟的资源、Ping 和丢包数据。访客可选择到 24 小时，登录后还可查看 2、4、7 天。查看其他时间范围时保留历史快照，实时指标仍通过该节点的 WebSocket 更新。

## 请求与鉴权

| 入口 | 请求约束 |
| --- | --- |
| `GET /api/config` | 每个后端在一次页面生命周期内读取一次。仅首次需要 Turnstile 验证或凭证失效时，使用验证令牌额外兑换一次可复用凭证。并发验证共用同一任务。 |
| `GET /api/servers` | 首次进入首页读取一次。返回首页、搜索、排序、切换视图都复用原列表。 |
| `GET /api/server` | 进入详情按 ID 读取当前快照。 |
| `GET /api/history/all` | 进入详情时读取一次，之后只在用户切换时间范围时读取。资源和网络曲线共用数据。 |
| `/api/ws` | 首页使用 `subscribe=all` 并发送本站 ID，独立详情只订阅单 ID。按字段合并增量样本，所有站点共用每秒最多一次的界面更新。 |
| `POST /api/theme_options` | 登录后仅在修改主题设置时提交 JSON 对象，连续操作会合并。 |

页面隐藏时关闭连接，恢复可见时只补当前页的快照后再连接，历史保持原样。连接异常时延迟从 1 秒逐步倍增，上限 30 秒，最多尝试 6 次。后台设置正数连接时限后，到期需要用户明确继续。选择暂停后可查看详情，不会自动重连。

HTTP 使用 Bearer 登录凭证。同域 WebSocket 使用内置后台的登录 Cookie，跨域才使用对应站点的登录令牌参数。主站读取 `jwt_token`，额外站点按 origin 隔离。请避免在日志中保留带查询参数的 WebSocket 地址。401 会清理对应登录态并进入内置后台。Turnstile 关闭时没有验证组件或验证请求头，启用时复用验证凭证。403 后最多自动重验一次，失败后等待手动操作。

测试范围见 [验证记录](VALIDATION.md)。素材来源与许可在 [licenses](licenses/) 及成品 `assets/NOTICE.txt` 中。
