document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('nes-canvas');
  const ctx = canvas.getContext('2d');
  const romFileInput = document.getElementById('rom-file');
  const roomForm = document.getElementById('room-form');
  const playerNickInput = document.getElementById('player-nick');
  const roomNameInput = document.getElementById('room-name');
  const wsLed = document.getElementById('ws-led');
  const wsStatus = document.getElementById('ws-status');
  const roomPlayersList = document.getElementById('room-players');
  const btnStart = document.getElementById('btn-start');
  const btnPause = document.getElementById('btn-pause');
  const btnReset = document.getElementById('btn-reset');
  const btnSaveState = document.getElementById('btn-save-state');
  const btnLoadState = document.getElementById('btn-load-state');

  let nes = null;
  let ws = null;
  let connected = false;
  let currentRoom = null;
  let myController = 1;
  let isPaused = false;
  let frameId = null;
  let frameBuffer = null;

  const BUTTONS = jsnes.Controller;

  const p1Map = {
    'ArrowUp': BUTTONS.BUTTON_UP,
    'ArrowDown': BUTTONS.BUTTON_DOWN,
    'ArrowLeft': BUTTONS.BUTTON_LEFT,
    'ArrowRight': BUTTONS.BUTTON_RIGHT,
    'KeyZ': BUTTONS.BUTTON_B,
    'KeyX': BUTTONS.BUTTON_A,
    'Enter': BUTTONS.BUTTON_START,
    'ShiftLeft': BUTTONS.BUTTON_SELECT,
    'ShiftRight': BUTTONS.BUTTON_SELECT
  };

  const p2Map = {
    'KeyW': BUTTONS.BUTTON_UP,
    'KeyS': BUTTONS.BUTTON_DOWN,
    'KeyA': BUTTONS.BUTTON_LEFT,
    'KeyD': BUTTONS.BUTTON_RIGHT,
    'KeyK': BUTTONS.BUTTON_B,
    'KeyL': BUTTONS.BUTTON_A,
    'Tab': BUTTONS.BUTTON_START,
    'CapsLock': BUTTONS.BUTTON_SELECT
  };

  function connect() {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${location.host}`;
    ws = new WebSocket(url);

    ws.onopen = () => {
      connected = true;
      wsLed.classList.add('online');
      wsStatus.textContent = '已连接服务器';
    };

    ws.onmessage = (e) => {
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch (err) {
        // Maybe binary ROM data
        return;
      }
      handleMessage(msg);
    };

    ws.onclose = () => {
      connected = false;
      wsLed.classList.remove('online');
      wsStatus.textContent = '已断开，5 秒后重连…';
      setTimeout(connect, 5000);
    };

    ws.onerror = () => {
      wsStatus.textContent = '连接错误';
    };
  }

  function send(msg) {
    if (connected && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  function handleMessage(msg) {
    switch (msg.type) {
      case 'fc-players':
        updateRoomPlayers(msg.players);
        break;
      case 'fc-assign':
        myController = msg.controller;
        wsStatus.textContent = `你是玩家 ${myController}`;
        break;
      case 'fc-rom':
        loadRomFromBase64(msg.data);
        wsStatus.textContent = '已接收 ROM，准备开始';
        break;
      case 'fc-input':
        applyRemoteInput(msg.controller, msg.button, msg.state === 'down');
        break;
      case 'fc-start':
        startEmulation();
        break;
      case 'fc-system':
        wsStatus.textContent = msg.text;
        break;
    }
  }

  function updateRoomPlayers(players) {
    roomPlayersList.innerHTML = '';
    if (!players || players.length === 0) {
      roomPlayersList.innerHTML = '<li>暂无玩家</li>';
      return;
    }
    players.forEach(p => {
      const li = document.createElement('li');
      li.textContent = `${p.nick} ${p.controller ? '(P' + p.controller + ')' : '(观战)'}`;
      if (p.controller === myController) li.classList.add('active');
      roomPlayersList.appendChild(li);
    });
  }

  function initNES() {
    if (nes) return;
    nes = new jsnes.NES({
      onFrame: (frameBuffer) => {
        renderFrame(frameBuffer);
      },
      onAudioSample: (left, right) => {
        // Audio not implemented for simplicity
      }
    });
  }

  function renderFrame(buffer) {
    const imageData = ctx.createImageData(256, 240);
    for (let i = 0; i < buffer.length; i++) {
      imageData.data[i * 4] = buffer[i] & 0xFF;
      imageData.data[i * 4 + 1] = (buffer[i] >> 8) & 0xFF;
      imageData.data[i * 4 + 2] = (buffer[i] >> 16) & 0xFF;
      imageData.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
  }

  function loadRomFromBase64(base64) {
    initNES();
    const binary = atob(base64);
    let romString = '';
    for (let i = 0; i < binary.length; i++) {
      romString += String.fromCharCode(binary.charCodeAt(i));
    }
    nes.loadROM(romString);
  }

  function readFileAsBase64(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result.split(',')[1];
        resolve(base64);
      };
      reader.readAsDataURL(file);
    });
  }

  roomForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nick = playerNickInput.value.trim() || '玩家';
    const room = roomNameInput.value.trim() || '月球大乱斗';
    currentRoom = room;
    send({ type: 'fc-join', room, nick });
  });

  romFileInput.addEventListener('change', async () => {
    const file = romFileInput.files[0];
    if (!file || !currentRoom) {
      wsStatus.textContent = '请先加入房间再选择 ROM';
      return;
    }
    initNES();
    const base64 = await readFileAsBase64(file);
    loadRomFromBase64(base64);
    send({ type: 'fc-rom', room: currentRoom, data: base64 });
    wsStatus.textContent = 'ROM 已加载并广播给房间';
  });

  btnStart.addEventListener('click', () => {
    if (!nes) {
      wsStatus.textContent = '请先加载 ROM';
      return;
    }
    if (currentRoom) send({ type: 'fc-start', room: currentRoom });
    startEmulation();
  });

  btnPause.addEventListener('click', () => {
    isPaused = !isPaused;
    btnPause.textContent = isPaused ? '继续' : '暂停';
  });

  btnReset.addEventListener('click', () => {
    if (nes) nes.reset();
  });

  btnSaveState.addEventListener('click', () => {
    if (!nes) return;
    const state = nes.toJSON();
    localStorage.setItem('moon-fc-state', JSON.stringify(state));
    wsStatus.textContent = '存档已保存到本地';
  });

  btnLoadState.addEventListener('click', () => {
    if (!nes) return;
    const raw = localStorage.getItem('moon-fc-state');
    if (!raw) {
      wsStatus.textContent = '没有本地存档';
      return;
    }
    nes.fromJSON(JSON.parse(raw));
    wsStatus.textContent = '存档已读取';
  });

  function startEmulation() {
    if (frameId) cancelAnimationFrame(frameId);
    isPaused = false;
    btnPause.textContent = '暂停';

    function loop() {
      frameId = requestAnimationFrame(loop);
      if (isPaused || !nes) return;
      nes.frame();
    }
    loop();
  }

  function applyRemoteInput(controller, button, isDown) {
    if (!nes) return;
    const btn = parseInt(button, 10);
    if (isDown) {
      nes.buttonDown(controller, btn);
    } else {
      nes.buttonUp(controller, btn);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (!nes || !currentRoom) return;
    handleLocalInput(e.code, true);
  });

  window.addEventListener('keyup', (e) => {
    if (!nes || !currentRoom) return;
    handleLocalInput(e.code, false);
  });

  function handleLocalInput(code, isDown) {
    let btn = null;
    let controller = null;

    if (p1Map[code]) {
      btn = p1Map[code];
      controller = 1;
    } else if (p2Map[code]) {
      btn = p2Map[code];
      controller = 2;
    }

    if (btn === null) return;

    // Prevent default for game keys
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      // Do not prevent Tab to keep accessibility
    }

    // Apply locally
    if (isDown) {
      nes.buttonDown(controller, btn);
    } else {
      nes.buttonUp(controller, btn);
    }

    // Broadcast
    send({ type: 'fc-input', room: currentRoom, controller, button: btn, state: isDown ? 'down' : 'up' });
  }

  connect();
});
