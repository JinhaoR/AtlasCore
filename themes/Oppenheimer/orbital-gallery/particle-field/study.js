const canvas = document.querySelector('canvas');
const count = document.querySelector('#count');
const detail = document.querySelector('#detail');
let renderer;
const mode=document.querySelector('#mode'), play=document.querySelector('#play');
let playing=false, previous=null, request=0, evolution=0;
function draw() { renderer.draw(Number(count.value),detail.checked ? 2 : 1, mode.value!=='static',evolution); }
function frame(stamp) {
  const delta=previous===null ? 0 : Math.min(.09,(stamp-previous)/1000);
  previous=stamp;
  const steps=Math.ceil(delta*45);
  for (let i=0; i<steps; i++) renderer.advance(Number(count.value),delta/steps);
  const target=mode.value==='evolution' ? 1 : 0;
  evolution=target+Math.sign(evolution-target)*Math.max(0,Math.abs(evolution-target)-delta*1.6);
  draw();
  request=requestAnimationFrame(frame);
}
function schedule() {
  cancelAnimationFrame(request);
  previous=null;
  play.disabled=mode.value==='static';
  play.textContent=playing ? 'Pause' : 'Play';
  if (playing && !document.hidden) request=requestAnimationFrame(frame);
  draw();
}
try {
  renderer = particleRenderer(canvas);
  count.onchange = detail.onchange = draw;
  mode.onchange=()=>{
    playing=mode.value!=='static' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!playing) evolution=mode.value==='evolution' ? 1 : 0;
    schedule();
  };
  play.onclick=()=>{playing=!playing; schedule();};
  document.addEventListener('visibilitychange',schedule);
  draw();
} catch (error) {
  document.querySelector('#status').textContent = error.message;
}
