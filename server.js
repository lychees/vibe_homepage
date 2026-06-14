const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const PORT = process.env.PORT || 8080;
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json'
};

const server = http.createServer((req, res) => {
  let filePath = path.join(ROOT, req.url === '/' ? 'index.html' : req.url);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found on the Moon');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
});

const wss = new WebSocket.Server({ server });

let clientIdCounter = 0;
const clients = new Map();
const chatHistory = []; // 保存历史聊天消息
const MAX_HISTORY = 200; // 最多保留 200 条

function broadcast(message, excludeId) {
  const data = JSON.stringify(message);
  clients.forEach((client, id) => {
    if (id !== excludeId && client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  });
}

function sendUsers() {
  const users = Array.from(clients.values()).map(c => ({ id: c.id, nick: c.nick }));
  broadcast({ type: 'users', users });
}

function getUserList() {
  return Array.from(clients.values()).map(c => ({ id: c.id, nick: c.nick }));
}

function pushHistory(message) {
  chatHistory.push(message);
  if (chatHistory.length > MAX_HISTORY) chatHistory.shift();
}

wss.on('connection', (ws) => {
  const id = ++clientIdCounter;
  clients.set(id, ws);
  ws.id = id;
  ws.nick = `宇航员_${id}`;

  console.log(`[moon] 连接建立 #${id}, 当前在线: ${clients.size}`);

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (e) {
      console.error('[moon] 无效消息:', raw.toString().slice(0, 200));
      return;
    }

    switch (msg.type) {
      case 'join':
        ws.nick = (msg.nick || `宇航员_${id}`).slice(0, 16);
        console.log(`[moon] #${id} 加入为 ${ws.nick}`);

        // 通知新人当前用户列表
        ws.send(JSON.stringify({ type: 'users', users: getUserList() }));

        // 推送历史聊天消息给新人
        if (chatHistory.length > 0) {
          ws.send(JSON.stringify({ type: 'history', messages: chatHistory }));
        }

        // 请求现有用户发送画布快照给新人
        broadcast({ type: 'need-snapshot', targetId: id, forNick: ws.nick }, id);

        // 广播加入消息和用户列表更新
        const joinMsg = { type: 'system', text: `${ws.nick} 进入了月面茶馆。`, time: new Date().toISOString() };
        pushHistory(joinMsg);
        broadcast(joinMsg, id);
        sendUsers();
        break;

      case 'draw':
      case 'dot':
      case 'moon':
      case 'cursor':
      case 'shape':
      case 'spray':
      case 'fill':
      case 'text':
      case 'clear':
        msg.nick = ws.nick;
        msg.fromId = id;
        broadcast(msg, id);
        break;

      case 'chat':
        const chatMsg = {
          type: 'chat',
          nick: ws.nick,
          text: String(msg.text || '').slice(0, 200),
          time: new Date().toISOString()
        };
        pushHistory(chatMsg);
        broadcast(chatMsg, id);
        break;

      case 'snapshot':
        // 转发快照给目标客户端
        if (msg.targetId && clients.has(msg.targetId)) {
          const target = clients.get(msg.targetId);
          if (target.readyState === WebSocket.OPEN) {
            target.send(JSON.stringify({
              type: 'snapshot',
              image: msg.image,
              fromNick: ws.nick
            }));
          }
        }
        break;

      default:
        console.log('[moon] 未知消息类型:', msg.type);
    }
  });

  ws.on('close', () => {
    clients.delete(id);
    const leaveMsg = { type: 'system', text: `${ws.nick} 离开了茶馆。`, time: new Date().toISOString() };
    pushHistory(leaveMsg);
    broadcast(leaveMsg, id);
    sendUsers();
    console.log(`[moon] 连接关闭 #${id}, 当前在线: ${clients.size}`);
  });

  ws.on('error', (err) => {
    console.error(`[moon] #${id} 错误:`, err.message);
  });
});

server.listen(PORT, () => {
  console.log(`☾ 月球站已启动: http://localhost:${PORT}`);
  console.log(`☾ 茶绘聊天室: http://localhost:${PORT}/chat.html`);
});
