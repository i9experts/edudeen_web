// Edudeen AR viewer: a reader scans the QR code printed in a book, this page opens the camera, recognises the
// book's pages (MindAR image tracking) and shows the 3D models, videos, sound, labels and quizzes Edudeen made for
// each page. No app, no login. A "without camera" mode shows the same content on screen.
import * as THREE from 'three';

const API_DEFAULT = 'https://api.edudeen.com';
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const params = new URLSearchParams(location.search);
// The API can only be changed on a developer's own machine (never on edudeen.com).
const API = (LOCAL && params.get('api')) || API_DEFAULT;
const code = (location.pathname.match(/^\/ar\/([a-z2-9]{8})\/?$/i)?.[1] || params.get('code') || '').toLowerCase();
const previewToken = params.get('preview') || '';

const T = {
  en: {
    loading: 'Opening AR…', start: 'Start the camera', noCamera: 'View without camera', point: 'Point your camera at a page of the book',
    intro: 'Hold your phone over a page of the book. Pictures will come alive with 3D models, videos and sound.',
    notFound: 'This AR code does not exist. Check the QR code in your book.', paused: 'The AR for this book is paused for a moment. Please try again later.',
    notLive: 'The AR for this book is not available yet.', notReady: 'The AR for this book is being updated. Please try again in a few minutes.',
    offline: 'Could not reach Edudeen. Check your internet connection and try again.', retry: 'Try again',
    camDenied: 'Camera permission was not given. Allow the camera for this site in your browser settings, or view without the camera.',
    camNone: 'This phone or browser cannot open the camera here. You can still view the AR without the camera.',
    preview: 'Preview: not public yet', pages: 'Choose a page', back: 'Back', camera: 'Camera', quiz: 'Quiz', listen: 'Listen', stop: 'Stop',
    play: 'Play video', next: 'Next', finish: 'Finish', close: 'Close', score: (a, b) => `You got ${a} of ${b} right.`, right: 'Correct!', wrong: 'Not quite.',
    tapToPlay: 'Tap to play', loadingEngine: 'Loading AR…', drag: 'Drag to turn', by: 'by', lang: 'اردو',
  },
  ur: {
    loading: 'اے آر کھل رہا ہے…', start: 'کیمرہ شروع کریں', noCamera: 'کیمرے کے بغیر دیکھیں', point: 'کیمرہ کتاب کے صفحے پر رکھیں',
    intro: 'فون کو کتاب کے صفحے کے اوپر رکھیں۔ تصویریں تھری ڈی ماڈل، ویڈیو اور آواز کے ساتھ زندہ ہو جائیں گی۔',
    notFound: 'یہ اے آر کوڈ موجود نہیں۔ کتاب میں دیا گیا کیو آر کوڈ دیکھیں۔', paused: 'اس کتاب کا اے آر کچھ دیر کے لیے بند ہے۔ بعد میں کوشش کریں۔',
    notLive: 'اس کتاب کا اے آر ابھی دستیاب نہیں۔', notReady: 'اس کتاب کا اے آر اپ ڈیٹ ہو رہا ہے۔ چند منٹ بعد کوشش کریں۔',
    offline: 'ایڈودین سے رابطہ نہیں ہو سکا۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔', retry: 'دوبارہ کوشش کریں',
    camDenied: 'کیمرے کی اجازت نہیں ملی۔ براؤزر کی سیٹنگ میں اس سائٹ کو کیمرے کی اجازت دیں، یا کیمرے کے بغیر دیکھیں۔',
    camNone: 'یہ فون یا براؤزر یہاں کیمرہ نہیں کھول سکتا۔ آپ کیمرے کے بغیر اے آر دیکھ سکتے ہیں۔',
    preview: 'پیش نظارہ: ابھی عوامی نہیں', pages: 'صفحہ منتخب کریں', back: 'واپس', camera: 'کیمرہ', quiz: 'کوئز', listen: 'سنیں', stop: 'روکیں',
    play: 'ویڈیو چلائیں', next: 'اگلا', finish: 'ختم', close: 'بند کریں', score: (a, b) => `آپ کے ${b} میں سے ${a} جواب درست ہیں۔`, right: 'درست!', wrong: 'درست نہیں۔',
    tapToPlay: 'چلانے کے لیے ٹیپ کریں', loadingEngine: 'اے آر لوڈ ہو رہا ہے…', drag: 'گھمانے کے لیے انگلی چلائیں', by: 'از', lang: 'English',
  },
};

