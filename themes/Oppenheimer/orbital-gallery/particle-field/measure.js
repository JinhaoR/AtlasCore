// Loaded only by the offline measurement script. The viewer stays idle in Static.
async function measureField(count, gatherWork) {
  const {gl, advance, draw} = renderer;
  const next = () => new Promise(resolve => requestAnimationFrame(resolve));
  const median = a => quantile(a,.5);
  function quantile(a, q) {
    const sorted = a.slice().sort((x,y) => x-y);
    const index = (sorted.length-1)*q, lo = Math.floor(index);
    return sorted[lo]+(index-lo)*(sorted[Math.ceil(index)]-sorted[lo]);
  }
  function render(dt) {
    const steps=Math.ceil(dt*45);
    for (let i=0; i<steps; i++) advance(count,dt/steps);
    draw(count,1,true,1);
  }
  let prev = await next();
  const intervals=[], submission=[];
  for (let i=0; i<660; i++) {
    const now=await next(), interval=now-prev;
    prev=now;
    if (document.hidden) throw new Error('Foreground Firefox required for pacing');
    const start=performance.now();
    if (count) render(Math.min(.09,interval/1000));
    if (i>=60 && interval>0) {
      intervals.push(interval);
      submission.push(performance.now()-start);
    }
  }
  const stats={frames:intervals.length, medianMs:median(intervals), p95Ms:quantile(intervals,.95),
    fps:1000*intervals.length/intervals.reduce((sum,n)=>sum+n,0), submitMedianMs:median(submission)};
  if (gatherWork && count) {
    // Drain queued work at the endpoints only. Direct readback also ensures the
    // last postprocess has completed in browsers which batch GPU-process commands.
    const pixel=new Uint8Array(4);
    const sync=()=>gl.readPixels(300,300,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    sync();
    const start=performance.now();
    for (let i=0; i<32; i++) render(1/60);
    sync();
    stats.batchMsPerFrame=(performance.now()-start)/32;
  }
  if (gl.getError()!==gl.NO_ERROR) throw new Error('WebGL error during measurement');
  return {...stats,intervals};
}

function machine() {
  const gl=renderer.gl, info=gl.getExtension('WEBGL_debug_renderer_info');
  return {browser:navigator.userAgent, renderer:info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    timerQuery:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'), canvas:[canvas.width,canvas.height],
    devicePixelRatio:devicePixelRatio};
}

// Use the visible viewer's own animation and measure callback-to-callback
// wall time through every hold and morph at the selected count.
async function measureLoop() {
  const groups={all:[],hold:[],morph:[]};
  const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  play.click();
  await next();
  const start=performance.now(), finish=renderer.seconds+cycleSeconds;
  let prev=start;
  try {
    while (renderer.seconds<finish) {
      await next();
      if (document.hidden) throw new Error('Keep the measurement window visible');
      const now=performance.now(), interval=now-prev;
      groups.all.push(interval);
      groups[orbitalBeat(renderer.seconds).blend>0?'morph':'hold'].push(interval);
      prev=now;
    }
  } finally {play.click();}
  const samples={};
  for (const [name,intervals] of Object.entries(groups)) {
    intervals.sort((a,b)=>a-b);
    samples[name]={frames:intervals.length,fps:1000*intervals.length/intervals.reduce((a,b)=>a+b,0),
      medianMs:intervals[Math.floor(intervals.length*.5)],p95Ms:intervals[Math.floor(intervals.length*.95)]};
  }
  return {machine:machine(),count:Number(count.value),wallSeconds:(prev-start)/1000,samples};
}
