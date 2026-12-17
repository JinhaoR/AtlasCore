import * as plate from './dotted-grid.js';

// Draw only on visible Oppenheimer Home. Reuse the plate across route changes.
function mount(id, { ground, draw, settings }) {
  const canvas = document.createElement('canvas');
  canvas.id = id;
  canvas.className = 'home-exposure';
  canvas.inert = true;
  canvas.setAttribute('aria-hidden', 'true');
  if (ground) canvas.style.background = ground;
  canvas.style.opacity = settings.opacity / 100;
  let values = settings, pending = false, dirty = true, lastWidth = 0, lastHeight = 0;

  function invalidate() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const density = Math.min(devicePixelRatio, 2);
      const width = Math.round(w * density), height = Math.round(h * density);
      if (!dirty && w === lastWidth && h === lastHeight && canvas.width === width && canvas.height === height) return;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(width / w, 0, 0, height / h, 0, 0);
      draw(ctx, w, h, values);
      lastWidth = w;
      lastHeight = h;
      dirty = false;
      canvas.dataset.drawn = 'true';
    });
  }

  canvas.exposure = {
    settings,
    configure(next) {
      canvas.style.opacity = next.opacity / 100;
      if (Object.keys(settings).some(key => key !== 'opacity' && values[key] !== next[key])) {
        values = { ...next };
        dirty = true;
        invalidate();
      }
    },
  };
  document.body.append(canvas);
  new ResizeObserver(invalidate).observe(canvas);
}

export function mountHomeArt() {
  mount('plate', plate);
}
