// Orthographic volume projection. Both endpoints and every intermediate use this same material.
globalThis.sculpture = function sculpture(output, stillSurface, surfaceFunctions = '') {
  const {size,volume}=OrbitalFields;
  const surface=document.createElement('canvas'), gl=surface.getContext('webgl2',{alpha:false,antialias:false});
  if (!gl) throw new Error('WebGL 2 is unavailable. The angle sheet and motion study below work offline.');
  const vertex=`#version 300 es
  out vec2 uv;
  void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=p; gl_Position=vec4(p,0.,1.); }`;
  const fieldSampling=`#version 300 es
  precision highp float;
  precision highp sampler3D;
  uniform sampler3D fieldA, fieldB;
  uniform float fraction;
  uniform vec3 horizontal,vertical,eye;
  float density(vec3 p){
    vec3 tc=p/${(2*OrbitalFields.extent).toFixed(6)}+.5;
    return mix(texture(fieldA,tc).r,texture(fieldB,tc).r,fraction);
  }`;
  const fragment=fieldSampling+`
  in vec2 uv; out vec4 pixel;
  vec3 pigment(float h){
    vec3 c=mix(vec3(.038,.008,.11),vec3(.32,.08,.56),smoothstep(.015,.25,h));
    c=mix(c,vec3(.94,.24,.055),smoothstep(.25,.55,h));
    c=mix(c,vec3(1.,.58,.045),smoothstep(.50,.75,h));
    return mix(c,vec3(1.,.978,.88),smoothstep(.72,.99,h));
  }
  uniform bool useField;
  ${fieldMaterial}
  ${surfaceFunctions}
  void main(){
    ${stillSurface ?? `if(useField){luminousField();return;}
    vec3 screen=1.09*(uv.x*horizontal+uv.y*vertical);
    vec3 light=normalize(-horizontal*.52+vertical*.75+eye*.60);
    vec3 rgb=vec3(0.), bg=vec3(.021,.017,.031);
    float trans=1., prev=0., peak=0.;
    for(int j=0;j<116;j++){
      vec3 p=screen+eye*(1.18-float(j)*.0205);
      float d=density(p);
      if(d>.007){
        float shade=.92+.12*dot(p,light);
        float strength=d*.039;
        float layer=smoothstep(.17,.295,d)-smoothstep(.17,.295,prev);
        if(layer>.0001){
          const float e=.016;
          vec3 n=vec3(density(p-vec3(e,0,0))-density(p+vec3(e,0,0)),
                      density(p-vec3(0,e,0))-density(p+vec3(0,e,0)),
                      density(p-vec3(0,0,e))-density(p+vec3(0,0,e)));
          n/=max(length(n),.00001);
          float facing=max(0.,dot(n,eye)), key=max(0.,dot(n,light));
          float glint=pow(max(0.,dot(n,normalize(light+eye))),14.);
          float heat=.055+.68*key+.15*facing+.19*glint;
          vec3 skin=pigment(heat);
          float ink=1.-exp(-1.25*layer);
          rgb+=trans*ink*skin;
          trans*=1.-ink;
        }
        float heat=d*1.27*shade+.09;
        rgb+=trans*strength*pigment(heat);
        trans*=1.-strength*.87;
        peak=max(peak,d*shade);
      }
      prev=d;
    }
    rgb+=trans*bg;
    // A restrained emissive core survives overlapping translucent outer shells.
    rgb+=vec3(.36,.29,.18)*smoothstep(.39,1.,peak);
    pixel=vec4(min(rgb,vec3(1.)),1.);`}
  }`;
  function shader(kind,source){
    const obj=gl.createShader(kind); gl.shaderSource(obj,source); gl.compileShader(obj);
    if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(obj));
    return obj;
  }
  function link(vs,fs){
    const p=gl.createProgram();
    gl.attachShader(p,shader(gl.VERTEX_SHADER,vs)); gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    gl.uniform1i(gl.getUniformLocation(p,'fieldA'),0);gl.uniform1i(gl.getUniformLocation(p,'fieldB'),1);
    return p;
  }
  const motes=link(fieldSampling+fieldMotes.vertex,fieldMotes.fragment);
  const moteUniform=Object.fromEntries(['clockPhase','resolution','fraction','horizontal','vertical','eye']
    .map(name=>[name,gl.getUniformLocation(motes,name)]));
  const program=link(vertex,fragment);
  const loc=name=>gl.getUniformLocation(program,name), textures=new Map();
  function bind(index,unit){
    gl.activeTexture(gl.TEXTURE0+unit);
    if(textures.has(index)){ gl.bindTexture(gl.TEXTURE_3D,textures.get(index)); return; }
    const tex=gl.createTexture(); textures.set(index,tex); gl.bindTexture(gl.TEXTURE_3D,tex);
    gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,size,size,size,0,gl.RED,gl.UNSIGNED_BYTE,volume(index));
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,axis,gl.CLAMP_TO_EDGE);
    for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_3D,filter,gl.LINEAR);
  }
  // One fixed noise tile supplies the material. The ten orbital textures are independent.
  const noise=gl.createTexture(), side=64, bytes=new Uint8Array(side**3);
  let seed=1927;
  for(let i=0;i<bytes.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    bytes[i]=seed>>>24;
  }
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_3D,noise);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,side,side,side,0,gl.RED,gl.UNSIGNED_BYTE,bytes);
  for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_3D,filter,gl.LINEAR);
  gl.uniform1i(loc('grain'),2);
  const useField=loc('useField'), life=loc('life');
  const ctx=output.getContext('2d',{alpha:false});
  return function draw(a,b,t,yaw,pitch,res=460,material='field',cycle=0){
    if(surface.width!==res || surface.height!==res){
      surface.width=surface.height=output.width=output.height=res; gl.viewport(0,0,res,res);
    }
    // Sample one texture at either hold, including the last frame of the loop.
    // This also avoids cancellation error in GPU interpolation at weight one.
    if(t===1){a=b;t=0;}
    if(t===0)b=a;
    bind(a,0); bind(b,1);
    gl.useProgram(program);
    const fraction=t*t*(3-2*t);
    gl.uniform1f(loc('fraction'),fraction);
    gl.uniform1i(useField,material==='field'?1:0);
    gl.uniform1f(life,2*Math.PI*(cycle%1));
    const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    function camera(h,v,e){
      gl.uniform3f(h,c,s,0);gl.uniform3f(v,-s*sp,c*sp,cp);gl.uniform3f(e,s*cp,-c*cp,sp);
    }
    camera(loc('horizontal'),loc('vertical'),loc('eye'));
    gl.drawArrays(gl.TRIANGLES,0,3);
    ctx.drawImage(surface,0,0);
    ctx.save();ctx.globalCompositeOperation='screen';
    if(material==='field'){
      // Only a bright core feeds its halo. The plate and sparse edges fall below cutoff.
      ctx.globalAlpha=.44;
      ctx.filter='contrast(380%) brightness(75%) blur('+Math.max(1,res*.026)+'px)';
    }else{
      ctx.globalAlpha=material==='first-field' ? .13 : .22;
      ctx.filter='blur('+Math.max(1,res*.014)+'px)';
    }
    ctx.drawImage(surface,0,0);ctx.restore();
    if(material==='field'){
      gl.useProgram(motes);
      camera(moteUniform.horizontal,moteUniform.vertical,moteUniform.eye);
      gl.uniform1f(moteUniform.fraction,fraction);gl.uniform1f(moteUniform.resolution,res);
      gl.uniform1f(moteUniform.clockPhase,cycle%1);
      // A black additive overlay keeps the few motes separate from the halo.
      gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.drawArrays(gl.POINTS,0,16);gl.disable(gl.BLEND);
      ctx.save();ctx.globalCompositeOperation='screen';ctx.drawImage(surface,0,0);ctx.restore();
    }
  };
};
