import {referenceTools} from '../shared/bench-metrology.js';
import {G,carrierLimits} from './geometry.js';
import {balanceView,plateView,recorderView} from './render.js';

// This reducer accepts only raw sampled positions, times, encoder values and
// engraved standards. Every arithmetic operation below has a calculator trace.
export function reduceDynamics(rows,c,arithmetic=[]){
 const calc=(expression,value,cols={})=>{arithmetic.push({expression,...cols,value});return value;};
 const h=rows[1].t-rows[0].t,mm=rows.map(r=>r.s);
 const theta=calc(`atan(x/${c.L_mm})/2`,mm.map(v=>Math.atan(v/c.L_mm)/2),{x:mm});
 const d2=theta.slice(1,-1).map((v,i)=>(theta[i]-2*v+theta[i+2])/(h*h));
 calc(`diff(diff(x))/${h*h}`,d2,{x:theta});
 const dd=d2.slice(1,-1).map((v,i)=>v-(d2[i]-2*v+d2[i+2])/12);
 calc('y-diff(diff(x))/12',dd,{x:d2,y:d2.slice(1,-1)});
 const d1=theta.slice(1,-1).map((_,i)=>(theta[i+2]-theta[i])/(2*h));
 calc(`mid(diff(x))/${h}`,d1,{x:theta});
 const omega=d1.slice(1,-1).map((v,i)=>v-(d1[i]-2*v+d1[i+2])/6);
 calc('y-diff(diff(x))/6',omega,{x:d1,y:d1.slice(1,-1)});
 const use=[];for(let i=2;i<rows.length-2;i++)if(!rows.slice(i-2,i+3).some(r=>Math.abs(r.phi-rows[i].phi)>.001))use.push(i);
 const a=c.a_mm/1000,R=Math.hypot(c.a_mm,c.b_mm)/1000;
 const angles=use.map(i=>theta[i]),phis=use.map(i=>rows[i].phi*Math.PI/180);
 const f=angles.map((t,i)=>2*c.G*c.m_kg*a*R*Math.sin(phis[i]-t)*(1/(a*a+R*R-2*a*R*Math.cos(phis[i]-t))**1.5-1/(a*a+R*R+2*a*R*Math.cos(phis[i]-t))**1.5));
 const expression=`2*${c.G}*${c.m_kg}*${a}*${R}*sin(y-x)*(1/(${a*a+R*R}-2*${a}*${R}*cos(y-x))^1.5-1/(${a*a+R*R}+2*${a}*${R}*cos(y-x))^1.5)`;
 calc(expression,f,{x:angles,y:phis});
 const X=[f.map(v=>v*1e11),angles.map(v=>-v*1000),use.map(i=>-omega[i-2]*1e5),use.map(()=>1),use.map(i=>rows[i].t/1000)];
 const Y=use.map(i=>c.I_kg_m2*dd[i-2]*1e11);
 const M=Array.from({length:5},()=>Array(6).fill(0));
 for(let i=0;i<5;i++){
  for(let j=i;j<5;j++){const v=calc('sum(x*y)',X[i].reduce((s,x,k)=>s+x*X[j][k],0),{x:X[i],y:X[j]});M[i][j]=v;M[j][i]=v;}
  M[i][5]=calc('sum(x*y)',X[i].reduce((s,x,k)=>s+x*Y[k],0),{x:X[i],y:Y});
 }
 // Calculator supports numeric columns, so each row operation is one call.
 for(let k=0;k<5;k++){
  let pivot=k;for(let i=k+1;i<5;i++)if(Math.abs(M[i][k])>Math.abs(M[pivot][k]))pivot=i;
  [M[k],M[pivot]]=[M[pivot],M[k]];const scale=M[k][k];
  if(Math.abs(scale)<1e-12)throw Error('Insufficient independent experimental conditions');
  M[k]=calc(`x/${scale}`,M[k].map(v=>v/scale),{x:M[k]});
  for(let i=0;i<5;i++)if(i!==k){const factor=M[i][k];M[i]=calc(`y-${factor}*x`,M[i].map((v,j)=>v-factor*M[k][j]),{x:M[k],y:M[i]});}
 }
 const coefficients=M.map(r=>r[5]);
 return {mass:coefficients[0],coefficients,sampledRows:rows.length,usedRows:use.length,model:'I thetaDD = M F(theta,phi) - kappa theta - damping thetaD + constant torque + linear drift torque'};
}
export function createPolicy(state,renderer,view,readDisplay){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);summary.arithmetic=[];
 function* photo(name,caption,pose){yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* actions(){
  note('overview','Torsion balance, gravitational ball, position of light spot, and independent time readings.',false);
  yield* photo('structure','Checking the gap between the moving spherical object and the wind shield.',balanceView(state));
  yield* photo('standards','Recording the geometry and inertia specifications of the instrument.',plateView(state));const c=readDisplay().calibration;
  yield front();yield camera.hit('record','press');yield* turnTo('source',Math.round(carrierLimits(state.variant)[0]*100)/100,()=>readDisplay().carrier_deg,G.carrierPitch);
  yield* photo('sample','Frame-by-frame reading of original time, position, and ball orientation angle.',recorderView(state));
  const t0=readDisplay().time_s,rows=[];
  for(let i=0;i<=80;i++){
   if(i){
    if([20,40,60].includes(i)){
     const before=readDisplay().time_s;
     yield front();yield* turnTo('source',Math.round(carrierLimits(state.variant)[i===40?0:1]*100)/100,()=>readDisplay().carrier_deg,G.carrierPitch);
     yield* photo('switch-'+i,'Change the ball orientation and continue collecting the original dynamic readings.',recorderView(state));
     const spent=readDisplay().time_s-before;yield wait(15-spent);
    }else yield wait(15);
   }
   const r=readDisplay();rows.push({t:r.time_s-t0,s:r.s_mm,phi:r.carrier_deg});
  }
  summary.readings=rows;summary.calculation=reduceDynamics(rows,c,summary.arithmetic);
  summary.publicCallsIncludingArithmetic=state.action_index+2+summary.arithmetic.length;
  note('answer','Mass of one attracting sphere = '+summary.calculation.mass.toFixed(4)+' kg.',true,5);
  yield {action:'answer',mass:summary.calculation.mass};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
