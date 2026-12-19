(() => {
  // Loaded before Home, and only in the temporary Firefox copy.
  const panel = document.createElement('details');
  panel.id = 'exposure-panel';
  const spacious = matchMedia('(min-width: 761px) and (min-height: 710px)');
  panel.open = spacious.matches;
  spacious.addEventListener('change', () => { if (!spacious.matches) panel.open = false; });
  panel.innerHTML = `<summary>Home study</summary>
    <div class="presets">
      <label>Camera<select id="study-camera">
        <option value="current">Yaw · 96 s</option><option value="faster">Yaw · 48 s</option>
        <option value="axes" selected>Dual · 36 s</option>
      </select></label>
      <label>Light<select id="study-light">
        <option value="current">Current</option><option value="subtle" selected>Subtle</option>
        <option value="incandescent">Incandescent</option>
      </select></label>
      <label>Search<select id="study-search">
        <option value="current">Current</option><option value="precision" selected>Precision instrument</option>
        <option value="exposure">Photographic exposure</option><option value="underline">Underline</option>
      </select></label>
    </div>
    <footer>
      <button type="button" id="compare" aria-keyshortcuts="b">Show original · B</button>
      <button type="button" id="play-pause" disabled>Pause</button>
    </footer>
    <div class="utilities">
      <details><summary>Adjust grid</summary>
        <form><div class="visibility"></div>
          <button type="button" id="reset-layers">Reset grid</button>
        </form>
      </details>
      <button type="button" id="hide-layers" aria-keyshortcuts="h">Clean view · H</button>
    </div>`;
  document.body.append(panel);
  const host = document.getElementById('orbital-center');
  const camera = panel.querySelector('#study-camera');
  const light = panel.querySelector('#study-light');
  const search = panel.querySelector('#study-search');
  const compare = panel.querySelector('#compare');
  const play = panel.querySelector('#play-pause');
  const strength = {current: 0, subtle: .58, incandescent: 1};

  const study = host.orbitalStudy = {
    connect(orbital) {
      this.orbital = orbital;
      play.onclick = orbital?.togglePause ?? null;
      if (!orbital) play.disabled = true;
    },
    status(paused, reduced) {
      play.disabled = reduced || !this.orbital;
      play.title = reduced ? 'Reduced motion is enabled' : '';
      play.textContent = play.disabled ? 'Still' : paused ? 'Resume' : 'Pause';
    },
    // Only the two historical single-axis comparisons override the regular Home turn.
    get fixedYawSeconds() {
      return camera.value === 'axes' ? undefined : camera.value === 'current' ? 96 : 48;
    },
  };

  let saved;
  function apply() {
    study.light = strength[light.value];
    document.getElementById('search-form').dataset.treatment = search.value;
    compare.textContent = saved ? 'Restore mix · B' : 'Show original · B';
    study.orbital?.draw();
  }
  const selectors = [camera, light, search];
  for (const select of selectors) select.onchange = () => {
    saved = null;
    apply();
  };
  compare.onclick = () => {
    const restore = saved;
    saved = restore ? null : selectors.map(select => select.value);
    selectors.forEach((select, i) => { select.value = restore ? restore[i] : 'current'; });
    apply();
  };
  apply();

  const form = panel.querySelector('form');
  const sliders = [
    ['size', 'Grain size', 50, 180], ['density', 'Density', 0, 130],
    ['contrast', 'Contrast', 0, 175], ['variation', 'Variation', 0, 170],
    ['core', 'Core light', 0, 175], ['halo', 'Halo', 0, 100], ['radius', 'Halo extent', .5, 9, 'px', .1],
    ['opacity', 'Opacity', 0, 100], ['x', 'Across', -360, 360, 'px'], ['y', 'Down', -200, 200, 'px'],
    ['scale', 'Scale', 50, 165],
  ];

  function install(id, title) {
    const canvas = document.getElementById(id);
    const { settings, configure } = canvas.exposure;
    form.querySelector('.visibility').insertAdjacentHTML('beforeend',
      `<label><input id="${id}-visible" type="checkbox" checked>${title}</label>`);
    const visible = document.getElementById(id + '-visible');
    const controls = document.createElement('fieldset');
    controls.setAttribute('aria-label', title);
    form.append(controls);
    const values = { ...settings };
    for (const [key, label, min, max, unit = '%', step = 1] of sliders) {
      const name = id + '-' + key;
      controls.insertAdjacentHTML('beforeend', `<label for="${name}">${label}
        <input id="${name}" type="range" min="${min}" max="${max}" step="${step}" value="${settings[key]}">
        <output for="${name}"></output></label>`);
      const input = document.getElementById(name);
      input.oninput = () => {
        const changed = values[key] !== input.valueAsNumber;
        values[key] = input.valueAsNumber;
        const text = input.value + unit;
        input.nextElementSibling.value = text;
        input.setAttribute('aria-valuetext', text);
        if (changed) configure(values);
      };
    }
    visible.oninput = () => { canvas.hidden = !visible.checked; };
    function reset() {
      visible.oninput();
      for (const input of controls.querySelectorAll('input')) input.oninput();
    }
    reset();
    panel.querySelector('#reset-layers').onclick = () => {
      form.reset();
      reset();
    };
  }

  window.addEventListener('DOMContentLoaded', () => install('plate', 'Show grid'), {once: true});
  panel.querySelector('#hide-layers').onclick = () => { panel.hidden = true; };
  document.addEventListener('keydown', event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented ||
        event.target.closest('input:not([type=range],[type=checkbox]), textarea, [contenteditable], dialog') ||
        getComputedStyle(panel).visibility !== 'visible') return;
    const key = event.key.toLowerCase();
    if (key === 'h' || key === 'b') event.preventDefault();
    if (key === 'h') panel.hidden = !panel.hidden;
    if (key === 'b') compare.click();
    if (event.key === 'Escape' && panel.open && panel.contains(event.target)) {
      panel.open = false;
      panel.querySelector('summary').focus();
    }
  });
})();
