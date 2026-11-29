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
    yield* photo('full-scale', '表头刚满偏：读 100 分度，不使用端电压反演', designMeterView());
    yield* photo('Ig', '同一工况读取标准总电流，作为满偏电流 Ig', designStandardView());
    return full;
  }
  function* halfDeflection() {
    note(`${prefix}-overview`, '恒总流半偏测参：总流标准表位于分流点之前', false);
    yield* photo('wiring', '表头支路与可切入的并联电阻；没有表头电压测量端', designWiringView());
    if(read().power)yield camera.hit('power','press');yield wait(1.6);
    yield camera.lookAt(designMeterView().target,0,82,3.9);
    const zero=observe().deflection;if(zero>.0025){yield camera.hit('zero','turn',-zero/.02);yield wait(1.6);}
    if(Math.abs(observe().deflection)>.005)throw Error('No mechanical null');yield front();
    const full = yield* fullScale(), Ig = full.I;
    const specimens=[];
    yield* resistor(600); yield* select('converted');
    summary.readings.push({observation: 'shunt inserted; drive unchanged', ...observe()});
    yield* photo('uncompensated', '仅接入分流会改变总电流；必须重新调源，不能直接取此时电阻', designWiringView());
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
    yield* photo('half-scale', '多组标准分流电阻的指针响应', designMeterView());
    yield* photo('balance-current', '标准表确认总电流仍等于满偏时的电流', designStandardView());
    yield* photo('balanced-R', '读取实际电阻箱刻度', designBoxView());
    const Rx = Rg * Ig / (G.ampTargetUA - Ig);
    yield* drive(0); yield wait(.3); yield* resistor(Rx);
    yield* drive(8); yield wait(1.6); yield* tune('I', G.ampTargetUA / 2);
    summary.readings.push({observation: 'converted midpoint', ...observe()});
    yield* photo('converted', '实际接入算得的分流电阻，先用标准表校核中点', designWiringView());
    yield* tune('I', G.ampTargetUA);
    summary.readings.push({observation: 'converted full scale', ...observe()});
    yield* photo('checked', '标准总流 1.000 mA，表头应接近 100 分度', designWiringView());
    yield* photo('checked-standard', '读取新量程的标准总电流', designStandardView());
    note(`${prefix}-result`, `Rg ≈ ${Rg.toFixed(1)} Ω，Ig ≈ ${Ig.toFixed(1)} µA；Rx ≈ ${Rx.toFixed(1)} Ω`, true, 5.5);
    yield {action: 'answer', Rg, Ig, Rx};
  }
  function* equalCurrent() {
    note(`${prefix}-overview`, '等流替代测参：切下表头，以同一电阻箱替代，源强保持不变', false);
    yield* photo('wiring', '先观察 G、R ONLY 与 G + R 三个实际接线位置', designWiringView());
    const full = yield* fullScale(), Ig = full.I, fixedDrive = full.drive;
    yield* resistor(0); yield* select('substitute');
    summary.readings.push({observation:'substitution zero resistance', ...observe()});
    if (observe().I <= Ig) throw Error('No lower substitution bracket');
    yield* photo('transfer', '四联开关移到 R ONLY：表头被完全切下，源及标准表仍在原线路', designSwitchView());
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
    yield* photo('isolated-G', '表头已断开并回到零；被比较的是上游标准表电流', designMeterView());
    yield* photo('equal-I', '源强刻度未动，标准电流恢复先前的 Ig', designStandardView());
    yield* photo('matched-R', '此时替代电阻等于 Rg，直接读取电阻箱', designBoxView());
    const Rx = G.voltTargetV / (Ig * 1e-6) - Rg;
    yield* drive(0); yield wait(.3); yield* resistor(Rx); yield* select('converted');
    yield* drive(20); yield wait(1.6); yield* tune('V', G.voltTargetV / 2);
    summary.readings.push({observation:'converted midpoint', ...observe()});
    yield* photo('converted', 'G + R 串联倍压，标准电压表此时才接到整个新仪表输入端；先校核中点', designWiringView());
    yield* tune('V', G.voltTargetV);
    summary.readings.push({observation:'converted full scale', ...observe()});
    yield* photo('checked-needle', '输入 3.000 V 时，表头应接近 100 分度', designMeterView());
    yield* photo('checked-standard', '标准电压表独立校核 3.000 V 新量程', designStandardView());
    note(`${prefix}-result`, `Rg ≈ ${Rg.toFixed(1)} Ω，Ig ≈ ${Ig.toFixed(1)} µA；Rx ≈ ${Rx.toFixed(1)} Ω`, true, 5.5);
    yield {action:'answer', Rg, Ig, Rx};
  }
  const iterator = state.design === 'half-deflection' ? halfDeflection() : equalCurrent();
  return {next: () => iterator.next().value ?? null};
}
