import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView, railView, contactView, sourceView, loadView} from './render.js';

export function createPolicy(state, renderer, view, readDisplay) {
  const {camera, front, note, summary, turnTo} = referenceTools(state, renderer, view);
  function* photo(name, caption, pose, duration=3.4) {
    note(name, caption, true, duration);
    yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
  }
  const voltage = () => {
    const v=readDisplay().voltage; // Exactly the ROUND 0.001 V number on the LCD.
    if (!Number.isFinite(v) || v<=0 || v>=G.volts) throw Error('Invalid wiper reading');
    return v;
  };
  function* pair(position, check=false) {
    yield front();
    if (state.loaded) yield camera.hit('load','press');
    // State operates the screw/switch/camera only; it is NOT metrological data.
    yield* turnTo('position',position,()=>state.position,G.pitch);
    yield* photo(check?'check-position':'position',
      `红色指标对准 ${position} mm；零端接地，全长 200 mm`,railView(),2.8);
    yield front();
    yield* photo(check?'check-open':'open','LOAD OUT：记录空载 W / 0 V 电压',meterView(state));
    const open=voltage();
    yield front();
    yield camera.hit('load','press');
    if (!check) {
      yield* photo('switch','拨至 IN：标准电阻接在外部 W 与 0 V 之间，位置不变',loadView(state));
      yield front();
    }
    yield* photo(check?'check-loaded':'loaded','LOAD IN：读取同一位置的有载 W / 0 V 电压',meterView(state));
    const loaded=voltage();
    if (!(loaded<open)) throw Error('The load did not lower the voltage');
    // Only engraved source/load ratings and quantized native readings enter here.
    // Position is also photographed, but even the fraction comes from the LCD.
    const fraction=open/G.volts, coefficient=fraction*(1-fraction);
    const outputResistance=G.load*(open/loaded-1);
    const reading={position_mm:position,source_V:G.volts,load_ohm:G.load,
      open_V:open,loaded_V:loaded,fraction,coefficient,
      output_resistance_estimate_ohm:outputResistance};
    summary.readings.push(reading);
    return reading;
  }
  function* measure() {
    note('overview','测量两固定端之间的整段电阻；W 是触靴之后的外部输出端',false);
    yield front();
    if (state.loaded) yield camera.hit('load','press');
    yield* photo('source','读取稳压源的原生电压显示',sourceView(state),2.8);
    yield front();
    yield* photo('standard','读取标准负载的阻值标记；观察 OUT / IN 开关',loadView(state),2.8);
    yield front();
    yield* photo('contact','深色触靴接触电阻丝；上方弹片及接柱的绿色引线为 W 输出',contactView(state),3.4);
    const first=yield* pair(100);
    const second=yield* pair(180,true);
    // Stable contact resistance is the common intercept, NOT part of the target.
    // Nonsymmetric positions have distinct f(1-f); subtract to eliminate it.
    const resistance=(first.output_resistance_estimate_ohm-second.output_resistance_estimate_ohm)/
      (first.coefficient-second.coefficient);
    summary.inference='Y=RL(U0/U−1), q=f(1−f), f=U0/Us. Y=R q+constant contact term; slope gives R.';
    summary.estimate_ohm=resistance;
    note('result',`表上仍是末点有载电压 ${second.loaded_V.toFixed(3)} V，并非电阻示值。`+
      `用两组原生读数求 Y=RL(U₀/U−1)、q=f(1−f)，斜率 ΔY/Δq 消去稳定接触项；`+
      `提交整段电阻 ${resistance.toFixed(1)} Ω。`,true,6);
    yield {action:'answer',resistance};
  }
  const iterator=measure();
  return {next:()=>iterator.next().value??null};
}
