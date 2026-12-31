# 岗位对照与投递快照验证

基线为 `42abbf5`。本次改动未发布，样例全部使用本地构造的数据。

## 取舍和兼容性

1. **优先保护投递快照。** 旧 Android 编辑器为已有投递选择简历后会启动 900 ms 自动保存，且未限制「已打开」阶段。现在只有用户点击「保存」才会固定所选简历。求职助手新增投递时，即使取消了简历关联，也需要主动保存。已保存、没有待绑定简历的普通编辑继续自动保存。新增日程前必须已有投递 ID。
2. **其次处理跨端误读。** 桌面与手机共用同一个求职助手组件。原实现先按边界匹配，再用子串搜索定位片段，两者可能指向不同位置。现在直接用匹配位置截取两端原文，忽略单独成行的简历图片标记。一次列表计算内复用简历命中结果，切换简历或重新筛选后重新计算。保存后按收藏 ID 恢复详情，独立于列表的去重及筛选。
3. **保持原有数据格式。** Android 复用 Store 的规范链接查询。新增时在保存锁内再次检查重复，并在同一锁内核对投递与所选简历的更新时间。选择时记录的 `_resumeUpdatedAt` 只用于编辑请求，不写入实体或 WebDAV。兼容缺少该字段的旧请求，旧请求没有这项版本检查。原有快照、时间线及未知字段由原生层保留。没有迁移、清理历史记录或修改同步协议。更新时间相同的内容替换无法靠时间戳区分。

## 可复核的单例

在 `tests/android/JobFlow.Tests.mjs` 的 `markerCase` 中，职位名为 `Java Git`，项目正文由 `JavaScript`、80 次“开发”、`维护 Java 服务` 和单独一行 `![图片](resume-image:git)` 组成。用同一输入分别运行基线和当前的 `evidence` 得到以下结果。

| 版本 | Java 片段 | Git | 覆盖率 |
| --- | --- | --- | --- |
| 42abbf5 | 从 JavaScript 开始，截掉了后面的 Java | 命中图片 ID | 2/2，100% |
| 当前分支 | 包含“维护 Java 服务” | 未提及 | 1/2，50% |

该结果仅说明此边界用例得到修复。词表覆盖率不能推断简历质量、否定语义、技能水平或录用概率。没有测量真实岗位样本的准确率。

## Linux 复现

需要 Bash、Java 21（含 jdk.compiler 模块）、Node.js 20+、Playwright 和 Chromium。以下安装步骤需要网络，测试页面只访问被拦截的本地资源。可复用已有 Playwright 和 Chromium，跳过相应安装步骤。浏览器测试依赖放在 artifacts 下，避免改动客户端依赖。

```bash
npm ci --prefix client-android --no-audit --no-fund
npm install --prefix artifacts/jobflow/tools --no-audit --no-fund playwright@1.62.1
export NODE_PATH="$PWD/artifacts/jobflow/tools/node_modules"
# 有可执行的 Chromium 时设 CHROMIUM_PATH 指向它，否则安装 Playwright 配套浏览器
"$NODE_PATH/.bin/playwright" install chromium
bash scripts/test-job-flow.sh
```

云端使用 Node 24.24.0、OpenJDK 21.0.13.1、Playwright 1.62.1。系统 Chromium 启动器缺少可执行文件，改用临时安装的 `@sparticuz/chromium@158.0.1`，运行 `CHROMIUM_PATH=/tmp/chromium bash scripts/test-job-flow.sh`。实际浏览器版本为 158.0.8127.0。脚本退出码为 0。

| 实测层次 | 通过的检查 |
| --- | --- |
| Node 与前端打包 | JobFlow、SyncDialog、CaptureScript，Android 应用及验收脚本的语法检查，build:vendor |
| Java 主机 | 11 个后端测试类和 MobileHttpRetryTests，含 WorkflowTest 的 50 项检查、ScheduleTest 的 15 项本地 HTTP 检查、SyncStoreTest、模板目录与 Word 内存边界 |
| 桌面 HTML，1024 px 宽 | Chromium 加载实际 Miuix/index.html 与共用包，模拟 WebView2 消息。开启未记录筛选，查看对照，编辑草稿，点击记录，注入保存后列表，核对详情、跟进 ID 和返回列表后的筛选结果 |
| 手机 HTML，390 px 宽 | 加载实际 assets/index.html 和 app.js，模拟启动设置与系统栏。通过 MobileInterop 将数据请求送入真实 MobileApi 和临时 Store。验证证据、返回放弃、日程保护、简历变动后拒绝、重选保存、日程关联、等待 1200 ms、刷新恢复草稿、已打开阶段拒绝与取消关联 |
| 本地同步导入 | 对合成快照移除源简历及其历史，加入未知扩展，再执行导入与跟进保存。核对固定快照、时间线、扩展字段、日程关联及过期修改拒绝。另测规范链接查询和重复投递拒绝 |

## 待实测

宿主 JVM 使用仓库的共享 Java 源码，未走 Android 打包时的源码转换和系统桥接。尚需在 Windows 真机运行 WinUI 3、WebView2 和原生表单，在 Android 设备构建安装并运行 instrumentation，核对进程恢复、系统返回、输入法和通知。未验证真实 WebDAV、跨设备并发、账号登录、实际招聘平台或发布产物。后续可单独设计多设备同时编辑实验。
