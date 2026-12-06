// Native readback for the offline study. No readback in the animation loop.
function checkField() {
  const count=50000;
  const {size,extent,forms,volume}=OrbitalFields;
  const field=volume(forms.findIndex(([l,m])=>l===3 && m===1));
  const start=renderer.snapshot(count);
  const spacing=2*extent/size;
  function density(x,y,z) {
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
    const regions=[0,0,0,0,0,0], distances=[];
    let sum=0,outside=0;
    for (let i=0; i<coords.length; i+=3) {
      const x=coords[i],y=coords[i+1],z=coords[i+2];
      const d=density(x,y,z);
      sum+=d;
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
    return {meanDensity:sum/count, outside, regions, medianProjectedTravelPx:distances[count/2]};
  }
  const initial=summarize(start);
  for (let i=0; i<60; i++) renderer.advance(count,1/60);
  const firstSecond=summarize(renderer.snapshot(count));
  for (let i=60; i<3600; i++) renderer.advance(count,1/60);
  const minute=summarize(renderer.snapshot(count));
  if (renderer.gl.getError() || Math.abs(initial.meanDensity-expected)>.01 ||
      Math.abs(minute.meanDensity-initial.meanDensity)>.02 || minute.outside>count*.001 ||
      firstSecond.medianProjectedTravelPx<1 ||
      minute.regions.some((n,i)=>Math.abs(n-initial.regions[i])>count*.015))
    throw new Error(JSON.stringify({expected,initial,firstSecond,minute}));
  return {expected,initial,firstSecond,minute};
}
