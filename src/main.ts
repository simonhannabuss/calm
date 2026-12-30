import '@fontsource/urbanist/300.css';
import '@fontsource/urbanist/400.css';
import '@fontsource/urbanist/500.css';
import '@fontsource/urbanist/600.css';
import './styles.css';
import forestImg from './assets/forest.jpg';
import mistyImg from './assets/misty.jpg';
import * as audio from './audio';
import { auth } from './auth';
import {
  BELLS, SCENES, SOUNDS, fmt, hasBeenWelcomed, label, loadSettings, markWelcomed, saveSettings,
  type BellId, type SceneId, type Settings, type SoundId,
} from './settings';

type Phase = 'set' | 'running' | 'paused' | 'complete';

const settings: Settings = loadSettings();
let phase: Phase = 'set';
let drawerOpen = false;
let welcomeOpen = !hasBeenWelcomed();
let bellTab: 'start' | 'end' = 'start';
let newBellSec = 10 * 60;
let remaining = settings.durationSec;
let endAt = 0;
let sessionLength = settings.durationSec;
let rungIntervals = new Set<number>();
let wakeLock: WakeLockSentinel | null = null;
let idleTimer: number | undefined;

const MAX_MIN = 180;
const PRESETS = [5, 10, 20, 30, 45, 60];
const app = document.getElementById('app')!;

// ---------- scene ----------
const SCENE_BG: Record<SceneId, string> = {
  forest: `url(${forestImg})`,
  misty: `url(${mistyImg})`,
  ocean: 'linear-gradient(180deg,#b9ccd3 0%,#6f8e9b 50%,#2b4552 100%)',
  meadow: 'linear-gradient(180deg,#efe2b0 0%,#a9b86a 55%,#4f6b2e 100%)',
  lake: 'linear-gradient(180deg,#d9c3cf 0%,#8c86a6 50%,#2e3a57 100%)',
};

// ---------- icons ----------
const ICON: Record<string, string> = {
  forest: '<path d="M12 3 7 10h3l-4 6h12l-4-6h3L12 3zM12 16v5"/>',
  ocean: '<path d="M3 9c2 0 2-2 4.5-2S10 9 12 9s2-2 4.5-2S19 9 21 9M3 15c2 0 2-2 4.5-2S10 15 12 15s2-2 4.5-2S19 15 21 15"/>',
  birdsong: '<path d="M16.5 6.5a2.5 2.5 0 0 0-2.5 2.5v1.2L4 17h8a6 6 0 0 0 6-6V9.2L20.5 8l-2-1.1a2.5 2.5 0 0 0-2-.4zM9 17l-1.5 3M12 17l-.5 3"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
  silence: '<path d="M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6"/>',
  bowl: '<path d="M3 11h18a9 7 0 0 1-18 0zM8 21h8M9 7c0-1 1-2 1-3M14 7c0-1 1-2 1-3"/>',
  chime: '<path d="M5 3h14M8 3v10M12 3v14M16 3v8"/>',
  none: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM5.6 5.6l12.8 12.8"/>',
  rain: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
};
const icon = (name: string, size = 24) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;
const PAUSE = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="2" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="2" fill="currentColor"/></svg>';
const PLAY = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 8 4.5z" fill="currentColor"/></svg>';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

// ---------- helpers ----------
const minutes = () => Math.floor(settings.durationSec / 60);
const seconds = () => settings.durationSec % 60;
function setDuration(sec: number) {
  settings.durationSec = Math.max(0, Math.min(MAX_MIN * 60 + 55, sec));
  persist();
}
function persist() { saveSettings(settings); }
const validBells = (len: number) => [...settings.intervalBells].filter(b => b > 0 && b < len).sort((a, b) => a - b);

// ---------- views ----------
const digits = (n: number) => String(n).padStart(2, '0').split('').map(c => `<i>${c}</i>`).join('');
const SETTINGS_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';

function wheelColumn(kind: 'min' | 'sec'): string {
  const cur = kind === 'min' ? minutes() : seconds();
  return `
    <div class="wheel-col wheel-${kind}" data-wheel="${kind}" tabindex="0" role="spinbutton"
      aria-label="${kind === 'min' ? 'Minutes' : 'Seconds'}" aria-valuenow="${cur}" aria-valuemin="0" aria-valuemax="${kind === 'min' ? MAX_MIN : 55}">
      ${'<span class="w-item"></span>'.repeat(7)}
    </div>`;
}

