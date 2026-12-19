(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/ui/presentation/presentation-storage.ts
  function savePresentation(source, key, value) {
    let storage;
    try {
      storage = typeof source === "function" ? source() : source;
    } catch {
      return "UNCERTAIN";
    }
    let before;
    try {
      before = storage.getItem(key);
    } catch {
    }
    try {
      storage.setItem(key, value);
      return "SAVED";
    } catch {
      try {
        const after = storage.getItem(key);
        if (after === value) return "SAVED";
        return before !== void 0 && after === before ? "FAILED" : "UNCERTAIN";
      } catch {
        return "UNCERTAIN";
      }
    }
  }

  // ../themes/Oppenheimer/layers/dotted-grid.js
  var dotted_grid_exports = {};
  __export(dotted_grid_exports, {
    draw: () => draw,
    ground: () => ground,
    settings: () => settings
  });

  // ../themes/Oppenheimer/layers/deposition.js
  function generator(seed2) {
    return () => (seed2 = seed2 * 16807 % 2147483647) / 2147483647;
  }
  var clamp = (value) => Math.max(0, Math.min(1, value));
  function grain(ctx, x, y, radius, colour, opacity) {
    if (opacity <= 0) return;
    ctx.globalAlpha = clamp(opacity);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }
  function halo(ctx, x, y, radius, opacity) {
    if (opacity <= 0) return;
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, "#ff8736");
    light.addColorStop(0.38, "#ff671488");
    light.addColorStop(1, "#fd540000");
    ctx.globalAlpha = clamp(opacity);
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }

  // ../themes/Oppenheimer/layers/dotted-grid.js
  var settings = {
    x: 0,
    y: 0,
    scale: 100,
    size: 94,
    density: 100,
    contrast: 88,
    variation: 92,
    core: 112,
    halo: 14,
    radius: 4,
    opacity: 100
  };
  var cell = 154;
  var intervals = 11;
  var seed = 1942;
  function field(seed2, pitch, side) {
    const rand = generator(seed2);
    const cells = Math.round(side / pitch), columns = cells + 1;
    const samples = new Float32Array(columns * columns);
    for (let j = 0; j < cells; ++j) {
      const start = j * columns;
      for (let i = 0; i < cells; ++i) samples[start + i] = rand();
      samples[start + cells] = samples[start];
    }
    samples.copyWithin(cells * columns, 0, columns);
    return (x, y) => {
      x *= cells / side;
      y *= cells / side;
      const i = Math.floor(y) * columns + Math.floor(x), a = x % 1, b = y % 1;
      return (1 - b) * (samples[i] * (1 - a) + samples[i + 1] * a) + b * (samples[i + columns] * (1 - a) + samples[i + columns + 1] * a);
    };
  }
  function surface(ctx, width, height, s) {
    const side = 448;
    const tile = document.createElement("canvas");
    tile.width = tile.height = Math.round(side * Math.min(devicePixelRatio, 2));
    const paper = tile.getContext("2d");
    const plate = paper.createImageData(tile.width, tile.height);
    const speck = field(seed, 1.08 * s.size / 100, side);
    const clusters = field(seed + 11, 3.35 * s.size / 100, side);
    const patches = field(seed + 51, 89, side);
    const fleck = generator(seed + 97);
    const strength = s.contrast / 100, variation = s.variation / 100;
    let i = 0;
    for (let row = 0; row < plate.height; ++row) {
      const y = row * side / plate.height;
      for (let col = 0; col < plate.width; ++col) {
        const x = col * side / plate.width;
        const patch = clamp(0.64 + (patches(x, y) - 0.5) * 1.25 * variation);
        const clump = clusters(x, y) - 0.5;
        const tooth = speck(x, y) - 0.48 + clump * 0.65 + (fleck() - 0.5) * 0.28;
        const amount = clamp(0.18 + 0.82 * (patch + clump * 0.56 * variation));
        const mark = fleck() < s.density / 130 ? strength * amount * tooth : 0;
        const light = mark > 0;
        plate.data[i++] = light ? 58 : 2;
        plate.data[i++] = light ? 43 : 1;
        plate.data[i++] = light ? 31 : 1;
        plate.data[i++] = Math.abs(mark) * (light ? 156 : 364);
      }
    }
    paper.putImageData(plate, 0, 0);
    ctx.save();
    const pattern = ctx.createPattern(tile, "repeat");
    pattern.setTransform(new DOMMatrix().scale(side / tile.width));
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
  function fade(x, y) {
    const z = 1 - y;
    const rise = z < 0.36 ? 0.6 - 0.133 * z / 0.36 : z < 0.6 ? 0.467 - 0.4 * (z - 0.36) / 0.24 : 0.067 * clamp((0.9 - z) / 0.3);
    const edge = clamp(1 - Math.hypot(Math.min(x, 1 - x) / 0.46, z / 0.78)) * 0.667;
    return rise + edge * (1 - rise);
  }
  function grid(ctx, width, height, s) {
    const pitch = cell / intervals * s.scale / 100;
    const cx = width / 2 + s.x, cy = height - 22 + s.y;
    for (let j = Math.floor(-cy / pitch); j <= Math.ceil((height - cy) / pitch); ++j) {
      for (let i = Math.floor(-cx / pitch); i <= Math.ceil((width - cx) / pitch); ++i) {
        if (i % intervals && j % intervals) continue;
        const x = cx + pitch * i, y = cy + pitch * j;
        const major = !(i % intervals || j % intervals);
        const rand = generator(7318177 + i * 307 + j * 14591);
        rand();
        const weight = fade(x / width, y / height) * (1 + (rand() - 0.5) * 0.58 * s.variation / 100);
        const exposure = (major ? 0.21 : 0.12) * weight * s.core / 100;
        halo(ctx, x, y, s.radius * (major ? 1.5 : 1), weight * s.halo / 380);
        grain(ctx, x, y, major ? 2.45 : 1.42, "#fca25e", exposure * 0.68);
        for (let n = 0; n < (major ? 14 : 6); ++n) {
          const a = rand() * 6.283, r = (major ? 3.7 : 2.4) * rand();
          grain(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, 0.32 + 0.51 * rand(), "#fabc7f", exposure * 0.68);
        }
      }
    }
  }
  var ground = `radial-gradient(ellipse 29% 42% at -3% 108%, #ff993a43, #ff871b16 40%, #e7621304 70%, transparent),
  radial-gradient(ellipse 35% 44% at 104% 111%, #ff97363e, #f0751812 40%, #e7621304 70%, transparent),
  radial-gradient(ellipse 110% 100% at 50% 108%, #da5e1f08, transparent), #0d0705`;
  function draw(ctx, width, height, s) {
    surface(ctx, width, height, s);
    grid(ctx, width, height, s);
  }

  // ../themes/Oppenheimer/layers/home-art.js
  function mount(id, { ground: ground2, draw: draw2, settings: settings2 }) {
    const canvas = document.createElement("canvas");
    canvas.id = id;
    canvas.className = "home-exposure";
    canvas.inert = true;
    canvas.setAttribute("aria-hidden", "true");
    if (ground2) canvas.style.background = ground2;
    canvas.style.opacity = settings2.opacity / 100;
    let values = settings2, pending = false, dirty = true, lastWidth = 0, lastHeight = 0;
    function invalidate() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        const density = Math.min(devicePixelRatio, 2);
        const width = Math.round(w * density), height = Math.round(h * density);
        if (!dirty && w === lastWidth && h === lastHeight && canvas.width === width && canvas.height === height) return;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.setTransform(width / w, 0, 0, height / h, 0, 0);
        draw2(ctx, w, h, values);
        lastWidth = w;
        lastHeight = h;
        dirty = false;
        canvas.dataset.drawn = "true";
      });
    }
    canvas.exposure = {
      settings: settings2,
      configure(next) {
        canvas.style.opacity = next.opacity / 100;
        if (Object.keys(settings2).some((key) => key !== "opacity" && values[key] !== next[key])) {
          values = { ...next };
          dirty = true;
          invalidate();
        }
      }
    };
    document.body.append(canvas);
    new ResizeObserver(invalidate).observe(canvas);
  }
  function mountHomeArt() {
    mount("plate", dotted_grid_exports);
  }

  // oppenheimer-home.js
  globalThis.OrbitalFields = /* @__PURE__ */ (() => {
    const forms = [[0, 0], [1, 0], [1, 1], [2, 0], [2, 1], [2, 2], [3, 0], [3, 1], [3, 2], [3, 3]];
    const bands = [
      [[0, 0.105, 1.3], [0.245, 0.055, 0.83], [0.51, 0.075, 0.65], [0.83, 0.085, 0.49]],
      [[0.16, 0.085, 1.08], [0.44, 0.102, 0.94], [0.79, 0.15, 0.83]],
      [[0.25, 0.126, 1.04], [0.73, 0.19, 0.98]],
      [[0.59, 0.32, 1.12]]
    ];
    function angular(l, m, c, s, cosPhi) {
      let a;
      if (l === 0) return 1;
      if (l === 1) a = m === 0 ? c : s;
      if (l === 2) a = [0.5 * (3 * c * c - 1), 2 * s * c, s * s][m];
      if (l === 3) a = [
        0.5 * c * (5 * c * c - 3),
        s * (5 * c * c - 1) / 1.377,
        2.598 * c * s * s,
        s * s * s
      ][m];
      if (m === 1) a *= cosPhi;
      if (l === 2 && m === 2) a *= 0.48 + 0.52 * (2 * cosPhi * cosPhi - 1) ** 2;
      return Math.min(1, Math.abs(a));
    }
    const size = 96, extent = 1.24;
    function volume(index) {
      const data = new Uint8Array(size ** 3);
      fillPlanes(index, data, 0, size / 2);
      return data;
    }
    function fillPlanes(index, data, first, end) {
      const [l, m] = forms[index];
      const ridges = l === 3 && m >= 2 ? [[0.69, 0.184, 1.03]] : bands[l];
      const plane = size * size;
      for (let k = first; k < end; k++) {
        const slice = k * plane;
        for (let j = 0; j < size / 2; j++) {
          const row = slice + j * size;
          for (let h = 0; h < size / 2; h++) {
            const x = ((h + 0.5) / size * 2 - 1) * extent, y = ((j + 0.5) / size * 2 - 1) * extent, z = ((k + 0.5) / size * 2 - 1) * extent;
            const xy = Math.hypot(x, y), r = Math.hypot(xy, z);
            if (r > 1.19) continue;
            let a = angular(l, m, z / r, xy / r, x / xy);
            if (l === 3 && m === 3) a = a ** 2.5;
            const reach = 0.45 + 0.55 * Math.sqrt(a);
            let sum = 0;
            for (const [at, width, peak] of ridges) {
              const q = (r / reach - at) / width;
              if (Math.abs(q) < 3.3) sum += peak * Math.exp(-q * q);
            }
            data[row + h] = data[row + size - 1 - h] = Math.round(235 * Math.min(255 / 235, sum * a ** 1.35));
          }
          data.copyWithin(slice + (size - 1 - j) * size, row, row + size);
        }
        data.copyWithin((size - 1 - k) * plane, slice, slice + plane);
      }
    }
    return { forms, size, extent, volume, fillPlanes };
  })();
  function sampleOrbital(values, size, extent, count) {
    const cdf = new Uint32Array(values.length);
    let total = 0;
    for (let i = 0; i < values.length; i++) cdf[i] = total += values[i];
    if (!total) throw new Error("Empty density volume");
    let state = 944740636;
    function random() {
      state = Math.imul(state, 1664525) + 1013904223 >>> 0;
      return state / 4294967296;
    }
    const positions = new Float32Array(count * 3);
    const spacing = 2 * extent / size;
    for (let i = 0; i < count; i++) {
      const mass = random() * total;
      let lo = 0, hi = cdf.length - 1;
      while (lo < hi) {
        const mid = lo + hi >>> 1;
        if (cdf[mid] <= mass) lo = mid + 1;
        else hi = mid;
      }
      let cell2 = lo;
      for (let axis = 0; axis < 3; axis++) {
        positions[3 * i + axis] = (cell2 % size + 0.5 + random() - random()) * spacing - extent;
        cell2 = Math.floor(cell2 / size);
      }
    }
    return positions;
  }
  var HOLD_SECONDS = 5;
  var MORPH_SECONDS = 2;
  var particleCounts = [25e3, 5e4, 1e5];
  var orbitalPalette = {
    coolShadow: [0.15, 0.16, 0.33],
    cool: [0.47, 0.67, 0.82],
    amberShadow: [0.44, 0.16, 0.09],
    amber: [1, 0.51, 0.19],
    gold: [1, 0.82, 0.54],
    highlight: [1, 0.94, 0.83]
  };
  var orbitalDefaults = { count: 5e4, hold: HOLD_SECONDS, morph: MORPH_SECONDS };
  var orbitals = [
    ["Polar doublet", 1, 0],
    ["Spindle", 2, 0],
    ["Four petals", 2, 1],
    ["Axial crown", 3, 0],
    ["Six petals", 3, 1],
    ["Double collar", 3, 2]
  ];
  var defaultView = [0.34, 0.52];
  var beatSeconds = HOLD_SECONDS + MORPH_SECONDS;
  var cycleSeconds = orbitals.length * beatSeconds;
  function orbitalBeat(seconds, hold = HOLD_SECONDS, morph = MORPH_SECONDS) {
    const length = hold + morph, beat = Math.floor((seconds + 1e-9) / length);
    const fraction = Math.max(0, Math.min(1, (seconds - beat * length - hold) / morph));
    return { index: beat % orbitals.length, blend: fraction * fraction * (3 - 2 * fraction), end: (beat + 1) * length };
  }
  var massBins = 48;
  function orbitalMassTable(values, size) {
    return orbitalMassSlices(values, size, false).next().value;
  }
  function* orbitalMassSlices(values, size, sliced = true) {
    const n = massBins, side = n + 1;
    const radial = new Float32Array(n * n * side), azimuth = new Float32Array(n * side);
    const polar = new Float32Array(side);
    function grid2(x, y, z) {
      const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
      const dx = x - ix, dy = y - iy, dz = z - iz;
      let value = 0;
      for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) {
        const i = ix + size * (iy + j + size * (iz + k));
        value += ((1 - dx) * values[i] + dx * values[i + 1]) * (j ? dy : 1 - dy) * (k ? dz : 1 - dz);
      }
      return value / 255;
    }
    function integrate(t) {
      const theta = (t + 0.5) * Math.PI / (2 * n), st = Math.sin(theta), ct = Math.cos(theta);
      for (let a = n - 1; a >= 0; a--) {
        const phi = (a + 0.5) * Math.PI / (2 * n), x = st * Math.cos(phi), y = st * Math.sin(phi);
        const ray = side * (a + n * t);
        for (let r = n - 1; r >= 0; r--) {
          const radius = (r + 0.5) / n, s = radius * size / 2, c = (size - 1) / 2;
          const density = grid2(c + s * x, c + s * y, c + s * ct);
          radial[ray + r] = radial[ray + r + 1] + density * radius * radius * st;
        }
        azimuth[t * side + a] = azimuth[t * side + a + 1] + radial[ray];
      }
      polar[t] = polar[t + 1] + azimuth[t * side];
    }
    for (let t = n - 1; t >= 0; t--) {
      integrate(t);
      if (sliced && t % 4 === 0) yield;
    }
    const table = new Float32Array(side ** 3 * 4);
    function fill(t, a) {
      const t0 = Math.max(0, t - 1), t1 = Math.min(n - 1, t), a0 = Math.max(0, a - 1), a1 = Math.min(n - 1, a);
      for (let r = 0; r <= n; r++) {
        const i = 4 * (r + side * (a + side * t));
        table[i] = polar[t] / (n * n);
        table[i + 1] = (azimuth[t0 * side + a] + azimuth[t1 * side + a]) / (2 * n);
        table[i + 2] = 0.25 * (radial[(t0 * n + a0) * side + r] + radial[(t0 * n + a1) * side + r] + radial[(t1 * n + a0) * side + r] + radial[(t1 * n + a1) * side + r]);
      }
    }
    for (let t = 0; t <= n; t++) {
      for (let a = 0; a <= n; a++) fill(t, a);
      if (sliced && t % 4 === 0) yield;
    }
    return table;
  }
  function particleRenderer(canvas, loop = false, { transparent = false, grainScale = 1, exposure = 1, bloom = 0.12 } = {}) {
    const gl = canvas.getContext("webgl2", { alpha: transparent, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("This study needs WebGL 2.");
    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("Floating-point color buffers are unavailable.");
    const { size, extent, forms, volume, fillPlanes } = OrbitalFields;
    const selected = loop ? orbitals : [orbitals[4]];
    const maximum = 1e5;
    function program(vertex, fragment, feedback) {
      const result = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, "#version 300 es\nprecision highp float;\n" + source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(result, shader);
        gl.deleteShader(shader);
      }
      if (feedback) gl.transformFeedbackVaryings(result, [feedback], gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(result);
      if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result));
      return result;
    }
    const sampling = `
    uniform highp sampler3D field, nextField;
    uniform float blend;
    vec3 uvw(vec3 p) { return p/${2 * extent}+.5; }
    vec4 localField(vec3 p) {
      vec3 uv=uvw(p);
      vec4 f=texture(field,uv);
      return blend>0. ? mix(f,texture(nextField,uv),blend) : f;
    }
    float density(vec3 p) { return localField(p).r; }
    float individuality(uint x) {
      x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u;
      return float(x >> 8u)/16777216.;
    }`;
    const advection = program(sampling + `
    layout(location=0) in vec3 position;
    uniform float time, dt, morphSpeed;
    uniform highp sampler3D massA, massB;
    uniform float fromBlend,toBlend;
    out vec3 nextPosition;
    const float bins=${massBins}.0;
    const float halfPi=1.57079632679;
    vec3 tails(vec3 q,float u) {
      vec3 uv=(q*bins+.5)/(bins+1.);
      return mix(texture(massA,uv).rgb,texture(massB,uv).rgb,u);
    }
    // Keep the conditional mass rank of the actual advected particle as the
    // field changes. Solve each monotone cumulative on its tabulated bins.
    float inverseTail(vec3 q,int axis,float target) {
      int component=2-axis;
      float lo=0.,hi=bins;
      for (int i=0;i<${Math.ceil(Math.log2(massBins))};i++) {
        float mid=floor((lo+hi)*.5);
        q[axis]=mid/bins;
        if (tails(q,toBlend)[component]>target) lo=mid; else hi=mid;
      }
      q[axis]=lo/bins;
      float left=tails(q,toBlend)[component];
      q[axis]=hi/bins;
      float right=tails(q,toBlend)[component];
      return (lo+(hi-lo)*clamp((left-target)/max(left-right,1e-10),0.,1.))/bins;
    }
    vec3 transport(vec3 p) {
      vec3 a=abs(p);
      float r=length(a);
      vec3 q=vec3(r/${extent},atan(a.y,max(a.x,1e-10))/halfPi,
                  atan(length(a.xy),max(a.z,1e-10))/halfPi);
      vec3 rank=tails(q,fromBlend)/max(vec3(tails(vec3(0.),fromBlend).r,
        tails(vec3(0.,0.,q.z),fromBlend).g,tails(vec3(0.,q.yz),fromBlend).b),vec3(1e-10));
      q.z=inverseTail(q,2,rank.r*tails(vec3(0.),toBlend).r);
      q.y=inverseTail(q,1,rank.g*tails(vec3(0.,0.,q.z),toBlend).g);
      q.x=inverseTail(q,0,rank.b*tails(vec3(0.,q.yz),toBlend).b);
      float phi=q.y*halfPi, theta=q.z*halfPi;
      vec3 dest=sign(p)*(${extent}*q.x)*vec3(sin(theta)*cos(phi),sin(theta)*sin(phi),cos(theta));
      // Sparse saddles can have very steep inverse cumulatives. Bound the
      // per-step travel there, with the same scaling when the duration changes.
      vec3 delta=dest-p;
      return p+delta*min(1.,morphSpeed*dt/max(length(delta),1e-8));
    }
    vec3 velocity(vec3 p, vec3 phase, float speed, float direction) {
      vec4 f=localField(p);
      vec3 wave=direction*vec3(13.*p.y+8.*p.z, 7.*p.x-15.*p.z, 14.*p.x+9.*p.y)+phase;
      const vec3 invWaveNumber=1./vec3(15.26,16.55,16.64);
      vec3 potential=sin(wave)*invWaveNumber, slope=cos(wave)*invWaveNumber;
      vec3 curl=direction*vec3(9.*slope.z+15.*slope.y, 8.*slope.x-14.*slope.z, 7.*slope.y-13.*slope.x);
      // v = curl(w(D) A)/D, with w(D)=D\xB3/(D+a)\xB2. Both weights vanish
      // smoothly at the outer boundary without dividing by the local density.
      const float a=.22;
      float d=f.r, inv=1./(d+a), weight=d*inv;
      vec3 flow=weight*weight*curl + weight*(d+3.*a)*inv*inv*cross(f.gba,potential);
      // The sampled gradient and the interpolated D differ slightly at voxel
      // boundaries. Give only the nearly empty fringe a gentle inward bias.
      float fringe=1.-smoothstep(.001,.012,d);
      return speed*flow + .03*fringe*f.gba/(1.+length(f.gba));
    }
    void main() {
      uint id=uint(gl_VertexID);
      float seed=individuality(id+93u);
      vec3 offset=2.*vec3(seed,individuality(id+277u),individuality(id+481u))-1.;
      vec3 phase=vec3(.6,2.1,-.8)+1.2*offset
        +time*(vec3(1.3,-1.6,.95)+.38*offset)
        +.45*sin(time*vec3(.6,.81,1.05)+3.*offset);
      float speed=.69+.32*individuality(id+851u);
      // Give the traveling waves both orientations across the ensemble.
      float direction=individuality(id+163u)<.5 ? -1. : 1.;
      vec3 v=velocity(position,phase,speed,direction);
      nextPosition=position+dt*velocity(position+.5*dt*v,phase,speed,direction);
      if (toBlend>fromBlend) nextPosition=transport(nextPosition);
      gl_Position=vec4(0.,0.,0.,1.);
    }`, "out vec4 unused; void main(){unused=vec4(0.);}", "nextPosition");
    const points = program(sampling + `
    layout(location=0) in vec3 position;
    uniform float energy, scale, zoom, time, redistribution, grainRange;
    uniform vec2 camera;
    uniform vec3 coolInk,amberInk,highlightInk;
    out vec3 emission;
    out float spriteWidth;
    void main() {
      vec3 p=position;
      if (redistribution>0.) {
        // A bounded compressive displacement. Its Jacobian changes actual
        // grain spacing; the very sparse outskirts receive no displacement.
        const vec3 n=vec3(.79,.25,.56), m=vec3(-.44,.38,.81);
        float weight=redistribution*smoothstep(.05,.46,density(p));
        p-=weight*(.032*n*sin(9.*dot(n,p)-.82*time+.5*sin(3.*p.y))
                 +.019*m*sin(7.*dot(m,p)+.53*time-2.*p.x));
      }
      float d=density(p);
      float id=individuality(uint(gl_VertexID)+57u);
      vec3 dir=p/max(.05,length(p));
      float warm=smoothstep(-.46,.52,.65*dir.x*dir.z+.30*p.x+.23*sin(4.*p.x-2.6*p.z+1.6*p.y+.6));
      vec3 cool=mix(vec3(${orbitalPalette.coolShadow}),coolInk,smoothstep(.07,.77,d));
      vec3 amber=mix(vec3(${orbitalPalette.amberShadow}),amberInk,smoothstep(.10,.71,d));
      amber=mix(amber,${transparent ? "mix(amberInk,highlightInk,.50)" : `vec3(${orbitalPalette.gold})`},smoothstep(.61,.99,d));
      vec3 color=mix(cool,amber,warm);
      float focus=smoothstep(.57,.98,d)*(.35+.65*warm);
      color=mix(color,highlightInk,.38*focus);
      // A stable second hash separates the three bands from the existing fine variation.
      // Fade the contrast out in sparse tails. No new sprites or change in footprint.
      if (grainRange>0.) {
        float rank=individuality(uint(gl_VertexID)+531u);
        float weight=grainRange*smoothstep(.06,.45,d);
        float gain=rank<.75 ? .66 : rank<.98 ? 1.67 : 4.7;
        if (rank>=.98) color=mix(color,highlightInk,.82*weight);
        color*=mix(1.,gain,weight);
      }
      float reach=clamp(.65+.26*dir.z*dir.x+.14*sin(6.*p.z+2.2*p.y),.34,1.);
      reach+=.22*(1.-smoothstep(.22,.60,abs(dir.z)));
      emission=color*energy*(.15+1.22*pow(d,1.35))*(.54+1.02*id)*reach;
      float yaw=camera.x, pitch=camera.y;
      vec2 view=vec2(dot(p,vec3(cos(yaw),sin(yaw),0)),
                     dot(p,vec3(-sin(yaw)*sin(pitch),cos(yaw)*sin(pitch),cos(pitch))));
      gl_Position=vec4(view*(zoom/1.09),0.,1.);
      spriteWidth=scale*zoom*(3.35+1.35*id);
      gl_PointSize=spriteWidth;
    }`, `
    in vec3 emission;
    in float spriteWidth;
    out vec4 pixel;
    void main() {
      vec2 q=2.*gl_PointCoord-1.;
      float r2=dot(q,q);
      // Integrate the compact dot across a pixel. Its light passes continuously
      // between adjacent pixels even when its center is smaller than a pixel.
      vec2 p=.5*spriteWidth*q;
      float radius=.155*spriteWidth;
      vec2 area=smoothstep(-radius,radius,p+.5)-smoothstep(-radius,radius,p-.5);
      float spot=.15*spriteWidth*spriteWidth*area.x*area.y
                +.030*exp(-6.*r2)*(1.-smoothstep(.65,1.,r2));
      pixel=vec4(emission*spot,1.);
    }`);
    const screen = program(`
    out vec2 uv;
    void main(){
      uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`, `
    uniform sampler2D light;
    in vec2 uv; out vec4 pixel;
    void main(){
      vec3 flux=textureLod(light,uv,0.).rgb;
      // Only accumulated particle light feeds this short optical halo.
      vec3 glow=textureLod(light,uv,3.8).rgb;
      flux+=${bloom.toFixed(3)}*glow*smoothstep(.045,.65,max(glow.r,max(glow.g,glow.b)));
      ${transparent ? `
      // Soft highlight roll-off on Home. Premultiplied light leaves empty space transparent.
      vec3 ink=flux/(flux+vec3(.85));
      pixel=vec4(ink,max(ink.r,max(ink.g,ink.b)));
      ` : "pixel=vec4(vec3(.026,.024,.034)+.975*(1.-exp(-flux)),1.);"}
    }`);
    function densityAndGradient(values, volumeData, first, end) {
      const plane = size * size, derivative = size / (4 * extent * 255);
      for (let i = first, j = 0; i < end; i++, j += 4) {
        volumeData[j] = values[i] / 255;
        volumeData[j + 1] = ((values[i + 1] ?? 0) - (values[i - 1] ?? 0)) * derivative;
        volumeData[j + 2] = ((values[i + size] ?? 0) - (values[i - size] ?? 0)) * derivative;
        volumeData[j + 3] = ((values[i + plane] ?? 0) - (values[i - plane] ?? 0)) * derivative;
      }
    }
    function texture3d(length) {
      gl.activeTexture(gl.TEXTURE4);
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_3D, texture);
      gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, length, length, length);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
      return texture;
    }
    const fields = [], masses = [];
    let pending = null;
    function* buildField(index, sliced) {
      const [, l, m] = selected[index];
      const form = forms.findIndex(([a, b]) => l === a && m === b);
      const values = sliced ? new Uint8Array(size ** 3) : volume(form);
      if (sliced) for (let k = 0; k < size / 2; k += 2) {
        fillPlanes(form, values, k, Math.min(k + 2, size / 2));
        yield;
      }
      const depth = sliced ? 4 : size, plane = size * size;
      const gradients = new Float32Array(plane * depth * 4);
      const density = texture3d(size);
      for (let z = 0; z < size; z += depth) {
        const end = Math.min(z + depth, size);
        densityAndGradient(values, gradients, z * plane, end * plane);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_3D, density);
        gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, z, size, size, end - z, gl.RGBA, gl.FLOAT, gradients);
        if (sliced) yield;
      }
      if (loop) {
        const mass = sliced ? yield* orbitalMassSlices(values, size) : orbitalMassTable(values, size);
        const side = massBins + 1;
        masses[index] = texture3d(side);
        gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, side, side, side, gl.RGBA, gl.FLOAT, mass);
      }
      gl.bindTexture(gl.TEXTURE_3D, null);
      fields[index] = density;
      return values;
    }
    function prepare(index) {
      const job = pending ?? buildField(index, false);
      pending = null;
      let step;
      do {
        step = job.next();
      } while (!step.done);
      return step.value;
    }
    function prepareNext(deadline) {
      if (fields.length >= selected.length) return false;
      if (!deadline) prepare(fields.length);
      else {
        pending ??= buildField(fields.length, true);
        const end = performance.now() + Math.min(2, deadline.timeRemaining());
        for (let i = 0; i < 6 && performance.now() < end; i++) {
          if (pending.next().done) {
            pending = null;
            break;
          }
        }
      }
      return fields.length < selected.length;
    }
    const initial = sampleOrbital(prepare(0), size, extent, maximum);
    let bound = -1, partner = -1;
    function bindPair(index, blending = false) {
      const next = blending ? (index + 1) % selected.length : index;
      if (bound === index && partner === next) return;
      if (!fields[next]) prepare(next);
      const textures = [fields[index], fields[next], masses[index] || fields[index], masses[next] || fields[next]];
      textures.forEach((tex, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_3D, tex);
      });
      gl.activeTexture(gl.TEXTURE4);
      bound = index;
      partner = next;
    }
    for (const pass of [points, advection]) {
      gl.useProgram(pass);
      gl.uniform1i(gl.getUniformLocation(pass, "nextField"), 1);
    }
    gl.uniform1i(gl.getUniformLocation(advection, "massA"), 2);
    gl.uniform1i(gl.getUniformLocation(advection, "massB"), 3);
    bindPair(0);
    function positionBuffer(usage) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, initial, usage);
      return buffer;
    }
    const buffers = [positionBuffer(gl.DYNAMIC_COPY), positionBuffer(gl.DYNAMIC_COPY)];
    function vertexArray(position) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, position);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(0);
      return vao;
    }
    const staticArray = loop ? null : vertexArray(positionBuffer(gl.STATIC_DRAW)), arrays = buffers.map(vertexArray);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    let front = 0, time = 0, sequenceTime = 0, hold = HOLD_SECONDS, morph = MORPH_SECONDS;
    const morphSpeed = gl.getUniformLocation(advection, "morphSpeed");
    function configure(settings2) {
      const beat = Math.floor(sequenceTime / (hold + morph)), local = sequenceTime - beat * (hold + morph);
      sequenceTime = beat * (settings2.hold + settings2.morph) + (local < hold ? local / hold * settings2.hold : settings2.hold + (local - hold) / morph * settings2.morph);
      hold = settings2.hold;
      morph = settings2.morph;
      gl.useProgram(advection);
      gl.uniform1f(morphSpeed, 3.2 / morph);
      gl.useProgram(points);
      for (const key of ["cool", "amber", "highlight"])
        gl.uniform3fv(gl.getUniformLocation(points, key + "Ink"), settings2[key] ?? orbitalPalette[key]);
    }
    configure(orbitalDefaults);
    const elapsed = gl.getUniformLocation(advection, "time"), interval = gl.getUniformLocation(advection, "dt");
    const midBlend = gl.getUniformLocation(advection, "blend"), startBlend = gl.getUniformLocation(advection, "fromBlend");
    const endBlend = gl.getUniformLocation(advection, "toBlend");
    function advance(count, dt) {
      if (dt <= 0) return;
      const start = loop ? orbitalBeat(sequenceTime, hold, morph) : { index: 0, blend: 0 };
      const remaining = loop ? start.end - sequenceTime : Infinity;
      if (loop && remaining > 1e-8 && dt > remaining + 1e-8) {
        advance(count, remaining);
        advance(count, dt - remaining);
        return;
      }
      time += dt;
      sequenceTime = Math.abs(remaining - dt) < 1e-8 ? start.end : sequenceTime + dt;
      const finish = loop ? orbitalBeat(sequenceTime, hold, morph) : start;
      const end = start.index === finish.index ? finish.blend : 1;
      bindPair(start.index, end > 0);
      gl.useProgram(advection);
      gl.uniform1f(midBlend, (start.blend + end) * 0.5);
      gl.uniform1f(startBlend, start.blend);
      gl.uniform1f(endBlend, end);
      gl.uniform1f(elapsed, time - 0.5 * dt);
      gl.uniform1f(interval, dt);
      gl.bindVertexArray(arrays[front]);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffers[1 - front]);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS, 0, loop ? maximum : count);
      gl.endTransformFeedback();
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.bindVertexArray(null);
      front = 1 - front;
    }
    const accumulation = gl.createTexture();
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, accumulation);
    gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA16F, canvas.width, canvas.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, accumulation, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("The light buffer could not be created.");
    gl.useProgram(screen);
    gl.uniform1i(gl.getUniformLocation(screen, "light"), 4);
    const energy = gl.getUniformLocation(points, "energy"), scale = gl.getUniformLocation(points, "scale");
    const zoomLocation = gl.getUniformLocation(points, "zoom");
    const drawTime = gl.getUniformLocation(points, "time"), redistribution = gl.getUniformLocation(points, "redistribution");
    const drawBlend = gl.getUniformLocation(points, "blend"), camera = gl.getUniformLocation(points, "camera");
    const grainRange = gl.getUniformLocation(points, "grainRange");
    function draw2(count, zoom = 1, moving = false, evolution = 0, view = defaultView, contrast = 0) {
      const state = loop ? orbitalBeat(sequenceTime, hold, morph) : { index: 0, blend: 0 };
      bindPair(state.index, state.blend > 0);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(points);
      gl.uniform1f(drawBlend, state.blend);
      gl.uniform2f(camera, view[0], view[1]);
      gl.uniform1f(energy, 0.89 * exposure * 5e4 / count);
      gl.uniform1f(scale, grainScale * canvas.width / 520);
      gl.uniform1f(zoomLocation, zoom);
      gl.uniform1f(drawTime, time);
      gl.uniform1f(redistribution, evolution);
      gl.uniform1f(grainRange, contrast);
      gl.bindVertexArray(loop || moving ? arrays[front] : staticArray);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindVertexArray(null);
      gl.useProgram(screen);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function snapshot(count) {
      const result = new Float32Array(count * 3);
      gl.bindBuffer(gl.COPY_READ_BUFFER, buffers[front]);
      gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, result);
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      return result;
    }
    return { draw: draw2, advance, configure, prepareNext, gl, snapshot, get seconds() {
      return sequenceTime;
    } };
  }
  function rotateOrbital(view, dx, dy) {
    view[0] = (view[0] + dx) % (2 * Math.PI);
    view[1] = (view[1] + dy) % (2 * Math.PI);
  }
  function particlePlayer(canvas, renderer, view, count, draw2, afterStep, onReset) {
    let frame = 0, idle = 0, previous = null, drag = null;
    const events = new AbortController(), listen = (name, fn) => canvas.addEventListener(name, fn, { signal: events.signal });
    function tick(stamp) {
      const dt = previous === null ? 0 : Math.min(0.09, (stamp - previous) / 1e3);
      previous = stamp;
      const steps = Math.ceil(dt * 45);
      for (let i = 0; i < steps; i++) renderer.advance(count(), dt / steps);
      afterStep?.(dt, drag !== null);
      draw2();
      frame = requestAnimationFrame(tick);
    }
    function prepare(deadline) {
      idle = renderer.prepareNext(deadline) ? requestIdleCallback(prepare) : 0;
    }
    function running(active) {
      if (active && !frame) {
        previous = null;
        frame = requestAnimationFrame(tick);
        if (typeof requestIdleCallback === "function") idle = requestIdleCallback(prepare);
      }
      if (!active && frame) {
        cancelAnimationFrame(frame);
        if (idle) cancelIdleCallback(idle);
        frame = idle = 0;
        previous = null;
      }
    }
    function rotate(dx, dy) {
      rotateOrbital(view, dx, dy);
      if (!frame) draw2();
    }
    function reset() {
      [view[0], view[1]] = defaultView;
      onReset?.();
      if (!frame) draw2();
    }
    listen("pointerdown", (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      drag = [e.clientX, e.clientY];
    });
    listen("pointermove", (e) => {
      if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
      const scale = Math.PI / Math.max(1, canvas.getBoundingClientRect().width);
      rotate((drag[0] - e.clientX) * scale, (e.clientY - drag[1]) * scale);
      drag = [e.clientX, e.clientY];
    });
    listen("lostpointercapture", () => {
      drag = null;
    });
    listen("dblclick", reset);
    listen("keydown", (e) => {
      const step = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
      if (step) {
        e.preventDefault();
        rotate(...step);
      } else if (e.key === "Home") {
        e.preventDefault();
        reset();
      }
    });
    return { running, reset, dispose() {
      running(false);
      events.abort();
    } };
  }
  var orbitalKey = "atlas-oppenheimer-v1";
  var durationLimits = { hold: [0.25, 60], morph: [0.25, 15] };
  var inks = ["cool", "amber", "highlight"];
  var homeInks = { cool: [0.47, 0.6, 0.78], amber: [0.9, 0.53, 0.36], highlight: [1, 0.94, 0.87] };
  var hex = (rgb) => "#" + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
  function orbitalAppearance(changed) {
    const form = document.querySelector("#orbital-settings"), status = form.querySelector("[role=status]");
    const defaults = { ...orbitalDefaults, ...Object.fromEntries(inks.map((k) => [k, hex(homeInks[k])])) };
    const controls = Object.fromEntries(Object.keys(defaults).map((k) => [k, form.elements.namedItem(k)]));
    for (const n of particleCounts) controls.count.add(new Option(n.toLocaleString(), String(n)));
    for (const [k, [min, max]] of Object.entries(durationLimits)) {
      controls[k].min = min;
      controls[k].max = max;
    }
    function read() {
      const raw = localStorage.getItem(orbitalKey);
      const obj = raw === null ? {} : JSON.parse(raw);
      const value = { ...defaults };
      if (particleCounts.includes(obj?.count)) value.count = obj.count;
      for (const [k, [min, max]] of Object.entries(durationLimits))
        if (Number.isFinite(obj?.[k]) && obj[k] >= min && obj[k] <= max) value[k] = obj[k];
      for (const k of inks) if (typeof obj?.[k] === "string" && /^#[0-9a-f]{6}$/i.test(obj[k])) value[k] = obj[k].toLowerCase();
      return value;
    }
    let saved = defaults, editing = false;
    function populate() {
      for (const [k, control] of Object.entries(controls)) control.value = saved[k];
    }
    function refresh() {
      try {
        saved = read();
        status.textContent = editing ? "Settings changed in another window. Review before saving." : "";
      } catch {
        status.textContent = "Orbital settings could not be read.";
      }
      if (!editing) populate();
      changed();
    }
    form.addEventListener("input", () => {
      editing = true;
      status.textContent = "";
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const next = { count: Number(controls.count.value), hold: controls.hold.valueAsNumber, morph: controls.morph.valueAsNumber };
      for (const k of inks) next[k] = controls[k].value;
      const result = savePresentation(() => localStorage, orbitalKey, JSON.stringify(next));
      if (result === "SAVED") {
        saved = next;
        editing = false;
        changed();
        status.textContent = "Orbital settings saved.";
      } else status.textContent = result === "UNCERTAIN" ? "The save could not be verified. Your edits are here." : "Could not save. Your edits are here.";
    });
    window.addEventListener("storage", (e) => {
      if ((e.key === orbitalKey || e.key === null) && e.storageArea === localStorage) refresh();
    });
    refresh();
    return () => ({ ...saved, ...Object.fromEntries(inks.map((k) => [k, saved[k] === defaults[k] ? homeInks[k] : saved[k].slice(1).match(/../g).map((channel) => parseInt(channel, 16) / 255)])) });
  }
  var homeOrbitalZoom = 0.88;
  var homeTurnSeconds = 36;
  var homePitchSeconds = 32;
  var pitchOffset = (t) => Math.PI / 36 * Math.sin(2 * Math.PI * t / homePitchSeconds);
  var homeOrbitalLight = { transparent: true, grainScale: 0.72, exposure: 2.05, bloom: 0.065 };
  function mountOrbitalHome() {
    const host = document.getElementById("orbital-center"), reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const view = defaultView.slice(), study = host.orbitalStudy;
    let renderer, player, canvas, intersects = false, shown = true, paused = false, failed = false;
    let settings2, phase = 0;
    function resetMotion() {
      phase = 0;
    }
    function turn(pose, dt) {
      const fixed = study?.fixedYawSeconds;
      const previous = phase;
      if (!fixed) phase = (phase + dt) % homePitchSeconds;
      rotateOrbital(pose, 2 * Math.PI * dt / (fixed ?? homeTurnSeconds), pitchOffset(phase) - pitchOffset(previous));
    }
    function draw2() {
      renderer.draw(settings2.count, homeOrbitalZoom, true, 0, view, study?.light);
    }
    function togglePause() {
      paused = !paused;
      sync();
    }
    const appearance = orbitalAppearance(() => {
      if (renderer) {
        settings2 = appearance();
        renderer.configure(settings2);
        if (visible()) draw2();
      }
    });
    function visible() {
      return shown && !document.hidden && intersects && document.body.dataset.section === "home" && document.body.dataset.mode === "control";
    }
    function release() {
      study?.connect(null);
      host.removeAttribute("data-fallback");
      resetMotion();
      player?.dispose();
      player = null;
      renderer = null;
      if (canvas) {
        const old = canvas;
        canvas = null;
        old.remove();
        old.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
      }
    }
    function sync() {
      if (document.documentElement.dataset.theme !== "oppenheimer") {
        release();
        failed = false;
        paused = false;
        [view[0], view[1]] = defaultView;
        return;
      }
      if (!visible()) {
        player?.running(false);
        return;
      }
      if (!player && !failed) {
        canvas = document.createElement("canvas");
        canvas.width = canvas.height = 800;
        canvas.tabIndex = 0;
        canvas.setAttribute("role", "group");
        canvas.setAttribute("aria-label", "Orbital field. Drag or use arrow keys to rotate. Home or double-click resets the view. Space pauses motion.");
        canvas.title = "Drag to rotate \xB7 Double-click to reset";
        try {
          settings2 = appearance();
          renderer = particleRenderer(canvas, true, homeOrbitalLight);
          renderer.configure(settings2);
          study?.connect({ renderer, view, draw: draw2, togglePause, turn });
          player = particlePlayer(canvas, renderer, view, () => settings2.count, draw2, (dt, dragging) => {
            if (!dragging) turn(view, dt);
          }, resetMotion);
          canvas.addEventListener("keydown", (e) => {
            if (e.key === " " && !e.repeat) {
              e.preventDefault();
              togglePause();
            }
          });
          canvas.addEventListener("webglcontextlost", (e) => {
            if (e.target !== canvas) return;
            study?.connect(null);
            e.preventDefault();
            player.dispose();
            player = null;
            renderer = null;
            canvas.hidden = true;
            failed = true;
            host.setAttribute("data-fallback", "");
          });
          canvas.addEventListener("webglcontextrestored", (event) => {
            if (event.target !== canvas) return;
            canvas.remove();
            canvas = null;
            failed = false;
            sync();
          });
          host.append(canvas);
          draw2();
          host.removeAttribute("data-fallback");
          const firstFrame = canvas;
          requestAnimationFrame(() => {
            if (canvas === firstFrame) canvas.setAttribute("data-ready", "");
          });
        } catch {
          release();
          failed = true;
          host.setAttribute("data-fallback", "");
        }
      }
      study?.status(paused, reduced.matches);
      player?.running(!reduced.matches && !paused);
    }
    const theme = new MutationObserver(sync), route = new MutationObserver(sync);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    route.observe(document.body, { attributes: true, attributeFilter: ["data-mode", "data-section"] });
    const bounds = new IntersectionObserver(([entry]) => {
      intersects = entry.isIntersecting;
      sync();
    });
    bounds.observe(host);
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", (event) => {
      shown = false;
      if (event.persisted) sync();
      else release();
    });
    window.addEventListener("pageshow", () => {
      shown = true;
      sync();
    });
  }
  mountHomeArt();
  mountOrbitalHome();
})();
