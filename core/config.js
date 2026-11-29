import {instrument} from './instruments.js';
import {deriveParameters} from './parameters.js';
import {initialPose} from './geometry.js';
const finite=(x,lo,hi,name)=>{if(typeof x!=='number'||!Number.isFinite(x)||x<lo||x>hi)throw Error(`${name} must be ${lo}..${hi}`);return x;};
export function resolveConfig(config={}){
 if(!config||typeof config!=='object'||Array.isArray(config))throw Error('Configuration must be an object');
 const known=(value,keys,name)=>{if(value===undefined)return;if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k)))throw Error(`Invalid ${name} fields`);};
 known(config,['seed','instrument','specimen','initial','execution'],'config');
 known(config.instrument,['model','vernierDivisions'],'instrument');known(config.specimen,['outerDiameter','innerDiameter','length'],'specimen');
 known(config.initial,['zeroError','opening','pose','lockTurns','supportTop','power'],'initial');
 known(config.initial?.pose,['x','y','z','pitch','yaw','roll'],'pose');known(config.execution,['noise','actionBudget'],'execution');
 for(const [n,v] of [['power',config.initial?.power],['noise',config.execution?.noise]])if(v!==undefined&&typeof v!=='boolean')throw Error(`${n} must be boolean`);
 if(config.execution?.actionBudget!=null&&!Number.isInteger(config.execution.actionBudget))throw Error('actionBudget must be integer');
 const seed=config.seed??1;if(!Number.isSafeInteger(seed)||seed<1||seed>2147483647)throw Error('Invalid seed');
 const model=config.instrument?.model??'vernier-150';
 const spec=instrument({model,vernierDivisions:config.instrument?.vernierDivisions});
 const params={...deriveParameters(seed),model,...(spec.vernier?{vernierDivisions:spec.vernierDivisions}:{})};const body=config.specimen??{},init=config.initial??{};
 params.D=finite(body.outerDiameter??params.D,16,65,'outerDiameter');
 params.d=finite(body.innerDiameter??params.d,10,params.D-1,'innerDiameter');
 params.H=finite(body.length??params.H,20,90,'length');
 params.z=finite(init.zeroError??params.z,-.2,.2,'zeroError');
 params.initialOpening=finite(init.opening??params.initialOpening,0,spec.range,'opening');
 const pose={...initialPose(params,seed),...(init.pose??{})};
 for(const k of ['x','y','z'])finite(pose[k],-400,400,`pose.${k}`);
 for(const k of ['pitch','yaw','roll'])finite(pose[k],-180,180,`pose.${k}`);
 return {seed,params,spec,initial:{pose,opening:params.initialOpening,screwValue:finite(init.lockTurns??0,0,1,'lockTurns'),supportTop:finite(init.supportTop??-85,-85,-9,'supportTop'),power:init.power!==false,displayZero:0},noise:config.execution?.noise!==false,budget:finite(config.execution?.actionBudget??0,0,Number.MAX_SAFE_INTEGER,'actionBudget')||null};
}