function topBar(): string {
  const signIn = auth.enabled ? `<button class="btn btn-cta btn-top" data-act="signin">Sign in</button>` : '';
  return `<header class="top">${signIn}
    <button class="icon-btn" data-act="settings" aria-label="Settings" title="Settings (S)" aria-expanded="${drawerOpen}">${SETTINGS_ICON}</button></header>`;
}

function progress(len: number, elapsed: number): string {
  const pct = Math.min(100, (elapsed / len) * 100);
  const marks = validBells(len).map(b => `<span class="mark" style="left:${(b / len) * 100}%"><i></i><em>${fmt(b)}</em></span>`).join('');
  return `<div class="progress" aria-hidden="true"><div class="track"></div><div class="elapsed" style="width:${pct}%"></div>
    <div class="now" style="left:${pct}%"></div>${marks}</div>`;
}

// Each screen has three parts. The middle (the time) never moves:
// the parts above and below are positioned off it, so changing them
// can't push the time or the buttons around.
function stage(): { above: string; center: string; below: string } {
  if (phase === 'set') {
    return {
      above: `<p class="hint">Scroll or drag the numbers to set the time</p>`,
      center: `<div class="clock wheel">${wheelColumn('min')}<span class="colon">:</span>${wheelColumn('sec')}</div>`,
      below: `<div class="chips presets">${PRESETS.map(p => `<button class="chip ${settings.durationSec === p * 60 ? 'on' : ''}" data-preset="${p}">${p === 60 ? '1 hour' : p + ' min'}</button>`).join('')}</div>
        <button class="btn btn-cta" data-act="begin">Begin</button>`,
    };
  }
  if (phase === 'complete') {
    const bells = validBells(sessionLength).length;
    const summary = [label(SCENES, settings.scene), label(SOUNDS, settings.sound), bells ? `${bells} interval bell${bells > 1 ? 's' : ''}` : '']
      .filter(Boolean).join('  ·  ');
    const mins = Math.round(sessionLength / 60);
    return {
      above: `<p class="eyebrow">Session complete</p>`,
      center: `<h1 class="duration">${mins >= 1 ? `${mins} minute${mins === 1 ? '' : 's'}` : `${sessionLength} seconds`}</h1>`,
      below: `<p class="summary">${esc(summary)}</p>
        <div class="row"><button class="btn btn-cta" data-act="again">Begin again</button><button class="btn btn-alt" data-act="done">Done</button></div>`,
    };
  }
  const paused = phase === 'paused';
  const [mm, ss] = fmt(remaining).split(':');
  return {
    above: paused ? '<p class="eyebrow">Paused</p>' : '',
    center: `<div class="clock time ${paused ? 'dim' : ''}" role="timer"><span class="mm">${digits(+mm)}</span><span class="colon">:</span><span class="ss">${digits(+ss)}</span></div>`,
    below: `<button class="round ${paused ? 'resume' : ''}" data-act="${paused ? 'resume' : 'pause'}" aria-label="${paused ? 'Resume' : 'Pause'}">${paused ? PLAY : PAUSE}</button>
      <p class="round-label">${paused ? 'Resume' : 'Pause'}</p>
      ${paused ? '<button class="btn btn-alt" data-act="end">End session</button>' : ''}`,
  };
}

function bottomHint(): string {
  if (phase === 'running') {
    const elapsed = sessionLength - remaining;
    const next = validBells(sessionLength).find(b => b > elapsed);
    return `${next ? `Next bell at ${fmt(next)} · ` : ''}Space to pause · Esc to end`;
  }
  if (phase === 'paused') return 'Space to resume · Esc to end';
  if (phase === 'complete') return 'The end bell has rung. Take a moment before you move on.';
  return 'Press Enter to begin · S for settings';
}

