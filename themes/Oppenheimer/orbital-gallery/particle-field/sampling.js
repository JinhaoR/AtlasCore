// Each Cartesian voxel has the same volume. Select its center by mass, then
// sample its trilinear basis function (a unit tent along each of three axes).
function sampleOrbital(values, size, extent, count) {
  const cdf = new Uint32Array(values.length);
  let total = 0;
  for (let i=0; i<values.length; i++) cdf[i] = total += values[i];
  if (!total) throw new Error('Empty density volume');
  let state = 0x384f991c;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const positions = new Float32Array(count*3);
  const spacing = 2*extent/size;
  for (let i=0; i<count; i++) {
    const mass = random()*total;
    let lo = 0, hi = cdf.length-1;
    while (lo < hi) {
      const mid = (lo+hi) >>> 1;
      if (cdf[mid] <= mass) lo = mid+1;
      else hi = mid;
    }
    let cell = lo;
    for (let axis=0; axis<3; axis++) {
      positions[3*i+axis] = ((cell%size) + .5 + random()-random())*spacing - extent;
      cell = Math.floor(cell/size);
    }
  }
  return positions;
}
