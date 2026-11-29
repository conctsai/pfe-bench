import {project} from '../shared/stage.js';
import {rotationRate} from './geometry.js';
import {harmonicFit,inferRetardance} from './physics.js';
export function createWaveplateReference(s,world,renderer,getView){let phase=0,index=0,baseline=[],scan=[],dark=null,fit=null;const queue=[];
 const inspect=id=>queue.push({kind:'inspect',id},{action:'front'});
 function place(id,x,y){queue.push({kind:'pick',id},{kind:'raise',id},{kind:'orient',id},{kind:'xy',id,x,y},{action:'move',right:0,down:0,lift:-250,frame:'world'},{action:'release'});}
 const angle=(id,value)=>queue.push({kind:'angle',id,value});
 const measure=(id,value)=>{angle(id,value);queue.push({action:'wait',seconds:2});};
 return {next(){for(;;){if(queue.length){const a=queue.shift();if(a.action)return a;if(a.kind==='inspect'){const point=a.id==='meter'?renderer.inspection.meter:renderer.anglePoint(a.id),p=project(getView(),point);return {action:'look',horizontal:(a.id==='meter'?0:s.instrument.mount==='worm'?-45:68)-getView().horizontal,vertical:(a.id==='meter'?0:8)-getView().vertical,zoom:(a.id==='meter'?5.8:s.instrument.mount==='worm'?15:8.2)/getView().zoom,focus_x:p.x,focus_y:p.y};}
 if(['pick','press','angle'].includes(a.kind)){const id=a.kind==='angle'?a.id+':angle':a.id,p=renderer.controlPoint(id,getView());if(!p){queue.unshift(a);if(getView().zoom!==1.55||getView().horizontal!==23)return {action:'front'};throw Error('Visible control unavailable: '+id);}if(a.kind==='angle'){const current=world.reading().angles[a.id],difference=((a.value-current+540)%360)-180;if(Math.abs(difference)<.00001)continue;return {action:'turn',...p,turns:difference/rotationRate(s)};}return {action:a.kind,...p};}
 const p=s.poses[a.id];if(a.kind==='raise')return {action:'move',right:0,down:0,lift:80-p.z,frame:'world'};if(a.kind==='orient'){if(['pitch','yaw','roll'].every(k=>Math.abs(p[k])<1e-8))continue;return {action:'rotate',pitch:-p.pitch,yaw:-p.yaw,roll:-p.roll};}if(a.kind==='xy')return {action:'move',right:a.x-p.x,down:a.y-p.y,lift:0,frame:'world'};}
 if(phase===0){place('waveplate',0,-95);place('polarizer',-150,0);place('analyzer',145,0);if(s.power)queue.push({kind:'press',id:'power'});while(s.range!==2){const steps=[.2,2,20].indexOf(s.range);for(let j=0;j<(1-steps+3)%3;j++)queue.push({kind:'press',id:'range'});break;}angle('polarizer',0);angle('analyzer',0);queue.push({action:'wait',seconds:2});phase=1;continue;}
 if(phase===1){dark=world.reading().power;inspect('meter');queue.push({kind:'press',id:'power'});measure('analyzer',0);index=0;phase=2;continue;}
 if(phase===2){const r=world.reading();baseline.push({angle:r.angles.analyzer,power:r.power});if(index%6===0)inspect('meter');index++;if(index<18){measure('analyzer',index*10);continue;}fit=harmonicFit(baseline,2);angle('analyzer',(fit.phase+90+360)%360);place('waveplate',0,0);inspect('waveplate');measure('waveplate',0);index=0;phase=3;continue;}
 if(phase===3){const r=world.reading();scan.push({angle:r.angles.waveplate,power:r.power});if(index%6===0)inspect('meter');index++;if(index<18){measure('waveplate',index*10);continue;}fit=inferRetardance(baseline,scan);s.referenceSummary={dark,baseline,scan,fit,interpretation:'Retardance 0..180 deg; neutral-axis sign is not identified. Native angle/power readings; author pose-assisted placement.'};inspect('waveplate');inspect('meter');phase=4;continue;}
 if(phase===4){phase=5;return {action:'answer',delta:Number(fit.delta.toFixed(3))};}return null;
 }}};
}
