# Moon Station 1999 · 月面茶馆

一个月球主题的 90 年代复古博客，集成实时 WebSocket 茶绘聊天室。

## 功能

- 🌙 90 年代月球复古博客首页
- 🎨 实时同步的茶绘画板（画笔、橡皮、喷漆、填充桶、吸管、文字、直线、矩形、椭圆、月印）
- 💬 多人实时聊天，保留历史消息
- 🎬 绘画过程录制、导出 JSON、导入回放、导出 WebM 视频
- 🌐 WebSocket 多端同步

## 运行

```bash
npm install
npm start
```

然后打开 http://localhost:8080 访问博客，
http://localhost:8080/chat.html 进入茶绘聊天室。

## 技术栈

- Node.js + `ws`
- 原生 HTML / CSS / JavaScript
