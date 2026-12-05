import assert from 'node:assert/strict';
import test from 'node:test';
import { angularValue, MODES } from './basis.mjs';
import { cycleRate, PACKETS, sampleCloud, SETTINGS } from './state.mjs';

const tau = 2*Math.PI;
function close(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual-expected) < tolerance, `${actual} ≠ ${expected}`);
}

function integrate(from, to, fn, count = 5000) {
  const step = (to-from)/count;
  let sum = 0;
  for (let i=0; i<count; i++) sum += fn(from+(i+0.5)*step);
  return step*sum;
}

function draw(key, count, extra = {}) {
  return sampleCloud({ ...SETTINGS, packet: key, particleCounts: { medium: count }, ...extra });
}

function packedWave(cloud, point, cycles) {
  let real=0, imaginary=0;
  for (let j=0; j<cloud.termCount; j++) {
    const offset=2*(point*cloud.termCount+j), angle=-tau*cycles*cloud.harmonics[j];
    const a=cloud.basis[offset], b=cloud.basis[offset+1];
    real += a*Math.cos(angle) - b*Math.sin(angle);
    imaginary += b*Math.cos(angle) + a*Math.sin(angle);
  }
  return [real, imaginary];
}

test('normalized angular states retain the torus axis node and the axial cones', () => {
  for (const mode of Object.values(MODES)) {
    close(tau*integrate(-1,1,z => mode.polar(z)**2), 1, 0.000002);
  }
  close(MODES.torus.polar(1), 0);
  close(MODES.torus.polar(-1), 0);
  close(MODES.axial.polar(1/Math.sqrt(3)), 0);
  close(MODES.axial.polar(0), -0.5*MODES.axial.polar(1));
  const base = PACKETS['torus-pure'].terms[0];
  for (const phi of [0.2,0.51,1.63]) {
    const [re, im] = angularValue(base, Math.cos(phi),Math.sin(phi),0);
    close(re, MODES.torus.polar(0)*Math.cos(3*phi));
    close(im, MODES.torus.polar(0)*Math.sin(3*phi));
    close(re**2+im**2, 35/(64*Math.PI));
  }
});

test('both torus studies use the very same grains, which persist through quality and timing changes', () => {
  const first = draw('torus-pure', 91);
  const plus = draw('torus', 500, { cycleDuration: 10, glowStrength: 0 });
  assert.deepEqual(first.positions, plus.positions.subarray(0, first.positions.length));
  assert.notDeepEqual(first.positions, draw('torus',91,{seed:12}).positions);
  assert.deepEqual(draw('torus',91).basis, plus.basis.subarray(0, 91*4));
  assert.deepEqual([...first.harmonics], [0]);
  close(cycleRate({ visualSpeed: 2, cycleDuration: 5.5 }),2/5.5);
});

for (const [key, packet] of Object.entries(PACKETS)) {
  test(`${key} samples the common radial shell and the correct angular proposal`, () => {
    const cloud=draw(key,9000), polar=packet.terms[0].mode.polar;
    let meanRadius=0, zMoment=0;
    for (let i=0; i<cloud.count; i++) {
      const r=Math.hypot(...cloud.positions.subarray(3*i, 3*i+3));
      assert.ok(r>0 && r<=1);
      meanRadius+=r;
      zMoment+=(cloud.positions[3*i+1]/r)**2;
    }
    const radial=r => r*r*Math.exp(-0.5*((r-0.68)/0.055)**2);
    close(meanRadius/cloud.count, integrate(0,1,r=>r*radial(r))/integrate(0,1,radial), 0.001);
    close(zMoment/cloud.count, tau*integrate(-1,1,z=>z*z*(0.92*polar(z)**2+0.08/(4*Math.PI))), 0.001);
  });

  test(`${key} gives the normalized coherent density, a closed loop and bounded light at the nodes`, () => {
    const cloud=draw(key,12000);
    let changed=0;
    for (const cycles of [0,0.25,0.5,0.75,1]) {
      let total=0;
      for (let i=0; i<cloud.count; i++) {
        const [re,im]=packedWave(cloud,i,cycles);
        const density=re*re + im*im;
        assert.ok(Number.isFinite(density));
        total+=density;
        const [initialRe,initialIm]=packedWave(cloud,i,0);
        if (cycles===0.5) changed+=Math.abs(density-initialRe**2-initialIm**2);
        if (packet.terms.length===1 || cycles===1) {
          close(re,initialRe);
          close(im,initialIm);
        }
        if (i%347 !== 0) continue;
        const [xd,yd,zd]=cloud.positions.subarray(3*i,3*i+3), r=Math.hypot(xd,yd,zd);
        const x=xd/r, y=-zd/r, z=yd/r;
        const q=0.92*packet.terms[0].mode.polar(z)**2 + 0.08/(4*Math.PI);
        let expectedRe=0, expectedIm=0;
        for (const t of packet.terms) {
          const angle=t.phase+t.mode.m*Math.atan2(t.cosTilt*y+t.sinTilt*z,x) -
            tau*cycles*Number(t.mode.l!==packet.terms[0].mode.l);
          const amp=t.coefficient*t.mode.polar(t.cosTilt*z-t.sinTilt*y);
          expectedRe+=amp*Math.cos(angle);
          expectedIm+=amp*Math.sin(angle);
        }
        close(re,expectedRe/Math.sqrt(q),0.000002);
        close(im,expectedIm/Math.sqrt(q),0.000002);
      }
      close(total/cloud.count,1,0.004);
    }
    if (packet.terms.length===1) close(changed,0);
    else assert.ok(changed/cloud.count > 0.15 && changed/cloud.count < 0.85);
  });
}

test('the weak tilted mode maintains density around the full equator throughout its beat', () => {
  const [base,weak]=PACKETS.torus.terms;
  for (let i=0; i<180; i++) {
    const angle=tau*i/180;
    const a=Math.hypot(...angularValue(base,Math.cos(angle),Math.sin(angle),0));
    const b=Math.hypot(...angularValue(weak,Math.cos(angle),Math.sin(angle),0));
    // The reverse triangle inequality bounds the local probability at every phase.
    assert.ok((a-b)**2 > 0.5*a*a);
  }
});
