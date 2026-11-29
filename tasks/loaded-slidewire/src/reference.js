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
      `The red indicator is aligned to ${position} mm; the zero terminal is grounded, and the total length is 200 mm.`,railView(),2.8);
    yield front();
    yield* photo(check?'check-open':'open','LOAD OUT: Recording no-load W / 0 V voltage',meterView(state));
    const open=voltage();
    yield front();
    yield camera.hit('load','press');
    if (!check) {
      yield* photo('switch','Plug in: Standard resistor connected between external W and 0 V, position unchanged',loadView(state));
      yield front();
    }
    yield* photo(check?'check-loaded':'loaded','LOAD IN: Reading a loaded W/0 V voltage at the same position',meterView(state));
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
    note('overview','Measuring the entire resistance between two fixed ends; W is the external output terminal after the contact shoe.',false);
    yield front();
    if (state.loaded) yield camera.hit('load','press');
    yield* photo('source','Read the voltage on the regulated power supply.',sourceView(state),2.8);
    yield front();
    yield* photo('standard','Reading the resistance value mark of the standard load; observing the OUT/IN switch',loadView(state),2.8);
    yield front();
    yield* photo('contact','The dark contact boots touch the resistance wire; the green leads of the upper spring piece and the connecting post are for W output.',contactView(state),3.4);
    const first=yield* pair(100);
    const second=yield* pair(180,true);
    // Stable contact resistance is the common intercept, NOT part of the target.
    // Nonsymmetric positions have distinct f(1-f); subtract to eliminate it.
    const resistance=(first.output_resistance_estimate_ohm-second.output_resistance_estimate_ohm)/
      (first.coefficient-second.coefficient);
    summary.inference='Y=RL(U0/U−1), q=f(1−f), f=U0/Us. Y=R q+constant contact term; slope gives R.';
    summary.estimate_ohm=resistance;
    note('result',`The load voltage of the terminal on the table is still ${second.loaded_V.toFixed(3)} V, which is not the resistance value.`+
      `Using two sets of raw readings to eliminate the stabilizing contact term in the equations Y=RL(U₀/U−1) and q=f(1−f), by calculating the slopes ΔY/Δq.`+
      `Submit the entire resistance of ${resistance.toFixed(1)} Ω.`,true,6);
    yield {action:'answer',resistance};
  }
  const iterator=measure();
  return {next:()=>iterator.next().value??null};
}
