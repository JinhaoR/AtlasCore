// Additive point sprites accumulate light. The screen pass only compresses
// that light for display and adds the dark background.
function particleRenderer(canvas, loop=false, {transparent=false, grainScale=1, exposure=1, bloom=.12}={}) {
  const gl = canvas.getContext('webgl2', {alpha:transparent, antialias:false, depth:false, powerPreference:'high-performance'});
  if (!gl) throw new Error('This study needs WebGL 2.');
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Floating-point color buffers are unavailable.');
  const {size, extent, forms, volume, fillPlanes} = OrbitalFields;
  const selected=loop ? orbitals : [orbitals[4]];
  const maximum = 100000;

  function program(vertex, fragment, feedback) {
    const result = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(result,shader);
      gl.deleteShader(shader);
    }
    if (feedback) gl.transformFeedbackVaryings(result,[feedback],gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(result);
    if (!gl.getProgramParameter(result,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result));
    return result;
  }
  const sampling = `
    uniform highp sampler3D field, nextField;
    uniform float blend;
    vec3 uvw(vec3 p) { return p/${2*extent}+.5; }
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
  // Use a curl for the *mass flux* Dv, so fast crossings of density contours
  // can coexist with a stationary distribution proportional to D.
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
      // v = curl(w(D) A)/D, with w(D)=D³/(D+a)². Both weights vanish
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
    }`, 'out vec4 unused; void main(){unused=vec4(0.);}', 'nextPosition');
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
      amber=mix(amber,${transparent ? 'mix(amberInk,highlightInk,.50)' : `vec3(${orbitalPalette.gold})`},smoothstep(.61,.99,d));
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
      ` : 'pixel=vec4(vec3(.026,.024,.034)+.975*(1.-exp(-flux)),1.);'}
    }`);

  function densityAndGradient(values,volumeData,first,end) {
    // Texel centers, equal axis spacing. The supplied field is zero on its borders.
    const plane=size*size, derivative=size/(4*extent*255);
    for (let i=first, j=0; i<end; i++, j+=4) {
      volumeData[j] = values[i]/255;
      volumeData[j+1] = ((values[i+1] ?? 0) - (values[i-1] ?? 0))*derivative;
      volumeData[j+2] = ((values[i+size] ?? 0) - (values[i-size] ?? 0))*derivative;
      volumeData[j+3] = ((values[i+plane] ?? 0) - (values[i-plane] ?? 0))*derivative;
    }
  }
  function texture3d(length) {
    // Unit 4 leaves the four simulation samplers alone during idle uploads.
    gl.activeTexture(gl.TEXTURE4);
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D,texture);
    gl.texStorage3D(gl.TEXTURE_3D,1,gl.RGBA16F,length,length,length);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D,p,gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D,p,gl.CLAMP_TO_EDGE);
    return texture;
  }
  // Publish a field only after all of its planes and mass table are ready.
  const fields=[], masses=[];
  let pending=null;
  function* buildField(index,sliced) {
    const [,l,m]=selected[index];
    const form=forms.findIndex(([a,b])=>l===a && m===b);
    const values=sliced ? new Uint8Array(size**3) : volume(form);
    if (sliced) for (let k=0;k<size/2;k+=2) {
      fillPlanes(form,values,k,Math.min(k+2,size/2));
      yield;
    }
    // Reuse a small upload buffer so a whole volume never crosses the CPU/GPU
    // boundary in a single idle callback. Startup uses one contiguous transfer.
    const depth=sliced ? 4 : size, plane=size*size;
    const gradients=new Float32Array(plane*depth*4);
    const density=texture3d(size);
    for (let z=0;z<size;z+=depth) {
      const end=Math.min(z+depth,size);
      densityAndGradient(values,gradients,z*plane,end*plane);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_3D,density);
      gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,z,size,size,end-z,gl.RGBA,gl.FLOAT,gradients);
      if (sliced) yield;
    }
    if (loop) {
      const mass=sliced ? yield* orbitalMassSlices(values,size) : orbitalMassTable(values,size);
      const side=massBins+1;
      masses[index]=texture3d(side);
      gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,side,side,side,gl.RGBA,gl.FLOAT,mass);
    }
    gl.bindTexture(gl.TEXTURE_3D,null);
    fields[index]=density;
    return values;
  }
  function prepare(index) {
    // Startup and on-demand binding run synchronously. Finish any idle work
    // already started if playback reaches a handoff before the field is ready.
    const job=pending ?? buildField(index,false);
    pending=null;
    let step;
    do { step=job.next(); } while (!step.done);
    return step.value;
  }
  function prepareNext(deadline) {
    if (fields.length>=selected.length) return false;
    if (!deadline) prepare(fields.length);
    else {
      pending ??= buildField(fields.length,true);
      const end=performance.now()+Math.min(2,deadline.timeRemaining());
      // Also bound the number of slices when the browser rounds its clock.
      for (let i=0;i<6 && performance.now()<end;i++) {
        if (pending.next().done) { pending=null; break; }
      }
    }
    return fields.length<selected.length;
  }
  const initial=sampleOrbital(prepare(0),size,extent,maximum);
  let bound=-1, partner=-1;
  function bindPair(index,blending=false) {
    // At rest both sampler slots can use the current field. The initial hold
    // gives the next field the same idle preparation window as later ones.
    const next=blending ? (index+1)%selected.length : index;
    if (bound===index && partner===next) return;
    if (!fields[next]) prepare(next);
    const textures=[fields[index],fields[next],masses[index]||fields[index],masses[next]||fields[next]];
    textures.forEach((tex,i)=>{
      gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_3D,tex);
    });
    gl.activeTexture(gl.TEXTURE4);
    bound=index; partner=next;
  }
  for (const pass of [points,advection]) {
    gl.useProgram(pass);
    gl.uniform1i(gl.getUniformLocation(pass,'nextField'),1);
  }
  gl.uniform1i(gl.getUniformLocation(advection,'massA'),2);
  gl.uniform1i(gl.getUniformLocation(advection,'massB'),3);
  bindPair(0);
  function positionBuffer(usage) {
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,initial,usage);
    return buffer;
  }
  const buffers=[positionBuffer(gl.DYNAMIC_COPY),positionBuffer(gl.DYNAMIC_COPY)];
  function vertexArray(position) {
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,position);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    gl.enableVertexAttribArray(0);
    return vao;
  }
  const staticArray=loop ? null : vertexArray(positionBuffer(gl.STATIC_DRAW)), arrays=buffers.map(vertexArray);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);
  let front=0, time=0, sequenceTime=0, hold=HOLD_SECONDS, morph=MORPH_SECONDS;
  const morphSpeed=gl.getUniformLocation(advection,'morphSpeed');
  function configure(settings) {
    const beat=Math.floor(sequenceTime/(hold+morph)), local=sequenceTime-beat*(hold+morph);
    sequenceTime=beat*(settings.hold+settings.morph)+(local<hold
      ? local/hold*settings.hold : settings.hold+(local-hold)/morph*settings.morph);
    hold=settings.hold; morph=settings.morph;
    gl.useProgram(advection); gl.uniform1f(morphSpeed,3.2/morph);
    gl.useProgram(points);
    for (const key of ['cool','amber','highlight'])
      gl.uniform3fv(gl.getUniformLocation(points,key+'Ink'),settings[key]??orbitalPalette[key]);
  }
  configure(orbitalDefaults);
  const elapsed=gl.getUniformLocation(advection,'time'), interval=gl.getUniformLocation(advection,'dt');
  const midBlend=gl.getUniformLocation(advection,'blend'), startBlend=gl.getUniformLocation(advection,'fromBlend');
  const endBlend=gl.getUniformLocation(advection,'toBlend');
  function advance(count,dt) {
    if (dt<=0) return;
    const start=loop ? orbitalBeat(sequenceTime,hold,morph) : {index:0,blend:0};
    // Split at handoffs so an integration step never spans two texture pairs.
    const remaining=loop ? start.end-sequenceTime : Infinity;
    if (loop && remaining>1e-8 && dt>remaining+1e-8) {
      advance(count,remaining); advance(count,dt-remaining); return;
    }
    time+=dt;
    sequenceTime=Math.abs(remaining-dt)<1e-8 ? start.end : sequenceTime+dt;
    const finish=loop ? orbitalBeat(sequenceTime,hold,morph) : start;
    const end=start.index===finish.index ? finish.blend : 1;
    bindPair(start.index,end>0);
    gl.useProgram(advection);
    gl.uniform1f(midBlend,(start.blend+end)*.5);
    gl.uniform1f(startBlend,start.blend);
    gl.uniform1f(endBlend,end);
    gl.uniform1f(elapsed,time-.5*dt);
    gl.uniform1f(interval,dt);
    gl.bindVertexArray(arrays[front]);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffers[1-front]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    // Hidden grains follow the same loop and are current when count increases.
    gl.drawArrays(gl.POINTS,0,loop ? maximum : count);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
    gl.bindVertexArray(null);
    front=1-front;
  }
  const accumulation = gl.createTexture();
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D,accumulation);
  gl.texStorage2D(gl.TEXTURE_2D,5,gl.RGBA16F,canvas.width,canvas.height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,4);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  for (const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,accumulation,0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('The light buffer could not be created.');
  gl.useProgram(screen);
  gl.uniform1i(gl.getUniformLocation(screen,'light'),4);
  const energy=gl.getUniformLocation(points,'energy'), scale=gl.getUniformLocation(points,'scale');
  const zoomLocation=gl.getUniformLocation(points,'zoom');
  const drawTime=gl.getUniformLocation(points,'time'), redistribution=gl.getUniformLocation(points,'redistribution');
  const drawBlend=gl.getUniformLocation(points,'blend'), camera=gl.getUniformLocation(points,'camera');
  const grainRange=gl.getUniformLocation(points,'grainRange');
  function draw(count,zoom=1,moving=false,evolution=0,view=defaultView,contrast=0) {
    const state=loop ? orbitalBeat(sequenceTime,hold,morph) : {index:0,blend:0};
    bindPair(state.index,state.blend>0);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
    gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(points);
    gl.uniform1f(drawBlend,state.blend);
    gl.uniform2f(camera,view[0],view[1]);
    gl.uniform1f(energy,.89*exposure*50000/count);
    gl.uniform1f(scale,grainScale*canvas.width/520);
    gl.uniform1f(zoomLocation,zoom);
    gl.uniform1f(drawTime,time);
    gl.uniform1f(redistribution,evolution);
    gl.uniform1f(grainRange,contrast);
    gl.bindVertexArray(loop || moving ? arrays[front] : staticArray);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArrays(gl.POINTS,0,count);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindVertexArray(null);
    gl.useProgram(screen);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  // Only the offline check reads particle state back to the CPU.
  function snapshot(count) {
    const result=new Float32Array(count*3);
    gl.bindBuffer(gl.COPY_READ_BUFFER,buffers[front]);
    gl.getBufferSubData(gl.COPY_READ_BUFFER,0,result);
    gl.bindBuffer(gl.COPY_READ_BUFFER,null);
    return result;
  }
  return {draw,advance,configure,prepareNext,gl,snapshot,get seconds(){return sequenceTime;}};
}
