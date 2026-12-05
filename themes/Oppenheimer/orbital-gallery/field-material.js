// Optical treatment of the gallery's existing density volumes.
globalThis.fieldMaterial = `
uniform sampler3D grain;
uniform float life;

float noiseAt(vec3 p) { return texture(grain,p).r; }

float engraving(float distanceToLine) {
  float aa=max(fwidth(distanceToLine),.001);
  return 1.-smoothstep(.00035,.00035+aa,abs(distanceToLine));
}
vec3 plate() {
  float radius=length(uv);
  float arc=engraving(radius-.925)*(.23+.65*smoothstep(-.4,.8,uv.y-uv.x));
  float trace=engraving(length(vec2(uv.x+.16*uv.y,uv.y*1.7))-.985)*.31;
  float bearing=atan(uv.y,uv.x);
  float ticks=smoothstep(.991,.999,cos(24.*bearing))*smoothstep(.898,.904,radius)*(1.-smoothstep(.922,.930,radius));
  float tooth=noiseAt(vec3(uv*2.9,.37))-.5;
  return vec3(.026,.024,.034)+.009*tooth+vec3(.072,.059,.044)*(arc+trace+.49*ticks);
}
vec3 fieldTint(vec3 p,float strength){
  float warmth=smoothstep(-.46,.60,.44*sin(3.9*p.x-2.6*p.z+1.6*p.y+.6)
                                  +.24*p.x+.38*(noiseAt(p*.047+.31)-.5));
  vec3 shadow=mix(vec3(.17,.13,.31),vec3(.34,.14,.26),warmth);
  vec3 middle=mix(vec3(.39,.51,.66),vec3(1.,.42,.10),.12+.80*warmth);
  vec3 tint=mix(shadow,middle,smoothstep(.04,.48,strength));
  return mix(tint,vec3(1.,.78,.44),(.22+.60*warmth)*smoothstep(.65,1.28,strength));
}
// Grains pick out broken depths inside the material. Local modulation keeps
// these deposits from tracing a constant-density shell around each lobe.
float deposit(vec3 p,float previous,float current,float level){
  if((previous<level)==(current<level))return 0.;
  float delta=current-previous;
  vec3 at=p+eye*.0205*((current-level)/delta);
  float grit=noiseAt(at*1.65);
  float filament=.5+.5*sin(82.*at.y+19.*sin(3.8*at.z+1.9*at.x));
  return smoothstep(.001,.036,abs(delta))*smoothstep(.62,.88,grit)*(.36+.92*filament*filament);
}
void luminousField(){
  vec3 screen=1.09*(uv.x*horizontal+uv.y*vertical);
  vec3 light=vec3(0.);
  float through=1., previous=0.;
  for(int j=0;j<116;j++){
    vec3 p=screen+eye*(1.18-float(j)*.0205);
    float d=density(p);
    float enriched=0.;
    if(d>.009){
      // Broad pockets of material and finer, bent wisps occupy the volume.
      // The reference density bounds both. No particular isovalue receives ink.
      float broad=noiseAt(p*.041+vec3(.43,.17,.72));
      vec3 warp=p+vec3(.095*sin(4.1*p.z+2.7*p.y),0.,.07*cos(3.4*p.x));
      float vein=noiseAt(warp*vec3(.066,.093,.052)+.19);
      float pocket=smoothstep(.28,.73,.60*broad+.40*vein);
      float concentration=d*(.49+1.03*pocket);
      enriched=d*(.56+.83*vein);
      float body=d*(.012+.038*concentration)*(.43+.83*pocket);
      float dust=smoothstep(.61,.86,noiseAt(p*1.52+.27));
      float wisp=.5+.5*cos(30.*warp.z-12.*warp.x+5.*vein);
      float core=pow(max(0.,concentration-.40),2.85)*.081;
      float flutter=.977+.023*cos(life+24.*broad);
      vec3 tint=fieldTint(p,concentration);
      vec3 hot=mix(tint,vec3(1.,.94,.77),smoothstep(.79,1.40,concentration));
      float sparks=deposit(p,previous,enriched,.24)+.80*deposit(p,previous,enriched,.49)+.44*deposit(p,previous,enriched,.73);
      light+=through*(body*tint*(.72+.54*wisp+2.6*dust)
                   +sparks*(.08+.39*pocket)*mix(tint,vec3(.97,.91,.77),.38)
                   +core*hot*flutter+exp(-34.*dot(p,p))*d*d*.105*vec3(1.,.65,.29));
      through*=exp(-.009*d*(.4+pocket));
    }
    previous=enriched;
  }
  vec3 emission=1.-exp(-light*1.80);
  pixel=vec4(plate()*through+emission,1.);
}`;

// Draw a handful of individual grains after the volume. A slot chooses a new
// direction only between lives, when both its old and new brightness are zero.
globalThis.fieldMotes = {
  vertex: `
uniform float clockPhase, resolution;
out float brightness, warmth;
float hash(float n){return fract(sin(n*37.17+2.42)*4375.183);}
void main(){
  float id=float(gl_VertexID);
  float clock=clockPhase*4.+hash(id+26.);
  float age=fract(clock);
  float seed=id*4.+mod(floor(clock),4.);
  float az=6.2831853*hash(seed+72.);
  float z=2.*hash(seed+136.)-1.;
  vec3 ray=vec3(sqrt(1.-z*z)*vec2(cos(az),sin(az)),z);

  // Soft first hit along this direction on the current, interpolated volume.
  // Sparse directions contribute very little light; no snapping between shells.
  float transmission=1., radialMoment=0., peak=0.;
  for(int j=0;j<42;j++){
    float r=1.16-float(j)*.026;
    float d=density(ray*r);
    float weight=transmission*.75*smoothstep(.04,.23,d);
    radialMoment+=weight*r;
    transmission-=weight;
    peak=max(peak,d);
  }
  bool escapes=gl_VertexID>=12;
  float flight=smoothstep(.23,.89,age);
  float radius=radialMoment/max(.001,1.-transmission);
  float drift=escapes ? mix(.075,.16,hash(seed+221.))*flight : -.034;
  vec3 p=ray*(radius+drift);
  float envelope=smoothstep(.04,.28,age)*(1.-smoothstep(.59,.98,age));
  float flare=exp(-55.*(age-.56)*(age-.56));
  brightness=envelope*smoothstep(.044,.30,peak)*(.74+.22*dot(ray,eye))
            *(escapes ? .34+.48*flare : .22);
  warmth=hash(seed+183.);
  gl_Position=vec4(vec2(dot(p,horizontal),dot(p,vertical))/1.09,0.,1.);
  gl_PointSize=max(1.,resolution/480.*(escapes ? 3.3 : 2.4));
}`,
  fragment: `#version 300 es
precision highp float;
in float brightness, warmth;out vec4 pixel;
void main(){
  vec2 q=2.*gl_PointCoord-1.;
  float spot=exp(-3.2*dot(q,q))*(1.-smoothstep(.68,1.,length(q)));
  vec3 ink=mix(vec3(.64,.74,.85),vec3(1.,.88,.59),smoothstep(.07,.55,warmth));
  pixel=vec4(ink*brightness*spot,1.);
}`
};