let manifest = null;
let lang = 'en';
const t = (k) => T[lang][k];
const stage = document.getElementById('stage');
const ui = { top: null, bottom: null, hint: null, screen: null, sheet: null, toast: null, badge: null };
const media = new Set(); // every <audio>/<video> created, paused when its page is lost
let mode = 'none'; // 'ar' | 'flat'
let mindar = null;
let flat = null;
let activePageId = null;
const pageControls = new Map(); // pageId -> { audios: [{el,item}], videos: [{el,item}], quiz: item|null }

// ── small DOM helpers ─────────────────────────────────────────────────────
function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v !== null && v !== undefined) n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) if (c) n.append(c);
  return n;
}
function clear(node) { if (node) node.remove(); }
function toast(msg, ms = 2600) {
  clear(ui.toast);
  ui.toast = el('div', { class: 'toast', role: 'status', text: msg });
  document.body.append(ui.toast);
  const mine = ui.toast;
  setTimeout(() => { if (ui.toast === mine) clear(mine); }, ms);
}
function setLang(next) {
  lang = next;
  document.documentElement.lang = lang;
  document.body.dir = lang === 'ur' ? 'rtl' : 'ltr';
  if (lang === 'ur') loadUrduFont();
  try { localStorage.setItem('edudeen_ar_lang', lang); } catch { /* private mode */ }
}
let urduFont = null;
function loadUrduFont() {
  if (urduFont) return urduFont;
  const link = el('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;700&display=swap' });
  document.head.append(link);
  urduFont = document.fonts ? document.fonts.load('700 40px "Noto Nastaliq Urdu"', 'اردو').catch(() => null) : Promise.resolve();
  return urduFont;
}

function screen(title, text, buttons = []) {
  clear(ui.screen);
  ui.screen = el('div', { class: 'screen' }, [
    el('div', { class: 'logo', text: 'Edudeen AR' }),
    title ? el('h1', { text: title }) : null,
    text ? el('p', { text }) : null,
    ...buttons,
  ]);
  document.body.append(ui.screen);
  return ui.screen;
}

function topBar() {
  clear(ui.top);
  const sub = manifest?.store?.name ? `${t('by')} ${manifest.store.name}` : '';
  ui.top = el('div', { class: 'bar top' }, [
    el('div', { class: 't' }, [el('b', { text: manifest?.title || 'Edudeen AR' }), sub ? el('span', { text: sub }) : null]),
    manifest?.language === 'en' ? null : el('button', { class: 'pill', type: 'button', text: t('lang'), onclick: () => { setLang(lang === 'ur' ? 'en' : 'ur'); refreshChrome(); } }),
  ]);
  document.body.append(ui.top);
  clear(ui.badge);
  if (manifest?.preview) { ui.badge = el('div', { class: 'badge', text: t('preview') }); document.body.append(ui.badge); }
}

function refreshChrome() {
  topBar();
  if (mode === 'ar') { showHint(!activePageId); bottomBar(); }
  if (mode === 'flat') bottomBar();
  // Labels are drawn into textures: redraw them in the new language.
  relabel();
}

function showHint(on) {
  clear(ui.hint); ui.hint = null;
  if (!on) return;
  ui.hint = el('div', { class: 'hint', 'aria-hidden': 'true' }, [el('p', { text: t('point') })]);
  document.body.append(ui.hint);
}

