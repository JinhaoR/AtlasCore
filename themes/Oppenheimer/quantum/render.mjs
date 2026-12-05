// Fixed grains represent samples from an importance envelope q. Each stored
// complex shell amplitude already includes its coefficient and division by √q.
// The squared length of their phase-weighted sum is the grain's light, ρ/q.
const ROLL = Math.PI * 0.19;
const REFERENCE_COUNT = 44000;
const COOL = [0.33, 0.53, 0.62];
const WARM = [0.98, 0.73, 0.45];
const glslColor = values => `vec3(${values.map(n => n.toFixed(3)).join(',')})`;

// For consecutive (real, imaginary) pairs, two dot products give the complex sum.
function timeCoefficients(termCount) {
  const length = Math.ceil(termCount / 2) * 4;
  const real = new Float32Array(length), imag = new Float32Array(length);
  return {
    real, imag,
    set(angle, harmonics) {
      for (let j = 0; j < harmonics.length; j++) {
        const phi = harmonics[j] * angle;
        const c = Math.cos(phi), s = Math.sin(phi);
        real[2*j] = c; real[2*j+1] = s;
        imag[2*j] = -s; imag[2*j+1] = c;
      }
    },
  };
}

// Both complex amplitudes fit in a single WebGL 1 vertex attribute.
const POINT_VERTEX = `
  precision highp float;
  attribute vec4 grain, basis;
  uniform vec4 coeffR, coeffI;
  uniform vec4 view;
  uniform vec2 aspect;
  uniform float phaseColor, pointScale, exposure;
  varying vec3 color;
  varying float intensity;
  void main() {
    const float cr = ${Math.cos(ROLL).toFixed(8)}, sr = ${Math.sin(ROLL).toFixed(8)};
    vec3 p = vec3(cr*grain.x-sr*grain.y, sr*grain.x+cr*grain.y, grain.z);
    vec3 q = vec3(view.x*p.x+view.y*p.z, p.y, -view.y*p.x+view.x*p.z);
    float z = view.w*q.y+view.z*q.z;
    float perspective = 1.0 / (1.0-0.18*z);
    gl_Position = vec4(vec2(q.x, view.z*q.y-view.w*q.z)*aspect*perspective*1.04, 0.0, 1.0);
    vec2 wave = vec2(dot(basis, coeffR), dot(basis, coeffI));
    float weight = dot(wave, wave);
    // Phase is a continuous warm/cool tint. Density controls all emitted light.
    float tint = 0.5 + 0.5*wave.x*inversesqrt(max(weight, 1.0e-12));
    color = mix(${glslColor(COOL)}, ${glslColor(WARM)}, mix(0.72, tint, phaseColor));
    float size = (0.94 + 0.12*grain.w)*perspective;
    gl_PointSize = max(1.0, pointScale*size);
    intensity = weight*exposure*(0.94+0.12*grain.w)*(0.94+0.12*z);
  }`;

function grainData(positions, count) {
  const result = new Float32Array(4*count);
  // Repeatable surface grain, independent of both phase and viewing direction.
  let seed = 1943;
  for (let i=0; i<count; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    result[4*i] = positions[3*i];
    result[4*i+1] = positions[3*i+1];
    result[4*i+2] = positions[3*i+2];
    result[4*i+3] = seed / 0x100000000;
  }
  return result;
}

const FRAGMENT = `
  precision mediump float;
  varying vec3 color;
  varying float intensity;
  void main() {
    vec2 p = gl_PointCoord*2.0-1.0;
    float r2 = dot(p,p);
    if (r2 > 1.0) discard;
    float light = intensity*exp(-3.7*r2)*(1.0-smoothstep(0.68,1.0,r2));
    gl_FragColor = vec4(color*light,light);
  }`;

const FILM_VERTEX = `
  attribute vec2 corner;
  varying vec2 uv;
  void main() {
    uv = 0.5*(corner + 1.0);
    gl_Position = vec4(corner, 0.0, 1.0);
  }`;

