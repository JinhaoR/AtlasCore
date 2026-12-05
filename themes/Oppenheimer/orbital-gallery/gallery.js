const angles=[[0,0],[.34,.52],[.80,1.04]];
const sequence=[4,7,8,1];
const names=['Shells','Polar doublet','Equatorial doublet','Spindle','Four petals','Equatorial rosette','Axial crown','Six petals','Double collar','Halo'];
const $=id=>document.getElementById(id);
const canvas=$('art'), from=$('from'), to=$('to'), angle=$('angle'), mix=$('mix'), play=$('sequence');
const label=i=>'(4, '+OrbitalFields.forms[i].join(', ')+')';
for(let i=0;i<names.length;i++)for(const menu of [from,to])menu.add(new Option(label(i)+' · '+names[i],i));
from.value=sequence[0];to.value=sequence[1];
let view=angles[1].slice(), start=null, tick=0, draw, cycle=0;
function paint(){
  draw(Number(from.value),Number(to.value),Number(mix.value),...view,460,$('material').value,cycle);
  const caption=Number(mix.value)===0?names[from.value]:names[from.value]+' → '+names[to.value];
  if($('caption').textContent!==caption)$('caption').textContent=caption;
}
function stop(){cancelAnimationFrame(tick);start=null;play.textContent='Play suggested loop';}
function animate(now){
  if(start===null)start=now;
  const beat=((now-start)/1000)% (sequence.length*2.1);
  cycle=beat/(sequence.length*2.1);
  const i=Math.floor(beat/2.1);
  const u=Math.max(0,Math.min(1,(beat-i*2.1-1.5)/.6));
  const changed=from.value!=sequence[i] || to.value!=sequence[(i+1)%sequence.length] || Number(mix.value)!==u;
  if(changed){from.value=sequence[i];to.value=sequence[(i+1)%sequence.length];mix.value=u;}
  if(changed || $('material').value==='field')paint();
  tick=requestAnimationFrame(animate);
}
try{
  draw=sculpture(canvas);paint();
  play.onclick=()=>{if(start!==null){stop();return;}play.textContent='Pause loop';animate(performance.now());};
  for(const menu of [from,to])menu.onchange=()=>{stop();mix.value=0;paint();};
  mix.oninput=()=>{stop();paint();};
  $('material').onchange=paint;
  angle.onchange=()=>{view=angles[angle.selectedIndex].slice();paint();};
  function turn(dx,dy){angle.selectedIndex=3;view=[view[0]+dx,Math.max(-1.55,Math.min(1.55,view[1]+dy))];paint();}
  let drag=null;
  canvas.onpointerdown=e=>{if(e.button!==0)return;drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(!drag)return;turn((e.clientX-drag[0])*.009,(e.clientY-drag[1])*.009);drag=[e.clientX,e.clientY];};
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onkeydown=e=>{const step={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]}[e.key];if(step){e.preventDefault();turn(...step);}};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
}catch(error){
  canvas.hidden=true;document.querySelector('aside').hidden=true;
  $('fallback').hidden=false;$('fallback').textContent=error.message;
}
