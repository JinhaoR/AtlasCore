const update = createPlotSurface(document.querySelector('.plot-surface'));
const panel = document.querySelector('#panel');
const form = panel.querySelector('form');
const settings = { ...BACKGROUND_DEFAULTS };

function showValue(input) {
  const value = input.value + (input.id === 'cell' ? ' px' : '%');
  form.querySelector(`output[for="${input.id}"]`).value = value;
  input.setAttribute('aria-valuetext', value);
}

function reset() {
  Object.assign(settings, BACKGROUND_DEFAULTS);
  for (const input of form.querySelectorAll('input')) {
    input.value = settings[input.id];
    showValue(input);
  }
  update(settings);
}

reset();
form.addEventListener('reset', event => {
  event.preventDefault();
  reset();
});
form.addEventListener('input', ({ target }) => {
  settings[target.id] = target.valueAsNumber;
  showValue(target);
  update(settings);
});

function toggleControls() {
  panel.hidden = !panel.hidden;
  if (!panel.hidden) panel.querySelector('summary').focus();
}

panel.hidden = location.hash === '#clean';
document.querySelector('#hide').addEventListener('click', toggleControls);
document.addEventListener('keydown', event => {
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key.toLowerCase() === 'h') toggleControls();
  if (event.key === 'Escape') {
    panel.hidden = false;
    panel.open = false;
    panel.querySelector('summary').focus();
  }
});
