const canvas = document.querySelector('canvas');
const count = document.querySelector('#count');
const detail = document.querySelector('#detail');
let renderer;
const mode=document.querySelector('#mode'), play=document.querySelector('#play');
const options=new URLSearchParams(location.search), loop=!options.has('single');
const caption=document.querySelector('#orbital'), view=defaultView.slice();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let playing=loop && !reduced.matches && !options.has('paused'), previous=null, request=0, evolution=0;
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
  play.disabled=!loop && mode.value==='static';
  play.textContent=playing ? 'Pause' : 'Play';
  if (playing && !document.hidden) request=requestAnimationFrame(frame);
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
  function rotate(dx,dy) {
    view[0]+=dx;
    view[1]=Math.max(-Math.PI/2,Math.min(Math.PI/2,view[1]+dy));
    if (!playing) draw();
  }
  let drag=null;
  canvas.onpointerdown=e=>{
    if (!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    drag=[e.clientX,e.clientY];
  };
  canvas.onpointermove=e=>{
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    const scale=Math.PI/canvas.clientWidth;
    rotate((drag[0]-e.clientX)*scale,(e.clientY-drag[1])*scale);
    drag=[e.clientX,e.clientY];
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onkeydown=e=>{
    const step={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]}[e.key];
    if (step) {e.preventDefault();rotate(...step);}
  };
  document.querySelector('#reset').onclick=()=>{
    [view[0],view[1]]=defaultView;
    if (!playing) draw();
  };
  document.addEventListener('visibilitychange',schedule);
  schedule();
} catch (error) {
  document.querySelector('#status').textContent = error.message;
}
