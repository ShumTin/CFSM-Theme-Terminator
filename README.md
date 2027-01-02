<h1 align="center"><img src="src/assets/sun.svg" width="34" alt=""> Terminator</h1>

<p align="center">
  晨昏线 · <a href="https://github.com/huilang-me/CF-Server-Monitor">CF-Server-Monitor</a> 第三方主题<br>
  交互式地球与世界地图 · 多站点汇总 · 分线路延迟与丢包
</p>

<p align="center">
  <a href="#快速安装">安装</a> ·
  <a href="#界面预览">预览</a> ·
  <a href="#使用指南">使用指南</a> ·
  <a href="#节点位置">节点位置</a> ·
  <a href="#排查延迟波动">延迟与丢包</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="#自行部署">部署</a> ·
  <a href="CHANGELOG.md">更新日志</a>
</p>

[![深色首页，左侧为访客欢迎栏与总览，右侧为夜景地球，下方是六条线路的延迟色块](docs/preview/globe.png)](docs/preview/globe.png)

## 快速安装

已有 CF-Server-Monitor 站点时，直接在探针后台打开 **主题商店 → 自定义主题 URL**，粘贴以下地址。

```text
https://github.com/ShumTin/CFSM-Theme-Terminator/tree/dist
```

点击 **预览**，确认节点和图表显示正常后，选择 **应用自定义**。无需单独部署前端。需要汇总多个探针站点时，请看[自行部署](#自行部署)。

### 更新与回退

本文介绍当前源码的功能。安装时请用 `dist` 分支或该分支的提交 ID。`main` 存放源码，新功能要等构建发布后才会出现在 `dist` 中。

- **跟随更新**　保留上面的 `dist` 地址。新版发布后，[分支资源缓存](https://github.com/huilang-me/CF-Server-Monitor/blob/main/API.md#L1029-L1040)最长约 1 小时。
- **固定版本或回退**　从 [dist 版本记录](https://github.com/ShumTin/CFSM-Theme-Terminator/commits/dist/) 复制目标版本的完整 40 位提交 ID，替换地址末尾的 `dist`，重新预览并应用。
- **恢复默认主题**　在主题商店的「当前主题」中点击 **切换回默认主题**。首页打不开时，可直接访问本站的 `/admin#/admin` 进入后台。

## 界面预览

截图使用示例节点和访客数据，点击可查看原图。桌面首页示例开启了标签常显和六条延迟线路。顶部标语默认隐藏，浅色首页和手机首页展示了管理员[保存标语](#调整首页与外观)后的效果。

| 浅色首页与曲线 | 地图与节点列表 |
| :---: | :---: |
| [![浅色首页，站名右侧显示标语，下方是多线路延迟曲线](docs/preview/day.png)](docs/preview/day.png) | [![世界地图与节点列表](docs/preview/map.png)](docs/preview/map.png) |
| **系统资源** | **延迟与丢包** |
| [![八项系统资源历史图表](docs/preview/resources.png)](docs/preview/resources.png) | [![各线路的 Ping 曲线与独立丢包条](docs/preview/ping.png)](docs/preview/ping.png) |

<details>
<summary>手机端预览 · 单列延迟与管理员显示设置</summary>

<p align="center">
  <a href="docs/preview/mobile.png"><img src="docs/preview/mobile.png" width="40%" alt="手机端首页，标语紧贴站名下方，节点卡片的三条线路自动排成单列"></a>
  <a href="docs/preview/settings.png"><img src="docs/preview/settings.png" width="37%" alt="手机端管理员显示设置，顶部标语留空，下方可管理节点位置、延迟样式和线路顺序"></a>
</p>

</details>

## 使用指南

| 操作 | 入口 |
| --- | --- |
| [切换视图](#地球与地图) | 点击节点分布区右上角的地球或地图图标 |
| [修改位置](#节点位置) | 主站管理员打开 **显示设置 → 管理节点位置**，或在节点详情页点 **修改位置** |
| [地区筛选](#从总览找到节点) | 点击节点分组旁的 **地区**，可跨洲多选 |
| [选择线路](#三网延迟) | 进入 **显示设置 → 三网延迟 → 显示线路**，选择要展示的线路并调整顺序 |
| [排查延迟](#排查延迟波动) | 点卡片上的线路名看单条线路，点曲线图对比全部线路的延迟与丢包 |
| [调整外观](#调整首页与外观) | 点页面右上角的滑杆图标打开 **显示设置**，在探针后台设置[壁纸](#壁纸与透明度) |
| 返回顶部 | 向下滚动后，点右下角的 ↑ 回到当前页面顶部，保留筛选条件 |

### 地球与地图

首次连接时，页面会等节点列表加载完成，再显示已选视图。页面加载完成后，浏览器会在空闲时预加载当前主题下另一种视图的贴图。提前切换会复用正在下载的资源。

地球可以拖动、缩放和恢复初始视角。点击地图图标，眼前的半球会直接展开成世界地图，节点随陆地移动。切回地球时会合拢到原来的视角，途中再点可以反向播放。系统开启「减少动态效果」后会直接切换。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/preview/globe-map-light.webp">
    <img src="docs/preview/globe-map-dark.webp" width="100%" alt="半球展开成世界地图，节点随陆地移动，随后地图合拢回原来的地球视角">
  </picture><br>
  <a href="docs/preview/globe-map-dark.webp">深色动图</a> · <a href="docs/preview/globe-map-light.webp">浅色动图</a>
</p>

地图能同时查看全球节点，深色显示城市夜光，浅色显示日景地形。陆地不透明，海洋透出页面背景，地图区域没有额外的矩形遮罩。

**如何找到同一地区的某一台节点**

1. 点击带数字的圆点或标签，地球或地图会放大到对应地区。单台节点可直接点进详情。
2. 放大后点圆点或标签进入详情。节点较多时，点左上角的地区名打开完整列表，也可以切换地球和地图继续查看。
3. 点 **返回** 或按 <kbd>Esc</kbd> 回到总览。已知节点名称时，也可以直接点节点卡片右上角的定位图标，视图会定位并高亮该节点。

| 地球 · 同一地区的 6 台节点 | 地图 · 同一批节点的连线 |
| :---: | :---: |
| [![美国地区放大，洛杉矶的两台节点可分别点选](docs/preview/area-globe.png)](docs/preview/area-globe.png) | [![浅色地图放大，显示正常、资源预警和离线连线](docs/preview/area-map.png)](docs/preview/area-map.png) |

总览按国家或地区汇总，标记位于组内节点的平均坐标。相邻标记在屏幕上挤在一起时也会临时合并。放大后，每台节点按自己的经纬度显示。图中的两台洛杉矶节点共用同一坐标，圆点稍微错开，方便分别点击，保存的坐标不变。

**地图连线表示什么**

地图默认按屏幕距离就近连接标记，无需先选中节点。例如，图上有 6 个标记时，地图会用 5 条线把它们连起来。连线只示意节点分布和状态，不代表实际网络路由。查看实测延迟与丢包请打开 [Ping 图表](#排查延迟波动)。

| 线条 | 含义 |
| --- | --- |
| 蓝色实线 | 两端节点在线，资源占用未触发预警 |
| 橙色实线 | 任一端有节点的 CPU、内存或磁盘占用达到 80% |
| 红色虚线 | 任一端有节点离线，优先于资源预警，流光停止 |

<details>
<summary>标签、地球自转和重合节点的排列</summary>

- **节点标签**　在 **显示设置 → 节点分布** 中选择「悬停」「自动避让」或「常显」。支持悬停的设备默认悬停或键盘聚焦时显示标签，触屏设备默认自动避让。放大地区后自动避让，优先显示离线节点，空间不足时保留圆点。
- **地球自转**　可在同一处关闭。鼠标拖动后，指针留在球面或标签上时暂停自转，移开后恢复。触屏抬手约 0.8 秒后恢复。要滚动页面，可以从球面两侧的空白处滑动。
- **坐标重合**　经纬度分别按 0.2° 取整，落在同一位置的节点在放大视图中围绕原位置排成圆环，超过 8 台时分成多圈。

</details>

### 节点位置

**主站管理员登录后**可以在前台修改公开节点的位置。地球和地图共用这份配置，无需修改节点名称或标签。保存后访客也能看到，请只填写愿意公开的位置。

| 批量修改 · 首页右上角滑杆 → 管理节点位置 | 单台修改 · 节点详情右上角 → 修改位置 |
| :---: | :---: |
| [![首页依次点击显示设置、管理节点位置](docs/preview/position-settings-dark.png)](docs/preview/position-settings-dark.png) | [![节点详情页中与全部节点同一行的修改位置按钮](docs/preview/position-detail-light.png)](docs/preview/position-detail-light.png) |

1. **选择节点及其所在的国家或地区**。从详情页进入时，当前节点已选中。
2. **搜索城市或输入坐标**。支持中文名、英文名和常用机房缩写，如「洛杉矶」、`Los Angeles`、`LAX`。知道具体位置时可填十进制经纬度，点 **使用坐标** 预览。
3. **保存并应用**。修改多台时，切换节点继续编辑，最后一起保存。保存成功后可以继续编辑，点击弹窗外部会保留弹窗。关闭或取消只放弃尚未保存的修改。要撤销某台的手动位置，选中它，点 **恢复自动** 后再保存。

坐标按 **纬度、经度** 的顺序填写。例如香港的 `22.30,114.17` 表示北纬 22.30°、东经 114.17°。纬度范围为 −90 到 90，经度范围为 −180 到 180。南纬、西经填负数，例如洛杉矶的经度约为 `-118.24`。选城市得到的是城市参考点，无法据此确定机房的精确位置。

<details>
<summary>查看位置编辑器 · 手填坐标与搜索城市</summary>

| 手填香港坐标 | 搜索并选择洛杉矶 |
| :---: | :---: |
| [![深色位置编辑器，输入纬度 22.30 和经度 114.17](docs/preview/position-editor-dark.png)](docs/preview/position-editor-dark.png) | [![浅色位置编辑器，搜索洛杉矶并预览所选城市](docs/preview/position-editor-light.png)](docs/preview/position-editor-light.png) |

</details>

**自动定位的顺序**

手动位置优先。没有手动位置或选择「恢复自动」后，主题会在浏览器本地查找位置，不向第三方提交服务器 IP。

1. 从节点名称、标签、分组和备注中查找指定的城市，如 `city:东京`。
2. 查找指定的经纬度，如 `loc:34.05,-118.24`。城市和坐标任选一种即可。
3. 识别这些字段里的城市名或机房缩写，如 `San Jose`、`SJC`。
4. 找不到城市时，使用国家或地区中心。仍无法定位时，节点保留在列表中。

<details>
<summary>高级配置 · 指定连线中心、兼容 Timefall 和区分多站点节点</summary>

位置编辑器会写入主站的 `theme_options.terminator.custom_coordinates`。以下示例展示 `theme_options` 中与地图有关的字段，手动合并时请保留已有的其他设置。

```json
{
  "terminator": {
    "hub_location": "22.30,114.17",
    "custom_coordinates": {
      "node-1": [35.69, 139.69],
      "node-2": "大阪",
      "1:node-1": { "cc": "US", "lat": 34.0522, "lng": -118.2437 }
    }
  }
}
```

- `hub_location` 只影响地图总览。指定后从该坐标分别连向各个标记，留空、坐标无效或放大到地区时使用就近连接。
- `custom_coordinates` 接受对象或对应的 JSON 字符串。未设置时兼容读取 `theme_options.timefall.custom_coordinates`。节点 ID 优先于完整名称。
- 多站点以 `API_BASE` 的顺序从 0 开始编号。主站的 `站点序号:节点ID` 优先于所属站点的配置，例如 `1:node-1` 指第二个站点的 `node-1`。调整站点顺序后请核对这些键。
- 恢复自动时，如果仍有同名配置或所属站点的手动位置，编辑器会为当前节点写入 `null`，避免影响其他节点。

</details>

### 从总览找到节点

- **组合筛选**　点总览的在线数字或「离线」，再点一次取消。可叠加分组、地区和搜索条件。地球与地图会淡化未命中的标记。
- **地区**　按洲浏览或搜索地区名称、代码。点选或取消地区，卡片和列表会立即更新。可跨洲多选，属于任一所选地区的节点都会保留。关闭弹层或按 <kbd>Esc</kbd> 会保留选择。点 **清空** 只清除地区条件。
- **搜索**　按 <kbd>/</kbd> 聚焦搜索框，只匹配节点名称，忽略大小写。用空格分隔多个关键词时，名称需包含所有关键词。例如输入 `HK LXC` 可找到 `HK_01_LXC`。按 <kbd>Esc</kbd> 清空。
- **排序和列表**　可按名称、状态、资源占用、网速、延迟、流量或到期日排序。列表的延迟列先显示前 4 条线路，`+2` 表示还有两条。悬停查看全部已选线路，点击进入第一条线路的 Ping 详情。
- **流量与到期**　「流量预警」筛出已用流量达到配额 80% 的节点。「即将到期」包括 7 天内到期和已过期的节点。点击总览的「最近到期」进入对应节点。

### 三网延迟

打开 **显示设置 → 三网延迟**，选择首页卡片的展示方式。

| 延迟样式 | 如何查看 |
| --- | --- |
| 色块 | 每格代表一次采样，悬停查看时间、延迟和丢包率 |
| 曲线 | 多条线路共用一张图，移动鼠标或聚焦后按左右方向键，对比同一时刻的读数 |
| 数值 | 只显示线路名称和当前读数，便于在一屏内查看更多节点 |

**显示线路** 默认选取每个节点前 4 条可用线路。「全部」最多显示 8 条，「自选」可逐条勾选。拖动手柄或聚焦手柄后按方向键调整顺序。取消全部勾选后，首页隐藏延迟，详情页的 Ping 仍可查看。

**延迟排列** 默认按每张卡片实际显示的线路数调整。1～3 条用单列，4 条及以上用双列，按从左到右、从上到下的顺序排列。4 条排成两行，6 条排成三行。单列和双列卡片并排时，色块都显示在线路名下方，方便逐行对比。也可以固定列数。曲线模式下，列数只影响图例。

### 排查延迟波动

[浅色首页](docs/preview/day.png)里，新加坡节点的「浙江联通」有一段延迟明显升高。可以用以下步骤判断哪些线路受影响，以及同一时段是否出现资源占用异常。

1. 找到一台在线节点，点卡片上的**线路名**查看单条线路，或点**曲线图**对比全部线路。也可以从节点详情切换到 **Ping**。
2. 在 [Ping 详情](docs/preview/ping.png)中，点击线路名可同时显示或隐藏对应曲线和丢包条。要单独对比两条线路，先点 **隐藏全部**，再点选这两条。
3. 打开 **丢包条**，每行对应一条线路，同一列对应同一批采样。悬停查看时间和丢包率。多次采样合并为一格时显示最高丢包率，其中有超时则优先显示超时。
4. 切到 [资源](docs/preview/resources.png)，对照同一时段的 CPU、内存、网络、负载、磁盘、磁盘 I/O、连接数和进程数。

| 丢包条颜色 | 采样结果 |
| --- | --- |
| 绿色 | 丢包率为 0% |
| 橙色 | 丢包率大于 0% 且低于 50% |
| 红色 | 丢包率 ≥ 50%，或探测超时 |
| 灰色 | 没有丢包采样，无法判断是否丢包 |

**削峰** 用附近采样的中位数平滑突出的高峰，悬停仍可查看原始读数。**断点连线** 可跨过空值连接曲线。两项都只调整绘图，排查尖峰和中断时建议保持关闭。

**实时** 显示最近 10 分钟。访客还可选 30 分钟、1 小时、6 小时、12 小时或 1 天，登录后可再选 2 天、4 天或 7 天。图表时间按北京时间显示。

### 调整首页与外观

点击页面右上角的滑杆图标打开 **显示设置**。除顶部标语外，面板内的修改可立即预览，点击底部的 **保存** 后生效，保存失败可在原处重试。关闭面板会保留草稿，刷新页面会丢弃未保存的修改。[节点位置](#节点位置)需要单独点击 **保存并应用**。

面板外的深浅色、地球与地图、卡片与列表快捷按钮会立即保存当前选项，其他未确认的修改仍保留在草稿里。

| 身份 | 保存外观后 | 点击「重置」并保存后 |
| --- | --- | --- |
| 访客 | 仅保存在当前浏览器 | 清除本地偏好，重新跟随站点 |
| 管理员 | 同步为当前站点的默认设置 | 恢复主题内置默认值，保留已保存的节点位置和连线中心 |

- **字体风格**　默认使用「主题字体」。在「显示设置 → 字体风格」选择「系统字体」，站名、标语、正文、监控读数和图表刻度会立即改用当前设备的界面字体。点击 **保存** 保留选择。
- **顶部标语**　默认隐藏。管理员在「显示设置 → 顶部标语」中填写文字并保存成功后，标语会显示在站名右侧，窄屏下移至站名下方。使用「主题字体」时，标语采用小号宋体。清空并保存即可隐藏。访客仅查看，无法修改。
- **首页布局**　可单独隐藏总览、地球与地图、节点分组、搜索与排序。展开「总览项目」可分别控制在线数、最高占用、流量、费用和到期信息。「总览最高」可选 CPU、内存或带宽。
- **颜色模式**　可选深色、浅色或跟随站点。站点设为自动时跟随设备外观，也可在右上角快速切换深浅色。
- **语言与单位**　界面跟随站点语言，后台设为自动时跟随浏览器。支持简体中文、繁体中文、英语、日语、印尼语、法语和西班牙语。网速可切换为 Mbps 或 MB/s。

### 访客欢迎栏

首页总览顶部用英文向访客问好，显示系统、浏览器和可用的运营商信息。点击欢迎栏可查看**完整公网 IP**、所在地和日期。桌面端在欢迎栏下方展开详情，手机端从屏幕底部弹出。

欢迎栏首次进入可视区域时，浏览器会直接请求 IP.SB，服务方可见访客的公网 IP。请求不携带探针登录凭证或页面地址。查询失败时，主题会尝试通过本站的 Cloudflare Trace 获取 IP 和国家或地区。同一页面内重复展开不会再次查询。此查询只用于访客欢迎栏，节点定位使用本地城市表。

如需停用访客查询，在 **显示设置** 中关闭「显示访客卡片」即可。关闭「显示页首总览」时，欢迎栏也会隐藏。

### 壁纸与透明度

在探针后台 **设置 → 外观** 中，可分别设置「背景图片」和「手机背景图片」。浅色主题直接显示壁纸，建议搭配明亮的图片。深色主题保留总览区域的渐变，地图本身不额外压暗。两种主题的节点卡片都会在壁纸加载后变为半透明。未设置壁纸或图片加载失败时，页面使用默认背景。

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
<summary>为什么看不到「管理节点位置」或「修改位置」？</summary>

请先确认当前版本包含[位置编辑器](#节点位置)，并用主站管理员身份登录。有可编辑的公开节点时，首页「显示设置」中的「管理节点位置」会出现在「显示地球与地图」下方。访客看不到编辑入口，隐藏节点的详情页也没有编辑按钮。

</details>

<details>
<summary>为什么改了坐标，节点的国旗和地区筛选没有变化？</summary>

手动位置控制地球和地图上的落点与分组。节点卡片的国旗和「地区」筛选仍读取探针上报的地区。若总览上只看到一个带数字的标记，点开放大后再核对各台节点的位置。

</details>

<details>
<summary>标签中的延迟为什么和某一条线路不同？</summary>

单台节点的标签取首页已选线路中有效延迟读数的平均值。没有有效读数但有超时时显示「超时」。多个节点合并时，标签展示在线数和总数。要核对某一条线路，请打开对应的 Ping 详情。

</details>

<details>
<summary>在线节点为什么没有延迟数据？</summary>

先在探针后台的 **设置 → 显示选项** 打开「首页显示节点详情」，再确认主题的「显示三网延迟」已开启。将「显示线路」切回「自动」，排除自选线路全部取消或没有采样的情况。

开启三网延迟后，如果节点在所选线路上没有采样，卡片会在延迟区域显示 CPU 型号和内核版本。两项信息都缺失时，显示节点分组。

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

首页「月均支出」和「剩余价值」各显示两行，分别是同一笔总额折算成的人民币和美元金额。在 **显示设置 → 优先货币** 选择 CNY 或 USD，所选货币会立即排到第一行并放大，另一种货币显示在第二行。点击 **保存** 保留选择。

月均支出按 30 天折算，剩余价值按剩余天数估算。两行都使用全部参与统计的节点金额，合计后保留两位小数。节点卡片和详情页保留原币金额。

只有首页总览需要换算时，浏览器才会向 [Frankfurter](https://frankfurter.dev/) 获取美元基准汇率表。请求不包含节点、金额、登录凭证或页面路径，服务方可见访客的公网 IP。汇率按北京时间每日更新，优先使用当天获取的有效报价，个别币种缺失时用 7 天内的缓存补齐。仍缺少所需汇率时，只保留能完整计算的总额，并提示「汇率不可用」。

</details>

<details>
<summary>更新后为什么还是旧界面？</summary>

先看 [dist 版本记录](https://github.com/ShumTin/CFSM-Theme-Terminator/commits/dist/)，确认目标版本已经构建。后台主题地址末尾是提交 ID 时，需要手动[更换版本](#更新与回退)。末尾是 `dist` 时，可以等分支缓存过期，或用最新的 `dist` 提交 ID 预览。后台节点列表里的「刷新缓存」只更新节点数据。

</details>

## 自行部署

在探针后台直接安装时，主题默认请求当前站点。独立部署或汇总多个探针时，用 `API_BASE` 指定站点，地址之间用英文逗号分隔。

```dotenv
API_BASE=https://monitor.example.com,https://monitor-eu.example.com
```

第一个地址是主站。首页汇总各站节点，使用主站的外观和偏好。进入详情页后，外观跟随节点所属站点。[位置编辑器](#节点位置)始终将修改保存到主站，分站的节点配置保持原样。

<details>
<summary>通过 GitHub Pages 部署，支持多个探针站点</summary>

1. Fork 本仓库，在 **Actions** 中启用工作流。
2. 打开 **Settings → Secrets and variables → Actions**，新建仓库密钥 `API_BASE`，填写一个或多个 Worker 的 HTTPS 地址。只填上例等号右侧的内容，不带路径、查询参数或账号密码。
3. 在每个 Worker 的 [`CORS_ALLOWED_ORIGINS`](https://github.com/huilang-me/CF-Server-Monitor/blob/main/API.md#L197-L201) 中加入前端来源。例如页面地址是 `https://alice.github.io/CFSM-Theme-Terminator/`，只填 `https://alice.github.io`。如启用 Turnstile，也要允许前端主机名 `alice.github.io`。
4. 进入 [Actions → 构建 Terminator → Run workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)，从 `main` 运行。构建成功后仓库会出现 `dist` 分支。
5. 在 [Settings → Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) 中选择 **Deploy from a branch → dist → / (root)** 并保存。等待 Pages 发布完成后，打开站点检查节点列表和实时更新。

以下构建选项均为可选项，修改后需要重新构建。**所有注入前端的值都会公开**，包括以 Actions 密钥传入的站点地址。请勿填入令牌或带凭证的地址。

| 选项 | 用途 |
| --- | --- |
| `TITLE` | 站点没有配置标题时显示的备用标题 |
| `BACKGROUND_IMAGE` | 背景图的 HTTPS 地址或主题内的 `./assets/` 相对路径 |
| `CSP_API` | 额外允许的接口来源，多个来源用英文逗号分隔 |
| `CSP_STATIC` | 额外允许的静态资源来源，多个来源用英文逗号分隔 |

</details>

<details>
<summary>本地开发与构建</summary>

需要 Node.js 22.12 或以上版本，建议与工作流一致使用 Node.js 24。克隆仓库并进入项目目录，在根目录创建 `.env.local`，填入测试站点地址。

```dotenv
API_BASE=https://monitor.example.com
```

将本地开发地址（默认 `http://localhost:5173`）加入测试站点的 `CORS_ALLOWED_ORIGINS`，然后安装依赖并启动开发服务器。

```sh
npm ci
npm run dev
```

提交前运行类型检查和生产构建。使用 `npm run preview` 查看构建结果时，也要允许对应的本地来源，默认是 `http://localhost:4173`。

```sh
npm run check
npm run build
npm run preview
```

构建结果位于 `dist/`。推送到 `main` 或 `master` 后，[GitHub Actions](.github/workflows/dist.yml) 会运行类型检查、构建并向 `dist` 分支追加产物。

仓库已包含[城市表](src/assets/cities.json)，日常开发和构建无需下载定位数据。仅在更新城市表时，下载并解压 [GeoNames 的 cities500.zip](https://download.geonames.org/export/dump/)，然后从项目根目录运行以下命令。脚本会重新生成 `src/assets/cities.json`，请核对差异。

```sh
node scripts/build-cities.mjs cities500.txt
```

</details>

## 许可与致谢

主题代码采用 [MIT 许可](LICENSE)。使用中遇到问题，欢迎[提交 Issue](https://github.com/ShumTin/CFSM-Theme-Terminator/issues)，附上探针版本、主题版本和复现步骤。分享截图前请遮住公网 IP 等隐私信息。

- [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) 提供监控服务与[主题开发文档](https://github.com/huilang-me/CF-Server-Monitor/blob/main/theme-develop.md)。
- 界面与交互参考 [Glyphscape](https://github.com/Sa3ura/cfsm-theme-glyphscape)、[LuminaPlus](https://github.com/volcano-1025/CFSM-Theme-LuminaPlus)、[Glassmorphism](https://github.com/Gongsc/Theme-Glassmorphism)。
- 城市表取自 [GeoNames cities500](https://download.geonames.org/export/dump/)，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。[生成脚本](scripts/build-cities.mjs)筛选城市及别名，补充常用机房缩写，经纬度保留至小数点后四位。
- 地球与地图贴图改编自 [Solar System Scope](https://www.solarsystemscope.com/textures/)，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。海岸线与地区数据来自 [Natural Earth](https://www.naturalearthdata.com/) 和 [mledoze/countries](https://github.com/mledoze/countries)。[完整第三方声明](https://github.com/ShumTin/CFSM-Theme-Terminator/blob/dist/assets/NOTICE.txt)

## 友情链接

- [NS主页1](https://www.nodeseek.com/space/62619#/general)
- [NS主页2](https://www.nodeseek.com/space/54916#/general)
- [Linux do主页](https://linux.do/u/shum_elli/summary)
- [NodeSeek](https://www.nodeseek.com/)
- [LINUX DO](https://linux.do/)
