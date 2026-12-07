import { gsap } from 'gsap';
import { config } from './config.js';
import { SceneManager } from './scene/SceneManager.js';
import { BloomSequence } from './utils/animation.js';
import './styles/main.css';

const ids = ['garden', 'opening', 'opening-title', 'start', 'skip', 'dedication', 'title', 'message',
  'closing', 'signature', 'controls', 'replay', 'sound', 'music-title', 'heart', 'fullscreen', 'fallback',
  'hint', 'surprise', 'palette', 'butterflies', 'reset-camera', 'finale', 'finale-start',
  'finale-message', 'finale-title', 'finale-replay', 'finale-return', 'sunflower-start', 'sunflower',
  'sunflower-seed', 'sunflower-plant', 'sunflower-field', 'sunflower-read', 'sunflower-letter',
  'sunflower-aerial', 'sunflower-final', 'sunflower-skip', 'sunflower-replay', 'sunflower-return'];
const ui = Object.fromEntries(ids.map(id => [id, document.getElementById(id)]));
const portrait = matchMedia('(max-aspect-ratio: 98/100)');
const events = new AbortController();
let scene;
let sequence;
let audio;
let audioFade;
let started = false;
let wantsMusic = true;
let audioAttempt = 0;
let firstTouch = false;
let leavingFinale = false;
let loadingSunflowers = false;
let SunflowerChapter;

ui['opening-title'].textContent = config.openingMessage;
ui.title.textContent = config.recipientName.trim() ? 'For You, ' + config.recipientName.trim() : config.title;
for (const text of config.mainMessage) {
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  ui.message.append(paragraph);
}
const chance = document.createElement('span');
chance.className = 'dedication-chance';
chance.textContent = config.chanceMessage;
ui.message.lastElementChild.append(' ', chance);

for (const [index, text] of config.closingMessage.entries()) {
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  if (index === 1) paragraph.className = 'dedication-proposal';
  if (index === config.closingMessage.length - 1) paragraph.className = 'dedication-heartbeat';
  ui.closing.append(paragraph);
}
if (config.senderName.trim()) {
  ui.signature.textContent = 'With love, ' + config.senderName.trim();
  ui.signature.hidden = false;
}
ui.heart.hidden = !config.hearts;
ui.fullscreen.hidden = !document.fullscreenEnabled;

function listen(target, name, handler, options = {}) {
  target.addEventListener(name, handler, { ...options, signal: events.signal });
}

function fallback() {
  sequence?.dispose();
  scene = null;
  ui.garden.hidden = true;
  ui.fallback.hidden = false;
  ui.skip.hidden = true;
  ui.controls.hidden = true;
  ui.hint.hidden = true;
  ui.finale.hidden = true;
  ui.sunflower.hidden = true;
  ui['finale-start'].hidden = true;
  document.body.classList.remove('constellation-active', 'sunflower-active');
  ui.surprise.textContent = '';
  if (started) showMessage();
}

function showMessage() {
  ui.opening.hidden = true;
  ui.dedication.hidden = false;
  ui.title.focus({ preventScroll: true });
}

try {
  scene = new SceneManager(ui.garden, fallback);
  sequence = new BloomSequence(scene, ui, config.animationDuration);
  scene.onGardenTouch = () => {
    firstTouch = true;
    ui.hint.classList.remove('visible');
  };
  scene.onSurprise = visible => {
    ui.surprise.textContent = visible ? config.garden.surprise : '';
    ui.surprise.classList.toggle('visible', visible);
  };
  scene.onReveal = () => {
    ui.hint.hidden = firstTouch;
    ui.hint.classList.toggle('visible', !firstTouch);
  };
  ui.butterflies.hidden = scene.garden.butterflyCount === 0;
  ui['finale-start'].hidden = false;
} catch (error) {
  console.warn('Unable to initialize the 3D garden.', error);
  fallback();
}

function getMusicSource() {
  if (!config.music.enabled) return null;
  const external = __ETERNAL_BLOOM_MUSIC_URL__.trim();
  if (external) {
    try {
      const url = new URL(external);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    } catch {
      // An invalid URL leaves the development fallback available.
    }
  }
  if (import.meta.env.DEV && __ETERNAL_BLOOM_LOCAL_MUSIC__) {
    return new URL(import.meta.env.BASE_URL + config.music.path.replace(/^\/+/, ''), document.baseURI).href;
  }
  return null;
}

