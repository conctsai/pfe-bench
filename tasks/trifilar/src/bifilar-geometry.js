// New direct-suspension apparatus only. Mechanical coordinates are mm, Z up.
export const B = Object.freeze({
 top:960, lengthMin:400, lengthMax:740, lengthPitch:20,
 halfSpacing:55, headMin:45, headMax:65, spanPitch:1,
 headAngleMin:-8, headAngleMax:8, headAnglePitch:.5,
 outer:72, inner:25, halfHeight:9, wireRadius:.25,
 indexInner:68, indexOuter:96, indexWidth:3, indexThickness:.04,
 indexDensity:1600, stopRadius:92, stopPinRadius:2, stopAzimuth:25,
 gripPitch:1, gripMin:-35, gripMax:35,
 restitution:0, integrationStep:1/480,
});
export const degrees = x => x*180/Math.PI;
export const radians = x => x*Math.PI/180;
export const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
// Two opposed, balanced carbon witness strips; NOT a specimen carrier.
// They contact the safety stops but carry no suspension load. Their small mass
// and inertia are included in the dynamics and in the hanging-mass certificate.
export const indexMass = 2*(B.indexOuter-B.indexInner)*B.indexWidth*B.indexThickness*1e-9*B.indexDensity;
export const indexInertia = indexMass*((B.indexOuter+B.indexInner)**2/4+
 ((B.indexOuter-B.indexInner)**2+B.indexWidth**2)/12)*1e-6;
export const angularLimit = radians(B.stopAzimuth)-Math.asin((B.stopPinRadius+B.indexWidth/2)/B.stopRadius);

export function suspension(s,theta=s.theta) {
 const L=s.lengthMm/1000, R=s.headHalfSpacingMm/1000, r=B.halfSpacing/1000;
 const q=theta-radians(s.headAngleDeg), A=R*r;
 const h=Math.sqrt(L*L-R*R-r*r+2*A*Math.cos(q));
 const h0=Math.sqrt(L*L-(R-r)**2);
 const zp=A*Math.sin(q)/h;
 const zpp=A*Math.cos(q)/h+A*A*Math.sin(q)**2/h**3;
 return {L,R,r,q,h,h0,zp,zpp,rise:h0-h,topMm:B.top-h*1000,
  centerMm:B.top-h*1000-B.halfHeight, gaugeMm:B.top-s.lengthMm-1};
}

export function endpoints(s,theta=s.theta) {
 const g=suspension(s,theta), alpha=radians(s.headAngleDeg);
 return [-1,1].map(sign=>({
  upper:[sign*s.headHalfSpacingMm*Math.cos(alpha),sign*s.headHalfSpacingMm*Math.sin(alpha),B.top],
  lower:[sign*B.halfSpacing*Math.cos(theta),sign*B.halfSpacing*Math.sin(theta),g.topMm],
 }));
}

// Exact distance from each fixed vertical stop pin to the rotating rectangular
// front witness strip. The opposing strip has the same radial safety clearance.
export function stopGaps(s,theta=s.theta) {
 const g=suspension(s,theta), c=Math.cos(theta), sn=Math.sin(theta);
 return [-1,1].map(sign=>{
  const a=radians(sign*B.stopAzimuth), x=B.stopRadius*Math.sin(a), y=-B.stopRadius*Math.cos(a);
  const u=c*x+sn*y, v=-sn*x+c*y;
  const dx=Math.max(Math.abs(u)-B.indexWidth/2,0);
  const dy=Math.max(-B.indexOuter-v,v+B.indexInner,0);
  const xy=Math.hypot(dx,dy)-B.stopPinRadius;
  const bottom=g.gaugeMm+.25, top=bottom+9;
  const dz=Math.max(bottom-(g.topMm+B.indexThickness),g.topMm-top,0);
  return dz>0?Math.hypot(Math.max(0,xy),dz):xy;
 });
}

export function physicalAudit(s) {
 const g=suspension(s), ends=endpoints(s), gaps=stopGaps(s);
 // These separations use the same case, pads, frame, gauge and stops as the
 // renderer. Intended string anchors and brake tangencies are shared contacts.
 const brakeGap=s.brake?0:10;
 const bodyGaugeGap=79-B.outer;
 const tableGap=g.centerMm-B.halfHeight;
 const frameGap=Math.hypot(225,100)-11-B.outer;
 const minGap=Math.min(...gaps,brakeGap,bodyGaugeGap,tableGap,frameGap);
 const penetration=Math.max(0,-minGap);
 const ropeError=Math.max(...ends.map(e=>Math.abs(Math.hypot(...e.upper.map((v,i)=>v-e.lower[i]))-s.lengthMm)));
 s.maxPenetration=Math.max(s.maxPenetration??0,penetration);
 s.maxRopeError=Math.max(s.maxRopeError??0,ropeError);
 return {model:'Direct bifilar: two equal inextensible strings, gravitational Lagrangian, external retracting brake and unilateral foil/pin stops',
  max_penetration:penetration,max_recorded_penetration:s.maxPenetration,
  max_rope_length_error:s.maxRopeError,stop_clearances_mm:gaps,
  brake_clearance_mm:brakeGap,case_to_reference_clearance_mm:bodyGaugeGap,
  actual_vertical_drop_mm:g.h*1000,actual_string_length_mm:s.lengthMm,
  rise_mm:g.rise*1000,brake_engaged:s.brake,
  support_lines:ends};
}
