import {referenceTools, nearest} from '../shared/bench-metrology.js';
import {D, DESIGNS, designMeterView, designStandardView, designBoxView, designWiringView, designSwitchView} from './design-geometry.js';
import {G} from './geometry.js';

// Policies consume only the same rounded standards, visible hand, switch position
// and knob settings available to the operator. No seeded specimen/source values.
export function createDesignPolicy(state, renderer, view, read) {
  const {camera, summary, note, turnTo, front, wait} = referenceTools(state, renderer, view);
  const spec = DESIGNS[state.design], prefix = state.design;
  const observe = () => {
    const r = read();
    return {route: r.route, drive: r.drive, resistance: r.resistanceOhm,
      I: r.currentUA, V: r.voltageV, deflection: nearest(r.fraction, state.design==='half-deflection'?.001:.005)};
  };
  function* drive(value) {
    const target = nearest(value, .001), fine = Math.abs(target - read().drive) <= 4;
    yield* turnTo(fine ? 'driveFine' : 'drive', target, () => read().drive,
      fine ? D.fineDrivePitch : D.drivePitch);
  }
  function* resistor(value) {
    const target = nearest(value, D.resistanceStep), fine = Math.abs(target - read().resistanceOhm) <= 12;
    yield* turnTo(fine ? 'resistanceFine' : 'resistance', target, () => read().resistanceOhm,
      fine ? D.fineResistancePitch : spec.resistancePitch);
  }
  function* photo(name, caption, pose) {
    note(`${prefix}-${name}`, caption);
    yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
    yield front();
  }
  function* select(route) {
    for (let n = 0; read().route !== route; n++) {
      if (n > 3) throw Error('Selector did not settle');
      yield camera.hit('route', 'press'); yield wait(1.6);
    }
  }
  function* tune(channel, target) {
    const quantum = channel === 'I' ? D.currentStepUA : D.voltageStepV;
    for (let n = 0; n < 5; n++) {
      const reading = observe()[channel];
      if (reading === null || reading <= 0) throw Error('No usable standard reading for source adjustment');
      if (Math.abs(reading - target) < quantum * .51) return;
      yield* drive(read().drive * target / reading); yield wait(1.6);
    }
    if (Math.abs(observe()[channel] - target) > quantum * 1.1) throw Error('Standard did not reach requested reading');
  }
  function* fullScale() {
    yield* select('direct'); yield* drive(8);
    if (!read().power) yield camera.hit('power', 'press');
    yield wait(1.6);
    for (let n = 0; observe().deflection < .2 && n < 5; n++) {
      yield* drive(read().drive * 2); yield wait(1.6);
    }
    for (let n = 0; n < 9; n++) {
      const f = observe().deflection;
      if (f === 1) break;
      if (f <= 0) throw Error('No hand deflection');
      yield* drive(read().drive / f); yield wait(1.6);
    }
    const full = observe();
    if (Math.abs(full.deflection - 1) > .005) throw Error('Full scale not established');
    summary.readings.push({observation: 'full scale', ...full});
    yield* photo('full-scale', 'Bring the meter movement to full deflection at 100 divisions. Read the pointer directly.', designMeterView());
    yield* photo('Ig', 'Read the total current on the standard meter at the same setting to obtain the full-scale current Ig.', designStandardView());
    return full;
  }
  function* halfDeflection() {
    note(`${prefix}-overview`, 'Use the half-deflection method at constant total current. The standard ammeter is upstream of the shunt.', false);
    yield* photo('wiring', 'Inspect the meter branch and the switchable shunt resistor. The meter movement has no separate voltage terminals.', designWiringView());
    if(read().power)yield camera.hit('power','press');yield wait(1.6);
    yield camera.lookAt(designMeterView().target,0,82,3.9);
    const zero=observe().deflection;if(zero>.0025){yield camera.hit('zero','turn',-zero/.02);yield wait(1.6);}
    if(Math.abs(observe().deflection)>.005)throw Error('No mechanical null');yield front();
    const full = yield* fullScale(), Ig = full.I;
    const specimens=[];
    yield* resistor(600); yield* select('converted');
    summary.readings.push({observation: 'shunt inserted; drive unchanged', ...observe()});
    yield* photo('uncompensated', 'Connecting the shunt changes the total current. Readjust the source before calculating the resistance.', designWiringView());
    for(const resistance of [70,140,240,400,650,1000,1600]){
      yield* resistor(resistance);yield wait(1.6);yield* tune('I',Ig);
      yield camera.lookAt(designMeterView().target,0,82,3.9);
      const observation=observe();specimens.push(observation);
      summary.readings.push({observation:'constant total current; spring response',...observation});yield front();
    }
    // Identify both the coil resistance and geometric spring stiffness from
    // seven actual rounded pointer/current/resistance observations.
    let Rg=650,k=.5;
    for(let iter=0;iter<30;iter++){
      let aa=0,bb=0,cc=0,av=0,bv=0;
      for(const r of specimens){const f=r.deflection,u=r.I/Ig,den=r.resistance+Rg,
        residual=u*r.resistance/den-(f+k*f*f*f)/(1+k),
        dr=-u*r.resistance/(den*den),dk=(f-f*f*f)/(1+k)**2;
        aa+=dr*dr;bb+=dr*dk;cc+=dk*dk;av+=dr*residual;bv+=dk*residual;}
      const det=aa*cc-bb*bb;if(!(det>0))throw Error('Unidentified response');
      const dR=(cc*av-bb*bv)/det,dk=(aa*bv-bb*av)/det;
      Rg=Math.max(50,Math.min(2000,Rg-dR));k=Math.max(0,Math.min(1.5,k-dk));
      if(Math.abs(dR)<1e-5&&Math.abs(dk)<1e-7)break;
    }
    const balanced=specimens[3];
    summary.readings.push({observation:'measured response fit',Rg,k,samples:specimens});
    yield* photo('half-scale', 'Pointer response of multiple standard shunt resistors', designMeterView());
    yield* photo('balance-current', 'Check that the standard ammeter still reads the full-deflection current.', designStandardView());
    yield* photo('balanced-R', 'Reading the Actual Resistance Scale of the Resistance Box', designBoxView());
    const Rx = Rg * Ig / (G.ampTargetUA - Ig);
    yield* drive(0); yield wait(.3); yield* resistor(Rx);
    yield* drive(8); yield wait(1.6); yield* tune('I', G.ampTargetUA / 2);
    summary.readings.push({observation: 'converted midpoint', ...observe()});
    yield* photo('converted', 'Connect the calculated shunt resistance and check the midpoint against the reference meter.', designWiringView());
    yield* tune('I', G.ampTargetUA);
    summary.readings.push({observation: 'converted full scale', ...observe()});
    yield* photo('checked', 'The standard ammeter reads 1.000 mA. The movement should indicate approximately 100 divisions.', designWiringView());
    yield* photo('checked-standard', 'Reading standard total current for a new range', designStandardView());
    note(`${prefix}-result`, `Rg ≈ ${Rg.toFixed(1)} Ω, Ig ≈ ${Ig.toFixed(1)} µA; Rx ≈ ${Rx.toFixed(1)} Ω`, true, 5.5);
    yield {action: 'answer', Rg, Ig, Rx};
  }
  function* equalCurrent() {
    note(`${prefix}-overview`, 'For equal-current substitution, disconnect the meter movement and replace it with the same resistance box. Keep the source setting fixed.', false);
    yield* photo('wiring', 'Observe the three actual wiring positions: G, R ONLY, and G + R.', designWiringView());
    const full = yield* fullScale(), Ig = full.I, fixedDrive = full.drive;
    yield* resistor(0); yield* select('substitute');
    summary.readings.push({observation:'substitution zero resistance', ...observe()});
    if (observe().I <= Ig) throw Error('No lower substitution bracket');
    yield* photo('transfer', 'Set the four-pole switch to R ONLY. This disconnects the movement while leaving the source and standard meter in circuit.', designSwitchView());
    let low = 0, high = 1000;
    yield* resistor(high); yield wait(1.6);
    while (observe().I > Ig && high < spec.resistanceMax) {
      low = high; high = Math.min(spec.resistanceMax, high * 2);
      yield* resistor(high); yield wait(1.6);
    }
    if (observe().I > Ig) throw Error('No upper substitution bracket');
    for (let n = 0; n < 18; n++) {
      const r = observe();
      if (r.drive !== fixedDrive) throw Error('Source changed during substitution');
      if (r.I === Ig) break;
      if (r.I > Ig) low = r.resistance; else high = r.resistance;
      yield* resistor((low + high) / 2); yield wait(1.6);
    }
    const matched = observe();
    if (matched.I !== Ig || matched.drive !== fixedDrive || matched.deflection !== 0)
      throw Error('Unchanged-source equal-current substitution not established');
    const Rg = matched.resistance;
    summary.readings.push({observation:'substitution matched at unchanged drive', ...matched});
    yield* photo('isolated-G', 'The disconnected movement returns to zero. Compare the current on the upstream standard meter.', designMeterView());
    yield* photo('equal-I', 'Source strength remains unchanged, standard current returns to the previous Ig.', designStandardView());
    yield* photo('matched-R', 'At this point, the substitute resistance is equal to Rg, and the resistance box can be read directly.', designBoxView());
    const Rx = G.voltTargetV / (Ig * 1e-6) - Rg;
    yield* drive(0); yield wait(.3); yield* resistor(Rx); yield* select('converted');
    yield* drive(20); yield wait(1.6); yield* tune('V', G.voltTargetV / 2);
    summary.readings.push({observation:'converted midpoint', ...observe()});
    yield* photo('converted', 'Connect G + R in series to extend the voltage range. Apply the standard voltmeter across the full input and check the midpoint first.', designWiringView());
    yield* tune('V', G.voltTargetV);
    summary.readings.push({observation:'converted full scale', ...observe()});
    yield* photo('checked-needle', 'When inputting 3.000 V, the meter head should be close to 100 divisions.', designMeterView());
    yield* photo('checked-standard', 'Standard voltage meter independent verification for a new range of 3.000 V.', designStandardView());
    note(`${prefix}-result`, `Rg ≈ ${Rg.toFixed(1)} Ω, Ig ≈ ${Ig.toFixed(1)} µA; Rx ≈ ${Rx.toFixed(1)} Ω`, true, 5.5);
    yield {action:'answer', Rg, Ig, Rx};
  }
  const iterator = state.design === 'half-deflection' ? halfDeflection() : equalCurrent();
  return {next: () => iterator.next().value ?? null};
}