function configureMusic() {
  const source = getMusicSource();
  if (!source) return;
  ui['music-title'].textContent = config.music.title;
  updateSoundLabel();
  audio = new Audio();
  audio.loop = true;
  audio.preload = 'metadata';
  audio.volume = 0;
  listen(audio, 'canplay', () => { ui.sound.hidden = false; });
  listen(audio, 'playing', () => { setMusicPlaying(wantsMusic); });
  listen(audio, 'waiting', () => { setMusicPlaying(false); });
  listen(audio, 'pause', () => { setMusicPlaying(false); });
  listen(audio, 'error', () => {
    audioFade?.kill();
    setMusicPlaying(false);
    ui.sound.hidden = true;
  });
  audio.src = source;
}

function playMusic() {
  if (!audio || !wantsMusic || audio.error) return;
  const attempt = ++audioAttempt;
  audioFade?.kill();
  audio.play().then(() => {
    if (!wantsMusic || attempt !== audioAttempt || audio.error) return;
    setMusicPlaying(!audio.paused && audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA);
    audioFade = gsap.to(audio, { volume: Math.min(1, Math.max(0, config.music.volume)), duration: 3, ease: 'sine.inOut' });
  }).catch(() => {
    if (attempt === audioAttempt && !audio.error) {
      wantsMusic = false;
      setMusicPlaying(false);
      updateSoundLabel();
      ui.sound.hidden = false;
    }
  });
}

function setMusicPlaying(playing) {
  ui.sound.classList.toggle('playing', playing);
}

function updateSoundLabel() {
  const label = wantsMusic ? 'Mute music' : 'Unmute or play music';
  ui.sound.setAttribute('aria-label', 'Mute music · ' + config.music.title);
  ui.sound.setAttribute('aria-pressed', String(!wantsMusic));
  ui.sound.title = label;
}

function replay() {
  if (scene) {
    ui.hint.hidden = true;
    sequence.start();
  }
  else showMessage();
}

function openFinale() {
  if (!scene) return;
  ui.dedication.hidden = true;
  ui.controls.hidden = true;
  ui.hint.hidden = true;
  ui.surprise.classList.remove('visible');
  ui.finale.hidden = false;
  ui['finale-message'].hidden = true;
  ui['finale-replay'].hidden = true;
  ui['sunflower-start'].hidden = true;
  document.body.classList.add('constellation-active');
  ui['finale-return'].focus({ preventScroll: true });
  scene.startFinale(() => {
    ui['finale-message'].hidden = false;
    ui['finale-replay'].hidden = false;
    ui['sunflower-start'].hidden = false;
    if (document.activeElement === ui['finale-return']) ui['finale-title'].focus({ preventScroll: true });
  });
}

function leaveFinale(restart) {
  if (!scene || leavingFinale) return;
  leavingFinale = true;
  ui['finale-replay'].disabled = ui['finale-return'].disabled = ui['sunflower-start'].disabled = true;
  ui['finale-message'].hidden = true;
  scene.leaveFinale(() => {
    leavingFinale = false;
    ui['finale-replay'].disabled = ui['finale-return'].disabled = ui['sunflower-start'].disabled = false;
    if (restart) {
      openFinale();
      return;
    }
    restoreFlowers();
  });
}

function restoreFlowers() {
  ui.finale.hidden = true;
  document.body.classList.remove('constellation-active', 'sunflower-active');
  ui.dedication.hidden = false;
  ui.controls.hidden = false;
  scene.onReveal();
  ui['finale-start'].focus({ preventScroll: true });
}

function sunflowerPhase(phase) {
  const focus = document.activeElement;
  ui.sunflower.dataset.phase = phase;
  for (const panel of ['seed', 'field', 'letter', 'final']) {
    ui['sunflower-' + panel].hidden = panel === 'field' ? phase !== 'explore' : panel !== phase;
  }
  ui['sunflower-skip'].hidden = !['flight', 'growth', 'field', 'aerial'].includes(phase);
  if (phase === 'letter') {
    ui['sunflower-letter'].scrollTop = 0;
    ui['sunflower-letter'].focus({ preventScroll: true });
  } else if (focus === document.body || (ui.sunflower.contains(focus) && focus.closest('[hidden]'))) {
    const control = phase === 'seed' ? ui['sunflower-plant'] :
      phase === 'explore' ? ui['sunflower-read'] :
        ui['sunflower-skip'].hidden ? ui['sunflower-return'] : ui['sunflower-skip'];
    control.focus({ preventScroll: true });
  }
}

