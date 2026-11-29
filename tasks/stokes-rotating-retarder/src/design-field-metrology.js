// Calibrated angular/cell response, using only values printed on the plaque
// and the current native CCD u/v, closing angle and exposure travel.
const rad=x=>x*Math.PI/180;
export function fieldDesignRow(frame,cal){
 const D=cal.diattenuator;
 if(Math.abs(D.axisOffset-45)>1e-8||Math.abs(D.phase)>1e-8)throw Error('Unexpected D calibration');
 if(!Number.isFinite(frame.u)||!Number.isFinite(frame.v))throw Error('Read the selected CCD coordinates');
 const a=(D.parallel+D.perpendicular)/2,b=(D.parallel-D.perpendicular)/2,g=Math.sqrt(D.parallel*D.perpendicular),l=1/cal.extinction;
 const pitch=cal.pupil.width/cal.pupil.cells,M=cal.pupil.magnification,beam=cal.beam;
 const normalizer=Math.PI*beam.waist**2/2*(1-Math.exp(-2*beam.radius**2/beam.waist**2));
 const samples=[];
 for(let iy=0;iy<4;iy++)for(let ix=0;ix<4;ix++){
  const u=(frame.u+((ix+.5)/4-.5)*pitch)/M,v=(frame.v+((iy+.5)/4-.5)*pitch)/M;
  const r2=(u-beam.u)**2+(v-beam.v)**2;
  const weight=r2<=beam.radius**2?Math.exp(-2*r2/beam.waist**2)*pitch*pitch/(16*normalizer):0;
  samples.push({u,v,weight});
 }
 const W=samples.reduce((x,p)=>x+p.weight,0),row=[0,0,0,0];
 const n=Math.abs(frame.travel)<1e-10?1:96;
 for(let k=0;k<n;k++){
  const alpha=rad(frame.endAngle-frame.travel+(k+.5)/n*frame.travel-cal.plateZero);
  const c=Math.cos(2*alpha),s=Math.sin(2*alpha),d=2*(alpha-rad(cal.analyzerAxis)),C=Math.cos(d),S=Math.sin(d);
  let wc=0,ws=0;
  for(const p of samples){const delta=rad(cal.retardance+cal.field.gradient*(p.u*Math.cos(alpha)+p.v*Math.sin(alpha)));
   wc+=p.weight*Math.cos(delta);ws+=p.weight*Math.sin(delta);}
  row[0]+=((1+l)*a*W-(1-l)*b*S*wc)/(2*n);
  row[1]+=(-(1+l)*b*s*W+(1-l)*(g*C*c*W+a*S*s*wc))/(2*n);
  row[2]+=((1+l)*b*c*W+(1-l)*(g*C*s*W-a*S*c*wc))/(2*n);
  row[3]+=(1-l)*g*S*ws/(2*n);
 }
 return row;
}
