// First Luminous Field, as rendered in first-field.mp4. The moving-point
// variant replaces only the microscopic flecks with their mean contribution.
vec3 dustTint(vec3 p,float d){
  float warmth=smoothstep(-.48,.57,.30*p.z+.24*p.x+.54*sin(3.9*p.x-2.6*p.z+1.6*p.y+.6)
                                    +.46*(noiseAt(p*.043+.31)-.5));
  vec3 cool=mix(vec3(.11,.076,.20),vec3(.38,.57,.72),smoothstep(.04,.65,d));
  vec3 amber=mix(vec3(.24,.12,.23),vec3(1.,.43,.12),smoothstep(.04,.53,d));
  amber=mix(amber,vec3(1.,.79,.43),smoothstep(.46,.93,d));
  return mix(cool,amber,.12+.85*warmth);
}
// Put flecks on actual entry and exit points of a density sheet. Interpolating
// the crossing keeps the small marks attached to the form as the camera turns.
float flecks(vec3 p,vec3 eyeDir,float before,float now,float level) {
  float stepDensity=now-before;
  if((before<level)==(now<level))return 0.;
#ifdef INTERNAL_POINTS
  // Expected brightness of the original trilinear grain, trace and glimmer.
  return smoothstep(.001,.036,abs(stepDensity)) * (.060*(.46+1.06*.375)+.047*.176)*1.015;
#else
  vec3 at=p+eyeDir*.0205*((now-level)/stepDensity);
  float n=noiseAt(at*1.85);
  float trace=.5+.5*sin(128.*(at.y*.64+at.x*.29)+16.*sin(3.8*at.z+at.x));
  float glimmer=.5+.5*cos(life+31.*noiseAt(at*.13));
  float speck=smoothstep(.63,.89,n)*(.46+1.06*trace*trace);
  return smoothstep(.001,.036,abs(stepDensity)) *
         (speck+.047*pow(trace,10.)) * (.93+.17*glimmer);
#endif
}
void firstLuminousField(){
  vec3 screen=1.09*(uv.x*horizontal+uv.y*vertical);
  vec3 light=vec3(0.);
  float through=1., prev=0.;
  for(int j=0;j<116;j++){
    vec3 p=screen+eye*(1.18-float(j)*.0205);
    float d=density(p);
    if(max(d,prev)>.012){
      float mottling=noiseAt(p*.087+.16);
      float mass=d*(.006+.046*d*d)*(.39+.91*mottling);
      float shell=exp(-pow((d-.275)/.073,2.));
      float filament=.5+.5*cos(104.*p.y+13.*sin(4.5*p.x-2.7*p.z)+4.*mottling);
      float sheet=.031*shell*(.70+.90*pow(filament,6.));
      float grains=flecks(p,eye,prev,d,.24)+.78*flecks(p,eye,prev,d,.51)+.43*flecks(p,eye,prev,d,.76);
      // Sparse motes brighten as a low-density sheet moves a little outward,
      // then die away. The orbital volume itself stays fixed during a hold.
      float pulse=.5+.5*cos(life+24.*noiseAt(p*.09+.73));
      float fizz=pulse*pulse*smoothstep(.61,.79,mottling)
                 *flecks(p,eye,prev,d,mix(.16,.075,pulse));
      vec3 tint=dustTint(p,max(d,.42*shell));
      vec3 ink=mix(tint,vec3(1.,.93,.77),.46*smoothstep(.54,1.,d));
      float ember=exp(-29.*dot(p,p))*d*d;
      light+=through*((mass+sheet)*ink+(grains*.33+fizz*.23)*mix(tint,vec3(1.,.93,.80),.33)
                      +ember*.12*vec3(1.,.72,.39));
      through*=exp(-.009*d-.018*shell);
    }
    prev=d;
  }
  vec3 background=plate();
  vec3 emission=1.-exp(-light*1.86);
  float core=smoothstep(.40,.98,dot(light,vec3(.30,.57,.13)));
  emission=mix(emission,vec3(1.,.972,.87),.64*core*core);
  pixel=vec4(background*through+emission,1.);
}
