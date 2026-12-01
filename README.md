# dsh-plugin-tuba-toolbox

在 Windows 的 DeepSeek Harness（DSH）对话中使用本机图吧工具箱。插件会查找已安装的工具、启动桌面程序，并把支持的硬件诊断结果返回对话。

## 安装

1. 在 Windows 上安装图吧工具箱。本版本从 `C:\图吧工具箱` 查找工具，优先选择名称为 `图吧工具箱` 加版本数字的最新子目录，其下需要有 `tools` 目录。已在图吧工具箱 202608 上验证。
2. 克隆或下载本仓库，或解压发布包。选择含 `package.json` 和 `cordis.patch.yml` 的目录。
3. 在 DSH 的插件管理页选择「添加插件」，安装上述本地目录并启用。保留安装目录，DSH 会链接到它。使用的是本地插件标识 `@local/tuba-toolbox`，版本 1.1.0。

插件包只包含 DSH 接入代码和图标。各硬件工具由用户安装的图吧工具箱提供。

## 功能和用法

| 对话示例 | 工具入口 | 结果 |
| --- | --- | --- |
| 用图吧找 HWiNFO，或列出硬盘工具 | `tuba_list` | 按名称或分类检索并返回可用于启动的完整 ID。省略 `query` 可列出全部。 |
| 用图吧打开 HWiNFO64 | `tuba_open` | 传入检索到的 `id`，在桌面启动程序，返回进程 ID。后续交互在该程序窗口进行。 |
| 用图吧做一次 CPU 快测 | `tuba_linpack` | 调用 LinX 的 Intel LINPACK，8 线程、6000 阶矩阵、8 轮，返回校验结果和日志路径。 |
| 用图吧查看电池信息 | `tuba_report` 的 `battery` | 调用 BatteryInfoView 导出可读的电池信息。 |
| 用图吧整理蓝屏记录 | `tuba_report` 的 `bluescreen` | 调用 BlueScreenView 导出 Windows 小型转储摘要。请在 Windows UAC 弹窗中授权。报告适合核对时间和停止码，判断根因还需结合调用栈。 |
| 用图吧测系统临时盘顺序读取速度 | `tuba_report` 的 `disk_read` | 在 Windows 临时目录创建独立的 32 MiB 文件，通过 DiskSpd 执行 5 秒、1 MiB 块、单线程顺序读取，结束后删除测试文件。 |

## 报告和权限

运行诊断或启动程序时，DSH 可显示授权提示。自动诊断返回摘要和临时目录里的报告路径。预览较长时可打开完整报告。部分桌面工具另有 Windows 权限要求。磁盘结果反映这组短测参数下的读速，CPU 快测通过也不能排除间歇性故障。
