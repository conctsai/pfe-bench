import {BALANCE,PAN,MASS_REST} from './mass-geometry.js';
import {REST,PLATE} from './geometry.js';

// Public/native data only. Fine nulls use an empirically measured pickup gain,
// not a hidden force constant; every interpolated setting is visibly checked.
export function* measureSpecimenMass(world,camera,calibration,note,record){
  const read=()=>{const r=world.balanceReading();if(r.contact)throw Error('Comparator CONTACT warning');return r;};
  const raw=r=>r.coarse+r.fine;
  const move=(right,down,lift)=>({action:'move',frame:'world',right,down,lift});
  const front=()=>({action:'front'});
  const inspect=()=>camera.lookAt([BALANCE.pivotX-5,BALANCE.y-17,90],0,12,4.2);
  let gain=null;
  function* set(id,key,value,pitch){
    value=key==='coarse'?Math.round(value):Math.round(value*100)/100;
    const delta=value-read()[key];
    if(Math.abs(delta)>1e-8)yield camera.hit(id,'turn',delta/pitch);
    if(Math.abs(read()[key]-value)>1e-7)throw Error('Poise did not reach its visible graduation');
  }
  const fine=value=>set('massFine','fine',value,.1);
  const coarse=value=>set('massCoarse','coarse',value,10);
  function* finish(name){
    for(let n=0;n<12;n++){
      const a=read();
      if(Math.abs(a.division)<=.1){record(name,{reading:a});return raw(a);}
      if(a.overrange){yield* fine(.5);continue;}
      if(gain===null){
        const step=a.fine<.9?.1:-.1;yield* fine(a.fine+step);const b=read();
        if(!b.overrange&&b.division!==a.division)gain=(b.division-a.division)/(raw(b)-raw(a));
        if(!(gain<0))throw Error('No resolved native null-pickup response');
        record('pickup-response',{first:a,second:b,gain});continue;
      }
      const target=raw(a)-a.division/gain,c=Math.max(0,Math.min(100,Math.floor(target)));
      yield* coarse(c);yield* fine(Math.max(0,Math.min(1,target-c)));
    }
    throw Error('Unresolved native comparator null');
  }
  function* nullReading(name,guess=null){
    if(guess!==null){
      yield* fine(0);let c=Math.max(0,Math.min(99,Math.floor(guess)));
      for(let n=0;n<102;n++){
        yield* coarse(c);yield* fine(0);const a=read();
        if(!a.overrange&&a.division>=-.1)return yield* finish(name);
        if(a.division<0){c--;continue;}
        yield* fine(1);const b=read();
        if(b.division>0){c++;continue;}
        return yield* finish(name);
      }
    }else{
      // Search with the fine poise halfway across its visible travel. An
      // unsaturated indication permits a calibrated final interpolation.
      yield* fine(.5);let lo=0,hi=100;
      while(hi-lo>1){
        const c=Math.floor((lo+hi)/2);yield* coarse(c);const a=read();
        if(!a.overrange)return yield* finish(name);
        if(a.division>0)lo=c;else hi=c;
      }
      yield* coarse(lo);yield* fine(1);return yield* finish(name);
    }
    throw Error('Comparator load outside its visible travel');
  }

  const standard=calibration.standard; // Also marked on the capsule; read on the card.
  record('mass-standard',{mass:standard,basis:'calibration card'});
  note('empty-comparator','Empty pan, coarse/fine poises and digitized null pickup');yield inspect();
  const zero=yield* nullReading('empty-null',0);
  note('empty-null-view','Empty-pan poise positions at the null',false);
  yield front();yield camera.hit('standard','pick');yield move(0,0,140);
  yield move(PAN.x-MASS_REST.x,PAN.y-MASS_REST.y,0);yield {action:'release'};
  note('standard-loaded','Reference capsule on the comparator pan');yield inspect();
  const span=yield* nullReading('standard-null',standard*1000);
  note('standard-null-view','Reference-mass poise positions at the null',false);
  // The loaded standard is already visible in this measuring view.
  yield camera.hit('standard','pick');yield move(0,0,125);
  yield move(MASS_REST.x-PAN.x,MASS_REST.y-PAN.y,0);yield {action:'release'};
  yield front();yield camera.hit('crucible','pick');yield move(0,0,150);
  yield move(-200,PAN.y-REST.y,0);yield move(PAN.x-REST.x+200,0,0);yield {action:'release'};
  note('cell-loaded','The same sealed cell on the comparator pan');yield inspect();
  const loaded=yield* nullReading('cell-null');
  const mass=standard*(loaded-zero)/(span-zero)-calibration.tare;
  if(!(Number.isFinite(mass)&&mass>0))throw Error('Nonpositive specimen mass from observed comparison');
  record('measured-mass',{zero,span,loaded,standard,tare:calibration.tare,mass});
  note('cell-null-view','Cell-loaded poise positions at the null',false);
  yield front();yield camera.hit('crucible','pick');yield move(0,0,110);
  yield move(PLATE.x-PAN.x,PLATE.y-PAN.y,0);yield {action:'release'};
  return mass;
}
