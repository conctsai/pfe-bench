// Native geometry of the array optical lever. No target, RNG or thermal law.
export const METROLOGY=Object.freeze({
 pitchMinDeg:-30,pitchMaxDeg:30,pitchDefaultDeg:24,pitchPerTurnDeg:10,
 pitchReadDeg:.2,footRuleMinorMm:.5,footRuleReadMm:.1,
 ruleWidthMm:5,ruleThicknessMm:.08,ruleOffsetMm:4,laserSetbackMm:8,laserApertureMm:3,
});
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const finite=(v,name)=>{if(!Number.isFinite(v))throw Error('Invalid '+name);return v;};
export function receiverBasis(pitchDeg) {
 const p=finite(pitchDeg,'receiver pitch')*Math.PI/180,s=Math.sin(p),c=Math.cos(p);
 return {horizontal:[0,-1,0],up:[-s,0,c],down:[s,0,-c],normal:[-c,0,-s]};
}
// The source and zero trunnion stay fixed. Intersect the ALREADY REFLECTED
// physical ray with the pitched plane, then project on its engraved axis.
export function intersectReceiver(ray,zero,pitchDeg) {
 const basis=receiverBasis(pitchDeg),den=dot(ray.direction,basis.normal);
 if(Math.abs(den)<1e-10)throw Error('Ray parallel to receiving plane');
 const t=dot(sub(zero,ray.hit),basis.normal)/den;
 if(t<=0)throw Error('Receiving plane behind reflected ray');
 const spot=ray.hit.map((x,i)=>x+t*ray.direction[i]),relative=sub(spot,zero);
 const scaleMm=dot(relative,basis.down),acrossMm=dot(relative,basis.horizontal);
 if(Math.abs(acrossMm)>32)throw Error('Ray missed finite receiving ruler');
 return {...ray,spot,scaleMm,acrossMm,receiverBasis:basis};
}
export function receiverPoint(zero,pitchDeg,scaleMm,acrossMm=0) {
 const b=receiverBasis(pitchDeg);
 return zero.map((x,i)=>x+scaleMm*b.down[i]+acrossMm*b.horizontal[i]);
}
// Independent of the triangle's orientation or assumed symmetry. Inputs are
// native side readings; the result belongs in the human/reference reduction.
export function baselineFromSides({ABmm,ACmm,BCmm}) {
 for(const v of [ABmm,ACmm,BCmm])if(!(finite(v,'foot separation')>0))throw Error('Invalid foot triangle');
 const projection=(ACmm*ACmm+ABmm*ABmm-BCmm*BCmm)/(2*ABmm);
 const squared=ACmm*ACmm-projection*projection;
 if(squared<=0 || projection<0 || projection>ABmm)throw Error('Invalid foot triangle');
 return Math.sqrt(squared);
}
export function nativeOpticalReading(native) {
 return native.footSidesMm?{...native,baselineMm:baselineFromSides(native.footSidesMm)}:{...native};
}
// Three rulers along the actual C-A, C-B and A-B sides. Their calibrated
// origins and attached index positions reference foot CENTRES, not diameters.
export function footRuleGeometry(b,span) {
 const half=span/2,side=Math.hypot(b,half);
 return [
  {id:'AC',start:[-b,0,7.52],direction:[b/side,-half/side,0],outward:[-half/side,-b/side,0],lengthMm:side,minMm:-.8,maxMm:72},
  {id:'BC',start:[-b,0,7.52],direction:[b/side,half/side,0],outward:[-half/side,b/side,0],lengthMm:side,minMm:-.8,maxMm:72},
  {id:'AB',start:[0,-half,19.52],direction:[0,1,0],outward:[1,0,0],lengthMm:span,minMm:-4,maxMm:100},
 ];
}
export function metrologyViews(reading) {
 const r=nativeOpticalReading(reading),x=-430+r.distanceMm,z=50+r.L0mm-.35,p=r.receiverPitchDeg??0;
 const point=s=>receiverPoint([x,100,z],p,s);
 return {
  tripod:{horizontal:0,vertical:82,zoom:7.2,target:[-430-r.baselineMm/2,100,z+12]},
  ac:{horizontal:35,vertical:78,zoom:15,target:[-430-r.baselineMm/2-3.3,75,z+7.52]},
  bc:{horizontal:-35,vertical:78,zoom:15,target:[-430-r.baselineMm/2-3.3,125,z+7.52]},
  ab:{horizontal:90,vertical:82,zoom:9,target:[-426,100,z+19.52]},
  ruleZeros:{horizontal:0,vertical:82,zoom:24,target:[-430-r.baselineMm-3,100,z+7.52]},
  acIndex:{horizontal:35,vertical:82,zoom:24,target:[-433.3,52.7,z+7.52]},
  bcIndex:{horizontal:-35,vertical:82,zoom:24,target:[-433.3,147.3,z+7.52]},
  abIndex:{horizontal:90,vertical:82,zoom:24,target:[-426,145,z+19.52]},
  pitch:{horizontal:0,vertical:0,zoom:10,target:[x+9,37,z+9]},
  ruler:{horizontal:-90,vertical:-p,zoom:4.8,target:point(45)},
  spot:{horizontal:-90,vertical:-p,zoom:12,target:point(r.scaleMm)},
 };
}
