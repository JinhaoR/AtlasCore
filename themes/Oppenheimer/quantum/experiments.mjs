// The comparison retains its working settings for each candidate while the page is open.
const controls = [
  ['visualSpeed', 'speed', 'Playback speed (×)', 0.1, 4, 'any'],
  ['cycleDuration', 'period', 'Cycle (s)', 2, 60, 'any'],
  ['phaseColor', 'color', 'Phase color', 0, 1, 'any'],
  ['glowStrength', 'glow', 'Glow', 0, 3, 'any'],
  ['particleCount', 'cohort', 'Particles', 1000, 80000, 1],
];

export function mountExperiments(host, packets, base, onChange) {
  const states = new Map(Object.keys(packets).map(packet => [packet, {
    ...base, packet, particleCounts: { ...base.particleCounts },
  }]));
  let settings = states.get(base.packet);
  const panel = document.createElement('section');
  panel.id = 'quantum-experiments';
  panel.setAttribute('aria-label', 'Centerpiece comparison');
  panel.innerHTML = `<label for="quantum-packet">Centerpiece</label>
    <select id="quantum-packet"></select>
    <details id="quantum-tuning"><summary>Tune</summary><div class="quantum-fields"></div></details>`;
  const select = panel.querySelector('select');
  for (const [packet, { label }] of Object.entries(packets)) select.add(new Option(label, packet));
  const group = panel.querySelector('.quantum-fields');
  const inputs = new Map();
  for (const [key, id, labelText, min, max, step] of controls) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.id = 'quantum-' + id;
    input.type = 'number';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.required = true;
    label.append(labelText, input);
    group.append(label);
    inputs.set(key, input);
    input.addEventListener('change', () => {
      if (!input.reportValidity()) return;
      if (key === 'particleCount') settings.particleCounts[settings.quality] = input.valueAsNumber;
      else settings[key] = input.valueAsNumber;
      onChange(key);
    });
  }
  function showValues() {
    select.value = settings.packet;
    for (const [key, input] of inputs) {
      input.value = String(key === 'particleCount' ? settings.particleCounts[settings.quality] : settings[key]);
    }
  }
  function selectPacket(packet) {
    if (!states.has(packet) || packet === settings.packet) return;
    settings = states.get(packet);
    showValues();
    onChange('packet');
  }
  select.addEventListener('change', () => selectPacket(select.value));
  showValues();
  host.before(panel);
  return { get settings() { return settings; }, selectPacket };
}
