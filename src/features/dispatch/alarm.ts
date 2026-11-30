// The seller's order alarm: a loud repeating two-tone beep made with Web Audio (no sound file to download), plus
// vibration and a blinking tab title. Browsers only allow sound after the person has tapped something on the page,
// so the seller taps "Enable order alerts" once (unlockAlarm) and we remember it; until then the alarm is silent.

const ENABLED_KEY = 'edudeen:order-alerts';

let ctx: AudioContext | null = null;
let timer: number | null = null;
let titleTimer: number | null = null;
let baseTitle = '';

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

export function alertsEnabled(): boolean {
  try { return localStorage.getItem(ENABLED_KEY) === '1'; } catch { return false; }
}

export function setAlertsEnabled(on: boolean) {
  try { localStorage.setItem(ENABLED_KEY, on ? '1' : '0'); } catch { /* storage blocked: the choice lasts this visit */ }
}

/** Must run inside a click/tap handler: unlocks audio for this page (and plays a short confirmation beep). */
export async function unlockAlarm(): Promise<boolean> {
  const a = audio();
  if (!a) return false;
  try { await a.resume(); } catch { return false; }
  beep(a, 880, 0, 0.15);
  return a.state === 'running';
}

/** True once audio can play without another tap (after unlockAlarm on this page load). */
export function audioReady(): boolean {
  return !!ctx && ctx.state === 'running';
}

function beep(a: AudioContext, freq: number, at: number, dur: number) {
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  const t0 = a.currentTime + at;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function ring() {
  const a = audio();
  if (a && a.state === 'running') {
    // "Ding-dong-ding" pattern, every 2 seconds.
    beep(a, 988, 0, 0.22);
    beep(a, 784, 0.28, 0.22);
    beep(a, 988, 0.56, 0.3);
  }
  try { navigator.vibrate?.([400, 150, 400, 150, 400]); } catch { /* not supported */ }
}

/** Starts the loop (no-op if already ringing). `title` blinks in the browser tab while it rings. */
export function startAlarm(title: string) {
  if (timer == null) {
    ring();
    timer = window.setInterval(ring, 2000);
  }
  if (titleTimer == null) {
    baseTitle = document.title;
    let on = false;
    titleTimer = window.setInterval(() => { on = !on; document.title = on ? title : baseTitle; }, 1000);
  }
}

export function stopAlarm() {
  if (timer != null) { window.clearInterval(timer); timer = null; }
  if (titleTimer != null) { window.clearInterval(titleTimer); titleTimer = null; if (baseTitle) document.title = baseTitle; }
  try { navigator.vibrate?.(0); } catch { /* not supported */ }
}
