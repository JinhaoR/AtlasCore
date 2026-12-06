// Persistent tracers in the original (4,3,1) density texture.
globalThis.SixPetalFlow = (() => {
  const count = 640, dt = 1 / 60, floor = .235;
  const {size, extent, forms, volume} = OrbitalFields;
  const field = volume(forms.findIndex(([l, m]) => l === 3 && m === 1));
  const scale = size / (2 * extent);

  // Trilinear value and its spatial derivative in the gallery's object coordinates.
  function density(x, y, z, gradient) {
    x = x*scale + (size-1)/2;
    y = y*scale + (size-1)/2;
    z = z*scale + (size-1)/2;
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    if (Math.min(i,j,k) < 0 || Math.max(i,j,k) >= size-1) return 0;
    const u = x-i, v = y-j, w = z-k;
    const a = i + size*(j + size*k), b = a + size*size;
    const p = field[a]*(1-u) + field[a+1]*u;
    const q = field[a+size]*(1-u) + field[a+size+1]*u;
    const r = field[b]*(1-u) + field[b+1]*u;
    const s = field[b+size]*(1-u) + field[b+size+1]*u;
    const front = p*(1-v) + q*v, back = r*(1-v) + s*v;
    if (gradient) {
      const dx0 = (field[a+1]-field[a])*(1-v) + (field[a+size+1]-field[a+size])*v;
      const dx1 = (field[b+1]-field[b])*(1-v) + (field[b+size+1]-field[b+size])*v;
      gradient[0] = (dx0*(1-w) + dx1*w)*scale/255;
      gradient[1] = ((q-p)*(1-w) + (s-r)*w)*scale/255;
      gradient[2] = (back-front)*scale/255;
    }
    return (front*(1-w) + back*w)/255;
  }

  function create() {
    let seed = 19371;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const particles = [];
    while (particles.length < count) {
      const x = (random()-.5)*2.1, y = (random()-.5)*2.1, z = (random()-.5)*2.1;
      const target = density(x,y,z);
      if (target < floor+.045 || random() > target) continue;
      particles.push({
        x, y, z, vx: 0, vy: 0, vz: 0, target,
        phase: 2*Math.PI*random(), rate: .22+.46*random(),
        speed: (.047+.063*random())*(random()<.5 ? -1 : 1),
        radius: .60+.53*random(), brightness: .46+.48*random(),
      });
    }
    let time = 0;
    const g = [0,0,0];
    const follow = 1-Math.exp(-dt/.10);
    function step() {
      time += dt;
      for (const p of particles) {
        const d = density(p.x,p.y,p.z,g);
        const [gx,gy,gz] = g;
        const norm = Math.hypot(gx,gy,gz);
        const phase = p.phase + p.rate*time;
        const ax = .53*Math.cos(phase), ay = .83, az = .49*Math.sin(phase);
        // The cross product turns along the local density contour. A weak
        // normal velocity corrects drift toward each tracer's starting density.
        const turn = p.speed/(1+.08*norm);
        const restore = (2.8*(p.target-d) + 4*Math.max(0, floor+.07-d)) / Math.max(.18,norm*norm);
        // The byte texture has flat voxels at bright peaks. Carry a tracer
        // gently through these until the density gradient takes over again.
        const drift = .06/(1+8*norm*norm);
        p.vx += follow*(turn*(gy*az-gz*ay) + restore*gx + drift*az - p.vx);
        p.vy += follow*(turn*(gz*ax-gx*az) + restore*gy + drift*.25*Math.cos(phase*.6) - p.vy);
        p.vz += follow*(turn*(gx*ay-gy*ax) + restore*gz - drift*ax - p.vz);
        let nx = p.x + dt*p.vx, ny = p.y + dt*p.vy, nz = p.z + dt*p.vz;
        if (density(nx,ny,nz) < floor) {
          // Shed outgoing velocity while preserving motion along the boundary.
          const outward = Math.min(0, p.vx*gx+p.vy*gy+p.vz*gz) / Math.max(.0001,norm*norm);
          p.vx -= outward*gx; p.vy -= outward*gy; p.vz -= outward*gz;
          nx = p.x + dt*p.vx; ny = p.y + dt*p.vy; nz = p.z + dt*p.vz;
          if (density(nx,ny,nz) < floor) continue;
        }
        p.x = nx; p.y = ny; p.z = nz;
      }
    }
    // Let the velocity filter settle before showing the first frame.
    for (let i=0; i<30; i++) step();
    return {particles, step};
  }
  return {create, density, dt, floor};
})();
