> **New React library foundation:** see [setup and architecture](docs/react-library-foundation.md) and [public API](packages/board/README.md). Run `npm run dev:library` for the new playground and the preserved legacy comparison.

# Spatial learning canvas

根据本机 Spatial 1.0.22（build 71）的安装包证据、原生界面对照及官网截图制作的本地学习版。原生应用使用 Swift / AppKit；画布使用浏览器 DOM、Pointer Events 和 IndexedDB；文档、图片正文和便签使用精简配置的 MDXEditor / React 编辑器。文档与图片共用同一个文档视图，图片仅增加首图；保留原文字／图片节点的预览与展开过渡。

## 运行

```sh
cd /Users/songhaifan/Developer/whie-board
npm install
npm run dev
```

打开 http://127.0.0.1:4173 。可通过 `PORT=4174 npm run dev` 更换端口。数据属于浏览器 origin，更换端口或浏览器不会自动迁移数据；使用左下角设置中的 Export / Import 搬移备份。

## 操作

- 拖动对象；空格 + 拖动或手形工具平移。触控板双指滚动平移，捏合 / Ctrl + 滚轮缩放。`0` 适配所有对象。
- 空白处拖动框选，Shift + 点击多选；便签可从四角和边缘缩放，图片只能从四角按比例缩放；只有图片可旋转。文档固定为 A4 比例、白色圆角，不能缩放或旋转。
- 双击文档进入全窗口直接富文本编辑，在排版内容中选区、输入和粘贴格式；文档和图片正文整页滚动、自动保存，右上角 ×／Escape 保留修改并收回；双击便签在卡片内编辑 Markdown；双击图片/视频预览；点击文件夹在原画布向上展开内容，点击空白或 Escape 收回。
- `S` 新便签、`N` 新文档、`F` 新文件夹、`L` 新链接；直接拖入或粘贴图片、文本。
- `⌘/Ctrl S` 堆叠、`⌘/Ctrl Shift S` 解散、`⌘/Ctrl G` 网格、`⌘/Ctrl D` 收进文件夹；工具栏复制，Delete 删除，`⌘/Ctrl Z` 撤销，`⌘/Ctrl Shift Z` 重做。
- 点击 Stack 临时展开；点击空白或 Escape 收回。把对象拖到另一个对象中央并稍作停留可合成 Stack，展开后拖出成员可拆离。Stack 会保存并支持撤销。
- 从 Stack 轻拉成员会跟随指针，未越过原生门槛就松手会回弹；拉出后可一步撤销。已确认的原生路径使用当前画面位置与零初速度重新启动弹簧。
- 对象移动有边缘/中心对齐线，Alt 临时取消吸附；支持触屏双指缩放。
- 选中内容后可收进新文件夹；拖动卡片或整个 Stack 到已有文件夹中央即可归档，先聚拢再下沉到外壳后，支持一步撤销。文件夹不能嵌套；文件夹内可移回上一级；`⌘/Ctrl Shift D` 移出全部。搜索可查找跨画布的标题和正文。
- 支持 PNG/JPEG/GIF/WebP、MP4/WebM、TXT/MD。单个文件上限 15 MB，最多 2,000 对象 / 100 个空间。
- IndexedDB 自动保存。左下角设置支持 JSON 备份、恢复、明暗模式和快捷键帮助。备份包含导入媒体；浏览器存储配额及大文件内存仍受设备限制。

## 证据与代码

- `src/document-view.js`、`research/shared-presentation.md`：文档和带首图文档的统一视图、正文／工具栏、整页滚动和开合过渡。