function bottomBar() {
  clear(ui.bottom);
  const items = [];
  const c = activePageId ? pageControls.get(activePageId) : null;
  if (c) {
    for (const a of c.audios) {
      const playing = !a.el.paused;
      const title = (lang === 'ur' && a.item.titleUr) || a.item.title || t('listen');
      items.push(el('button', { class: 'pill solid', type: 'button', text: `${playing ? '■' : '▶'} ${playing ? t('stop') : title}`,
        onclick: () => { if (a.el.paused) { pauseAll(a.el); a.el.play().catch(() => toast(t('tapToPlay'))); } else a.el.pause(); } }));
    }
    for (const v of c.videos) {
      if (v.el.paused) items.push(el('button', { class: 'pill solid', type: 'button', text: `▶ ${t('play')}`, onclick: () => v.el.play().catch(() => toast(t('tapToPlay'))) }));
    }
    if (c.quiz) items.push(el('button', { class: 'pill solid', type: 'button', text: `? ${t('quiz')}`, onclick: () => openQuiz(c.quiz) }));
  }
  if (mode === 'flat') {
    items.push(el('button', { class: 'pill', type: 'button', text: t('pages'), onclick: () => pagePicker() }));
    if (cameraPossible()) items.push(el('button', { class: 'pill', type: 'button', text: t('camera'), onclick: () => { stopFlat(); startAR(); } }));
  } else if (mode === 'ar') {
    items.push(el('button', { class: 'pill', type: 'button', text: t('noCamera'), onclick: () => { stopAR(); startFlat(); } }));
  }
  ui.bottom = el('div', { class: 'bar bottom' }, items);
  document.body.append(ui.bottom);
}

function pauseAll(except) {
  for (const m of media) if (m !== except && !m.paused) m.pause();
}

// ── quiz ──────────────────────────────────────────────────────────────────
function openQuiz(item) {
  let i = 0;
  let score = 0;
  const render = () => {
    clear(ui.sheet);
    if (i >= item.questions.length) {
      ui.sheet = el('div', { class: 'sheet', role: 'dialog', 'aria-label': item.title }, [
        el('h2', { text: item.title }), el('p', { text: t('score')(score, item.questions.length) }),
        el('div', { class: 'row' }, [el('button', { class: 'btn', type: 'button', text: t('close'), onclick: () => { clear(ui.sheet); ui.sheet = null; } })]),
      ]);
      document.body.append(ui.sheet);
      return;
    }
    const q = item.questions[i];
    let answered = false;
    const feedback = el('p', { class: 'muted', 'aria-live': 'polite' });
    const next = el('button', { class: 'btn', type: 'button', text: i === item.questions.length - 1 ? t('finish') : t('next'), disabled: true, onclick: () => { i++; render(); } });
    const opts = q.options.map((o, k) => el('button', { class: 'opt', type: 'button', text: o, onclick: (e) => {
      if (answered) return;
      answered = true;
      const ok = k === q.answer;
      if (ok) score++;
      e.currentTarget.classList.add(ok ? 'right' : 'wrong');
      if (!ok) opts[q.answer].classList.add('right');
      feedback.textContent = ok ? t('right') : t('wrong');
      next.disabled = false;
    } }));
    ui.sheet = el('div', { class: 'sheet', role: 'dialog', 'aria-label': item.title }, [
      el('p', { class: 'muted', text: `${item.title} · ${i + 1}/${item.questions.length}` }),
      el('h2', { text: q.q }), ...opts, feedback,
      el('div', { class: 'row' }, [el('button', { class: 'btn ghost', type: 'button', text: t('close'), onclick: () => { clear(ui.sheet); ui.sheet = null; } }), next]),
    ]);
    document.body.append(ui.sheet);
  };
  render();
}

