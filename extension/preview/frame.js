// A real viewport exercises production media queries. Change the theme or
// viewport in place so the current form, selection and scroll offset survive.
const frame = document.querySelector('iframe');
const theme = document.getElementById('atlas-theme');
const width = document.getElementById('width');
const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')].map(link => link.outerHTML).join('');
function reset() {
  frame.srcdoc = `<!doctype html><html lang="en" data-theme="${theme.value}">
    <head><meta charset="utf-8"><title>Atlas examples</title>${sheets}</head>
    <body>${document.getElementById('examples').innerHTML}</body></html>`;
}
function resize() { frame.style.width = width.value; }
theme.addEventListener('change', () => {
  document.documentElement.dataset.theme = frame.contentDocument.documentElement.dataset.theme = theme.value;
});
width.addEventListener('change', resize);
document.getElementById('reset').addEventListener('click', reset);
resize();
reset();
