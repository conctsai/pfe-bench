import {createRadioactivityWorld} from '../radioactivity/world.js';
import {number,common} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {advanceDecayingPhotons} from './physics.js';
export async function createHalflifeWorld(config){
 const seed=common(config,'halflife'),rng=random(seed^0x7f4a7c15);if(config.initial!==undefined&&(!config.initial||typeof config.initial!=='object'||Array.isArray(config.initial)))throw Error('Invalid initial');const initial={...config.initial};
 const halfLife=number(initial.T_half??(160+160*rng()),80,900,'T_half'),sourceAge=number(initial.sourceAge??(80*rng()),0,600,'sourceAge');delete initial.T_half;delete initial.sourceAge;
 initial.sourceActivity??=1.1e8;initial.intrinsicEfficiency??=.032;
 const persistentFraction=1.4+1.0*rng();
 const base=await createRadioactivityWorld({...config,task:'radioactivity',initial},{advanceProcess:advanceDecayingPhotons}),s=base.state;
 s.task='halflife';s.T_half=halfLife;s.decayConstant=Math.LN2/halfLife;s.initialSourceAge=sourceAge;s.persistentSourceFraction=persistentFraction;
 return {...base,answer(a){const error=Math.abs(a.T_half-s.T_half),tolerance=.05*s.T_half,ok=Number.isFinite(a.T_half)&&error<=tolerance;s.result={submitted:a,error,tolerance,score:ok?1:0};s.phase=ok?'success':'failure';},audit(){return {...base.audit(),model:'Rapier shared apparatus; nonhomogeneous marked Poisson transport with persistent hazard and nonparalyzable dead time'};}};
}
