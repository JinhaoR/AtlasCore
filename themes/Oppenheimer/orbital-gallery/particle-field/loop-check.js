// Offline comparison of actual transform-feedback positions with independent
// samples of the target distribution, including the middle of every morph.
function checkLoop() {
  const count=50000, dt=1/60, {size,extent,forms,volume}=OrbitalFields;
  function histogram(p) {
    const bins=new Float32Array(8*6*8);
    for (let i=0;i<p.length;i+=3) {
      const x=Math.abs(p[i]),y=Math.abs(p[i+1]),z=Math.abs(p[i+2]), r=Math.hypot(x,y,z);
      if (!(r<=extent+.015)) throw new Error('Particle left the field bounds');
      const radial=Math.min(7,Math.floor(8*r/extent));
      const azimuth=Math.min(5,Math.floor(12*Math.atan2(y,x)/Math.PI));
      const polar=Math.min(7,Math.floor(16*Math.atan2(Math.hypot(x,y),z)/Math.PI));
      bins[radial+8*(azimuth+6*polar)]++;
    }
    return bins.map(n=>3*n/p.length);
  }
  const reference=orbitals.map(([,l,m])=>{
    const v=volume(forms.findIndex(([a,b])=>l===a&&m===b));
    const independent=sampleOrbital(v,size,extent,150000).subarray(count*3);
    return {bins:histogram(independent),mass:v.reduce((a,b)=>a+b,0)};
  });
  let worstDistance=0, maxStep=0;
  const results=[];
  function compare(expectedIndex,expectedBlend) {
    const {index,blend}=orbitalBeat(renderer.seconds), a=reference[index], b=reference[(index+1)%reference.length];
    draw();
    const [name,l,m]=orbitals[expectedIndex];
    if (index!==expectedIndex || Math.abs(blend-expectedBlend)>1e-6 || caption.textContent!==name+' (4,'+l+','+m+')')
      throw new Error('Clock or caption mismatch at '+renderer.seconds);
    const w=blend*b.mass/((1-blend)*a.mass+blend*b.mass);
    const bins=histogram(renderer.snapshot(count));
    const distance=bins.reduce((sum,n,i)=>sum+Math.abs(n-((1-w)*a.bins[i]+w*b.bins[i])),0)/2;
    worstDistance=Math.max(worstDistance,distance);
    results.push([+renderer.seconds.toFixed(2),index,+blend.toFixed(3),+distance.toFixed(3)]);
  }
  compare(0,0);
  // Start one field and let the first morph finish it on demand. Prepare the
  // rest between beats, exercising partial uploads with live samplers bound.
  const idle={timeRemaining:()=>2};
  if (!renderer.prepareNext(idle)) throw new Error('All fields prepared in one slice');
  for (let beat=0;beat<orbitals.length*2;beat++) {
    if (beat===1) {
      let pending=true;
      for (let i=0;i<500 && pending;i++) pending=renderer.prepareNext(idle);
      if (pending) throw new Error('Orbital preparation stalled');
    }
    for (const [phase,duration] of [HOLD_SECONDS,MORPH_SECONDS/2,MORPH_SECONDS/2].entries()) {
      const steps=Math.ceil(duration/dt), h=duration/steps;
      let prev=renderer.snapshot(1024);
      for (let k=0;k<steps;k++) {
        renderer.advance(count,h);
        if (phase===0) continue;
        const now=renderer.snapshot(1024);
        for (let i=0;i<now.length;i+=3) maxStep=Math.max(maxStep,
          Math.hypot(now[i]-prev[i],now[i+1]-prev[i+1],now[i+2]-prev[i+2]));
        prev=now;
      }
      compare((beat+(phase===2?1:0))%orbitals.length,phase===1?.5:0);
    }
  }
  return {worstDistance,maxStep,results,glError:renderer.gl.getError()};
}
