
const CONFIG = {
  totalShots: 3,
  countdown: 3,
  countdownDelay: 800
};

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

const video = $('#video');
const canvas = $('#previewCanvas');
const ctx = canvas.getContext('2d');

const state = {
  stream: null,
  cameraReady: false,
  isShooting: false,
  currentFilter: 'none',
  capturedPhotos: [],
  renderLoop: null
};

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

function setStatus(message) {
  $('#status').textContent = message;
}

function updateCounter() {
  const count = state.capturedPhotos.filter(Boolean).length;

  $('#counter').textContent =
    `${count} / ${CONFIG.totalShots}`;

  const complete =
    count === CONFIG.totalShots &&
    state.capturedPhotos.every(Boolean);

  $('#downloadBtn').disabled = !complete;
  $('#resetBtn').disabled = count === 0;

  $('#shootBtn').disabled =
    !state.cameraReady ||
    state.isShooting ||
    count === CONFIG.totalShots;
}

/* CAMERA */

async function initCamera() {
  try {
    setStatus('Mengaktifkan kamera...');

    state.stream =
      await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      });

    video.srcObject = state.stream;

    await video.play();

    state.cameraReady = true;

    $('#placeholder').style.display = 'none';
    $('#liveLabel').style.display = 'block';

    setStatus('Kamera siap!');

    state.renderLoop =
      requestAnimationFrame(renderPreview);

    updateCounter();

  } catch (error) {
    console.error(error);
    setStatus('Kamera gagal diaktifkan. Periksa izin kamera.');
  }
}

/* ASPECT RATIO CROP */

function getCrop(width, height) {
  const ratio = 4 / 3;

  let sw = width;
  let sh = height;

  if (width / height > ratio) {
    sw = height * ratio;
  } else {
    sh = width / ratio;
  }

  return {
    sx: (width - sw) / 2,
    sy: (height - sh) / 2,
    sw,
    sh
  };
}

/* LIVE PREVIEW */

function renderPreview() {
  if (!state.cameraReady || video.readyState < 2) {
    state.renderLoop =
      requestAnimationFrame(renderPreview);
    return;
  }

  const vw = video.videoWidth;
  const vh = video.videoHeight;

  if (!vw || !vh) return;

  const crop = getCrop(vw, vh);

  const width = Math.round(crop.sw);
  const height = Math.round(crop.sh);

  if (
    canvas.width !== width ||
    canvas.height !== height
  ) {
    canvas.width = width;
    canvas.height = height;
  }

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  ctx.filter = state.currentFilter;

  ctx.translate(width, 0);
  ctx.scale(-1, 1);

  ctx.drawImage(
    video,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    width,
    height
  );

  ctx.restore();

  video.style.opacity = '0';

  state.renderLoop =
    requestAnimationFrame(renderPreview);
}

/* CAPTURE */

function captureFrame() {
  const vw = video.videoWidth;
  const vh = video.videoHeight;

  if (!vw || !vh) {
    throw new Error('Kamera belum siap');
  }

  const crop = getCrop(vw, vh);

  const output = document.createElement('canvas');

  output.width = Math.round(crop.sw);
  output.height = Math.round(crop.sh);

  const c = output.getContext('2d');

  c.save();

  c.filter = state.currentFilter;
  c.translate(output.width, 0);
  c.scale(-1, 1);

  c.drawImage(
    video,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    output.width,
    output.height
  );

  c.restore();

  return output.toDataURL('image/png');
}

/* FILTER */

$$('.filter-btn').forEach(button => {
  button.addEventListener('click', () => {
    $$('.filter-btn').forEach(b =>
      b.classList.remove('active')
    );

    button.classList.add('active');

    state.currentFilter =
      button.dataset.filter === 'none'
        ? 'none'
        : button.dataset.filter;
  });
});

/* PHOTO SLOTS */

function renderSlots() {
  photoStrip.querySelectorAll('.photo-item')
    .forEach(item => item.remove());

  const footer =
    photoStrip.querySelector('.strip-footer');

  for (let i = 0; i < CONFIG.totalShots; i++) {
    const item = document.createElement('div');
    item.className = 'photo-item';

    const slot = document.createElement('div');
    slot.className = 'photo-slot';
    slot.dataset.slot = i;

    slot.innerHTML = `<span>${i + 1}</span>`;

    item.appendChild(slot);

    photoStrip.insertBefore(item, footer);
  }

  updateCounter();
}

/* SHOW PHOTO */

function renderCapturedSlot(index, dataUrl) {
  const slot = document.querySelector(
    `.photo-slot[data-slot="${index}"]`
  );

  if (!slot) return;

  slot.innerHTML = `
    <img src="${dataUrl}" alt="Foto ${index + 1}">
  `;

  const item = slot.parentElement;

  let tools = item.querySelector('.slot-tools');

  if (!tools) {
    tools = document.createElement('div');
    tools.className = 'slot-tools';
    item.appendChild(tools);
  }

  tools.innerHTML = `
    <button class="retake-btn" type="button">
      ↻ Retake
    </button>
  `;

  tools.querySelector('button')
    .addEventListener('click', () => retakePhoto(index));
}

