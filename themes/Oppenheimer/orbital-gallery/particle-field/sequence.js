const HOLD_SECONDS = 5;
const MORPH_SECONDS = 2;
const particleCounts = [25000,50000,100000];
const orbitalPalette = {
  coolShadow:[.15,.16,.33], cool:[.47,.67,.82], amberShadow:[.44,.16,.09],
  amber:[1,.51,.19], gold:[1,.82,.54], highlight:[1,.94,.83]
};
const orbitalDefaults = {count:50000,hold:HOLD_SECONDS,morph:MORPH_SECONDS};

const orbitals = [
  ['Polar doublet',1,0], ['Spindle',2,0], ['Four petals',2,1],
  ['Axial crown',3,0], ['Six petals',3,1], ['Double collar',3,2]
];
const defaultView = [.34,.52];
const beatSeconds = HOLD_SECONDS+MORPH_SECONDS;
const cycleSeconds = orbitals.length*beatSeconds;

function orbitalBeat(seconds,hold=HOLD_SECONDS,morph=MORPH_SECONDS) {
  const length=hold+morph, beat=Math.floor((seconds+1e-9)/length);
  const fraction=Math.max(0, Math.min(1,(seconds-beat*length-hold)/morph));
  return {index:beat%orbitals.length, blend:fraction*fraction*(3-2*fraction), end:(beat+1)*length};
}

// For redistribution, tabulate the mass above each polar angle, then above
// each azimuth within that angle, then above each radius within that ray.
// The six gallery volumes have reflection symmetry across all three planes.
const massBins=48;
function orbitalMassTable(values, size) {
  return orbitalMassSlices(values,size,false).next().value;
}
function* orbitalMassSlices(values, size, sliced=true) {
  const n=massBins, side=n+1;
  const radial=new Float32Array(n*n*side), azimuth=new Float32Array(n*side);
  const polar=new Float32Array(side);
  function grid(x,y,z) {
    const ix=Math.floor(x), iy=Math.floor(y), iz=Math.floor(z);
    const dx=x-ix,dy=y-iy,dz=z-iz;
    let value=0;
    for (let k=0;k<2;k++) for (let j=0;j<2;j++) {
      const i=ix+size*(iy+j+size*(iz+k));
      value+=((1-dx)*values[i]+dx*values[i+1])*(j?dy:1-dy)*(k?dz:1-dz);
    }
    return value/255;
  }
  function integrate(t) {
    const theta=(t+.5)*Math.PI/(2*n), st=Math.sin(theta), ct=Math.cos(theta);
    for (let a=n-1;a>=0;a--) {
      const phi=(a+.5)*Math.PI/(2*n), x=st*Math.cos(phi), y=st*Math.sin(phi);
      const ray=side*(a+n*t);
      for (let r=n-1;r>=0;r--) {
        const radius=(r+.5)/n, s=radius*size/2, c=(size-1)/2;
        const density=grid(c+s*x,c+s*y,c+s*ct);
        radial[ray+r]=radial[ray+r+1]+density*radius*radius*st;
      }
      azimuth[t*side+a]=azimuth[t*side+a+1]+radial[ray];
    }
    polar[t]=polar[t+1]+azimuth[t*side];
  }
  for (let t=n-1;t>=0;t--) {
    integrate(t);
    if (sliced && t%4===0) yield;
  }
  // Store unnormalized integrals: their linear blend represents the mass of
  // the *blended field*, even when the endpoint fields have different totals.
  const table=new Float32Array(side**3*4);
  function fill(t,a) {
    const t0=Math.max(0,t-1),t1=Math.min(n-1,t),a0=Math.max(0,a-1),a1=Math.min(n-1,a);
    for (let r=0;r<=n;r++) {
      const i=4*(r+side*(a+side*t));
      table[i]=polar[t]/(n*n);
      table[i+1]=(azimuth[t0*side+a]+azimuth[t1*side+a])/(2*n);
      table[i+2]=.25*(radial[(t0*n+a0)*side+r]+radial[(t0*n+a1)*side+r]
                    +radial[(t1*n+a0)*side+r]+radial[(t1*n+a1)*side+r]);
    }
  }
  for (let t=0;t<=n;t++) {
    for (let a=0;a<=n;a++) fill(t,a);
    if (sliced && t%4===0) yield;
  }
  return table;
}
