const assert = require('node:assert/strict');
require('../../fields.js');
require('./flow.js');
const {create, dt, density, floor} = SixPetalFlow;
const flow = create();
const particles = flow.particles.slice();
const start = particles.map(p => [p.x,p.y,p.z]);
const travel = particles.map(() => 0);
const displacement = [];
let lowest = 1, largestStep = 0, largestDrift = 0;
const mean = values => values.reduce((a,b) => a+b, 0)/values.length;
const median = values => values.slice().sort((a,b) => a-b)[Math.floor(values.length/2)];
assert.equal(particles.length, 640);
for (let frame=0; frame<120/dt; frame++) {
  const before = particles.map(p => [p.x,p.y,p.z]);
  flow.step();
  for (let i=0; i<particles.length; i++) {
    const p = particles[i];
    assert.equal(p, flow.particles[i]);
    const d = density(p.x,p.y,p.z);
    lowest = Math.min(lowest,d);
    largestDrift = Math.max(largestDrift,Math.abs(d-p.target));
    const step = Math.hypot(p.x-before[i][0],p.y-before[i][1],p.z-before[i][2]);
    largestStep = Math.max(largestStep,step);
    if (frame < 1/dt) travel[i] += step;
    if (frame === 1/dt-1) {
      const [x,y,z] = start[i];
      const dx=p.x-x, dy=p.y-y, dz=p.z-z;
      const horizontal = Math.cos(.34)*dx+Math.sin(.34)*dy;
      const vertical = -Math.sin(.34)*Math.sin(.52)*dx+Math.cos(.34)*Math.sin(.52)*dy+Math.cos(.52)*dz;
      displacement.push(Math.hypot(horizontal,vertical)*480/(2*1.09));
    }
  }
}
console.log({seconds:120, particles:particles.length, lowest, largestStep, largestDrift,
  medianFirstSecondPixels:median(displacement), meanFirstSecondPixels:mean(displacement)});
assert.ok(lowest >= floor && largestStep < .012);
assert.ok(median(displacement) > 10 && Math.min(...travel) > .001);
assert.ok(largestDrift < .10);
assert.equal(flow.particles.length,particles.length);
