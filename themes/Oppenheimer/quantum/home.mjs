import { PACKETS, SETTINGS, cycleRate, sampleCloud } from './state.mjs';
import { createRenderer } from './render.mjs';
import { mountExperiments } from './experiments.mjs';

const composition = document.querySelector('.compass-composition');
const quality = document.documentElement.dataset.quantumQuality;
const base = { ...SETTINGS, quality: Object.hasOwn(SETTINGS.particleCounts, quality) ? quality : SETTINGS.quality };
const probe = document.documentElement.hasAttribute('data-quantum-probe');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// The oblique opening view shows the central void and the depth of the ring.
const initialYaw = 0.25, initialPitch = 0.88;
const pitchLimit = 1.35;
const idleFrameMs = 1000 / 60;

const hub = document.createElement('div');
hub.id = 'quantum-hub';
hub.tabIndex = 0;
hub.setAttribute('role', 'group');
hub.title = 'Drag to rotate';
let canvas = document.createElement('canvas');
canvas.id = 'quantum-cloud';
canvas.setAttribute('aria-hidden', 'true');
const playback = document.createElement('button');
playback.type = 'button';
playback.id = 'quantum-playback';
playback.innerHTML = '<svg aria-hidden="true" viewBox="0 0 16 16"><path/></svg>';
hub.append(canvas, playback);
composition.insertBefore(hub, composition.querySelector('#pinned-primary'));
const experiments = document.documentElement.hasAttribute('data-quantum-study')
  ? mountExperiments(composition.closest('.home-launchers'), PACKETS, base, changeExperiment)
  : null;
let settings = experiments?.settings ?? base;
let animated = PACKETS[settings.packet].terms.length > 1;

let particles, renderer, frame = 0;
let baseCycles = 0, clockStarted = null;
let cyclesPerSecond = cycleRate(settings);
let yaw = initialYaw, pitch = initialPitch, gesture;
let playing = !reduced.matches, inView = false, pageShown = true;
let width = 0, height = 0, pixelRatio = 0;
let nextIdlePaint = 0, viewDirty = true;
let needsSamples = false, softwareOnly = false, pendingSample;

// Anchor time to the last play, seek or speed change. A missed frame does not
// slow the physics, and camera movement never modifies the clock.
function cyclesAt(time) {
  if (clockStarted === null) return baseCycles;
  return baseCycles + Math.max(0, time - clockStarted) / 1000 * cyclesPerSecond;
}

function freezeClock() {
  baseCycles = cyclesAt(performance.now());
  clockStarted = null;
}

function changeExperiment(key) {
  freezeClock();
  settings = experiments.settings;
  cyclesPerSecond = cycleRate(settings);
  if (key === 'packet' || key === 'particleCount') needsSamples = true;
  if (key === 'packet') {
    animated = PACKETS[settings.packet].terms.length > 1;
    syncControls();
  }
  viewDirty = true;
  schedulePaint();
}

function isVisible() {
  return pageShown && inView && !document.hidden &&
    document.body.dataset.section === 'home' && document.body.dataset.mode === 'control';
}

function fitRenderer() {
  const rect = hub.getBoundingClientRect();
  width = rect.width;
  height = rect.height;
  pixelRatio = window.devicePixelRatio || 1;
  if (width && height) renderer?.resize(width, height, pixelRatio);
  viewDirty = true;
}

function startRenderer(freshSoftwareCanvas = false) {
  particles ??= sampleCloud(settings);
  if (freshSoftwareCanvas) {
    // A canvas that has acquired WebGL cannot subsequently acquire a 2D context.
    const fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    canvas = fresh;
    softwareOnly = true;
  }
  settings.forceCanvas2D = softwareOnly;
  try {
    renderer = createRenderer(canvas, particles, settings);
  } catch (error) {
    if (softwareOnly) throw error;
    return startRenderer(true);
  }
  canvas.dataset.renderer = renderer.kind;
  canvas.dataset.quality = settings.quality;
  canvas.dataset.particleCount = String(renderer.particleCount);
  if (renderer.kind === 'webgl') {
    canvas.addEventListener('webglcontextlost', onContextLost, { once: true });
  } else softwareOnly = true;
  fitRenderer();
}

function onContextLost(event) {
  event.preventDefault();
  renderer.dispose();
  startRenderer(true);
  schedulePaint();
}

