// Tuned starting values. The cell is in CSS pixels, the other values are percentages.
const BACKGROUND_DEFAULTS = Object.freeze({
  cell: 154,
  dots: 11,
  junctions: 19,
  glow: 31,
  fade: 100,
});

function createPlotSurface(host) {
  host.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" aria-hidden="true">
      <defs>
        <radialGradient id="plot-dot">
          <stop offset="0" stop-color="#f8ac61"/>
          <stop offset=".27" stop-color="#f8ac61" stop-opacity=".85"/>
          <stop offset=".62" stop-color="#ee873e" stop-opacity=".25"/>
          <stop offset="1" stop-color="#ee873e" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="plot-junction">
          <stop offset="0" stop-color="#ffbc75"/>
          <stop offset=".21" stop-color="#ffaf60" stop-opacity=".84"/>
          <stop offset=".4" stop-color="#f59342" stop-opacity=".31"/>
          <stop offset=".64" stop-color="#ed7c33" stop-opacity=".09"/>
          <stop offset="1" stop-color="#ed7c33" stop-opacity="0"/>
        </radialGradient>
        <pattern id="plot-tile" patternUnits="userSpaceOnUse" x="50%" y="100%">
          <g id="plot-cross">
            <g fill="url(#plot-dot)">
              <g id="plot-row"></g>
              <use href="#plot-row" transform="rotate(90)"/>
            </g>
            <circle r="8" fill="url(#plot-junction)"/>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#plot-tile)"/>
    </svg>`;

  const tile = host.querySelector('pattern');
  const cross = host.querySelector('#plot-cross');
  const row = host.querySelector('#plot-row');
  const junction = cross.querySelector('circle');
  // The tile contains a cross. Its seams run halfway between consecutive dots.
  // Both axes omit the origin so just one circle lights the intersection.
  const intervals = 11;
  for (let i = 1; i <= (intervals - 1) / 2; i++) {
    for (const sign of [-1, 1]) {
      const dot = document.createElementNS(tile.namespaceURI, 'circle');
      dot.setAttribute('r', '3.75');
      dot.dataset.index = sign * i;
      row.append(dot);
    }
  }

  function update({ cell, dots, junctions, glow, fade }) {
    if (tile.width.baseVal.value !== cell) {
      const half = cell / 2;
      tile.setAttribute('width', cell);
      tile.setAttribute('height', cell);
      // Anchor a junction at the horizontal centre, 22 px above the bottom.
      tile.setAttribute('patternTransform', `translate(${-half} ${-half - 22})`);
      cross.setAttribute('transform', `translate(${half} ${half})`);
      for (const dot of row.children) {
        dot.setAttribute('cx', dot.dataset.index * cell / intervals);
      }
    }
    row.parentElement.setAttribute('opacity', dots / 100);
    junction.setAttribute('opacity', junctions / 100);
    host.style.setProperty('--glow', glow / 100);
    host.style.setProperty('--fade', fade + '%');
  }

  update(BACKGROUND_DEFAULTS);
  return update;
}