/* COUNTDOWN */

async function runCountdown() {
  const el = $('#countdown');

  el.classList.add('show');

  for (let i = CONFIG.countdown; i >= 1; i--) {
    el.textContent = i;
    await sleep(CONFIG.countdownDelay);
  }

  el.classList.remove('show');
}

function triggerFlash() {
  const flash = $('#flash');

  flash.classList.remove('active');
  void flash.offsetWidth;
  flash.classList.add('active');
}

/* TAKE PHOTOS */

async function takePhotos() {
  if (state.isShooting || !state.cameraReady) return;

  state.isShooting = true;

  state.capturedPhotos =
    Array(CONFIG.totalShots).fill(null);

  renderSlots();

  updateCounter();

  try {
    for (let i = 0; i < CONFIG.totalShots; i++) {
      setStatus(
        `Mengambil foto ${i + 1} dari ${CONFIG.totalShots}`
      );

      await runCountdown();

      triggerFlash();

      const photo = captureFrame();

      state.capturedPhotos[i] = photo;

      renderCapturedSlot(i, photo);

      updateCounter();

      await sleep(700);
    }

    setStatus('Semua foto berhasil diambil!');

  } catch (error) {
    console.error(error);
    setStatus('Gagal mengambil foto.');

  } finally {
    state.isShooting = false;
    updateCounter();
  }
}

/* RETAKE SINGLE PHOTO */

async function retakePhoto(index) {
  if (state.isShooting || !state.cameraReady) return;

  state.isShooting = true;
  updateCounter();

  $$('.retake-btn').forEach(button => {
    button.disabled = true;
  });

  try {
    setStatus(`Retake foto nomor ${index + 1}`);

    await runCountdown();

    triggerFlash();

    const newPhoto = captureFrame();

    state.capturedPhotos[index] = newPhoto;

    renderCapturedSlot(index, newPhoto);

    setStatus(`Foto ${index + 1} berhasil diperbarui!`);

  } catch (error) {
    console.error(error);
    setStatus('Retake gagal.');

  } finally {
    state.isShooting = false;
    $('#countdown').classList.remove('show');
    updateCounter();
  }
}

/* CHANGE SHOT COUNT */

$('#shotCount').addEventListener('change', event => {
  if (state.isShooting) return;

  CONFIG.totalShots = Number(event.target.value);

  state.capturedPhotos = [];

  renderSlots();

  setStatus(`Jumlah foto: ${CONFIG.totalShots}`);
});

/* BUILD PHOTO STRIP */

async function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function buildStripCanvas() {
  if (
    state.capturedPhotos.length !== CONFIG.totalShots ||
    state.capturedPhotos.some(photo => !photo)
  ) {
    throw new Error('Foto belum lengkap');
  }

  const width = 1200;
  const padding = 35;
  const gap = 24;
  const photoHeight = width * 3 / 4;
  const footerHeight = 75;

  const height =
    padding * 2 +
    CONFIG.totalShots * photoHeight +
    (CONFIG.totalShots - 1) * gap +
    footerHeight;

  const output = document.createElement('canvas');

  output.width = width + padding * 2;
  output.height = height;

  const c = output.getContext('2d');

  c.fillStyle = '#fffaf0';
  c.fillRect(0, 0, output.width, height);

  const images = await Promise.all(
    state.capturedPhotos.map(loadImage)
  );

  images.forEach((img, i) => {
    const crop = getCrop(img.width, img.height);

    const y = padding + i * (photoHeight + gap);

    c.drawImage(
      img,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      padding,
      y,
      width,
      photoHeight
    );
  });

  c.fillStyle = '#987553';
  c.font = 'bold 26px Georgia';
  c.textAlign = 'center';

  c.fillText(
    '✦ VINTAGE BOOTH ✦',
    output.width / 2,
    height - 25
  );

  return output;
}

/* DOWNLOAD */

async function downloadStrip() {
  $('#downloadBtn').disabled = true;

  try {
    const canvas = await buildStripCanvas();

    const blob = await new Promise(resolve =>
      canvas.toBlob(resolve, 'image/png')
    );

    if (!blob) throw new Error('Gagal membuat PNG');

    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;
    link.download = `vintage-booth-${Date.now()}.png`;

    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 5000);

    setStatus('Foto berhasil disimpan!');

  } catch (error) {
    console.error(error);
    setStatus('Gagal menyimpan foto.');

  } finally {
    updateCounter();
  }
}

/* RESET */

function resetAll() {
  if (state.isShooting) return;

  state.capturedPhotos = [];

  renderSlots();

  setStatus('Siap mengambil foto baru!');

  updateCounter();
}

/* EVENTS */

$('#activateBtn').addEventListener('click', initCamera);

$('#shootBtn').addEventListener('click', takePhotos);

$('#downloadBtn').addEventListener('click', downloadStrip);

$('#resetBtn').addEventListener('click', resetAll);

/* INITIALIZATION */

function init() {
  CONFIG.totalShots = Number($('#shotCount').value);

  state.capturedPhotos = [];

  $('#year').textContent = new Date().getFullYear();

  renderSlots();
  updateCounter();
}

init();