// ── page content in three.js ──────────────────────────────────────────────
// A page is 1 unit wide (MindAR's convention), centred on its anchor; height = aspect. u/v are fractions from the
// page's top-left. +z comes out of the page towards the reader.
const pos = (page, u, v) => new THREE.Vector3(u - 0.5, (0.5 - v) * page.aspect, 0);
const labelMeshes = []; // { mesh, item } for redraw on language change
let gltfLoaderPromise = null;

function gltfLoader() {
  if (!gltfLoaderPromise) {
    gltfLoaderPromise = Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/loaders/DRACOLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
    ]).then(([g, d, m]) => {
      const loader = new g.GLTFLoader();
      const draco = new d.DRACOLoader();
      draco.setDecoderPath('/ar-vendor/three-0.160.0/addons/libs/draco/gltf/');
      loader.setDRACOLoader(draco);
      loader.setMeshoptDecoder(m.MeshoptDecoder);
      loader.setCrossOrigin('anonymous');
      return loader;
    });
  }
  return gltfLoaderPromise;
}

function labelTexture(item) {
  const text = (lang === 'ur' && item.textUr) || item.text || item.textUr;
  const rtl = /[؀-ۿ]/.test(text);
  const fontPx = 64;
  const font = `700 ${fontPx}px ${rtl ? '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", sans-serif' : 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif'}`;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + fontPx;
  const h = Math.ceil(fontPx * (rtl ? 2.1 : 1.6));
  c.width = Math.min(2048, w); c.height = h;
  g.font = font;
  g.fillStyle = item.bg || '#FFFFFF';
  const r = h / 2.6;
  g.beginPath(); g.roundRect(0, 0, c.width, c.height, r); g.fill();
  g.fillStyle = item.color || '#1E3A8A';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = rtl ? 'rtl' : 'ltr';
  g.fillText(text, c.width / 2, c.height / 2 + (rtl ? fontPx * 0.15 : 0), c.width - fontPx / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, aspect: c.width / c.height };
}

function makeLabel(page, item) {
  const group = new THREE.Group();
  const { tex, aspect } = labelTexture(item);
  const hgt = item.size;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(hgt * aspect, hgt), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  const p = pos(page, item.u, item.v);
  mesh.position.set(p.x, p.y, 0.03);
  group.add(mesh);
  labelMeshes.push({ mesh, item });
  if (item.tu !== null && item.tu !== undefined) {
    const tp = pos(page, item.tu, item.tv);
    const color = new THREE.Color(item.color || '#1E3A8A');
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p.x, p.y, 0.025), new THREE.Vector3(tp.x, tp.y, 0.02)]), new THREE.LineBasicMaterial({ color }));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.008, 20), new THREE.MeshBasicMaterial({ color }));
    dot.position.set(tp.x, tp.y, 0.02);
    group.add(line, dot);
  }
  return group;
}

function relabel() {
  for (const { mesh, item } of labelMeshes) {
    const { tex, aspect } = labelTexture(item);
    mesh.material.map?.dispose();
    mesh.material.map = tex;
    mesh.material.needsUpdate = true;
    mesh.geometry.dispose();
    mesh.geometry = new THREE.PlaneGeometry(item.size * aspect, item.size);
  }
}

const mixers = [];
const spinners = [];

function makeModel(page, item) {
  const outer = new THREE.Group();
  const p = pos(page, item.u, item.v);
  outer.position.set(p.x, p.y, item.z);
  outer.rotation.x = Math.PI / 2; // models are Y-up; stand them up out of the page
  const inner = new THREE.Group();
  inner.rotation.set(THREE.MathUtils.degToRad(item.rotX), THREE.MathUtils.degToRad(item.rotY), THREE.MathUtils.degToRad(item.rotZ));
  outer.add(inner);
  gltfLoader().then((loader) => loader.loadAsync(item.url)).then((gltf) => {
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const k = item.scale / (Math.max(size.x, size.y, size.z) || 1);
    model.scale.setScalar(k);
    const b2 = new THREE.Box3().setFromObject(model);
    const c = b2.getCenter(new THREE.Vector3());
    model.position.set(-c.x, -b2.min.y, -c.z); // centred, standing on the page
    inner.add(model);
    if (item.animate && gltf.animations?.length) {
      const mixer = new THREE.AnimationMixer(model);
      gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
      mixers.push(mixer);
    }
    if (item.spin) spinners.push(inner);
  }).catch(() => toast('3D model could not load'));
  return outer;
}