const FILM_FRAGMENT = `
  precision mediump float;
  uniform sampler2D plate;
  uniform vec2 texel;
  uniform float glow;
  varying vec2 uv;
  void main() {
    vec2 d = texel*1.65;
    vec4 body = 0.25*texture2D(plate, uv);
    body += 0.125*(texture2D(plate, uv+vec2(d.x,0.0)) + texture2D(plate, uv-vec2(d.x,0.0))
                 + texture2D(plate, uv+vec2(0.0,d.y)) + texture2D(plate, uv-vec2(0.0,d.y)));
    body += 0.0625*(texture2D(plate, uv+d) + texture2D(plate, uv-d)
                  + texture2D(plate, uv+vec2(d.x,-d.y)) + texture2D(plate, uv+vec2(-d.x,d.y)));
    float peak = 0.32*smoothstep(0.69,0.96,body.a);
    body += (1.0-body)*vec4(0.99,0.87,0.69,1.0)*peak;
    // The halo is a wider exposure of this same density image. Transparent
    // surroundings stay dark; optically thick regions approach pale ivory.
    d = texel*4.5;
    vec4 halo = 0.25*(texture2D(plate, uv+d) + texture2D(plate, uv-d)
                     + texture2D(plate, uv+vec2(d.x,-d.y)) + texture2D(plate, uv+vec2(-d.x,d.y)));
    gl_FragColor = body + (1.0-body)*halo*(0.22*glow);
  }`;

function makeProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  const shaders = [];
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    // Keep the grain at location 0, also used by the fullscreen triangle.
    gl.bindAttribLocation(program, 0, vertex === POINT_VERTEX ? 'grain' : 'corner');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }
}

function webglRenderer(canvas, gl, cloud, settings) {
  const { count, positions, basis, termCount } = cloud;
  const gain = REFERENCE_COUNT / count;
  const program = makeProgram(gl, POINT_VERTEX, FRAGMENT);
  const film = makeProgram(gl, FILM_VERTEX, FILM_FRAGMENT);
  const buffers = [];
  function upload(data) {
    const buffer = gl.createBuffer();
    buffers.push(buffer);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  }
  const grains = upload(grainData(positions, count));
  const triangle = upload(new Float32Array([-1,-1, 3,-1, -1,3]));
  upload(basis);
  const basisIndex = gl.getAttribLocation(program, 'basis');
  gl.vertexAttribPointer(basisIndex,termCount*2,gl.FLOAT,false,0,0);
  gl.enableVertexAttribArray(basisIndex);
  gl.enableVertexAttribArray(0);
  const uniforms = {};
  for (const name of ['view','aspect','phaseColor','pointScale','exposure','coeffR','coeffI']) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  const texel = gl.getUniformLocation(film,'texel'), glow = gl.getUniformLocation(film,'glow');
  const plate = gl.createTexture(), buffer = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,plate);
  for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,plate,0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.disable(gl.DEPTH_TEST);
  // Successive exposures approach white smoothly, like optical transmittance.
  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0,0,0,0);
  const dprCap = {low: 1.25, medium: 1.65, high: 2}[settings.quality] ?? 1.65;
  const coefficients = timeCoefficients(termCount);
  let plateWidth=0, plateHeight=0, pointScale=1;
  function drawGrains(size, exposure) {
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,grains);
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
    gl.uniform1f(uniforms.pointScale,pointScale*size);
    gl.uniform1f(uniforms.exposure,exposure*Math.sqrt(gain));
    gl.drawArrays(gl.POINTS,0,count);
  }
  return {
    kind: 'webgl',
    particleCount: count,
    resize(cssWidth, cssHeight, dpr) {
      const ratio = Math.min(dprCap, dpr);
      const width = Math.max(1, Math.round(cssWidth*ratio));
      const height = Math.max(1, Math.round(cssHeight*ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const shortEdge = Math.min(width,height);
      pointScale=shortEdge/520*Math.pow(gain,0.25);
      gl.useProgram(program);
      gl.uniform2f(uniforms.aspect, shortEdge/width, shortEdge/height);
      const w=Math.ceil(width/4), h=Math.ceil(height/4);
      if (w !== plateWidth || h !== plateHeight) {
        plateWidth=w; plateHeight=h;
        gl.bindTexture(gl.TEXTURE_2D,plate);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.useProgram(film);
        gl.uniform2f(texel,1/w,1/h);
      }
    },
    draw(yaw, pitch, phase) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
      gl.bindTexture(gl.TEXTURE_2D,null);
      gl.viewport(0,0,plateWidth,plateHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      const cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
      gl.uniform4f(uniforms.view, cy, sy, cp, sp);
      coefficients.set(phase, cloud.harmonics);
      gl.uniform4fv(uniforms.coeffR, coefficients.real);
      gl.uniform4fv(uniforms.coeffI, coefficients.imag);
      gl.uniform1f(uniforms.phaseColor, settings.phaseColor);
      drawGrains(3.6,0.071);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.disable(gl.BLEND);
      gl.useProgram(film);
      gl.bindTexture(gl.TEXTURE_2D,plate);
      gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
      gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
      gl.uniform1f(glow,settings.glowStrength);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.BLEND);
      drawGrains(2.2,0.055);
    },
    dispose() {
      // The next packet on this same canvas can occupy fewer attributes.
      gl.disableVertexAttribArray(0);
      gl.disableVertexAttribArray(basisIndex);
      for (const handle of buffers) gl.deleteBuffer(handle);
      gl.deleteTexture(plate);
      gl.deleteFramebuffer(buffer);
      gl.deleteProgram(film);
      gl.deleteProgram(program);
    },
  };
}