function intervalChips(): string {
  return [...settings.intervalBells].sort((a, b) => a - b)
    .map(b => `<button class="chip on" data-removebell="${b}" aria-label="Remove bell at ${fmt(b)}">${fmt(b)} ×</button>`).join('')
    + `<span class="note">${settings.intervalBells.length ? 'into the session' : 'None yet'}</span>`;
}

function drawer(): string {
  const bellSel = bellTab === 'start' ? settings.startBell : settings.endBell;
  return `
    <button class="key close" data-act="close" aria-label="Close settings">Esc</button>
    <section><h3>Scene</h3><div class="scenes">
      ${SCENES.map(s => `<button class="scene-card ${settings.scene === s.id ? 'on' : ''}" data-scene="${s.id}" aria-pressed="${settings.scene === s.id}">
        <span class="thumb" style="background-image:${SCENE_BG[s.id]}"></span><span>${s.label}</span></button>`).join('')}
    </div></section>
    <div class="divider"></div>
    <div class="sheet-row">
      <section><h3>Background sound</h3><div class="tiles">
        ${SOUNDS.map(s => `<button class="tile ${settings.sound === s.id ? 'on' : ''}" data-sound="${s.id}" aria-pressed="${settings.sound === s.id}">${icon(s.id)}<span>${s.label}</span></button>`).join('')}
      </div>
      <label class="volume">Volume <input type="range" min="0" max="1" step="0.01" value="${settings.volume}" data-volume aria-label="Volume"></label></section>
      <section><div class="section-head"><h3>Bells</h3>
        <div class="toggle" role="tablist">${(['start', 'end'] as const).map(t => `<button role="tab" aria-selected="${bellTab === t}" class="${bellTab === t ? 'on' : ''}" data-belltab="${t}">${t === 'start' ? 'Start' : 'End'}</button>`).join('')}</div></div>
        <div class="bells">${BELLS.map(b => `<button class="bell bell-${b.id} ${bellSel === b.id ? 'on' : ''}" data-bell="${b.id}" aria-pressed="${bellSel === b.id}">
          <span class="pic">${icon(b.id, 28)}${bellSel === b.id && b.id !== 'none' ? '<em class="preview">▶ Preview</em>' : ''}</span><span>${b.label}</span></button>`).join('')}</div>
        <p class="note">Tap a bell to choose it and hear it.</p></section>
      <section><h3>Interval bells</h3>
        <div class="ring-at">Ring at
          <span class="stepper"><button data-act="bell-minus" aria-label="Earlier">−</button><output>${fmt(newBellSec)}</output><button data-act="bell-plus" aria-label="Later">+</button></span>
          <button class="btn-add" data-act="bell-add">Add</button></div>
        <div class="chips intervals">${intervalChips()}</div>      </section>
    </div>
    <button class="handle" data-act="close" aria-label="Close settings"></button>`;
}

function welcome(): string {
  if (!welcomeOpen) return '';
  return `
  <div class="welcome-inner">
    <button class="btn btn-cta btn-top skip" data-act="skip">Skip to timer →</button>
    <h1 id="welcome-title">Meditation</h1>
    <p class="lede">A quiet timer with a little nature around it.</p>
    <ul class="nature">${[['forest', 'Forest'], ['ocean', 'Ocean'], ['birdsong', 'Birdsong'], ['wind', 'Light wind'], ['rain', 'Rain']]
      .map(([i, l]) => `<li><span>${icon(i, 40)}</span>${l}</li>`).join('')}</ul>
    <div class="row">
      <button class="btn btn-solid" data-act="first">Begin your first session</button>
      ${auth.enabled ? '<button class="btn btn-ghost" data-act="signin">Sign in</button>' : ''}
    </div>
    <p class="fine">No account needed. Your settings are saved on this device.</p>
  </div>`;
}

// ---------- rendering with gentle transitions ----------
// The page is built once. Each part then updates on its own: screens
// cross-fade, settings slide and fade, scenes dissolve into each other,
// and the time glides when the layout around it changes.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2,.7,.2,1)';
let shownPhase: Phase | null = null;
let shownScene: SceneId | null = null;
let sceneFront = 0;
let stageToken = 0;