function makeVideo(page, item, controls) {
  const v = el('video', { playsinline: true, 'webkit-playsinline': true, crossorigin: 'anonymous', preload: 'metadata', src: item.url });
  v.loop = !!item.loop;
  v.addEventListener('play', () => bottomBar());
  v.addEventListener('pause', () => bottomBar());
  media.add(v);
  controls.videos.push({ el: v, item });
  const tex = new THREE.VideoTexture(v);
  tex.colorSpace = THREE.SRGBColorSpace;
  const w = item.w;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w * item.aspect), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  const p = pos(page, item.u, item.v);
  mesh.position.set(p.x, p.y, 0.01);
  v.addEventListener('loadedmetadata', () => {
    if (v.videoWidth && v.videoHeight) { mesh.geometry.dispose(); mesh.geometry = new THREE.PlaneGeometry(w, (w * v.videoHeight) / v.videoWidth); }
  });
  return mesh;
}

function buildPage(page) {
  const group = new THREE.Group();
  const controls = { audios: [], videos: [], quiz: null };
  for (const item of page.items || []) {
    if (item.type === 'model') group.add(makeModel(page, item));
    else if (item.type === 'video') group.add(makeVideo(page, item, controls));
    else if (item.type === 'label') group.add(makeLabel(page, item));
    else if (item.type === 'audio') {
      const a = el('audio', { preload: 'none', src: item.url, crossorigin: 'anonymous' });
      a.addEventListener('play', () => bottomBar());
      a.addEventListener('pause', () => bottomBar());
      a.addEventListener('ended', () => bottomBar());
      media.add(a);
      controls.audios.push({ el: a, item });
    } else if (item.type === 'quiz') controls.quiz = item;
  }
  pageControls.set(page.id, controls);
  return group;
}

function onPageShown(page) {
  activePageId = page.id;
  const c = pageControls.get(page.id);
  for (const v of c?.videos ?? []) v.el.play().catch(() => bottomBar());
  for (const a of c?.audios ?? []) if (a.item.autoplay) { pauseAll(a.el); a.el.play().catch(() => bottomBar()); }
  track('page', page.id);
  bottomBar();
}
function onPageHidden(page) {
  const c = pageControls.get(page.id);
  for (const v of c?.videos ?? []) v.el.pause();
  for (const a of c?.audios ?? []) a.el.pause();
  if (activePageId === page.id) activePageId = null;
  bottomBar();
}

// ── camera AR (MindAR) ────────────────────────────────────────────────────
function cameraPossible() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext;
}

