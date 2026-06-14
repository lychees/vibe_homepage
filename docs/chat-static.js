document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('tea-canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const palette = document.getElementById('color-palette');
  const trueColorInput = document.getElementById('true-color');
  const sizeInput = document.getElementById('brush-size');
  const sizeVal = document.getElementById('size-val');
  const toolBtns = document.querySelectorAll('.tool-btn');
  const clearBtn = document.getElementById('clear-canvas');
  const saveBtn = document.getElementById('save-drawing');
  const recordToggle = document.getElementById('record-toggle');
  const exportProcessBtn = document.getElementById('export-process');
  const importProcessBtn = document.getElementById('import-process');
  const processFileInput = document.getElementById('process-file');
  const exportVideoBtn = document.getElementById('export-video');
  const chatForm = document.getElementById('chat-form');
  const chatMessages = document.getElementById('chat-messages');
  const nicknameInput = document.getElementById('nickname');
  const messageInput = document.getElementById('message');
  const roomStatus = document.getElementById('room-status');
  const userListEl = document.getElementById('user-list');

  // State
  let isDrawing = false;
  let currentColor = '#39ff14';
  let currentSize = 4;
  let currentTool = 'brush';
  let lastX = 0;
  let lastY = 0;
  let shapeStart = null;
  let shapeSnapshot = null;

  // Process recording
  let processSteps = [];
  let processStartTime = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let isRecording = false;

  // Offline mode UI
  if (roomStatus) roomStatus.textContent = '单机模式';
  if (userListEl) {
    userListEl.innerHTML = '<li>单机茶客</li>';
  }

  // Set canvas background
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Load cached local drawing
  const savedDrawing = localStorage.getItem('moon-tea-drawing');
  if (savedDrawing) {
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0);
    img.src = savedDrawing;
  }

  addSystemMessage('欢迎来到单机版月面茶馆。绘画过程可在本地记录与回放。');

  // Color palette + true color
  palette.addEventListener('click', (e) => {
    if (e.target.tagName !== 'BUTTON') return;
    palette.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    currentColor = e.target.dataset.color;
    trueColorInput.value = currentColor;
  });

  trueColorInput.addEventListener('input', () => {
    currentColor = trueColorInput.value;
    palette.querySelectorAll('button').forEach(b => b.classList.remove('active'));
  });

  // Brush size
  sizeInput.addEventListener('input', () => {
    currentSize = parseInt(sizeInput.value, 10);
    sizeVal.textContent = currentSize;
  });

  // Tools
  toolBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      toolBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentTool = btn.dataset.tool;
    });
  });

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: Math.max(0, Math.min(canvas.width, (clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(canvas.height, (clientY - rect.top) * scaleY))
    };
  }

  function getPaintColor() {
    return currentTool === 'eraser' ? '#000000' : currentColor;
  }

  function recordStep(type, data) {
    if (!processStartTime) processStartTime = Date.now();
    processSteps.push({
      type,
      time: Date.now() - processStartTime,
      color: getPaintColor(),
      size: currentSize,
      tool: currentTool,
      ...data
    });
  }

  function saveCanvasSnapshot() {
    shapeSnapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  function restoreCanvasSnapshot() {
    if (shapeSnapshot) {
      ctx.putImageData(shapeSnapshot, 0, 0);
    }
  }

  function startDraw(e) {
    e.preventDefault();
    const pos = getPos(e);
    lastX = pos.x;
    lastY = pos.y;

    switch (currentTool) {
      case 'brush':
      case 'eraser':
        isDrawing = true;
        drawDot(lastX, lastY);
        recordStep('dot', { x: lastX, y: lastY });
        break;

      case 'spray':
        isDrawing = true;
        spray(lastX, lastY);
        break;

      case 'line':
      case 'rect':
      case 'rect-fill':
      case 'ellipse':
      case 'ellipse-fill':
        shapeStart = pos;
        saveCanvasSnapshot();
        isDrawing = true;
        break;

      case 'moon':
        drawMoon(lastX, lastY);
        recordStep('moon', { x: lastX, y: lastY });
        break;

      case 'fill':
        floodFill(lastX, lastY, currentColor);
        recordStep('fill', { x: lastX, y: lastY });
        saveLocalDrawing();
        break;

      case 'picker':
        pickColor(lastX, lastY);
        break;

      case 'text':
        placeText(lastX, lastY);
        break;
    }
  }

  function moveDraw(e) {
    e.preventDefault();
    const pos = getPos(e);
    if (!isDrawing) return;

    switch (currentTool) {
      case 'brush':
      case 'eraser':
        drawLine(lastX, lastY, pos.x, pos.y);
        recordStep('draw', { x1: lastX, y1: lastY, x2: pos.x, y2: pos.y });
        lastX = pos.x;
        lastY = pos.y;
        break;

      case 'spray':
        spray(pos.x, pos.y);
        lastX = pos.x;
        lastY = pos.y;
        break;

      case 'line':
      case 'rect':
      case 'rect-fill':
      case 'ellipse':
      case 'ellipse-fill':
        restoreCanvasSnapshot();
        previewShape(currentTool, shapeStart.x, shapeStart.y, pos.x, pos.y, getPaintColor(), currentSize);
        break;
    }
  }

  function endDraw(e) {
    if (!isDrawing) return;

    if (['line', 'rect', 'rect-fill', 'ellipse', 'ellipse-fill'].includes(currentTool)) {
      const pos = e ? getPos(e) : { x: lastX, y: lastY };
      restoreCanvasSnapshot();
      const filled = currentTool === 'rect-fill' || currentTool === 'ellipse-fill';
      const shape = currentTool === 'rect-fill' ? 'rect' : currentTool === 'ellipse-fill' ? 'ellipse' : currentTool;
      drawShape(shape, shapeStart.x, shapeStart.y, pos.x, pos.y, getPaintColor(), currentSize, filled);
      recordStep('shape', { shape, x1: shapeStart.x, y1: shapeStart.y, x2: pos.x, y2: pos.y, filled });
      shapeSnapshot = null;
    }

    isDrawing = false;
    ctx.beginPath();
    saveLocalDrawing();
  }

  function drawDot(x, y) {
    ctx.beginPath();
    ctx.arc(x, y, currentSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = getPaintColor();
    ctx.fill();
  }

  function drawLine(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = getPaintColor();
    ctx.lineWidth = currentSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function drawMoon(x, y) {
    ctx.beginPath();
    ctx.arc(x, y, currentSize * 3, 0, Math.PI * 2);
    ctx.fillStyle = currentColor;
    ctx.shadowColor = currentColor;
    ctx.shadowBlur = 15;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function previewShape(shape, x1, y1, x2, y2, color, size) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = size;
    const filled = shape === 'rect-fill' || shape === 'ellipse-fill';
    const actualShape = shape === 'rect-fill' ? 'rect' : shape === 'ellipse-fill' ? 'ellipse' : shape;
    drawShape(actualShape, x1, y1, x2, y2, color, size, filled, true);
    ctx.restore();
  }

  function drawShape(shape, x1, y1, x2, y2, color, size, filled, isPreview = false) {
    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const width = Math.abs(x2 - x1);
    const height = Math.abs(y2 - y1);

    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = size;

    if (shape === 'line') {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (shape === 'rect') {
      if (filled) {
        ctx.fillRect(left, top, width, height);
      } else {
        ctx.strokeRect(left, top, width, height);
      }
    } else if (shape === 'ellipse') {
      const rx = width / 2;
      const ry = height / 2;
      if (rx === 0 || ry === 0) return;
      ctx.ellipse(left + rx, top + ry, rx, ry, 0, 0, Math.PI * 2);
      if (filled) {
        ctx.fill();
      } else {
        ctx.stroke();
      }
    }
  }

  function spray(x, y) {
    const points = [];
    const radius = currentSize * 4;
    const density = currentSize * 2;

    ctx.fillStyle = getPaintColor();
    for (let i = 0; i < density; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * radius;
      const px = x + Math.cos(angle) * dist;
      const py = y + Math.sin(angle) * dist;
      ctx.fillRect(px, py, 1, 1);
      points.push({ x: px, y: py });
    }
    recordStep('spray', { x, y, points });
  }

  function pickColor(x, y) {
    const pixel = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    const hex = rgbToHex(pixel[0], pixel[1], pixel[2]);
    currentColor = hex;
    trueColorInput.value = hex;
    palette.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    addSystemMessage(`吸管取色：${hex}`);
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  function placeText(x, y) {
    const text = prompt('请输入要绘制的文字：', '月球');
    if (!text || !text.trim()) return;
    const content = text.trim().slice(0, 50);
    drawText(x, y, content, currentColor, currentSize * 4 + 12);
    recordStep('text', { x, y, text: content });
    saveLocalDrawing();
  }

  function drawText(x, y, text, color, fontSize) {
    ctx.font = `${fontSize}px "VT323", "ZCOOL KuaiLe", monospace`;
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    ctx.fillText(text, x, y);
  }

  function floodFill(startX, startY, fillColor) {
    startX = Math.floor(startX);
    startY = Math.floor(startY);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    const width = canvas.width;
    const height = canvas.height;

    const targetColor = getPixelColor(data, startX, startY, width);
    const fillRgb = hexToRgb(fillColor);
    if (!fillRgb) return;
    if (colorsMatch(targetColor, fillRgb)) return;

    const stack = [[startX, startY]];
    while (stack.length > 0) {
      const [x, y] = stack.pop();
      let lx = x;
      while (lx >= 0 && colorsMatch(getPixelColor(data, lx, y, width), targetColor)) lx--;
      lx++;

      let rx = x;
      while (rx < width && colorsMatch(getPixelColor(data, rx, y, width), targetColor)) rx++;

      for (let cx = lx; cx < rx; cx++) {
        setPixelColor(data, cx, y, width, fillRgb);
        if (y > 0 && colorsMatch(getPixelColor(data, cx, y - 1, width), targetColor)) stack.push([cx, y - 1]);
        if (y < height - 1 && colorsMatch(getPixelColor(data, cx, y + 1, width), targetColor)) stack.push([cx, y + 1]);
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  function getPixelColor(data, x, y, width) {
    const i = (y * width + x) * 4;
    return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
  }

  function setPixelColor(data, x, y, width, color) {
    const i = (y * width + x) * 4;
    data[i] = color.r;
    data[i + 1] = color.g;
    data[i + 2] = color.b;
    data[i + 3] = 255;
  }

  function colorsMatch(a, b) {
    return a.r === b.r && a.g === b.g && a.b === b.b && a.a === b.a;
  }

  function hexToRgb(hex) {
    const m = hex.replace('#', '').match(/^([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/);
    if (!m) return null;
    return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16), a: 255 };
  }

  function saveLocalDrawing() {
    localStorage.setItem('moon-tea-drawing', canvas.toDataURL());
  }

  canvas.addEventListener('mousedown', startDraw);
  canvas.addEventListener('mousemove', moveDraw);
  canvas.addEventListener('mouseup', endDraw);
  canvas.addEventListener('mouseleave', () => endDraw(null));

  canvas.addEventListener('touchstart', startDraw, { passive: false });
  canvas.addEventListener('touchmove', moveDraw, { passive: false });
  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    endDraw(e.changedTouches[0] ? e : null);
  });

  function clearCanvas() {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    saveLocalDrawing();
    recordStep('clear', {});
    addSystemMessage('画板已清空。');
  }

  clearBtn.addEventListener('click', clearCanvas);

  saveBtn.addEventListener('click', () => {
    const link = document.createElement('a');
    link.download = 'moon-tea-drawing-' + Date.now() + '.png';
    link.href = canvas.toDataURL();
    link.click();
    addSystemMessage('画作已保存到本地。');
  });

  // Process recording / export / replay
  recordToggle.addEventListener('click', () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  });

  function startRecording() {
    if (!window.MediaRecorder) {
      addSystemMessage('当前浏览器不支持视频录制。');
      return;
    }

    const stream = canvas.captureStream(30);
    try {
      mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
    } catch (e) {
      try {
        mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      } catch (e2) {
        addSystemMessage('无法启动视频录制。');
        return;
      }
    }

    recordedChunks = [];
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'moon-tea-process-' + Date.now() + '.webm';
      a.click();
      URL.revokeObjectURL(url);
      addSystemMessage('绘画过程视频已导出。');
    };

    mediaRecorder.start();
    isRecording = true;
    recordToggle.textContent = '停止录制';
    recordToggle.classList.add('recording');
    addSystemMessage('开始录制绘画过程视频…');
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }
    isRecording = false;
    recordToggle.textContent = '开始录制';
    recordToggle.classList.remove('recording');
  }

  exportProcessBtn.addEventListener('click', () => {
    if (processSteps.length === 0) {
      addSystemMessage('还没有记录到绘画过程。');
      return;
    }
    const payload = {
      version: 1,
      canvas: { width: canvas.width, height: canvas.height },
      createdAt: new Date().toISOString(),
      steps: processSteps
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'moon-tea-process-' + Date.now() + '.json';
    a.click();
    URL.revokeObjectURL(url);
    addSystemMessage(`已导出 ${processSteps.length} 步绘画过程。`);
  });

  importProcessBtn.addEventListener('click', () => processFileInput.click());

  processFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        replayProcess(data);
      } catch (err) {
        addSystemMessage('过程文件解析失败。');
      }
    };
    reader.readAsText(file);
    processFileInput.value = '';
  });

  function replayProcess(data) {
    if (!data || !Array.isArray(data.steps)) {
      addSystemMessage('无效的过程文件。');
      return;
    }

    addSystemMessage('开始回放绘画过程…');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let i = 0;
    function next() {
      if (i >= data.steps.length) {
        addSystemMessage('绘画过程回放完毕。');
        saveLocalDrawing();
        return;
      }
      const step = data.steps[i];
      i++;

      if (i > 1) {
        const prev = data.steps[i - 2];
        setTimeout(next, Math.max(0, step.time - prev.time));
      } else {
        setTimeout(next, step.time);
      }

      applyStep(step);
    }
    next();
  }

  function applyStep(step) {
    const color = step.tool === 'eraser' ? '#000000' : step.color;
    if (step.type === 'dot') {
      ctx.beginPath();
      ctx.arc(step.x, step.y, step.size / 2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    } else if (step.type === 'draw') {
      ctx.beginPath();
      ctx.moveTo(step.x1, step.y1);
      ctx.lineTo(step.x2, step.y2);
      ctx.strokeStyle = color;
      ctx.lineWidth = step.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else if (step.type === 'moon') {
      ctx.beginPath();
      ctx.arc(step.x, step.y, step.size * 3, 0, Math.PI * 2);
      ctx.fillStyle = step.color;
      ctx.shadowColor = step.color;
      ctx.shadowBlur = 15;
      ctx.fill();
      ctx.shadowBlur = 0;
    } else if (step.type === 'shape') {
      drawShape(step.shape, step.x1, step.y1, step.x2, step.y2, color, step.size, step.filled);
    } else if (step.type === 'spray') {
      ctx.fillStyle = color;
      step.points.forEach(p => ctx.fillRect(p.x, p.y, 1, 1));
    } else if (step.type === 'fill') {
      floodFill(step.x, step.y, color);
    } else if (step.type === 'text') {
      drawText(step.x, step.y, step.text, color, step.size);
    } else if (step.type === 'clear') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  exportVideoBtn.addEventListener('click', () => {
    stopRecording();
    addSystemMessage('如果正在录制，视频已自动保存。');
  });

  // Chat (local bot simulation)
  const botNames = ['月兔', '漫游者_07', '茶馆老板', '星星观测员'];
  const botReplies = [
    '这里的星空真安静。',
    '有人想交换画作吗？',
    '我在画布上留了一个小小的月亮。',
    '茶凉了，我去换一壶。',
    '信号好像稳定了一些。'
  ];

  function addMessage(nick, text, timeStr) {
    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.innerHTML = `<span class="nick">${escapeHtml(nick)}:</span><span>${escapeHtml(text)}</span><span class="time">${timeStr || nowTime()}</span>`;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function addSystemMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-msg system';
    div.innerHTML = `<span>${escapeHtml(text)}</span>`;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function nowTime() {
    return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  }

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nick = nicknameInput.value.trim() || '访客';
    const text = messageInput.value.trim();
    if (!text) return;

    addMessage(nick, text);
    messageInput.value = '';
    messageInput.focus();

    if (Math.random() > 0.5) {
      setTimeout(() => {
        const bot = botNames[Math.floor(Math.random() * botNames.length)];
        const reply = botReplies[Math.floor(Math.random() * botReplies.length)];
        addMessage(bot, reply);
      }, 800 + Math.random() * 1500);
    }
  });

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
});
