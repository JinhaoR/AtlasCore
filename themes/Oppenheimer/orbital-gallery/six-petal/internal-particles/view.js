// The same orthographic projection and absorption as the first Luminous Field film.
const canvas = document.querySelector('#moving');
const ctx = canvas.getContext('2d', {alpha:false});
const base = document.querySelector('#base');
const play = document.querySelector('#play');
const trails = document.querySelector('#trails');
const flow = SixPetalFlow.create();
const yaw = .34, pitch = .52;
const c = Math.cos(yaw), s = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
const eye = [s*cp,-c*cp,sp];
const pixels = canvas.width/(2*1.09);

function transmission(p) {
  const depth = p.x*eye[0] + p.y*eye[1] + p.z*eye[2];
  const step = (1.18-depth)/30;
  let tau = 0;
  for (let i=0; i<30; i++) {
    const r = (i+.5)*step;
    const d = SixPetalFlow.density(p.x+r*eye[0],p.y+r*eye[1],p.z+r*eye[2]);
    if (d <= .012) continue;
    const offset = (d-.275)/.073;
    tau += .009*d + .018*Math.exp(-offset*offset);
  }
  return Math.exp(-tau*step/.0205);
}

function makeSpot(t) {
  const spot = document.createElement('canvas');
  spot.width = spot.height = 32;
  const brush = spot.getContext('2d');
  const color = [167+88*t, 198+14*t, 226-65*t].map(Math.round).join(',');
  const gradient = brush.createRadialGradient(16,16,0,16,16,16);
  for (const [offset,alpha] of [[0,1],[.22,.91],[.43,.30],[.71,.075],[1,0]]) {
    gradient.addColorStop(offset,`rgba(${color},${alpha})`);
  }
  brush.fillStyle = gradient;
  brush.fillRect(0,0,32,32);
  return spot;
}

const spots = Array.from({length:12}, (_,i) => makeSpot(i/11));
const projectX = p => canvas.width/2 + pixels*(c*p.x+s*p.y);
const projectY = p => canvas.height/2 - pixels*(-s*sp*p.x+c*sp*p.y+cp*p.z);
for (const p of flow.particles) {
  const warmth = .30*p.z + .24*p.x + .54*Math.sin(3.9*p.x-2.6*p.z+1.6*p.y+.6);
  p.spot = spots[Math.round(11*Math.max(0,Math.min(1,(warmth+.48)/1.05)))];
  p.path = new Float32Array(8);
  for (let k=0; k<8; k+=2) { p.path[k]=projectX(p); p.path[k+1]=projectY(p); }
}

function advance() {
  for (const p of flow.particles) {
    p.path.copyWithin(0,2);
    p.path[6] = projectX(p);
    p.path[7] = projectY(p);
  }
  flow.step();
}

function paint() {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.drawImage(base,0,0);
  ctx.globalCompositeOperation = 'screen';
  for (const p of flow.particles) {
    const x = projectX(p), y = projectY(p);
    const radius = 2.85*p.radius;
    const opacity = p.brightness*transmission(p)*(.71+.29*p.target);
    if (trails.checked) {
      for (let k=0; k<8; k+=2) {
        ctx.globalAlpha = opacity*(.045+.023*k);
        ctx.drawImage(p.spot,p.path[k]-.72*radius,p.path[k+1]-.72*radius,1.44*radius,1.44*radius);
      }
    }
    ctx.globalAlpha = opacity;
    ctx.drawImage(p.spot,x-radius,y-radius,2*radius,2*radius);
  }
}

let playing = false, request = 0, last = null, remainder = 0;
function frame(now) {
  if (last !== null) remainder += Math.min(.09,(now-last)/1000);
  last = now;
  while (remainder >= SixPetalFlow.dt) {
    advance();
    remainder -= SixPetalFlow.dt;
  }
  paint();
  request = requestAnimationFrame(frame);
}

function schedule() {
  cancelAnimationFrame(request);
  last = null;
  play.textContent = playing ? 'Pause' : 'Play';
  if (playing && !document.hidden) request = requestAnimationFrame(frame);
}
play.onclick = () => { playing = !playing; schedule(); };
trails.onchange = () => {
  document.querySelector('#caption').textContent = trails.checked ? 'C · Moving particles with short trails' : 'B · Moving particles';
  if (base.complete && base.naturalWidth) paint();
};
document.addEventListener('visibilitychange', schedule);
base.decode().then(() => {
  paint();
  play.disabled = false;
  playing = location.hash !== '#paused' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  schedule();
}).catch(() => { document.querySelector('#status').textContent = 'The field image could not be loaded.'; });