async function startAR() {
  if (!cameraPossible()) { screen('', t('camNone'), [el('button', { class: 'big', type: 'button', text: t('noCamera'), onclick: () => { clear(ui.screen); startFlat(); } })]); return; }
  const wait = screen(t('loadingEngine'), '', [el('div', { class: 'progress' }, [el('i')])]);
  try {
    const { MindARThree } = await import('/ar-vendor/mindar-1.2.5/mindar-image-three.prod.js');
    stage.innerHTML = '';
    mindar = new MindARThree({
      container: stage, imageTargetSrc: manifest.targetsUrl, maxTrack: 1,
      uiLoading: 'no', uiScanning: 'no', uiError: 'no', filterMinCF: 0.0001, filterBeta: 0.001, missTolerance: 5, warmupTolerance: 3,
    });
    const { renderer, scene, camera } = mindar;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.2));
    const dir = new THREE.DirectionalLight(0xffffff, 1.6);
    dir.position.set(0.5, 1, 2);
    scene.add(dir);
    for (const page of manifest.pages) {
      const anchor = mindar.addAnchor(page.index);
      anchor.group.add(buildPage(page));
      anchor.onTargetFound = () => { showHint(false); onPageShown(page); };
      anchor.onTargetLost = () => { onPageHidden(page); if (!activePageId) showHint(true); };
    }
    await mindar.start();
    clear(wait); ui.screen = null;
    mode = 'ar';
    topBar(); showHint(true); bottomBar();
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = clock.getDelta();
      mixers.forEach((m) => m.update(dt));
      spinners.forEach((g) => { g.rotation.y += dt * 0.6; });
      renderer.render(scene, camera);
    });
  } catch (err) {
    console.error(err);
    stopAR();
    const denied = /Permission|NotAllowed|denied/i.test(String(err?.name || err?.message || err));
    screen('', denied ? t('camDenied') : t('camNone'), [
      el('button', { class: 'big', type: 'button', text: t('noCamera'), onclick: () => { clear(ui.screen); startFlat(); } }),
      el('button', { class: 'link', type: 'button', text: t('retry'), onclick: () => { clear(ui.screen); startAR(); } }),
    ]);
  }
}

function stopAR() {
  if (mindar) {
    try { mindar.renderer.setAnimationLoop(null); mindar.stop(); } catch { /* already stopped */ }
    mindar = null;
  }
  resetContent();
  showHint(false);
  stage.innerHTML = '';
  mode = 'none';
}

function resetContent() {
  pauseAll(null);
  media.clear();
  pageControls.clear();
  labelMeshes.length = 0; mixers.length = 0; spinners.length = 0;
  activePageId = null;
}

// ── without camera: the page on screen with its content, drag to turn ────
function startFlat(pageIndex = 0) {
  stopFlat();
  mode = 'flat';
  const page = manifest.pages[pageIndex] || manifest.pages[0];
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x0b1f44);
  stage.innerHTML = '';
  stage.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.2));
  const dir = new THREE.DirectionalLight(0xffffff, 1.6);
  dir.position.set(0.5, 1, 2);
  scene.add(dir);
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.01, 50);
  const fit = Math.max(page.aspect, (1 / (innerWidth / innerHeight))) * 1.25;
  camera.position.set(0, 0, fit / (2 * Math.tan(THREE.MathUtils.degToRad(22.5))));
  const holder = new THREE.Group();
  holder.rotation.x = -0.35;
  scene.add(holder);
  const tex = new THREE.TextureLoader().setCrossOrigin('anonymous').load(page.imageUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  holder.add(new THREE.Mesh(new THREE.PlaneGeometry(1, page.aspect), new THREE.MeshBasicMaterial({ map: tex })));
  holder.add(buildPage(page));
  // drag to turn
  let drag = null;
  const down = (e) => { drag = { x: e.clientX, y: e.clientY, rx: holder.rotation.x, ry: holder.rotation.y }; };
  const move = (e) => {
    if (!drag) return;
    holder.rotation.y = drag.ry + (e.clientX - drag.x) / 200;
    holder.rotation.x = Math.max(-1.3, Math.min(0.6, drag.rx + (e.clientY - drag.y) / 200));
  };
  const up = () => { drag = null; };
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.addEventListener('pointerdown', down);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  const onResize = () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); };
  addEventListener('resize', onResize);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    mixers.forEach((m) => m.update(dt));
    spinners.forEach((g) => { g.rotation.y += dt * 0.6; });
    renderer.render(scene, camera);
  });
  flat = { renderer, cleanup: () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('resize', onResize); } };
  topBar();
  onPageShown(page);
  toast(t('drag'));
}

