# Moon Station 1999 · 月面茶馆

一个月球主题的 90 年代复古博客，集成实时 WebSocket 茶绘聊天室。

## 在线预览

GitHub Pages 静态版：https://lychees.github.io/vibe_homepage/

> GitHub Pages 为静态托管，因此在线版本为单机模式（绘画与聊天在本地运行，不支持多人实时同步）。完整实时同步功能请在本地运行。

## 本地运行（完整实时同步）

```bash
npm install
npm start
```

- 博客首页：http://localhost:8080
- 茶绘聊天室：http://localhost:8080/chat.html

## 功能

- 🌙 90 年代月球复古博客首页
- 🎨 实时同步的茶绘画板（画笔、橡皮、喷漆、填充桶、吸管、文字、直线、矩形、椭圆、月印）
- 💬 多人实时聊天，保留历史消息
- 🎬 绘画过程录制、导出 JSON、导入回放、导出 WebM 视频
- 🌐 WebSocket 多端同步

## 部署到 GitHub Pages

1. 进入仓库 **Settings → Pages**
2. **Source** 选择 **Deploy from a branch**
3. **Branch** 选择 `main`，文件夹选择 `/docs`
4. 保存后即可通过 `https://lychees.github.io/vibe_homepage/` 访问

## 目录说明

- 根目录：Node.js + WebSocket 完整版
- `docs/`：GitHub Pages 静态版

## 技术栈

- Node.js + `ws`
- 原生 HTML / CSS / JavaScript