// The software path splats each grain onto grids at three resolutions.
// Upsampling the lower resolutions softens the volume and spreads its halo.
function opticalLight(energy) {
  // Third-order approximation of 1 − exp(−energy), the GPU screen blend.
  return 1 - 1 / (1 + energy*(1 + energy*(0.5 + energy/6)));
}

// Smooth the low-resolution density grids before magnifying them. The filter
// is separable, conserves a constant field and uses a single scratch grid.
function diffuse(values, scratch, width, height) {
  for (let y=0; y<height; y++) {
    const row=y*width;
    for (let x=0; x<width; x++) {
      const i=row+x;
      scratch[i]=0.28*values[i]+0.22*(values[row+Math.max(0,x-1)]+values[row+Math.min(width-1,x+1)])
        +0.14*(values[row+Math.max(0,x-2)]+values[row+Math.min(width-1,x+2)]);
    }
  }
  for (let y=0; y<height; y++) {
    const top=Math.max(0,y-1)*width, bottom=Math.min(height-1,y+1)*width;
    const farTop=Math.max(0,y-2)*width, farBottom=Math.min(height-1,y+2)*width;
    for (let x=0, i=y*width; x<width; x++, i++) {
      values[i]=0.28*scratch[i]+0.22*(scratch[top+x]+scratch[bottom+x])
        +0.14*(scratch[farTop+x]+scratch[farBottom+x]);
    }
  }
}

function rasterLayer(context, width, height, volume=false) {
  const image = context.createImageData(width, height);
  const warm = new Float32Array(width*height);
  const cool = new Float32Array(width*height);
  const scratch = volume ? new Float32Array(width*height) : null;
  return {
    clear() { warm.fill(0); cool.fill(0); },
    splat(x, y, warmth, energy) {
      const ix = Math.floor(x), iy = Math.floor(y);
      if (ix < 0 || iy < 0 || ix+1 >= width || iy+1 >= height) return;
      const dx = x-ix, dy = y-iy, k = iy*width+ix;
      const a = energy*warmth, b = energy-a;
      const tl=(1-dx)*(1-dy), tr=dx*(1-dy), bl=(1-dx)*dy, br=dx*dy;
      warm[k]+=tl*a; warm[k+1]+=tr*a; warm[k+width]+=bl*a; warm[k+width+1]+=br*a;
      cool[k]+=tl*b; cool[k+1]+=tr*b; cool[k+width]+=bl*b; cool[k+width+1]+=br*b;
    },
    paint() {
      if (volume) {
        diffuse(warm,scratch,width,height);
        diffuse(cool,scratch,width,height);
      }
      const pixels = image.data;
      for (let i=0, j=0; i<warm.length; i++, j+=4) {
        const w=warm[i], c=cool[i];
        if (w+c < 0.002) { pixels[j+3]=0; continue; }
        let alpha=opticalLight(w+c);
        const t=volume ? Math.max(0,Math.min(1,(alpha-0.69)/0.27)) : 0;
        const peak=0.32*t*t*(3-2*t);
        alpha+=(1-alpha)*peak;
        const scale=255/alpha;
        const r=opticalLight(w*WARM[0]+c*COOL[0]), g=opticalLight(w*WARM[1]+c*COOL[1]), b=opticalLight(w*WARM[2]+c*COOL[2]);
        pixels[j]=(r+(1-r)*peak*0.99)*scale;
        pixels[j+1]=(g+(1-g)*peak*0.87)*scale;
        pixels[j+2]=(b+(1-b)*peak*0.69)*scale;
        pixels[j+3]=255*alpha;
      }
      context.putImageData(image,0,0);
    },
  };
}