function stopFlat() {
  if (!flat) return;
  flat.renderer.setAnimationLoop(null);
  flat.cleanup();
  flat.renderer.dispose();
  flat = null;
  resetContent();
  stage.innerHTML = '';
  mode = 'none';
}

function pagePicker() {
  clear(ui.sheet);
  ui.sheet = el('div', { class: 'sheet', role: 'dialog', 'aria-label': t('pages') }, [
    el('h2', { text: t('pages') }),
    el('div', { class: 'thumbs' }, manifest.pages.map((p, i) => el('button', { type: 'button', onclick: () => { clear(ui.sheet); ui.sheet = null; startFlat(i); } }, [
      el('img', { src: p.imageUrl, alt: '', loading: 'lazy' }), el('span', { text: p.name }),
    ]))),
    el('div', { class: 'row' }, [el('button', { class: 'btn ghost', type: 'button', text: t('close'), onclick: () => { clear(ui.sheet); ui.sheet = null; } })]),
  ]);
  document.body.append(ui.sheet);
}

// ── scans (anonymous counts: page, city, device) ──────────────────────────
let place = null;
async function geo() {
  if (place) return place;
  place = fetch('/ar-geo', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return place;
}
function once(key) {
  try {
    const k = `edudeen_ar_${code}_${key}`;
    if (sessionStorage.getItem(k)) return false;
    sessionStorage.setItem(k, '1');
  } catch { /* private mode: count anyway */ }
  return true;
}
async function track(event, pageId) {
  if (!manifest || manifest.preview) return;
  if (!once(event === 'page' ? `p_${pageId}` : 'open')) return;
  const g = event === 'open' ? await geo() : {};
  fetch(`${API}/api/ar/scan/${code}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true,
    body: JSON.stringify({ event, pageId, city: g.city || '', country: g.country || '' }),
  }).catch(() => undefined);
}

// ── start ─────────────────────────────────────────────────────────────────
async function load() {
  screen(t('loading'), '', [el('div', { class: 'progress' }, [el('i', { style: 'width:40%' })])]);
  if (!code) { screen('', t('notFound')); return; }
  let res;
  try {
    const r = await fetch(`${API}/api/ar/view/${code}${previewToken ? `?preview=${encodeURIComponent(previewToken)}` : ''}`);
    if (r.status === 404) { screen('', t('notFound')); return; }
    if (!r.ok) throw new Error(String(r.status));
    res = await r.json();
  } catch {
    screen('', t('offline'), [el('button', { class: 'big', type: 'button', text: t('retry'), onclick: () => load() })]);
    return;
  }
  const data = res?.data;
  if (!data?.available) {
    if (data?.title) document.title = `${data.title} · Edudeen AR`;
    screen(data?.title || '', data?.reason === 'paused' ? t('paused') : data?.reason === 'not_ready' ? t('notReady') : t('notLive'));
    return;
  }
  manifest = data;
  document.title = `${data.title} · Edudeen AR`;
  let saved = null;
  try { saved = localStorage.getItem('edudeen_ar_lang'); } catch { /* private mode */ }
  setLang(saved === 'ur' || saved === 'en' ? saved : data.language === 'ur' ? 'ur' : 'en');
  track('open');
  // Warm the caches while the reader reads the intro.
  import('/ar-vendor/mindar-1.2.5/mindar-image-three.prod.js').catch(() => undefined);
  fetch(data.targetsUrl, { mode: 'cors' }).catch(() => undefined);
  intro();
}

function intro() {
  topBar();
  const s = screen(manifest.title, t('intro'), [
    el('button', { class: 'big', type: 'button', text: t('start'), onclick: () => { clear(s); ui.screen = null; startAR(); } }),
    el('button', { class: 'link', type: 'button', text: t('noCamera'), onclick: () => { clear(s); ui.screen = null; startFlat(); } }),
  ]);
  // keep the top bar (language switch) above the intro screen
  s.style.zIndex = '19';
}

load();
