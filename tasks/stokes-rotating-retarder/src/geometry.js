import {THREE} from '../shared/stage.js';
export const SOURCE={point:[-244.99,0,109],radius:5,wavelength:635};
export const DETECTOR={point:[266,0,109],radius:16};
export const OPTIC={center:[0,0,104],aperture:24,outer:37,depth:9};
export const STOKES_CARD={size:[180,6,48],pos:[-143,-170,29],faceY:-173.08};
export const IDS=['polarizer','waveplate','analyzer'];
export const qpose=p=>new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch*Math.PI/180,p.yaw*Math.PI/180,p.roll*Math.PI/180));
export const transform=(p,v)=>new THREE.Vector3(...v).applyQuaternion(qpose(p)).add(new THREE.Vector3(p.x,p.y,p.z)).toArray();
export const vector=(p,v)=>new THREE.Vector3(...v).applyQuaternion(qpose(p)).toArray();
export function parts(id,instrument){const a=[{type:'box',size:[58,64,10],pos:[0,0,0],material:'black',tag:'base'},{type:'cylinder',r:5,length:62,pos:[0,0,36],material:'steel',tag:'post'},{type:'cylinder',r:37,length:9,pos:OPTIC.center,axis:'x',material:'black',tag:'optic-envelope',hidden:true}];
 if(instrument.mount==='worm'){a.push({type:'box',size:[22,18,20],pos:[0,-44,104],material:'blue',tag:'gear-case'},{type:'cylinder',r:7.65,length:8.4,pos:[0,-61.55,104],axis:'y',material:'black',tag:'angle-knob',hidden:true},{type:'box',size:[44,7,17],pos:[0,-30,25],material:'black',tag:'encoder'},{type:'cylinder',r:2,length:9,pos:[0,-53,104],axis:'y',material:'metal',tag:'gear-shaft'});}for(const x of [-21,21])for(const y of [-23,23])a.push({type:'cylinder',r:2.2,length:1.1,pos:[x,y,5.6],material:'steel',tag:'base-bolt',hidden:true});return a;}
export function fixtures(task){return [{type:'box',size:[880,500,24],pos:[0,0,-12],material:'bench',tag:'bench'},{type:'box',size:[80,50,48],pos:[-300,0,109],material:'blue',tag:'source'},{type:'cylinder',r:11,length:14,pos:[-252,0,109],axis:'x',material:'black',tag:'source-barrel'},{type:'box',size:[70,62,10],pos:[-300,0,5],material:'black',tag:'source-base'},{type:'cylinder',r:7,length:75,pos:[-300,0,47.5],material:'steel',tag:'source-post'},{type:'box',size:[46,60,54],pos:[290,0,109],material:'black',tag:'detector'},{type:'cylinder',r:16,length:1,pos:[266.5,0,109],axis:'x',material:'rubber',tag:'detector-face'},{type:'box',size:[62,62,10],pos:[290,0,5],material:'black',tag:'detector-base'},{type:'cylinder',r:6,length:72,pos:[290,0,46],material:'steel',tag:'detector-post'},{type:'box',size:[156,84,88],pos:[207,-137,49],material:'white',tag:'meter'},{type:'box',size:[26,6,12],pos:[256,-181,22],material:'black',tag:'power-button',hidden:true},{type:'box',size:[26,6,12],pos:[213,-181,22],material:'black',tag:'range-button',hidden:true},
 ...(task==='stokes'?[{type:'box',size:STOKES_CARD.size,pos:STOKES_CARD.pos,material:'white',tag:'stokes-card'},
 {type:'box',size:[186,22,5],pos:[-143,-169,2.5],material:'black',tag:'stokes-card-foot'}]:[])];}
export function nativeAngle(s,id){const q=s.instrument.mount==='worm'?.01:.1;return Math.round((((s.angles[id]%360)+360)%360)/q)*q%360;}
export const rotationRate=s=>s.instrument.mount==='worm'?10:360;
