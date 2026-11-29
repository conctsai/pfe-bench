import {project} from '../shared/stage.js';
import {rotationRate,STOKES_CARD} from '../waveplate/geometry.js';
import {inferStokes} from './metrology.js';

export function createStokesReference(s,world,stage,view) {
  const moves=(right,down,lift)=>({action:'move',frame:'world',right,down,lift});
  const samples=[];
  function record(source,detail={}) { samples.push({step:s.action_index,source,...detail}); }
  function click(id,action) {
    const p=stage.controlPoint(id,view());
    if(!p)throw Error('Control occluded: '+id);
    return {action,...p};
  }
  function inspect(point,zoom,horizontal,vertical) {
    const p=project(view(),point);
    return {action:'look',horizontal:horizontal-view().horizontal,vertical:vertical-view().vertical,
      zoom:zoom/view().zoom,focus_x:p.x,focus_y:p.y};
  }
  const front={action:'front'};
  function* place(id,x,y) {
    yield click(id,'pick');
    const p=s.poses[id];
    yield moves(0,0,82-p.z);
    if(Math.abs(p.pitch)+Math.abs(p.yaw)+Math.abs(p.roll)>1e-7)
      yield {action:'rotate',pitch:-p.pitch,yaw:-p.yaw,roll:-p.roll};
    while(Math.hypot(x-p.x,y-p.y)>.02) {
      const dx=x-p.x,dy=y-p.y;
      const scale=Math.min(1,220/Math.hypot(dx,dy));
      yield moves(dx*scale,dy*scale,0);
      if(Math.abs(dx*scale-(x-p.x))<1e-7 && Math.abs(dy*scale-(y-p.y))<1e-7)
        throw Error('Blocked optical placement: '+id);
    }
    yield moves(0,0,-85);
    yield {action:'release'};
  }
  function* angle(id,value) {
    const current=world.reading().angles[id];
    const difference=((value-current+450)%180)-90;
    if(Math.abs(difference)<.001)return;
    yield {...click(id+':angle','turn'),turns:difference/rotationRate(s)};
  }
  function* measure(source,axis=null) {
    yield {action:'wait',seconds:2};
    yield inspect(stage.inspection.meter,5.6,0,0);
    const r=world.reading();
    record(source,{axis,...r});
    yield front;
    return r.power;
  }
  function* run() {
    const [cx,,cz]=STOKES_CARD.pos;
    yield inspect([cx,STOKES_CARD.faceY,cz],4.9,0,7);
    const cert=world.certificate();
    record('certificate',{certificate:cert});
    yield front;

    const parked=s.poses.polarizer;
    if(Math.abs(parked.y-105)>6)yield* place('polarizer',-150,105);
    const plate=s.poses.waveplate;
    if(Math.abs(plate.y+95)>6)yield* place('waveplate',0,-95);
    yield* place('analyzer',145,0);
    if(s.power)yield click('power','press');
    for(let k=0;world.reading().range!==5&&k<4;k++)yield click('range','press');
    const dark=yield* measure('dark');
    yield click('power','press');

    const direct=[];
    for(const a of [0,45,90,135]){
      yield* angle('analyzer',cert.analyzerZero+a);
      direct.push(yield* measure('direct',a));
    }
    yield* place('waveplate',0,0);
    record('plate-inserted');
    yield inspect(stage.anglePoint('waveplate'),s.instrument.mount==='worm'?12:7,66,10);
    yield front;
    const scans=[];
    for(const q of [45,135]){
      yield* angle('waveplate',cert.plateZero+q);
      const pair=[];
      for(const a of [0,90]){
        yield* angle('analyzer',cert.analyzerZero+a);
        pair.push(yield* measure(q===45?'plus':'minus',a));
      }
      scans.push(pair);
    }
    const readings={dark,direct,plus:scans[0],minus:scans[1]};
    const fit=inferStokes(readings,cert);
    s.referenceSummary={samples,certificate:cert,readings,fit};
    const fields=Object.fromEntries(['s1','s2','s3'].map(k=>[k,
      Number(Math.max(-1,Math.min(1,fit[k])).toFixed(5))]));
    yield {action:'answer',...fields};
  }
  const iterator=run();
  return {next:()=>iterator.next().value};
}
