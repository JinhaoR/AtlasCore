// Projection is periodic on both axes. Wrap whole turns without stopping at a pole.
function rotateOrbital(view,dx,dy) {
  view[0]=(view[0]+dx)%(2*Math.PI);
  view[1]=(view[1]+dy)%(2*Math.PI);
}

// Shared by the study and Atlas Home. The camera only affects projection.
function particlePlayer(canvas,renderer,view,count,draw,afterStep,onReset) {
  let frame=0,idle=0,previous=null,drag=null;
  const events=new AbortController(), listen=(name,fn)=>canvas.addEventListener(name,fn,{signal:events.signal});
  function tick(stamp) {
    const dt=previous===null ? 0 : Math.min(.09,(stamp-previous)/1000);
    previous=stamp;
    const steps=Math.ceil(dt*45);
    for (let i=0;i<steps;i++) renderer.advance(count(),dt/steps);
    afterStep?.(dt,drag!==null);
    draw();frame=requestAnimationFrame(tick);
  }
  function prepare(deadline) {
    idle=renderer.prepareNext(deadline) ? requestIdleCallback(prepare) : 0;
  }
  function running(active) {
    if (active && !frame) {
      previous=null;
      frame=requestAnimationFrame(tick);
      if (typeof requestIdleCallback === 'function') idle=requestIdleCallback(prepare);
    }
    if (!active && frame) {
      cancelAnimationFrame(frame);
      if (idle) cancelIdleCallback(idle);
      frame=idle=0;
      previous=null;
    }
  }
  function rotate(dx,dy) {
    rotateOrbital(view,dx,dy);
    if (!frame) draw();
  }
  function reset() { [view[0],view[1]]=defaultView;onReset?.();if (!frame) draw(); }
  listen('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    drag=[e.clientX,e.clientY];
  });
  listen('pointermove',e=>{
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    const scale=Math.PI/Math.max(1,canvas.getBoundingClientRect().width);
    rotate((drag[0]-e.clientX)*scale,(e.clientY-drag[1])*scale);
    drag=[e.clientX,e.clientY];
  });
  listen('lostpointercapture',()=>{drag=null;});
  listen('dblclick',reset);
  listen('keydown',e=>{
    const step={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]}[e.key];
    if (step) {e.preventDefault();rotate(...step);}
    else if(e.key==='Home') {e.preventDefault();reset();}
  });
  return {running,reset,dispose(){running(false);events.abort();}};
}