function play(el: Element | null, frames: Keyframe[], ms: number): Promise<void> {
  if (!el || reduceMotion) return Promise.resolve();
  return el.animate(frames, { duration: ms, easing: EASE, fill: 'both' }).finished.then(() => undefined, () => undefined);
}
const fadeOut = (el: Element | null, ms = 260) => play(el, [{ opacity: 1 }, { opacity: 0 }], ms);
const fadeIn = (el: Element | null, ms = 480) => play(el, [{ opacity: 0 }, { opacity: 1 }], ms);

function buildShell() {
  app.innerHTML = `
    <div class="scene" aria-hidden="true"><div class="scene-img"></div><div class="scene-img"></div><div class="shade"></div><div class="glow"></div></div>
    <div class="top-wrap"></div>
    <main class="stage"><div class="core"></div></main>
    <div class="progress-wrap"></div>
    <p class="hint bottom-hint"></p>
    <aside class="drawer" aria-label="Settings" aria-hidden="true" inert>${drawer()}</aside>
    <div class="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title" hidden></div>`;
}

function renderScene() {
  if (shownScene === settings.scene) return;
  const layers = app.querySelectorAll<HTMLElement>('.scene-img');
  const next = layers[1 - sceneFront];
  next.style.backgroundImage = SCENE_BG[settings.scene];
  next.classList.add('show');
  layers[sceneFront].classList.remove('show');
  sceneFront = 1 - sceneFront;
  shownScene = settings.scene;
}

const stageHTML = (v: ReturnType<typeof stage>) =>
  `<div class="above">${v.above}</div>${v.center}<div class="below">${v.below}</div>`;
function afterStage() { if (phase === 'set') { layoutWheel('min'); layoutWheel('sec'); } }

