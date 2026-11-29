import {referenceCamera} from '../shared/bench-reference.js';
import {CABINET,CARD} from './geometry.js';
import {decodeThermometry} from './thermometry.js';
import {reduceReadings,finishReduction} from './reduction.js';
import {measureSpecimenMass} from './mass-reference.js';
export {solvePhaseChange} from './reduction.js';

export function createPhasePolicy(world,stage,view){
  const s=world.state,camera=referenceCamera(stage,view),summary={chapters:[],readings:[]};
  s.referenceSummary=summary;
  const note=(name,caption,after=true)=>summary.chapters.push({name,caption,step:s.action_index+Number(after),duration:3.4});
  const record=(source,detail={})=>s.referenceEvidence.push({step:s.action_index,source,...detail});
  function* run(){
    note('calibration','Cell tare, body heat capacities, bond and probe response calibration');
    yield camera.lookAt([CARD.x,CARD.y-4.04,CARD.z],0,6,6);
    const card=stage.readCalibration('card'),cal=card.values;
    record('calibration',{cert:cal,acquisition:card.acquisition});yield {action:'front'};
    const mass=yield* measureSpecimenMass(world,camera,cal,note,record);
    note('contact','The same weighed RF cell seated on the heater',false);
    note('thermometry','Native NTC circuit calibration, excitation reference and current control');
    yield camera.lookAt([9,CABINET.front-.7,163],0,12,3.12);
    const ntc=stage.readCalibration('ntc'),cert={...cal,m:mass,ntc:ntc.values};
    record('thermometry-calibration',{ntc:ntc.values,acquisition:ntc.acquisition});
    const e0=world.reading().reference;
    yield camera.hit('excitation','turn',-.5);
    const e1=world.reading().reference,eg=(e1-e0)/(-.5);
    if(!(eg>0))throw Error('No native excitation response');
    yield camera.hit('excitation','turn',(10-e1)/eg);
    record('excitation-reference',{reading:world.reading()});
    yield {action:'front'};
    const v0=world.reading().voltage;yield camera.hit('voltage','turn',1);
    const v1=world.reading().voltage,gain=v1-v0;
    if(!(gain>0))throw Error('No native voltage response');
    yield camera.hit('voltage','turn',(14-v1)/gain);
    yield camera.hit('meterReset','press');yield camera.hit('power','press');
    note('instruments','BASE and JACKET NTC voltages, reference voltage, plate/ambient temperatures and heater meters');
    yield camera.lookAt([9,CABINET.front-.64,102],0,18,2.65);
    const rows=[];let heating=false,phaseSeen=null,powerStage=0,switchedAt=0,lastError='';
    for(let n=0;n<240;n++){
      const raw=world.reading(),row=decodeThermometry(raw,cert);rows.push(raw);
      summary.readings.push({...raw,step:s.action_index});record('instrument',{reading:raw});
      if(!heating&&row.sample>row.ambient+3){heating=true;note('preheat',`Preheat voltage indications: BASE ${raw.sample.toFixed(2)} mV, JACKET ${raw.jacket.toFixed(2)} mV`,false);}
      let analysis=null,fit=null;try{analysis=reduceReadings(rows,cert);}catch(e){lastError=e.message;}
      if(analysis){try{fit=finishReduction(analysis,cert);}catch(e){lastError=e.message;}}
      if(fit){
        s.referenceFit=fit;
        note('liquid',`Liquid-tail voltage indications: BASE ${raw.sample.toFixed(2)} mV, JACKET ${raw.jacket.toFixed(2)} mV`,false);
        yield {action:'answer',Tm:Number(fit.Tm.toFixed(2)),L:Math.round(fit.L)};return;
      }
      const recent=analysis?.core.filter(p=>p.safe).slice(-3)??[];
      const conversion=recent.length===3&&recent.every(p=>p.excess>3*Math.max(cert.Cs,cert.Cl))
        &&Math.max(...recent.map(p=>p.temperature))-Math.min(...recent.map(p=>p.temperature))<.45;
      if(powerStage===0&&conversion){
        phaseSeen??=row.time;
        if(row.time-phaseSeen>=4){
          note('lower-power','Source set to 9.0 V; native NTC voltage readings continue through melting');
          yield camera.hit('voltage','turn',(9-row.voltage)/gain);powerStage=1;switchedAt=row.time;
        }
      }
      if(powerStage===1&&row.time-switchedAt>=4*cert.tauJacket){
        note('higher-power','Source restored to 14.0 V; observe the liquid sensible segment');
        yield camera.hit('voltage','turn',(14-row.voltage)/gain);powerStage=2;switchedAt=row.time;
      }
      const emerging=powerStage===0&&(analysis?.core.at(-1)?.excess??0)>2*cert.Cs;
      yield {action:'wait',seconds:rows.length<7?.5:(emerging||powerStage>0&&row.time-switchedAt<4?1:2)};
    }
    throw Error('No resolved equilibrium plateau and sensible data: '+lastError+'; final displayed t='+rows.at(-1).time);
  }
  const iterator=run();
  return {next:()=>iterator.next().value};
}
