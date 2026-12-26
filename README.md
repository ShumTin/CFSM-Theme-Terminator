<h1 align="center"><img src="src/assets/sun.svg" width="34" alt=""> Terminator</h1>

<p align="center">
  晨昏线 · <a href="https://github.com/huilang-me/CF-Server-Monitor">CF-Server-Monitor</a> 第三方主题<br>
  交互式地球与地图 · 多线路延迟对比
</p>

<p align="center">
  <a href="#快速安装">安装</a> ·
  <a href="#界面预览">预览</a> ·
  <a href="#使用指南">使用指南</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="#自行部署">部署</a>
</p>

[![深色首页，左侧为访客欢迎栏与总览，右侧为夜景地球，下方是六条线路的延迟色块](docs/preview/globe.png)](docs/preview/globe.png)

## 快速安装

在 CF 探针后台打开 **主题商店 → 自定义主题 URL**，粘贴下面的地址。

```text
https://github.com/ShumTin/CFSM-Theme-Terminator/tree/dist
```

点击 **预览**，确认节点和图表显示正常后，选择 **应用自定义**。主题直接使用现有探针的数据，无需自行构建或单独部署前端。

### 更新与回退

- **跟随更新**　保留上面的 `dist` 地址。探针会缓存分支资源约 1 小时，缓存过期后重新打开页面即可获取新版。
- **固定版本或回退**　打开 [dist 版本记录](https://github.com/ShumTin/CFSM-Theme-Terminator/commits/dist/)，复制目标版本的完整 40 位提交 ID，替换地址末尾的 `dist`，再预览并应用。切回上面的分支地址即可恢复自动更新。
- **恢复默认主题**　在主题商店的「当前主题」中点击 **切换回默认主题**。如果首页打不开，可直接访问探针站点的 `/admin#/admin` 进入后台。

> 安装地址指向构建产物分支 `dist`。源码分支 `main` 的提交 ID 不能用于安装。

## 界面预览

截图中的节点和访客信息均为示例数据。点击图片可查看原图。

| 浅色首页与曲线 | 地图与节点列表 |
| :---: | :---: |
| [![浅色首页与多线路延迟曲线](docs/preview/day.png)](docs/preview/day.png) | [![世界地图与节点列表](docs/preview/map.png)](docs/preview/map.png) |
| **系统资源** | **延迟与丢包** |
| [![八项系统资源历史图表](docs/preview/resources.png)](docs/preview/resources.png) | [![多条 Ping 曲线与丢包时间条](docs/preview/ping.png)](docs/preview/ping.png) |

<details>
<summary>手机端预览 · 单列延迟与显示设置</summary>

<p align="center">
  <a href="docs/preview/mobile.png"><img src="docs/preview/mobile.png" width="40%" alt="手机端首页，节点卡片的三条线路自动排成单列"></a>
  <a href="docs/preview/settings.png"><img src="docs/preview/settings.png" width="40%" alt="手机端显示设置，可选择延迟样式、排列方式和线路顺序"></a>
</p>

</details>

## 使用指南

### 地球与地图

地球默认自动旋转。拖动球面可以改变视角，切换到地图可以同时查看各地区的节点。位置按节点的国家或地区标注，仅供参考。

- **鼠标**　拖动后松开鼠标，指针留在球面或节点标签上时，地球保持静止。将指针移出即可恢复自转。
- **触屏**　抬手约 0.8 秒后恢复自转。从球面两侧的空白处上下滑动，可以直接滚动页面。
- **定位节点**　点击卡片右上角的定位图标，在地球或地图上找到该节点。点击标记进入详情，多个节点重合时可从列表中选择。

在 **显示设置 → 节点分布** 中可关闭「地球自动旋转」，也可切换节点标签的显示方式。

- **电脑端**　默认「悬停」，将鼠标移到节点上或用键盘聚焦即可查看标签。
- **手机端**　默认「自动避让」，优先显示离线节点。地球转动时标签尽量保持在节点的同一侧，附近空间不足时只显示圆点。

默认模式取决于主要输入设备是否支持悬停。手动选择「悬停」「自动避让」或「常显」后，优先使用已保存的设置。

### 从总览找到节点

- **快速筛选**　点击总览的在线数字或「离线」筛选节点，再点一次取消。也可以点击分组、流量预警和即将到期标签。
- **地区筛选**　点击分组右侧的「地区」，按洲浏览，或搜索地区名称和代码。可跨洲多选，点击「查看」应用。点击弹层外或按 Esc 放弃本次修改。要保留其他筛选条件，只需在弹层内点击「清空」再点「查看」。
- **搜索**　按 <kbd>/</kbd> 聚焦搜索框，输入 `香港 Debian` 同时匹配两个关键词，按 <kbd>Esc</kbd> 清空。即使卡片上简写为 `Debian 13 · amd64`，也能搜到节点上报的原始名称和架构，如 `GNU/Linux` 和 `x86_64`。
- **卡片与列表**　列表支持按资源占用、网速、延迟、流量或到期时间排序。延迟列先显示前 4 条线路，`+2` 表示还有两条，悬停可查看全部已选线路的读数。
- **流量与到期**　「流量预警」筛出已用流量达到配额 80% 的节点。「即将到期」包括 7 天内到期和已过期的节点。点击总览中的「最近到期」可直接查看对应节点。
- **事件记录**　右上角可查看本次打开页面后发生的上下线变化，点击记录进入节点详情。刷新页面后重新记录。

### 三网延迟

在右上角打开 **显示设置 → 三网延迟**，可切换三种样式。

- **色块**　每格代表一次采样。悬停查看采样时间、延迟和丢包率。
- **曲线**　多条线路共用一张图。移动鼠标，或聚焦图表后按左右方向键，对比同一时刻各条线路的延迟。
- **数值**　只显示线路名称和当前读数，适合在一屏内查看更多节点。

**显示线路** 默认选取每个节点前 4 条可用线路。选「全部」可显示最多 8 条，选「自选」可逐条勾选。拖动线路旁的手柄可调整顺序。取消全部勾选后，首页会记住这个选择并隐藏延迟，详情页的 Ping 仍可查看。

**延迟排列** 默认按每张卡片实际显示的线路数自动调整，1～3 条用单列，4 条及以上用双列。也可以固定为「单列」或「双列」。曲线模式下，列数只影响图例。

### 排查延迟波动

上方浅色预览中，新加坡节点的「浙江联通」有一段延迟明显升高。可以先对比线路，再检查节点资源。

1. 节点在线时，点击卡片上的**线路名**，单独查看该线路的 Ping。点击**曲线图**则可查看该节点的全部线路。
2. 在详情页点击线路名，叠加或隐藏曲线，查看其他线路是否同时升高。「丢包条」显示所选线路在各时段的最高丢包率。
3. 切到 **资源**，对照同一时段的 CPU、内存、网络、负载、磁盘、磁盘 I/O、连接数和进程数。

**实时**显示最近 10 分钟。访客最长可选 1 天，登录后还可选 2 天、4 天或 7 天。图表时间按北京时间显示。

### 调整首页与外观

右上角的 **显示设置** 会自动保存。**访客**修改的偏好只保存在当前浏览器，点击「重置」后重新跟随站点。**管理员**登录后，修改会成为本站的默认设置，点击「重置」则恢复 Terminator 的内置默认值。

- **首页布局**　可单独隐藏总览、地球与地图、节点分组、搜索与排序。展开「总览项目」能分别控制在线数、最高占用、流量、费用及到期信息。「总览最高」可在 CPU、内存和带宽之间切换。
- **颜色模式**　可选深色、浅色或跟随站点。站点设为自动时跟随设备外观，右上角也可快速切换深浅色。
- **语言与单位**　界面跟随站点语言，后台设为自动时跟随浏览器。支持简体中文、繁体中文、英语、日语、印尼语、法语和西班牙语。网速可切换为 Mbps 或 MB/s。

### 访客欢迎栏

首页总览顶部用英文向访客问好，显示系统、浏览器和可用的运营商信息。点击欢迎栏可查看**完整公网 IP**、所在地和日期。桌面端在欢迎栏下方展开详情，手机端从屏幕底部弹出。

欢迎栏首次进入可视区域时，浏览器会直接请求 IP.SB，服务方可见访客的公网 IP。请求不携带探针登录凭证或页面地址。查询失败时，主题会尝试通过本站的 Cloudflare Trace 获取 IP 和国家或地区。同一页面内重复展开不会再次查询。

如需停用访客查询，在 **显示设置** 中关闭「显示访客卡片」即可。关闭「显示页首总览」时，欢迎栏也会隐藏。

### 壁纸与透明度

在探针后台 **设置 → 外观** 中，可分别设置「背景图片」和「手机背景图片」。浅色主题直接显示壁纸，建议搭配明亮的图片。深色主题会为总览添加渐变遮罩。两种主题的节点卡片都会在壁纸加载后变为半透明。未设置壁纸或图片加载失败时，页面使用默认背景。

<details>
<summary>在后台单独调整卡片和遮罩的透明度</summary>

将下面的样式追加到后台「自定义 `<head>`」中。示例列出两种模式的默认值。卡片透明度可分别调整，总览文字背后和地球一侧的遮罩仅在深色模式下生效。百分比越大，透出的壁纸越少。

```html
<style>
  :root[data-theme="dark"] {
    --terminator-card-opacity: 66%;
    --terminator-overview-opacity: 60%;
    --terminator-sky-opacity: 20%;
  }

  :root[data-theme="light"] {
    --terminator-card-opacity: 74%;
  }
</style>
```

例如，深色模式下卡片文字看不清时，可将第一组的 `--terminator-card-opacity` 从 `66%` 提高到 `80%`。想让地球周围露出更多壁纸，可调低 `--terminator-sky-opacity`。

</details>

## 常见问题

<details>
<summary>在线节点为什么没有延迟数据？</summary>

先在探针后台的 **设置 → 显示选项** 打开「首页显示节点详情」，再确认主题的「显示三网延迟」已开启。将「显示线路」切回「自动」，排除自选线路全部取消或没有采样的情况。

卡片只展示探针提供的采样。未配置探测或暂时没有数据时，可在 **无三网卡片** 中选择「紧凑」收起空白、「补位」显示机器信息，或「占位」显示暂无采样。「自动」会根据当前筛选结果选择补位或紧凑。

</details>

<details>
<summary>地球自转时如何降低设备负载？</summary>

地球优先使用原生 WebGL 2 渲染，静止、自转和拖动时保持相同的渲染分辨率。自转最高每秒 30 帧，拖动最高每秒 60 帧，实际帧率会随设备性能调整。WebGL 2 不可用时，主题会自动切换到 Canvas 2D。

地球滚出可视区域或浏览器标签页进入后台后，自转会暂停。想减少持续绘制，可以关闭「地球自动旋转」或切换到地图。

</details>

<details>
<summary>出现「主题资源加载失败」时怎么排查？</summary>

这条提示只针对主题入口脚本和主样式表。先确认安装地址指向 `dist` 分支或该分支的提交，再打开浏览器开发者工具的「网络」面板，刷新页面，检查 `assets/` 下的 JS 和 CSS 是否加载成功。自行部署时，确保 `index.html` 和 `assets/` 来自同一次构建。

壁纸或图标加载失败时会使用默认背景或备用图标。如果看到「地球贴图加载失败」，请单独检查地球图片的请求。

</details>

<details>
<summary>本月流量和本期流量有什么区别？</summary>

在 **显示设置 → 总览项目** 勾选「本月流量」和「累计流量」。参与统计的节点都在每月 1 日重置时，总览显示「本月流量」。只要有节点采用其他重置日，就显示「本期流量」，各节点仍按自己的周期统计。

</details>

<details>
<summary>如何显示费用？币种会自动换算吗？</summary>

确认节点已填写价格、计费周期和到期日，后台 **设置 → 显示选项** 允许显示价格和到期时间，主题中也已打开 **显示节点价格与剩余**。总览里的「月均支出」和「剩余价值」可以分别开关。

月均支出按 30 天折算，剩余价值按剩余天数估算。不同币种分别汇总，优先货币只影响排列顺序。例如同时有人民币和美元账单时，选择 USD 会把美元金额排在前面。

</details>

<details>
<summary>更新后为什么还是旧界面？</summary>

先看后台保存的主题地址。若末尾是提交 ID，需要手动更换版本。若末尾是 `dist`，可以等[分支缓存](https://github.com/huilang-me/CF-Server-Monitor/blob/0a8b84e41e4c9b4d97b0bdfa35831e5f942c19b1/API.md#L1117)过期，或直接用最新的 `dist` 提交 ID 预览。后台节点列表里的「刷新缓存」只更新节点数据。

</details>

## 自行部署

需要独立部署前端、汇总多个探针站点或修改源码时，可以选择以下方式。

<details>
<summary>通过 GitHub Pages 部署，支持多个探针站点</summary>

1. Fork 本仓库，在 **Actions** 中启用工作流。
2. 打开 **Settings → Secrets and variables → Actions**，新建仓库密钥 `API_BASE`，填写 Worker 的 HTTPS 地址，例如 `https://monitor.example.com`。多个站点用英文逗号分隔，不带路径。
3. 在每个 Worker 的 `CORS_ALLOWED_ORIGINS` 中加入前端来源。例如页面地址是 `https://alice.github.io/CFSM-Theme-Terminator/`，只填 `https://alice.github.io`。如启用 Turnstile，也要允许前端主机名 `alice.github.io`。
4. 进入 [Actions → 构建 Terminator → Run workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)，从 `main` 运行。构建成功后仓库会出现 `dist` 分支。
5. 在 [Settings → Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) 中选择 **Deploy from a branch → dist → / (root)** 并保存。等待 Pages 发布完成后，打开站点检查节点列表和实时更新。

首页会汇总多个站点的节点，使用第一个站点的外观和偏好。进入节点详情后，使用该节点所属站点的设置。

还可设置备用站点标题 `TITLE`、背景图地址 `BACKGROUND_IMAGE`，以及额外允许的接口来源 `CSP_API` 和静态资源来源 `CSP_STATIC`。修改配置后重新运行构建。这些值会出现在公开页面中，请勿填入令牌或带凭证的地址。

</details>

<details>
<summary>本地开发与构建</summary>

建议使用与仓库工作流一致的 Node.js 24。克隆仓库并进入项目目录，在根目录创建 `.env.local`，填入测试站点地址。

```dotenv
API_BASE=https://monitor.example.com
```

将本地开发地址（默认 `http://localhost:5173`）加入测试站点的 `CORS_ALLOWED_ORIGINS`，然后安装依赖并启动开发服务器。

```sh
npm ci
npm run dev
```

提交前运行回归测试、类型检查和生产构建。使用 `npm run preview` 查看构建结果时，也要允许对应的本地来源，默认是 `http://localhost:4173`。

```sh
npm test
npm run check
npm run build
npm run preview
```

构建结果位于 `dist/`。推送到 `main` 后，[GitHub Actions](.github/workflows/dist.yml) 会自动构建，并把产物追加到 `dist` 分支。

</details>

## 许可与致谢

主题代码采用 [MIT 许可](LICENSE)。使用中遇到问题，欢迎[提交 Issue](https://github.com/ShumTin/CFSM-Theme-Terminator/issues)，附上探针版本、主题版本和复现步骤。分享截图前请遮住公网 IP 等隐私信息。

- [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) 提供监控服务与[主题开发文档](https://github.com/huilang-me/CF-Server-Monitor/blob/main/theme-develop.md)。
- 界面、交互参考 [Glyphscape](https://github.com/Sa3ura/cfsm-theme-glyphscape)、 [LuminaPlus](https://github.com/volcano-1025/CFSM-Theme-LuminaPlus)、 [Glassmorphism](https://github.com/Gongsc/Theme-Glassmorphism)。
- 地球贴图改编自 [Solar System Scope](https://www.solarsystemscope.com/textures/)，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。地图与地区数据来自 [Natural Earth](https://www.naturalearthdata.com/) 和 [mledoze/countries](https://github.com/mledoze/countries)。[完整第三方声明](https://github.com/ShumTin/CFSM-Theme-Terminator/blob/dist/assets/NOTICE.txt)