function renderStage() {
  const core = app.querySelector<HTMLElement>('.core')!;
  const v = stage();
  const prev = shownPhase;
  shownPhase = phase;
  const token = ++stageToken;
  const family = (p: Phase | null) => (p === 'running' || p === 'paused' ? 'session' : p);

  if (prev === null || prev === phase) { core.innerHTML = stageHTML(v); afterStage(); if (prev === null) void fadeIn(core, 900); return; }

  if (family(prev) === family(phase)) {
    // pause ↔ resume: the time stays put and softly dims; only the parts around it change
    core.querySelector('.time')?.classList.toggle('dim', phase === 'paused');
    const parts = [core.querySelector('.above'), core.querySelector('.below')];
    void Promise.all(parts.map(el => fadeOut(el, 180))).then(() => {
      if (token !== stageToken) return;
      parts[0]!.outerHTML = `<div class="above">${v.above}</div>`;
      parts[1]!.outerHTML = `<div class="below">${v.below}</div>`;
      void fadeIn(core.querySelector('.above'), 380);
      void fadeIn(core.querySelector('.below'), 380);
    });
    return;
  }

  // a different screen: drift up and dissolve, then the new one rises in
  void play(core, [{ opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)' }, { opacity: 0, transform: 'translateY(-10px)', filter: 'blur(6px)' }], 320)
    .then(() => {
      if (token !== stageToken) return;
      core.innerHTML = stageHTML(v); afterStage();
      void play(core, [{ opacity: 0, transform: 'translateY(12px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)' }], 560);
    });
}

function renderProgress() {
  const wrap = app.querySelector<HTMLElement>('.progress-wrap')!;
  if (phase === 'set') {
    if (wrap.innerHTML) void fadeOut(wrap, 300).then(() => { if (phase === 'set') wrap.innerHTML = ''; });
    return;
  }
  const had = wrap.innerHTML !== '';
  wrap.innerHTML = progress(sessionLength, sessionLength - remaining);
  if (!had) void fadeIn(wrap, 700);
}

function renderHint() {
  const h = app.querySelector<HTMLElement>('.bottom-hint')!;
  const text = bottomHint();
  if (h.textContent === text) return;
  if (!h.textContent) { h.textContent = text; void fadeIn(h, 700); return; }
  void fadeOut(h, 200).then(() => { h.textContent = bottomHint(); void fadeIn(h, 420); });
}

function renderWelcome() {
  const w = app.querySelector<HTMLElement>('.welcome')!;
  document.body.classList.toggle('welcoming', welcomeOpen);
  if (welcomeOpen && w.hidden) { w.innerHTML = welcome(); w.hidden = false; void play(w, [{ opacity: 0, transform: 'scale(1.02)' }, { opacity: 1, transform: 'scale(1)' }], 1000); }
  else if (!welcomeOpen && !w.hidden) {
    void play(w, [{ opacity: 1, transform: 'scale(1)', filter: 'blur(0px)' }, { opacity: 0, transform: 'scale(.98)', filter: 'blur(8px)' }], 600)
      .then(() => { w.hidden = true; w.innerHTML = ''; });
  }
}

function render() {
  if (!app.querySelector('.core')) buildShell();
  document.body.dataset.phase = phase;
  app.querySelector('.top-wrap')!.innerHTML = topBar();
  renderScene();
  renderStage();
  renderProgress();
  renderHint();
  renderWelcome();
}

// Settings open and close: the sheet slides down and fades in; the time
// glides into its new place instead of jumping (a measured "FLIP" move).
function setDrawer(open: boolean) {
  if (open === drawerOpen) return;
  const core = app.querySelector<HTMLElement>('.core')!;
  const first = core.getBoundingClientRect();
  drawerOpen = open;
  const d = app.querySelector<HTMLElement>('.drawer')!;
  if (open) { refreshDrawer(); d.inert = false; d.setAttribute('aria-hidden', 'false'); }
  else { d.inert = true; d.setAttribute('aria-hidden', 'true'); }
  d.classList.toggle('open', open);
  document.body.classList.toggle('drawer-open', open);
  app.querySelector('[data-act="settings"]')?.setAttribute('aria-expanded', String(open));
  afterStage();
  const last = core.getBoundingClientRect();
  const dx = first.left + first.width / 2 - (last.left + last.width / 2);
  const dy = first.top + first.height / 2 - (last.top + last.height / 2);
  const sc = first.width / last.width;
  void play(core, [{ transform: `translate(${dx}px, ${dy}px) scale(${sc})` }, { transform: 'none' }], 520);
  wake();
}

// Update choices in place, so selections ease in rather than flash
function refreshDrawer() {
  const d = app.querySelector<HTMLElement>('.drawer');
  if (!d) return;
  const mark = (sel: string, key: string, val: string, attr = 'aria-pressed') =>
    d.querySelectorAll<HTMLElement>(sel).forEach(b => { const on = b.dataset[key] === val; b.classList.toggle('on', on); b.setAttribute(attr, String(on)); });
  mark('[data-scene]', 'scene', settings.scene);
  mark('[data-sound]', 'sound', settings.sound);
  mark('[data-belltab]', 'belltab', bellTab, 'aria-selected');
  const bellSel = bellTab === 'start' ? settings.startBell : settings.endBell;
  mark('[data-bell]', 'bell', bellSel);
  d.querySelectorAll('.preview').forEach(e => e.remove());
  if (bellSel !== 'none') d.querySelector(`[data-bell="${bellSel}"] .pic`)?.insertAdjacentHTML('beforeend', '<em class="preview">▶ Preview</em>');
  const out = d.querySelector('.stepper output'); if (out) out.textContent = fmt(newBellSec);
  const chips = d.querySelector('.intervals'); if (chips) chips.innerHTML = intervalChips();
  const vol = d.querySelector<HTMLInputElement>('[data-volume]'); if (vol) vol.value = String(settings.volume);
}

function tickRender() {
  // light update while running, so nothing is rebuilt every second
  const [mm, ss] = fmt(remaining).split(':');
  const m = app.querySelector('.time .mm'), sc = app.querySelector('.time .ss');
  if (m && m.textContent !== mm) m.innerHTML = digits(+mm);
  if (sc && sc.textContent !== ss) sc.innerHTML = digits(+ss);
  const len = sessionLength, elapsed = len - remaining, pct = Math.min(100, (elapsed / len) * 100);
  app.querySelector<HTMLElement>('.elapsed')?.style.setProperty('width', pct + '%');
  app.querySelector<HTMLElement>('.now')?.style.setProperty('left', pct + '%');
  const h = app.querySelector('.bottom-hint'); if (h) h.textContent = bottomHint();
  document.title = phase === 'running' ? `${fmt(remaining)} · Meditation` : 'Meditation';
}

// ---------- session ----------
function tick() {
  if (phase !== 'running') return;
  remaining = Math.max(0, (endAt - performance.now()) / 1000);
  const elapsed = sessionLength - remaining;
  for (const b of validBells(sessionLength)) {
    if (elapsed >= b && !rungIntervals.has(b)) { rungIntervals.add(b); audio.ringBell(settings.endBell === 'none' ? 'chime' : settings.endBell); }
  }
  if (remaining <= 0) { complete(); return; }
  tickRender();
  window.setTimeout(tick, 250);
}

async function keepAwake(on: boolean) {
  try {
    if (on && 'wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
    else { await wakeLock?.release(); wakeLock = null; }
  } catch { /* not supported or refused: fine */ }
}

function begin() {
  if (settings.durationSec < 5) return;
  audio.unlock();
  audio.setVolume(settings.volume);
  sessionLength = settings.durationSec;
  remaining = sessionLength;
  rungIntervals = new Set();
  endAt = performance.now() + remaining * 1000;
  phase = 'running';
  setDrawer(false);
  audio.ringBell(settings.startBell);
  audio.playBackground(settings.sound);
  void keepAwake(true);
  render(); tick(); armIdle();
}
function pause() { phase = 'paused'; remaining = Math.max(0, (endAt - performance.now()) / 1000); audio.stopBackground(); render(); wake(); }
function resume() { phase = 'running'; endAt = performance.now() + remaining * 1000; audio.playBackground(settings.sound); render(); tick(); armIdle(); }
function complete() {
  phase = 'complete'; remaining = 0;
  audio.stopBackground(); audio.ringBell(settings.endBell);
  void keepAwake(false); render(); wake();
}
function endEarly() {
  phase = 'set'; setWheel(settings.durationSec, true); audio.stopBackground(); void keepAwake(false); render(); wake();
}

// ---------- idle: controls fade out during a session ----------
function wake() { document.body.classList.remove('idle'); armIdle(); }
function armIdle() {
  window.clearTimeout(idleTimer);
  if (phase === 'running' && !drawerOpen) idleTimer = window.setTimeout(() => document.body.classList.add('idle'), 3000);
}
['mousemove', 'pointerdown', 'keydown', 'touchstart'].forEach(e => window.addEventListener(e, wake, { passive: true }));

// ---------- wheel: soft, continuous scrolling ----------
// Positions are in "steps" (1 minute, or 5 seconds). The wheel eases towards
// its target every frame, follows a drag directly, and settles on the nearest
// value when you let go.
type Col = 'min' | 'sec';
const target: Record<Col, number> = { min: minutes(), sec: seconds() / 5 };
const pos: Record<Col, number> = { ...target };
let dragging: { kind: Col; startY: number; startPos: number; id: number } | null = null;
let settleTimer: number | undefined;
let raf = 0;

const clampMin = (v: number) => Math.max(0, Math.min(MAX_MIN, v));
const secOf = (step: number) => ((Math.round(step) % 12) + 12) % 12 * 5;

function bigFont(col: HTMLElement) { return parseFloat(getComputedStyle(col).fontSize) || 150; }
function curve(d: number) { const a = Math.abs(d); const f = a <= 1 ? a * 0.72 : 0.72 + (a - 1) * 0.42; return Math.sign(d) * f; }
function scaleAt(a: number) { return a <= 1 ? 1 - a * 0.68 : a <= 2 ? 0.32 - (a - 1) * 0.12 : Math.max(0.1, 0.2 - (a - 2) * 0.1); }
function opacityAt(a: number) { return a <= 1 ? 1 - a * 0.58 : a <= 2 ? 0.42 - (a - 1) * 0.22 : Math.max(0, 0.2 - (a - 2) * 0.35); }

function layoutWheel(kind: Col) {
  const col = app.querySelector<HTMLElement>(`[data-wheel="${kind}"]`);
  if (!col) return;
  const F = bigFont(col), p = pos[kind], base = Math.round(p);
  const items = col.children;
  for (let i = 0; i < items.length; i++) {
    const el = items[i] as HTMLElement;
    const step = base + (i - 3), d = step - p, a = Math.abs(d);
    const outside = kind === 'min' && (step < 0 || step > MAX_MIN);
    if (outside || a > 2.7) { el.style.opacity = '0'; continue; }
    const value = kind === 'min' ? step : secOf(step);
    const text = String(value).padStart(2, '0');
    if (el.dataset.v !== text) { el.dataset.v = text; el.innerHTML = digits(value); }
    el.classList.toggle('ghosty', a > 0.5);
    el.style.opacity = String(opacityAt(a));
    el.style.transform = `translate(-50%, -50%) translateY(${(curve(d) * F).toFixed(2)}px) scale(${scaleAt(a).toFixed(3)})`;
  }
  // the minutes column grows leftwards for 100+ minutes, so the colon never moves
  if (kind === 'min') col.style.width = (Math.round(clampMin(p)) >= 100 ? 1.74 : 1.16) + 'em';
}

function commitWheel() {
  const m = clampMin(Math.round(target.min));
  const sec = secOf(target.sec);
  const before = settings.durationSec;
  settings.durationSec = m * 60 + sec;
  if (settings.durationSec !== before) {
    persist();
    app.querySelectorAll<HTMLElement>('[data-preset]').forEach(b => b.classList.toggle('on', +b.dataset.preset! * 60 === settings.durationSec));
    app.querySelector('[data-wheel="min"]')?.setAttribute('aria-valuenow', String(m));
    app.querySelector('[data-wheel="sec"]')?.setAttribute('aria-valuenow', String(sec));
  }
}

function animate() {
  let moving = false;
  for (const k of ['min', 'sec'] as Col[]) {
    if (dragging?.kind !== k) {
      const diff = target[k] - pos[k];
      if (Math.abs(diff) > 0.0015) { pos[k] += diff * 0.16; moving = true; } else pos[k] = target[k];
    }
    layoutWheel(k);
  }
  raf = moving || dragging ? requestAnimationFrame(animate) : 0;
}
function kick() { if (!raf) raf = requestAnimationFrame(animate); }

function setWheel(sec: number, instant = false) {
  target.min = Math.floor(sec / 60);
  // keep the seconds wheel turning the short way round
  const want = (sec % 60) / 5, cur = target.sec;
  target.sec = cur + ((((want - cur) % 12) + 18) % 12 - 6);
  if (instant) { pos.min = target.min; pos.sec = target.sec; }
  commitWheel(); kick();
}

function settleSoon() {
  window.clearTimeout(settleTimer);
  settleTimer = window.setTimeout(() => {
    target.min = clampMin(Math.round(target.min));
    target.sec = Math.round(target.sec);
    commitWheel(); kick();
  }, 140);
}

app.addEventListener('wheel', e => {
  const col = (e.target as HTMLElement).closest<HTMLElement>('[data-wheel]');
  if (!col || phase !== 'set') return;
  e.preventDefault();
  const k = col.dataset.wheel as Col;
  const step = e.deltaMode === 1 ? e.deltaY / 3 : e.deltaY / 90; // lines or pixels
  target[k] = k === 'min' ? clampMin(target[k] + step) : target[k] + step;
  commitWheel(); kick(); settleSoon();
}, { passive: false });

app.addEventListener('pointerdown', e => {
  const col = (e.target as HTMLElement).closest<HTMLElement>('[data-wheel]');
  if (!col || phase !== 'set') return;
  const k = col.dataset.wheel as Col;
  dragging = { kind: k, startY: e.clientY, startPos: pos[k], id: e.pointerId };
  col.setPointerCapture(e.pointerId);
  kick();
});
window.addEventListener('pointermove', e => {
  if (!dragging || e.pointerId !== dragging.id) return;
  const col = app.querySelector<HTMLElement>(`[data-wheel="${dragging.kind}"]`);
  const row = (col ? bigFont(col) : 150) * 0.42;
  let p = dragging.startPos + (dragging.startY - e.clientY) / row;
  if (dragging.kind === 'min') p = clampMin(p);
  pos[dragging.kind] = target[dragging.kind] = p;
  commitWheel();
});
window.addEventListener('pointerup', e => {
  if (!dragging || e.pointerId !== dragging.id) return;
  const k = dragging.kind;
  dragging = null;
  target[k] = k === 'min' ? clampMin(Math.round(target[k])) : Math.round(target[k]);
  commitWheel(); kick();
});

function nudge(kind: Col, dir: number) {
  target[kind] = kind === 'min' ? clampMin(Math.round(target[kind]) + dir) : Math.round(target[kind]) + dir;
  commitWheel(); kick();
}

// ---------- clicks ----------
app.addEventListener('click', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('button, [data-act]');
  if (!el) return;
  const d = el.dataset;
  if (d.preset) { setWheel(+d.preset * 60); return; }
  if (d.scene) { settings.scene = d.scene as SceneId; persist(); renderScene(); refreshDrawer(); return; }
  if (d.sound) {
    settings.sound = d.sound as SoundId; persist();
    audio.unlock(); audio.setVolume(settings.volume);
    if (phase === 'running') audio.playBackground(settings.sound);
    refreshDrawer(); return;
  }
  if (d.belltab) { bellTab = d.belltab as 'start' | 'end'; refreshDrawer(); return; }
  if (d.bell) {
    const b = d.bell as BellId;
    if (bellTab === 'start') settings.startBell = b; else settings.endBell = b;
    persist(); audio.setVolume(settings.volume); audio.ringBell(b); refreshDrawer(); return;
  }
  if (d.removebell) { settings.intervalBells = settings.intervalBells.filter(x => x !== +d.removebell!); persist(); refreshDrawer(); return; }
  switch (d.act) {
    case 'begin': case 'again': begin(); break;
    case 'pause': pause(); break;
    case 'resume': resume(); break;
    case 'end': endEarly(); break;
    case 'done': phase = 'set'; setWheel(settings.durationSec, true); render(); break;
    case 'settings': setDrawer(!drawerOpen); break;
    case 'close': setDrawer(false); break;
    case 'bell-minus': newBellSec = Math.max(60, newBellSec - 60); refreshDrawer(); break;
    case 'bell-plus': newBellSec = Math.min(MAX_MIN * 60, newBellSec + 60); refreshDrawer(); break;
    case 'bell-add':
      if (!settings.intervalBells.includes(newBellSec)) { settings.intervalBells.push(newBellSec); persist(); }
      refreshDrawer(); break;
    case 'skip': welcomeOpen = false; markWelcomed(); render(); break;
    case 'first': welcomeOpen = false; markWelcomed(); render(); break;
    case 'signin': void auth.signIn(); break;
  }
});

app.addEventListener('input', e => {
  const t = e.target as HTMLInputElement;
  if (t.matches('[data-volume]')) { settings.volume = +t.value; audio.unlock(); audio.setVolume(settings.volume); persist(); }
});

// ---------- keyboard ----------
window.addEventListener('keydown', e => {
  const typing = (e.target as HTMLElement).matches?.('input, textarea');
  if (typing) return;
  if (welcomeOpen) { if (e.key === 'Escape' || e.key === 'Enter') { welcomeOpen = false; markWelcomed(); render(); e.preventDefault(); } return; }
  const col = (e.target as HTMLElement).closest?.('[data-wheel]') as HTMLElement | null;
  if (col && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { nudge(col.dataset.wheel as Col, e.key === 'ArrowUp' ? 1 : -1); e.preventDefault(); return; }
  if (e.key === 's' || e.key === 'S') { setDrawer(!drawerOpen); return; }
  if (e.key === 'Escape') {
    if (drawerOpen) { setDrawer(false); return; }
    if (phase === 'running' || phase === 'paused') {
      const done = sessionLength - remaining;
      if (done < 60 || window.confirm('End this session?')) endEarly();
    }
    return;
  }
  if (e.key === ' ' && (phase === 'running' || phase === 'paused')) { e.preventDefault(); phase === 'running' ? pause() : resume(); return; }
  if (e.key === 'Enter' && (phase === 'set' || phase === 'complete') && !(e.target as HTMLElement).closest?.('button')) { begin(); }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && phase === 'running') void keepAwake(true);
});

render();
