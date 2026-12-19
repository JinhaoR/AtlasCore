// Fixed drawings on one Cartesian grid. All radii are in the same object space.
globalThis.OrbitalFields = (() => {
  const forms = [[0,0],[1,0],[1,1],[2,0],[2,1],[2,2],[3,0],[3,1],[3,2],[3,3]];
  const bands = [
    [[0,.105,1.3],[.245,.055,.83],[.51,.075,.65],[.83,.085,.49]],
    [[.16,.085,1.08],[.44,.102,.94],[.79,.15,.83]],
    [[.25,.126,1.04],[.73,.19,.98]],
    [[.59,.32,1.12]]
  ];
  // Meridional profiles preserve the bright directions and the dark gaps in the print.
  // Selected forms open into petals in azimuth; the sectoral ring keeps its bore.
  function angular(l,m,c,s,cosPhi) {
    let a;
    if (l === 0) return 1;
    if (l === 1) a = m === 0 ? c : s;
    if (l === 2) a = [(.5*(3*c*c-1)),2*s*c,s*s][m];
    if (l === 3) a = [.5*c*(5*c*c-3),s*(5*c*c-1)/1.377,
      2.598*c*s*s,s*s*s][m];
    if (m === 1) a *= cosPhi;
    if (l === 2 && m === 2) a *= .48 + .52*(2*cosPhi*cosPhi-1)**2;
    return Math.min(1,Math.abs(a));
  }
  const size = 96, extent = 1.24;
  function volume(index) {
    const data = new Uint8Array(size**3);
    fillPlanes(index,data,0,size/2);
    return data;
  }
  function fillPlanes(index,data,first,end) {
    const [l,m] = forms[index];
    const ridges = l===3 && m>=2 ? [[.69,.184,1.03]] : bands[l];
    // These are unsigned densities. Every form is even in x, y and z.
    // Evaluate one octant, then reflect rows and complete planes in-place.
    const plane=size*size;
    for (let k=first;k<end;k++) {
      const slice=k*plane;
      for (let j=0;j<size/2;j++) {
        const row=slice+j*size;
        for (let h=0;h<size/2;h++) {
          const x=((h+.5)/size*2-1)*extent, y=((j+.5)/size*2-1)*extent, z=((k+.5)/size*2-1)*extent;
          const xy=Math.hypot(x,y), r=Math.hypot(xy,z);
          if(r>1.19) continue;
          let a=angular(l,m,z/r,xy/r,x/xy);
          if(l===3 && m===3) a=a**2.5;
          const reach=.45+.55*Math.sqrt(a);
          let sum=0;
          for (const [at,width,peak] of ridges) {
            const q=(r/reach-at)/width;
            if(Math.abs(q)<3.3) sum+=peak*Math.exp(-q*q);
          }
          data[row+h]=data[row+size-1-h]=Math.round(235*Math.min(255/235,sum*a**1.35));
        }
        data.copyWithin(slice+(size-1-j)*size,row,row+size);
      }
      data.copyWithin((size-1-k)*plane,slice,slice+plane);
    }
  }
  return {forms, size, extent, volume, fillPlanes};
})();