function canvasRenderer(canvas, cloud, settings) {
  const context = canvas.getContext('2d');
  if (!context) throw Error('A drawing context could not be created for the cloud.');
  const bodyCanvas = canvas.ownerDocument.createElement('canvas');
  const bodyContext = bodyCanvas.getContext('2d');
  const hazeCanvas = canvas.ownerDocument.createElement('canvas');
  const hazeContext = hazeCanvas.getContext('2d');
  const { positions, basis, termCount } = cloud;
  const count = Math.min(cloud.count, {low: 9500, medium: 18000, high: 27000}[settings.quality] ?? 18000);
  const grains = grainData(positions, count);
  const coefficients = timeCoefficients(termCount);
  const stride = 2*termCount;
  const rollC = Math.cos(ROLL), rollS = Math.sin(ROLL);
  let grain, body, haze, length, exposure, bodySpacing, hazeSpacing;
  return {
    kind: 'canvas2d',
    particleCount: count,
    resize(cssWidth, cssHeight, dpr) {
      const ratio = Math.min(dpr, 550 / Math.max(1,cssWidth,cssHeight));
      const width = Math.max(1,Math.round(cssWidth*ratio)), height = Math.max(1,Math.round(cssHeight*ratio));
      if (grain && width === canvas.width && height === canvas.height) return;
      canvas.width=width; canvas.height=height;
      const shortEdge=Math.min(width,height);
      bodySpacing=Math.max(2,Math.round(shortEdge*4/520));
      hazeSpacing=Math.max(5,Math.round(shortEdge*9/520));
      bodyCanvas.width=Math.ceil(width/bodySpacing); bodyCanvas.height=Math.ceil(height/bodySpacing);
      hazeCanvas.width=Math.ceil(width/hazeSpacing); hazeCanvas.height=Math.ceil(height/hazeSpacing);
      grain=rasterLayer(context,width,height);
      body=rasterLayer(bodyContext,bodyCanvas.width,bodyCanvas.height,true);
      haze=rasterLayer(hazeContext,hazeCanvas.width,hazeCanvas.height);
      length=shortEdge*0.52;
      exposure=(REFERENCE_COUNT/count)*Math.pow(shortEdge/520,2);
    },
    draw(yaw, pitch, phase) {
      const cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
      coefficients.set(phase, cloud.harmonics);
      const {real, imag} = coefficients;
      grain.clear(); body.clear(); haze.clear();
      for (let i=0, j=0; i<count*4; i+=4, j+=stride) {
        const x=grains[i], y=grains[i+1], z=grains[i+2];
        const rx=rollC*x-rollS*y, ry=rollS*x+rollC*y;
        const rz=-sy*rx+cy*z, depth=sp*ry+cp*rz;
        const scale=length/(1-0.18*depth);
        const px=canvas.width/2+(cy*rx+sy*z)*scale;
        const py=canvas.height/2-(cp*ry-sp*rz)*scale;
        let a=0, b=0;
        for (let k=0; k<stride; k++) {
          const value = basis[j+k];
          a += value*real[k]; b += value*imag[k];
        }
        const density = a*a + b*b;
        const tint = 0.5 + 0.5*a/Math.sqrt(Math.max(1e-12, density));
        const warmth = 0.72 + (tint-0.72)*settings.phaseColor;
        const size=0.94+0.12*grains[i+3];
        const energy=density*size*(0.94+0.12*depth)*exposure;
        grain.splat(px,py,warmth,0.060*energy);
        body.splat(px/bodySpacing,py/bodySpacing,warmth,2.8*energy/(bodySpacing*bodySpacing));
        if (settings.glowStrength > 0) {
          haze.splat(px/hazeSpacing,py/hazeSpacing,warmth,0.57*energy*settings.glowStrength/(hazeSpacing*hazeSpacing));
        }
      }
      grain.paint();
      body.paint();
      context.globalCompositeOperation='screen';
      context.drawImage(bodyCanvas,0,0,bodyCanvas.width*bodySpacing,bodyCanvas.height*bodySpacing);
      if (settings.glowStrength > 0) {
        haze.paint();
        context.drawImage(hazeCanvas,0,0,hazeCanvas.width*hazeSpacing,hazeCanvas.height*hazeSpacing);
      }
    },
    dispose() {
      grain=null; body=null; haze=null;
      bodyCanvas.width=hazeCanvas.width=1;
      bodyCanvas.height=hazeCanvas.height=1;
    },
  };
}

/** Project an immutable cloud with yaw about Y and pitch about the screen's X.
 * If shader setup fails after acquiring GL, retry on a new canvas with forceCanvas2D.
 */
export function createRenderer(canvas, cloud, settings) {
  if (!settings.forceCanvas2D) {
    const gl = canvas.getContext('webgl', {
      alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true,
    });
    if (gl) return webglRenderer(canvas, gl, cloud, settings);
  }
  return canvasRenderer(canvas, cloud, settings);
}
