import {wavelengthWidth} from './coherence.js';

const intensity=Array.from({length:256},(_,gray)=>gray<234?Math.max(0,2*(gray-24)/(234-gray)):0);

// Estimate local DC intensity from a low-pass spatial filter over several
// fringes. Keeping residual carrier power out of the denominator avoids
// biasing the slope near the bright end of a Lorentzian contrast scan.
export function contrastImage({gray,count,width}){
 const pixel=width/(count-1),center=Math.floor((count-1)/2);
 const radius=Math.round(8/pixel),filterRadius=Math.round(1.25/pixel);
 const weights=Array.from({length:2*radius+1},(_,i)=>Math.exp(-.5*((i-radius)*pixel/3)**2));
 const kernel=Array.from({length:2*filterRadius+1},(_,i)=>Math.exp(-.5*((i-filterRadius)*pixel/.42)**2));
 const kernelSum=kernel.reduce((a,b)=>a+b,0);
 let band=0,beam=0;
 for(let y=-radius;y<=radius;y++){
  const row=(center+y)*count+center;
  for(let x=-radius;x<=radius;x++){
   const i=row+x,w=weights[y+radius]*weights[x+radius];
   let dc=0;
   for(let j=-filterRadius;j<=filterRadius;j++)dc+=kernel[j+filterRadius]*intensity[gray[i+j]];
   dc/=kernelSum;
   band+=w*(intensity[gray[i]]-dc)**2;
   beam+=w*dc*dc;
  }
 }
 return beam>1e-4?band/beam:0;
}

// Log-squared visibility vs mirror displacement. Fit the origin and gain as
// nuisance parameters; the encoder zero and unknown photometric gain cancel.
export function estimateLinewidth(samples,profile,centerNm){
 if(!['gaussian','lorentzian'].includes(profile))throw Error('Invalid spectral profile');
 if(samples.length<7||samples.some(s=>!Number.isFinite(s.position)||!Number.isFinite(s.contrast)||s.contrast<0)){
  throw Error('Insufficient contrast observations');
 }
 const peak=Math.max(...samples.map(s=>s.contrast));
 if(peak<.04)throw Error('No clear interference fringes');
 const rows=samples.filter(s=>s.contrast>=peak*.09);
 if(rows.length<7||Math.min(...rows.map(s=>s.contrast))>.55*peak){
  throw Error('Contrast does not span enough of the decay');
 }
 const mean=fn=>rows.reduce((sum,s)=>sum+fn(s),0)/rows.length;
 const origin=mean(s=>s.position),x=s=>s.position-origin;
 const x2Mean=mean(s=>x(s)**2),yMean=mean(s=>Math.log(s.contrast));
 const q=s=>x(s)**2-x2Mean,y=s=>Math.log(s.contrast)-yMean;
 const xx=mean(s=>x(s)**2),xy=mean(s=>x(s)*y(s));
 if(xx<1e-8)throw Error('Insufficient travel');
 let slope=xy/xx,curvature=0;
 if(profile==='gaussian'){
  const xq=mean(s=>x(s)*q(s)),qq=mean(s=>q(s)**2),qy=mean(s=>q(s)*y(s));
  const determinant=xx*qq-xq*xq;
  if(determinant<1e-10)throw Error('Ill-conditioned contrast fit');
  slope=(qq*xy-xq*qy)/determinant;
  curvature=(xx*qy-xq*xy)/determinant;
  if(curvature>=0)throw Error('Contrast has no Gaussian envelope');
 }
 const variance=mean(s=>y(s)**2);
 const fitError=mean(s=>(y(s)-slope*x(s)-curvature*q(s))**2);
 const explained=1-fitError/variance;
 if(!(explained>=.97))throw Error('Poor contrast fit');
 const widthPerMm=profile==='gaussian'?Math.sqrt(-curvature*Math.LN2/2)/Math.PI:Math.abs(slope)/(4*Math.PI);
 return {widthNm:wavelengthWidth(centerNm,widthPerMm),widthPerMm,explained,used:rows.length,slope,curvature};
}
