import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,chamberView} from './render.js';
// Independent reduction uses marked circular-aperture geometry, not forward
// scattering coefficients. Each matrix sum/inversion has numeric calculator args.
export function reduceAngular(rows,bg,c,arithmetic=[]){
 const calc=(expression,value,cols={})=>{arithmetic.push({expression,...cols,value});return value;};
 const tau=c.deadTimeMilliseconds*.001;
 const correct=r=>calc(`${r.counts}/(${r.seconds}-${r.counts}*${tau})`,r.counts/(r.seconds-r.counts*tau));
 const B=correct(bg),n=calc(`${c.massUgCm2}*.01*6.02214076e23/${c.atomicMass}`,c.massUgCm2*.01*6.02214076e23/c.atomicMass);
 function integral(theta){
  const t=theta*Math.PI/180,R=c.distanceMm,a=c.apertureRadiusMm,u=[],r2=[],weights=[];
  for(let i=0;i<8;i++)for(let j=0;j<16;j++){
   const r=a*(i+.5)/8,phi=2*Math.PI*(j+.5)/16;
   u.push(r*Math.cos(phi));r2.push(r*r);weights.push(R*r*a/8*2*Math.PI/16/(R*R+r*r)**1.5);
  }
  const cosine=calc(`(${R}*cos(${t})+x*sin(${t}))/sqrt(${R*R}+y)`,u.map((v,i)=>(R*Math.cos(t)+v*Math.sin(t))/Math.sqrt(R*R+r2[i])),{x:u,y:r2});
  return {F:calc('sum(4*y/(1-x)^2)',cosine.reduce((s,v,i)=>s+4*weights[i]/(1-v)**2,0),{x:cosine,y:weights}),omega:calc('sum(x)',weights.reduce((x,y)=>x+y,0),{x:weights})};
 }
 const points=rows.map(r=>{const q=integral(r.angleDeg),rate=correct(r);return {x:q.F/q.omega,y:calc(`(${rate}-${B})/(${r.fluxGPerS}*1e9*${n}*${q.omega}*1e-28)`,(rate-B)/(r.fluxGPerS*1e9*n*q.omega*1e-28))};});
 const x=points.map(p=>p.x),y=points.map(p=>p.y),N=x.length;
 const sx=calc('sum(x)',x.reduce((a,b)=>a+b,0),{x}),sy=calc('sum(x)',y.reduce((a,b)=>a+b,0),{x:y}),sxx=calc('sum(x^2)',x.reduce((a,b)=>a+b*b,0),{x}),sxy=calc('sum(x*y)',x.reduce((s,v,i)=>s+v*y[i],0),{x,y});
 const slope=calc(`(${N}*${sxy}-${sx}*${sy})/(${N}*${sxx}-${sx}^2)`,(N*sxy-sx*sy)/(N*sxx-sx*sx));
 const intercept=calc(`(${sy}-${slope}*${sx})/${N}`,(sy-slope*sx)/N);
 const crossSection=calc(`${slope}/sin(${c.requestedAngleDeg}*pi/360)^4+${intercept}`,slope/Math.sin(c.requestedAngleDeg*Math.PI/360)**4+intercept);
 return {crossSection,slope,intercept,points,background:B};
}
export function createPolicy(state,renderer,view,read){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);summary.arithmetic=[];
 function* photo(name,caption,pose=meterView(state)){yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* acquire(seconds){yield* turnTo('gate',seconds,()=>read().gateSeconds,G.gatePitch);yield camera.hit('run','press');for(let t=0;t<seconds;t+=120)yield wait(Math.min(120,seconds-t));}
 const measured=()=>{const r=read();if(r.running||!r.power)throw Error('Unfinished counter');return {angleDeg:r.angleDeg,counts:r.counts,seconds:r.elapsedSeconds,fluxGPerS:r.fluxGPerS};};
 function* actions(){
  note('overview','Scattering target, circular aperture detector, and original counter.',false);
  yield* photo('chamber','Check the detector aperture and target center position.',chamberView(state));yield front();if(!read().power)yield camera.hit('power','press');
  yield* photo('standards','Record the foil’s areal density and molar mass, the aperture diameter, the target distance, and the detector time constant.');const c=read().calibration;
  yield front();if(read().shutter)yield camera.hit('shutter','press');yield* acquire(600);yield* photo('ambient','Read the raw count with the beam off.');const bg=measured();
  yield front();yield camera.hit('shutter','press');const rows=[];
  for(const theta of [35,50,65,85,110]){yield front();yield* turnTo('angle',theta,()=>read().angleDeg,G.anglePitch);yield* acquire(600);yield* photo('angle-'+theta,'Reading the original count, time, and incident beam monitor.');rows.push(measured());}
  summary.readings={bg,rows};summary.calculation=reduceAngular(rows,bg,c,summary.arithmetic);summary.publicCallsIncludingArithmetic=state.action_index+2+summary.arithmetic.length;
  note('answer','Determining the cross-section of a specified angle based on the distribution of finite aperture angles.',true,5);yield {action:'answer',crossSection:summary.calculation.crossSection};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