async function openSunflowers() {
  if (!scene || leavingFinale || loadingSunflowers) return;
  const current = scene;
  loadingSunflowers = true;
  ui['sunflower-start'].setAttribute('aria-busy', 'true');
  try {
    SunflowerChapter ??= (await import('./scene/SunflowerUniverse.js')).SunflowerUniverse;
    if (scene !== current || leavingFinale || (ui.finale.hidden && ui.sunflower.hidden)) return;
    current.startSunflowers(SunflowerChapter, sunflowerPhase);
    ui.finale.hidden = true;
    ui.sunflower.hidden = false;
    document.body.classList.add('sunflower-active');
    ui['sunflower-skip'].focus({ preventScroll: true });
  } catch (error) {
    console.warn('Unable to open the sunflower chapter.', error);
    ui['sunflower-start'].focus({ preventScroll: true });
  } finally {
    loadingSunflowers = false;
    ui['sunflower-start'].removeAttribute('aria-busy');
  }
}

function returnFromSunflowers() {
  if (!scene?.sunflowers || leavingFinale) return;
  leavingFinale = true;
  ui.sunflower.hidden = true;
  scene.leaveSunflowers(() => {
    leavingFinale = false;
    restoreFlowers();
  });
}

configureMusic();
listen(ui.start, 'click', () => {
  started = true;
  document.body.classList.add('started');
  playMusic();
  replay();
}, { once: true });
listen(ui.replay, 'click', replay);
listen(ui['finale-start'], 'click', openFinale);
listen(ui['finale-replay'], 'click', () => leaveFinale(true));
listen(ui['finale-return'], 'click', () => leaveFinale(false));
listen(ui['sunflower-start'], 'click', openSunflowers);
listen(ui['sunflower-replay'], 'click', openSunflowers);
listen(ui['sunflower-return'], 'click', returnFromSunflowers);
listen(ui['sunflower-plant'], 'click', () => scene?.sunflowers?.plant());
listen(ui['sunflower-read'], 'click', () => scene?.sunflowers?.revealLetter(scene.camera));
listen(ui['sunflower-aerial'], 'click', () => scene?.sunflowers?.aerial(scene.camera));
listen(ui['sunflower-skip'], 'click', () => scene?.sunflowers?.skip(scene.camera));
listen(ui.skip, 'click', () => sequence.complete());
listen(ui.heart, 'click', () => scene?.releaseHearts());
listen(ui['reset-camera'], 'click', () => scene?.resetCamera());
listen(ui.butterflies, 'click', () => {
  if (scene) ui.butterflies.setAttribute('aria-pressed', String(scene.garden.toggleButterflies()));
});
listen(ui.palette, 'click', () => scene?.garden.cycleSelected());
listen(ui.sound, 'click', () => {
  if (!audio) return;
  wantsMusic = !wantsMusic;
  updateSoundLabel();
  if (wantsMusic) playMusic();
  else {
    audioAttempt++;
    audioFade?.kill();
    setMusicPlaying(false);
    audioFade = gsap.to(audio, { volume: 0, duration: 0.32, onComplete: () => audio.pause() });
  }
});

listen(ui.fullscreen, 'click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    console.warn('Fullscreen is unavailable.', error);
  }
});
listen(document, 'fullscreenchange', () => {
  const label = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen';
  ui.fullscreen.setAttribute('aria-label', label);
  ui.fullscreen.title = label;
});
listen(document, 'visibilitychange', () => sequence?.pause(document.hidden));
listen(portrait, 'change', () => scene?.resize());

function dispose() {
  events.abort();
  sequence?.dispose();
  scene?.dispose();
  audioFade?.kill();
  if (audio) {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
}

listen(window, 'pagehide', event => { if (!event.persisted) dispose(); });
if (import.meta.hot) import.meta.hot.dispose(dispose);
