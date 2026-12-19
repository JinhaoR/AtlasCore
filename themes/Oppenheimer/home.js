// The six sampled fields, including interpolation, fit within a radius of 1.233.
// The orthographic half-width of 1.09 / zoom accommodates every camera angle.
const homeOrbitalZoom=.88;
const homeTurnSeconds=36, homePitchSeconds=32;
const pitchOffset=t=>Math.PI/36*Math.sin(2*Math.PI*t/homePitchSeconds);
const homeOrbitalLight={transparent:true,grainScale:.72,exposure:2.05,bloom:.065};

function mountOrbitalHome() {
  const host=document.getElementById('orbital-center'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const view=defaultView.slice(), study=host.orbitalStudy; // Only the disposable preview installs this.
  let renderer,player,canvas,intersects=false,shown=true,paused=false,failed=false;
  let settings,phase=0;
  function resetMotion() {phase=0;}
  function turn(pose,dt) {
    const fixed=study?.fixedYawSeconds;
    const previous=phase;
    if (!fixed) phase=(phase+dt)%homePitchSeconds;
    // Apply just the change in offset so a drag or key press sets the new elevation.
    rotateOrbital(pose,2*Math.PI*dt/(fixed??homeTurnSeconds),pitchOffset(phase)-pitchOffset(previous));
  }
  function draw() {renderer.draw(settings.count,homeOrbitalZoom,true,0,view,study?.light);}
  function togglePause() {paused=!paused;sync();}
  const appearance=orbitalAppearance(()=>{
    if (renderer) {settings=appearance();renderer.configure(settings);if (visible()) draw();}
  });
  function visible() {
    return shown && !document.hidden && intersects && document.body.dataset.section==='home' && document.body.dataset.mode==='control';
  }
  function release() {
    study?.connect(null);
    host.removeAttribute('data-fallback');
    resetMotion();
    player?.dispose();player=null;renderer=null;
    if (canvas) {
      const old=canvas;canvas=null;old.remove();
      old.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
  function sync() {
    if (document.documentElement.dataset.theme!=='oppenheimer') {
      release();failed=false;paused=false;[view[0],view[1]]=defaultView;return;
    }
    if (!visible()) {player?.running(false);return;}
    if (!player && !failed) {
      canvas=document.createElement('canvas');canvas.width=canvas.height=800;canvas.tabIndex=0;
      canvas.setAttribute('role','group');
      canvas.setAttribute('aria-label','Orbital field. Drag or use arrow keys to rotate. Home or double-click resets the view. Space pauses motion.');
      canvas.title='Drag to rotate · Double-click to reset';
      try {
        settings=appearance();
        renderer=particleRenderer(canvas,true,homeOrbitalLight);renderer.configure(settings);
        study?.connect({renderer,view,draw,togglePause,turn});
        player=particlePlayer(canvas,renderer,view,()=>settings.count,draw,(dt,dragging)=>{
          if (!dragging) turn(view,dt);
        },resetMotion);
        canvas.addEventListener('keydown',e=>{if(e.key===' '&&!e.repeat){e.preventDefault();togglePause();}});
        canvas.addEventListener('webglcontextlost',e=>{
          if(e.target!==canvas)return;
          study?.connect(null);
          e.preventDefault();player.dispose();player=null;renderer=null;canvas.hidden=true;failed=true;
          host.setAttribute('data-fallback','');
        });
        canvas.addEventListener('webglcontextrestored',event=>{
          if (event.target!==canvas) return;
          canvas.remove();canvas=null;failed=false;sync();
        });
        host.append(canvas);draw();
        host.removeAttribute('data-fallback');
        // WebGL setup can outlast the fade. Start it on a fresh frame so the
        // browser doesn't include time spent compiling shaders in the transition.
        const firstFrame=canvas;
        requestAnimationFrame(()=>{
          if (canvas===firstFrame) canvas.setAttribute('data-ready','');
        });
      } catch {release();failed=true;host.setAttribute('data-fallback','');}
    }
    study?.status(paused,reduced.matches);
    player?.running(!reduced.matches && !paused);
  }
  const theme=new MutationObserver(sync), route=new MutationObserver(sync);
  theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  route.observe(document.body,{attributes:true,attributeFilter:['data-mode','data-section']});
  const bounds=new IntersectionObserver(([entry])=>{intersects=entry.isIntersecting;sync();});
  bounds.observe(host);
  reduced.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',event=>{shown=false;if(event.persisted)sync();else release();});
  window.addEventListener('pageshow',()=>{shown=true;sync();});
}
mountHomeArt();
mountOrbitalHome();
