document.addEventListener('DOMContentLoaded', () => {
  // Visitor counter
  const counterEl = document.getElementById('visitor-counter');
  const todayEl = document.getElementById('today-count');

  if (counterEl && todayEl) {
    const baseCount = 127;
    const stored = Number(localStorage.getItem('moon-station-visits') || baseCount);
    const updated = stored + 1;
    localStorage.setItem('moon-station-visits', updated);
    counterEl.textContent = String(updated).padStart(7, '0');

    const todayBase = 42;
    const todayStored = Number(localStorage.getItem('moon-station-today') || todayBase);
    const todayUpdated = todayStored + 1;
    localStorage.setItem('moon-station-today', todayUpdated);
    todayEl.textContent = todayUpdated;
  }

  // Guestbook
  const form = document.getElementById('guestbook-form');
  const comments = document.getElementById('comments');

  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('gb-name').value.trim() || '匿名宇航员';
      const msg = document.getElementById('gb-msg').value.trim();
      if (!msg) return;

      const li = document.createElement('li');
      li.innerHTML = `<strong>${escapeHtml(name)}:</strong> ${escapeHtml(msg)}`;
      comments.appendChild(li);
      form.reset();

      // Save to localStorage
      const entries = JSON.parse(localStorage.getItem('moon-guestbook') || '[]');
      entries.push({ name, msg, time: new Date().toISOString() });
      localStorage.setItem('moon-guestbook', JSON.stringify(entries.slice(-50)));
    });

    // Load saved entries
    const saved = JSON.parse(localStorage.getItem('moon-guestbook') || '[]');
    saved.forEach(entry => {
      const li = document.createElement('li');
      li.innerHTML = `<strong>${escapeHtml(entry.name)}:</strong> ${escapeHtml(entry.msg)}`;
      comments.appendChild(li);
    });
  }

  // Play button (simulated MIDI player)
  const playBtn = document.getElementById('play-btn');
  const trackName = document.getElementById('track-name');
  let isPlaying = false;

  if (playBtn) {
    playBtn.addEventListener('click', () => {
      isPlaying = !isPlaying;
      trackName.textContent = isPlaying ? 'Moon Dreams.mid ▶' : 'Moon Dreams.mid';
      playBtn.textContent = isPlaying ? '暂停' : '播放 / 暂停';
      playBtn.style.boxShadow = isPlaying ? '0 0 14px var(--green)' : 'none';
    });
  }

  // Add more twinkling stars
  createStars();
});

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function createStars() {
  const field = document.querySelector('.star-field');
  if (!field) return;

  for (let i = 0; i < 40; i++) {
    const star = document.createElement('span');
    star.style.position = 'absolute';
    star.style.left = Math.random() * 100 + '%';
    star.style.top = Math.random() * 100 + '%';
    star.style.width = Math.random() * 2 + 1 + 'px';
    star.style.height = star.style.width;
    star.style.background = 'rgba(255,255,255,' + (Math.random() * 0.6 + 0.2) + ')';
    star.style.borderRadius = '50%';
    star.style.animation = `twinkle ${Math.random() * 3 + 2}s infinite alternate`;
    field.appendChild(star);
  }
}
