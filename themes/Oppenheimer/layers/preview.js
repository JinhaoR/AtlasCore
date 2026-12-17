const panel = document.createElement('details');
panel.id = 'exposure-panel';
panel.innerHTML = `<summary>Adjust grid</summary><form>
  <div class="visibility"></div>
  </form><footer><button type="button" id="reset-layers">Reset</button>
  <button type="button" id="hide-layers">Clean view · H</button></footer>`;
document.body.append(panel);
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

install('plate', 'Show grid');
panel.querySelector('#hide-layers').onclick = () => { panel.hidden = true; };
document.addEventListener('keydown', event => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented ||
      event.target.closest('input:not([type=range],[type=checkbox]), textarea, select, [contenteditable], dialog') ||
      getComputedStyle(panel).visibility !== 'visible') return;
  if (event.key.toLowerCase() === 'h') panel.hidden = !panel.hidden;
  if (event.key === 'Escape' && panel.open && panel.contains(event.target)) {
    panel.open = false;
    panel.querySelector('summary').focus();
  }
});
