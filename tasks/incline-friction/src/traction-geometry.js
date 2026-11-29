import {G,bounds,layout} from './geometry.js';

// The original bench track and A/B shoe, on a raised table; the hinge is pinned at zero.
// All scene coordinates and travel are mm. Force calculations use SI.
export const H=Object.freeze({
 g:G.g, variant:'bench', trackZ:340, trackY:45, trackX:layout('bench').pivot[0]-layout('bench').length,
 length:layout('bench').length, min:bounds('bench').min, max:bounds('bench').max,
 massKg:.500, pullHeight:30, nose:G.blockLength/2,
 sampleDt:.005, encoderMm:.1, forceQuantum:.005, bufferSeconds:8,
 force:{k:80, c:12, restMm:84, minLengthMm:24, maxLengthMm:144,
  qMin:168, qMax:930, speedMin:5, speedMax:100, speedPitch:10, jogPitch:20,
  accelerationMmS2:200, tripN:5},
 falling:{radiusMm:25, inertiaKgM2:1.250e-5, bearingNm:.000040,
  bearingBoundNm:.000050, countsPerRev:2048, speedWindow:.050,
  massMinG:20, massMaxG:400, massStepG:1, massPitchG:10,
  pulleyX:1140, hangerHeightMm:60, floorS:550, floorZ:-240,
  grooveFriction:.60, wrapRad:Math.PI/2}
});
export const forceFront=Object.freeze({horizontal:8,vertical:32,zoom:.91,target:[636,-35,355]});
export const fallingFront=Object.freeze({horizontal:28,vertical:22,zoom:.76,target:[670,-15,150]});
export const railPoint=(s,y=0,z=0)=>[H.trackX+s,H.trackY+y,H.trackZ+z];
export const hangerHookZ=s=>H.trackZ+H.pullHeight-s;
export const pulleyCenter=()=>[H.falling.pulleyX,H.trackY,H.trackZ+H.pullHeight-H.falling.radiusMm];
export const scopePosition=Object.freeze([557,-225,327]);
export const scopeTop=361;
export const scopeView=()=>({target:[557,-225,scopeTop+2],horizontal:0,vertical:70,zoom:2.9});
export const forceTrackView=()=>({target:railPoint(430,5,22),horizontal:0,vertical:53,zoom:1.35});
export const tractionBlockView=s=>({target:railPoint(s.sMm,0,23),horizontal:0,vertical:47,zoom:4.1});
export const probeView=s=>({target:railPoint((s.qMm+s.sMm+H.nose)/2,0,H.pullHeight),horizontal:0,vertical:32,zoom:3.6});
export const driveView=()=>({target:[986,-202,339],horizontal:0,vertical:65,zoom:4.0});
export const pulleyView=()=>({target:[1140,43,343],horizontal:0,vertical:14,zoom:4.0});
export const hangerView=s=>({target:[1165,45,hangerHookZ(s.hangerMm??s.sMm)-36],horizontal:0,vertical:12,zoom:3.2});
export const fallingTrackView=()=>({target:railPoint(440,0,2),horizontal:0,vertical:62,zoom:1.24});
export const massView=()=>({target:[983,-177,341],horizontal:0,vertical:62,zoom:3.7});
export const levelView=()=>({target:[876,-42,358],horizontal:0,vertical:60,zoom:4.2});
export const pulleyCalibrationView=()=>({target:[1005,-311,364],horizontal:0,vertical:72,zoom:4.8});
export const cordLength=points=>points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(...p.map((x,j)=>x-points[i][j])),0);
export function cordPath(state) {
 // A shallow open tray beyond the original track catches the unloaded cord.
 // Its loose path has exactly the surplus length released by floor contact;
 // the supported loops do not exert a compressive force on the slider.
 const slack=Math.max(0,state.sMm-state.hangerMm),z=H.trackZ+H.pullHeight;
 const loop=A=>Array.from({length:73},(_,i)=>{const t=i/72;return [990+120*t,H.trackY+A*Math.sin(6*Math.PI*t),z-Math.min(2.2,A)*Math.sin(Math.PI*t)];});
 let lo=0,hi=48;for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(cordLength(loop(mid))<120+slack)lo=mid;else hi=mid;}
 const points=[railPoint(state.sMm+H.nose,0,H.pullHeight),...loop((lo+hi)/2),[H.falling.pulleyX,H.trackY,z]];
 const C=pulleyCenter(),R=H.falling.radiusMm;
 for(let i=1;i<=32;i++){const a=Math.PI/2*(1-i/32);points.push([C[0]+R*Math.cos(a),C[1],C[2]+R*Math.sin(a)]);}
 points.push([C[0]+R,C[1],hangerHookZ(state.hangerMm)]);
 return points;
}
