// Native readback for the offline study. No readback in the animation loop.
function checkField() {
  const count=50000;
  const {size,extent,forms,volume}=OrbitalFields;
  const field=volume(forms.findIndex(([l,m])=>l===3 && m===1));
  const start=renderer.snapshot(count);
  const spacing=2*extent/size;
  function density(x,y,z) {
    if (!(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))<extent)) return 0;
    const v=[x,y,z].map(n=>(n+extent)/spacing-.5);
    const [ix,iy,iz]=v.map(Math.floor);
    const [fx,fy,fz]=v.map(n=>n-Math.floor(n));
    let d=0;
    for (let k=0;k<2;k++) for (let j=0;j<2;j++) for (let i=0;i<2;i++) {
      d+=(field[ix+i+size*(iy+j+size*(iz+k))]||0)*(i?fx:1-fx)*(j?fy:1-fy)*(k?fz:1-fz);
    }
    return d/255;
  }
  let total=0,squares=0;
  // Expected mean D under trilinear density sampling: integral(D²)/integral(D).
  // The nodal tent overlaps itself by 2/3 and each neighbor by 1/6 on each axis.
  for (let p=0; p<field.length; p++) {
    if (!field[p]) continue;
    let neighbors=0;
    for (let z=-1; z<=1; z++) for (let y=-1; y<=1; y++) for (let x=-1; x<=1; x++) {
      neighbors+=(x===0?4:1)*(y===0?4:1)*(z===0?4:1)*field[p+x+size*(y+size*z)];
    }
    total+=field[p];
    squares+=field[p]*neighbors;
  }
  const expected=squares/(216*255*total);
  function summarize(coords) {
    const regions=[0,0,0,0,0,0], densityBins=Array(10).fill(0), distances=[];
    let sum=0,outside=0;
    for (let i=0; i<coords.length; i+=3) {
      const x=coords[i],y=coords[i+1],z=coords[i+2];
      const d=density(x,y,z);
      sum+=d;
      densityBins[Math.min(9,Math.floor(d*10))]++;
      if (!(d>0)) outside++;
      const c=z/Math.hypot(x,y,z);
      // Angular nodes of the original (4,3,1) profile separate the six lobes.
      regions[(x<0?0:3)+(c < -1/Math.sqrt(5)?0:c > 1/Math.sqrt(5)?2:1)]++;
      const dx=x-start[i],dy=y-start[i+1],dz=z-start[i+2];
      const u=dx*Math.cos(.34)+dy*Math.sin(.34);
      const v=-dx*Math.sin(.34)*Math.sin(.52)+dy*Math.cos(.34)*Math.sin(.52)+dz*Math.cos(.52);
      distances.push(300*Math.hypot(u,v)/1.09);
    }
    distances.sort((a,b)=>a-b);
    return {meanDensity:sum/count, outside, regions, densityBins, medianProjectedTravelPx:distances[count/2]};
  }
  const initial=summarize(start);
  // Follow the same identities every frame. Endpoint displacement alone misses bends.
  const tracked=2048, lengths=new Float32Array(tracked);
  let prev=start, firstStep;
  const turns=[];
  for (let step=1; step<=60; step++) {
    renderer.advance(count,1/60);
    const positions=renderer.snapshot(tracked);
    if (step===1) firstStep=positions;
    for (let j=0; j<tracked; j++) {
      const i=3*j, dx=positions[i]-prev[i], dy=positions[i+1]-prev[i+1], dz=positions[i+2]-prev[i+2];
      const u=dx*Math.cos(.34)+dy*Math.sin(.34);
      const v=-dx*Math.sin(.34)*Math.sin(.52)+dy*Math.cos(.34)*Math.sin(.52)+dz*Math.cos(.52);
      lengths[j]+=300*Math.hypot(u,v)/1.09;
      if (step===16) {
        const x=firstStep[i]-start[i], y=firstStep[i+1]-start[i+1], z=firstStep[i+2]-start[i+2];
        const norm=Math.hypot(dx,dy,dz)*Math.hypot(x,y,z);
        if (norm>0) turns.push(180/Math.PI*Math.acos(Math.max(-1,Math.min(1,(x*dx+y*dy+z*dz)/norm))));
      }
    }
    prev=positions;
  }
  lengths.sort();
  turns.sort((a,b)=>a-b);
  const projectedPathPx=lengths[tracked/2], turnDegrees=turns[Math.floor(turns.length/2)];
  const firstSecond=summarize(renderer.snapshot(count));
  for (let i=60; i<3600; i++) renderer.advance(count,1/60);
  const minute=summarize(renderer.snapshot(count));
  for (let i=3600; i<18000; i++) renderer.advance(count,1/60);
  const fiveMinutes=summarize(renderer.snapshot(count));
  function drifted(s) {
    const densityShift=s.densityBins.reduce((sum,n,i)=>sum+Math.abs(n-initial.densityBins[i]),0)/(2*count);
    return s.outside>0 || densityShift>.035 || Math.abs(s.meanDensity-initial.meanDensity)>.02 ||
           s.regions.some((n,i)=>Math.abs(n-initial.regions[i])>count*.005);
  }
  const result={expected,initial,firstSecond,minute,fiveMinutes,projectedPathPx,turnDegrees};
  // The original rendered 27.9 px of travel per second and turned 10.8° in ¼ s.
  if (renderer.gl.getError() || Math.abs(initial.meanDensity-expected)>.01 ||
      projectedPathPx<2*27.9 || projectedPathPx>4*27.9 || turnDegrees<25 ||
      drifted(minute) || drifted(fiveMinutes))
    throw new Error(JSON.stringify(result));
  return result;
}
