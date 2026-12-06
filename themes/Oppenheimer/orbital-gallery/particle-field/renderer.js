// Additive point sprites accumulate light. The screen pass only compresses
// that light for display and adds the dark background.
function particleRenderer(canvas) {
  const gl = canvas.getContext('webgl2', {alpha:false, antialias:false, depth:false, powerPreference:'high-performance'});
  if (!gl) throw new Error('This study needs WebGL 2.');
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Floating-point color buffers are unavailable.');
  const {size, extent, forms, volume} = OrbitalFields;
  const values = volume(forms.findIndex(([l,m]) => l === 3 && m === 1));
  const maximum = 100000;
  const initial = sampleOrbital(values, size, extent, maximum);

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
    uniform highp sampler3D field;
    vec3 uvw(vec3 p) { return p/${2*extent}+.5; }
    float density(vec3 p) { return texture(field,uvw(p)).r; }
    float individuality(uint x) {
      x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u;
      return float(x >> 8u)/16777216.;
    }`;
  // Cross a slowly turning axis with the gradient to move along a density
  // contour. A small normal correction counteracts numerical drift.
  const advection = program(sampling + `
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 home;
    uniform float time, dt;
    out vec3 nextPosition;
    vec3 velocity(vec3 p, float target, vec3 axis, float speed) {
      vec4 f=texture(field,uvw(p));
      vec3 gradient=f.gba;
      float norm2=dot(gradient,gradient);
      vec3 tangent=speed*smoothstep(0.,.012,f.r)*cross(gradient,axis);
      vec3 restore=1.6*(target-f.r)*gradient/max(.12,norm2);
      vec3 wander=.033*smoothstep(.15,.85,target)*axis/(1.+8.*norm2);
      return tangent+restore+wander;
    }
    void main() {
      uint id=uint(gl_VertexID);
      float seed=individuality(id+93u);
      float phase=6.283185*individuality(id+277u)+time*(.17+.29*seed);
      vec3 axis=vec3(.55*cos(phase),.80,.53*sin(phase));
      float speed=(.039+.054*seed)*(individuality(id+481u)<.5 ? -1. : 1.);
      float target=density(home);
      vec3 v=velocity(position,target,axis,speed);
      nextPosition=position+dt*velocity(position+.5*dt*v,target,axis,speed);
      gl_Position=vec4(0.,0.,0.,1.);
    }`, 'out vec4 unused; void main(){unused=vec4(0.);}', 'nextPosition');
  const points = program(sampling + `
    layout(location=0) in vec3 position;
    uniform float energy, scale, zoom, time, redistribution;
    out vec3 emission;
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
      vec3 cool=mix(vec3(.15,.16,.33),vec3(.47,.67,.82),smoothstep(.07,.77,d));
      vec3 amber=mix(vec3(.44,.16,.09),vec3(1.,.51,.19),smoothstep(.10,.71,d));
      amber=mix(amber,vec3(1.,.82,.54),smoothstep(.61,.99,d));
      vec3 color=mix(cool,amber,warm);
      float focus=smoothstep(.57,.98,d)*(.35+.65*warm);
      color=mix(color,vec3(1.,.94,.83),.38*focus);
      float reach=clamp(.65+.26*dir.z*dir.x+.14*sin(6.*p.z+2.2*p.y),.34,1.);
      reach+=.22*(1.-smoothstep(.22,.60,abs(dir.z)));
      emission=color*energy*(.15+1.22*pow(d,1.35))*(.54+1.02*id)*reach;
      const float yaw=.34, pitch=.52;
      vec2 view=vec2(dot(p,vec3(cos(yaw),sin(yaw),0)),
                     dot(p,vec3(-sin(yaw)*sin(pitch),cos(yaw)*sin(pitch),cos(pitch))));
      gl_Position=vec4(view*(zoom/1.09),0.,1.);
      gl_PointSize=scale*zoom*(7.1+3.2*id);
    }`, `
    in vec3 emission;
    out vec4 pixel;
    void main() {
      vec2 q=2.*gl_PointCoord-1.;
      float r2=dot(q,q);
      float spot=(exp(-42.*r2)+.115*exp(-4.2*r2))*(1.-smoothstep(.68,1.,r2));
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
      flux+=.36*glow*smoothstep(.045,.65,max(glow.r,max(glow.g,glow.b)));
      pixel=vec4(vec3(.026,.024,.034)+.975*(1.-exp(-flux)),1.);
    }`);

  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_3D,texture);
  const volumeData = new Float32Array(values.length*4);
  // Texel centers, equal axis spacing. The supplied field is zero on its borders.
  const stride = [1,size,size*size], derivative = size/(4*extent*255);
  for (let i=0; i<values.length; i++) {
    volumeData[4*i] = values[i]/255;
    for (let axis=0; axis<3; axis++) {
      volumeData[4*i+1+axis] = ((values[i+stride[axis]]||0) - (values[i-stride[axis]]||0))*derivative;
    }
  }
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA16F,size,size,size,0,gl.RGBA,gl.FLOAT,volumeData);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D,p,gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D,p,gl.CLAMP_TO_EDGE);
  function positionBuffer(usage) {
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,initial,usage);
    return buffer;
  }
  const home=positionBuffer(gl.STATIC_DRAW);
  const buffers=[positionBuffer(gl.DYNAMIC_COPY),positionBuffer(gl.DYNAMIC_COPY)];
  function vertexArray(position) {
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [location,buffer] of [[0,position],[1,home]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(location,3,gl.FLOAT,false,0,0);
      gl.enableVertexAttribArray(location);
    }
    return vao;
  }
  const staticArray=vertexArray(home), arrays=buffers.map(vertexArray);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);
  let front=0, time=0;
  const elapsed=gl.getUniformLocation(advection,'time'), interval=gl.getUniformLocation(advection,'dt');
  function advance(count,dt) {
    if (dt<=0) return;
    time+=dt;
    gl.useProgram(advection);
    gl.uniform1f(elapsed,time-.5*dt);
    gl.uniform1f(interval,dt);
    gl.bindVertexArray(arrays[front]);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffers[1-front]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS,0,count);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
    gl.bindVertexArray(null);
    front=1-front;
  }
  const accumulation = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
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
  gl.uniform1i(gl.getUniformLocation(screen,'light'),1);
  const energy=gl.getUniformLocation(points,'energy'), scale=gl.getUniformLocation(points,'scale');
  const zoomLocation=gl.getUniformLocation(points,'zoom');
  const drawTime=gl.getUniformLocation(points,'time'), redistribution=gl.getUniformLocation(points,'redistribution');
  function draw(count,zoom=1,moving=false,evolution=0) {
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
    gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(points);
    gl.uniform1f(energy,.89*50000/count);
    gl.uniform1f(scale,canvas.width/520);
    gl.uniform1f(zoomLocation,zoom);
    gl.uniform1f(drawTime,time);
    gl.uniform1f(redistribution,evolution);
    gl.bindVertexArray(moving ? arrays[front] : staticArray);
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
  return {draw,advance,gl,snapshot};
}
