<h1 align="center"><img src="src/assets/sun.svg" width="34" alt=""> Terminator</h1>

<p align="center">
  晨昏线 · 为 <a href="https://github.com/huilang-me/CF-Server-Monitor">CF Server Monitor</a> 设计的地球与地图主题，支持多线路延迟监控。
</p>

[![深色首页，地球标注各节点的在线状态，卡片展示资源用量和六条线路的延迟](docs/preview/globe.png)](docs/preview/globe.png)

## 安装

在 CF 探针后台打开 **主题商店 → 自定义主题 URL**，粘贴下面的地址，点击 **预览**，确认后选择 **应用自定义**。

```text
https://github.com/ShumTin/CFSM-Theme-Terminator/tree/dist
```

## 界面预览

| 浅色地球 | 地图与列表 |
| :---: | :---: |
| [![浅色首页，节点卡片以曲线显示各线路延迟](docs/preview/day.png)](docs/preview/day.png) | [![世界地图标注在线与离线节点，列表展示各节点资源用量](docs/preview/map.png)](docs/preview/map.png) |
| **系统资源** | **延迟与丢包** |
| [![CPU、内存、网络、负载、硬盘、磁盘 I/O、连接数与进程图表](docs/preview/resources.png)](docs/preview/resources.png) | [![六条线路的 Ping 曲线和丢包时间条](docs/preview/ping.png)](docs/preview/ping.png) |

<details>
<summary>手机端预览 · 首页与显示设置</summary>

<p align="center">
  <a href="docs/preview/mobile.png"><img src="docs/preview/mobile.png" width="34%" alt="手机端深色首页与节点卡片"></a>
  <a href="docs/preview/settings.png"><img src="docs/preview/settings.png" width="39%" alt="手机端浅色显示设置与线路排序"></a>
</p>

</details>

## 常用操作

- **查看节点**　地球默认自动旋转，支持拖动和缩放。点击节点标记可查看资源、延迟和丢包趋势。
- **筛选与排序**　点击总览中的「离线」只看离线节点，也可以按分组或地区筛选，按延迟、流量或到期时间排序。
- **自定义卡片**　在右上角的「显示设置」中选择延迟色块、曲线或数值，拖动调整线路顺序。设置会自动保存。
- **访客卡片**　首次展开时，浏览器会直接向 [IP.SB](https://ip.sb/api/) 查询自己的公网 IP、地区和网络运营商。可在「显示设置」中关闭。

<details>
<summary>使用自己的 GitHub Pages 部署</summary>

1. Fork 本仓库，在 **Settings → Secrets and variables → Actions** 中添加 `API_BASE`，填入 Worker 的 HTTPS 地址。多个站点用英文逗号分隔。
2. 在每个 Worker 的 `CORS_ALLOWED_ORIGINS` 中加入 Pages 的来源地址，只保留协议、域名和端口。若启用了 Turnstile，也要允许该前端域名。
3. 确保 Actions 有仓库写入权限，运行 **构建 Terminator**。在 **Settings → Pages** 选择 **Deploy from a branch → dist → / (root)** 并保存。

</details>

---

[MIT License](LICENSE) · 界面设计参考 [Glyphscape](https://github.com/Sa3ura/cfsm-theme-glyphscape) 和 [LuminaPlus](https://github.com/volcano-1025/CFSM-Theme-LuminaPlus) · 地球贴图改编自 [Solar System Scope](https://www.solarsystemscope.com/textures/)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）