- `research/native-inline-toolbar-continuity.md`：行内格式、工具栏布局／弹簧，以及同一文本节点的预览与全屏过渡。
- `research/native-notes-toolbar.md`、`research/native-markdown-input.md`、`research/native-note-saving.md`：工具栏、输入转换和自动保存调用链。
- `research/native-rich-text.md`：直接富文本编辑、输入法和粘贴的原生调用证据。
- `research/text-folder-implementation.md`：文本全屏编辑、两阶段文件夹归档、原生参数和剩余差异。
- `research/resources.md`：Core Data 实体、字段、归档对象编号、资源清单、来源哈希。
- `research/native-comparison.md`：原生 Demo 的实际截图、Stack 开合证据及动画参数的证据边界。
- `research/native-motion-implementation.md`：REA/Hopper 配置、13 个函数的反编译证据、原生参数移植与剩余未知。
- `research/motion-calibration.md`：用户提供视频的运动校准、文件夹展开、拉扯阈值与验证结果。
- `research/video-stacks.md`、`research/video-folders.md`：来源视频的帧时间、截图与观察边界。
- `research/stack-static.md`：Stack 状态、拖入拖出、选择和键位的二进制静态证据。
- `research/rea-analysis.md`：真实 REA Evidence ID、编译界面图、菜单连线、Mach-O 元数据、已解决的沙盒限制。
- `research/evidence/`：REA 完整输出和普通命令行证据；二者分别标注。
- `research/local-learning-assets.json`：示例资源和字体的本机来源及 SHA-256。
- `src/mdx-lite.jsx`：MDXEditor 轻量插件配置、共享编辑表面、Markdown 读写和工具栏桥接。启动时自动构建本地 bundle，不使用 CDN。
- `src/model.js`：对象身份、坐标换算、几何边界、文档校验、撤销历史。
- `src/app.js`：界面、指针交互、编辑器、导入导出和持久化。
- `src/motion.js`：保留对象节点的布局动画、镜头动画、中途反向和减少动态效果。
- `src/style.css`：画布、便签、纸张、文件夹及浮动工具栏。

## 复刻边界

这是可运行的学习重建，不是恢复出的原始 Swift 源码，也没有证明与原生应用完全相同。数据模型来自安装包；拖动、缩放、编辑器、历史栈、网页存储和键位中未被证据覆盖的部分为本项目实现选择。

界面参考 [Spatial 官网](https://www.get-spatial.com/) 的公开截图；官网截图与本机版本可能不同。已实际对照本机 Demo 的 Stack 开合、背景淡出、镜头变化及基础界面；没有逐像素等价证明。

Stack 与文件夹开合已按用户提供的视频校准；文件夹开合与拖出门槛/取消回弹已通过 ARM64 反汇编和 REA/Hopper 函数分析恢复具体参数，详见 `research/native-motion-implementation.md`。相机弹簧、完整 Stack 移交及原生坐标到 CSS 的映射仍有实现选择，不能宣称全面一比一。较大混合尺寸 Stack 的紧凑排列仍有差异。文本已支持直接富文本编辑、格式粘贴及基本 Markdown 往返；已恢复八个格式按钮、选区显示、标题／列表／待办的空格转换，以及默认 1 秒自动保存；行内实时格式与嵌套强调已支持，工具栏按恢复的底部位置与弹簧显示；预览和全屏保留同一文字节点。完整 Unicode 标记边界、部分重叠语法和原生逐按钮动画仍有差异。仍未实现任意网页截图抓取、CloudKit 同步、语义搜索、MCP 服务、系统服务及所有原生偏好项。Web link 保存链接；样例网页卡片使用包内图片，不会自动抓取网站。文件夹与 Stack 分别建模。

`public/assets/` 是从用户提供的本机安装包读取的本地学习素材；保留了来源，没有新增公开分发授权。项目未部署。

## 验证

```sh
npm test
node --check src/app.js
node --check server.mjs
```

浏览器测试在独立临时上下文进行，不清空现有浏览器数据。结果见 `research/verification.md`。

MDXEditor 集成范围与验证见 `research/mdx-editor-lite.md`。

## Git 本地快照

源码、测试、研究说明和运行素材纳入版本管理。`node_modules/`、`dist/`、`output/`、`.playwright-cli/` 和 `research/evidence/` 原始输出仅保留在本地，不纳入提交；研究说明中的原始证据路径需要这些本地文件。画布内容保存在浏览器 IndexedDB，不属于 Git 快照；请通过设置导出备份。

React library object commands and the two folder deletion modes: [Object actions](docs/react-library-object-actions.md).

React library camera controls, viewport API and context menus: [Navigation](docs/react-library-navigation.md).