function paint(time) {
  frame = 0;
  if (!isVisible()) { freezeClock(); return; }
  if (needsSamples) {
    // Keep the previous frame until the replacement cohort is ready. Reuse the canvas/context.
    particles = sampleCloud(settings);
    renderer?.dispose();
    renderer = undefined;
    needsSamples = false;
  }
  if (!renderer) startRenderer();
  if (window.devicePixelRatio !== pixelRatio) fitRenderer();
  if (!width || !height) { freezeClock(); return; }
  // On high-refresh displays allow direct manipulation on the next available frame.
  if (playing && animated && !viewDirty && time + 0.5 < nextIdlePaint) { schedulePaint(); return; }
  const late = time - nextIdlePaint;
  nextIdlePaint = late >= 0 && late < idleFrameMs ? nextIdlePaint + idleFrameMs : time + idleFrameMs;
  viewDirty = false;
  if (playing && clockStarted === null) clockStarted = time;
  const cycles = cyclesAt(time);
  renderer.draw(yaw, pitch, cycles * 2 * Math.PI);
  if (probe) {
    hub.dataset.packet = settings.packet;
    hub.dataset.phase = String(cycles);
    hub.dataset.aperture = String(particles.aperture);
    hub.dataset.yaw = String(yaw);
    hub.dataset.pitch = String(pitch);
    if (pendingSample !== undefined) {
      hub.dataset.sampled = pendingSample;
      pendingSample = undefined;
    }
  }
  if (playing && animated) schedulePaint();
}

function schedulePaint() {
  if (isVisible() && !frame) frame = requestAnimationFrame(paint);
}

function syncVisibility() {
  if (isVisible()) { schedulePaint(); return; }
  cancelAnimationFrame(frame);
  frame = 0;
  freezeClock();
  nextIdlePaint = 0;
  endDrag();
}

function syncControls() {
  hub.setAttribute('aria-label', animated
    ? 'Quantum cloud. Drag or use arrow keys to rotate. Space toggles motion. Home resets the view.'
    : 'Static quantum cloud. Drag or use arrow keys to rotate. Home resets the view.');
  hub.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown Home' + (animated ? ' Space' : ''));
  playback.hidden = !animated;
  const label = playing ? 'Pause cloud motion' : 'Play cloud motion';
  playback.title = label;
  playback.setAttribute('aria-label', label);
  playback.querySelector('path').setAttribute('d', playing ? 'M4 3h3v10H4z M9 3h3v10H9z' : 'M5 2.5 13 8 5 13.5Z');
}

function setPlaying(value) {
  playing = value;
  freezeClock();
  viewDirty = true;
  syncControls();
  schedulePaint();
}

function turn(horizontal, vertical) {
  yaw = (yaw + horizontal) % (2 * Math.PI);
  pitch = Math.max(-pitchLimit, Math.min(pitchLimit, pitch + vertical));
  viewDirty = true;
  schedulePaint();
}

function endDrag(event) {
  if (!gesture || (event && event.pointerId !== gesture.id)) return;
  const { id } = gesture;
  gesture = undefined;
  delete hub.dataset.dragging;
  if (hub.hasPointerCapture(id)) hub.releasePointerCapture(id);
}

hub.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || playback.contains(event.target)) return;
  event.preventDefault();
  hub.focus({ preventScroll: true });
  hub.setPointerCapture(event.pointerId);
  hub.dataset.dragging = '';
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY,
    radiansPerPixel: Math.PI / Math.max(1, hub.getBoundingClientRect().width) };
});
hub.addEventListener('pointermove', event => {
  if (gesture?.id !== event.pointerId) return;
  turn((event.clientX - gesture.x) * gesture.radiansPerPixel, (event.clientY - gesture.y) * gesture.radiansPerPixel);
  gesture.x = event.clientX;
  gesture.y = event.clientY;
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) hub.addEventListener(name, endDrag);
window.addEventListener('blur', () => endDrag());
hub.addEventListener('keydown', event => {
  if (event.target !== hub) return;
  switch (event.key) {
    case 'ArrowLeft': turn(-0.1, 0); break;
    case 'ArrowRight': turn(0.1, 0); break;
    case 'ArrowUp': turn(0, -0.1); break;
    case 'ArrowDown': turn(0, 0.1); break;
    case ' ': if (!animated) return; if (!event.repeat) setPlaying(!playing); break;
    case 'Home': yaw = initialYaw; pitch = initialPitch; viewDirty = true; schedulePaint(); break;
    default: return;
  }
  event.preventDefault();
});
playback.addEventListener('click', () => setPlaying(!playing));
reduced.addEventListener('change', () => setPlaying(!reduced.matches));
if (probe) hub.addEventListener('quantum-sample', event => {
  const { packet, fraction } = event.detail ?? {};
  if (!Object.hasOwn(PACKETS, packet) || !Number.isFinite(fraction) || fraction < 0) return;
  delete hub.dataset.sampled;
  if (!experiments && packet !== settings.packet) return;
  experiments?.selectPacket(packet);
  setPlaying(false);
  baseCycles = fraction;
  pendingSample = `${packet}:${fraction}`;
});
setPlaying(playing);

new ResizeObserver(() => { fitRenderer(); schedulePaint(); }).observe(hub);
window.addEventListener('resize', () => { fitRenderer(); schedulePaint(); });
new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; syncVisibility(); }).observe(hub);
new MutationObserver(syncVisibility).observe(document.body, { attributes: true, attributeFilter: ['data-section', 'data-mode'] });
document.addEventListener('visibilitychange', syncVisibility);
window.addEventListener('pagehide', event => {
  pageShown = false;
  syncVisibility();
  if (!event.persisted) renderer?.dispose();
});
window.addEventListener('pageshow', () => { pageShown = true; syncVisibility(); });
