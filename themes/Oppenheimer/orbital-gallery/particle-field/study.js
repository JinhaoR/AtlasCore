const canvas = document.querySelector('canvas');
const count = document.querySelector('#count');
const detail = document.querySelector('#detail');
let renderer;
const mode=document.querySelector('#mode'), play=document.querySelector('#play');
const options=new URLSearchParams(location.search), loop=!options.has('single');
const caption=document.querySelector('#orbital'), view=defaultView.slice();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let playing=loop && !reduced.matches && !options.has('paused'), player, evolution=0;
let displayed=-1;
function draw() {
  renderer.draw(Number(count.value),detail.checked ? 2 : 1, mode.value!=='static',evolution,view);
  const index=loop ? orbitalBeat(renderer.seconds).index : 4;
  if (index!==displayed) {
    const [name,l,m]=orbitals[index];
    caption.textContent=name+' (4,'+l+','+m+')';
    displayed=index;
  }
}
function afterStep(delta) {
  const target=mode.value==='evolution' ? 1 : 0;
  evolution=target+Math.sign(evolution-target)*Math.max(0,Math.abs(evolution-target)-delta*1.6);
}
function schedule() {
  play.disabled=!loop && mode.value==='static';
  play.textContent=playing ? 'Pause' : 'Play';
  player.running(playing && !document.hidden);
  draw();
}
try {
  renderer = particleRenderer(canvas,loop);
  if (!loop) {
    mode.parentElement.hidden=false;
    document.querySelector('#loop-links').hidden=true;
    document.querySelector('#single-links').hidden=false;
  }
  count.onchange = detail.onchange = draw;
  mode.onchange=()=>{
    playing=mode.value!=='static' && !reduced.matches;
    if (!playing) evolution=mode.value==='evolution' ? 1 : 0;
    schedule();
  };
  play.onclick=()=>{playing=!playing; schedule();};
  player=particlePlayer(canvas,renderer,view,()=>Number(count.value),draw,afterStep);
  document.querySelector('#reset').onclick=player.reset;
  document.addEventListener('visibilitychange',schedule);
  schedule();
} catch (error) {
  document.querySelector('#status').textContent = error.message;
}
