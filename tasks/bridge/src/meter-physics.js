import {MB} from './meter-geometry.js';
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const nearest=(v,q)=>Math.round(v/q)*q;
const areaM2=Math.PI*(MB.wireDiameterMm/2000)**2;
export const wireOhmAt20=MB.resistivityOhmM*(MB.lengthMm/1000)/areaM2;
export const thermalCapacity=areaM2*(MB.lengthMm/1000)*MB.densityKgM3*MB.heatCapacityJKgK;
export const thermalConductance=MB.convectionWM2K*Math.PI*(MB.wireDiameterMm/1000)*(MB.lengthMm/1000);

// A--Rx--C--S--B and A--wire(l)--J--wire(L-l)--B. G connects C to J.
// Solve both LOADED junctions, not an ideal voltage difference used as a meter.
export function solveMeterCircuit({lengthMm,unknownOhm,voltageV,detectorOhm=MB.coilOhm,closed=true,temperatureK=MB.ambientK}) {
 const fraction=lengthMm/MB.lengthMm;
 const rw=wireOhmAt20*(1+MB.alphaPerK*(temperatureK-MB.ambientK));
 const wireLeft=rw*fraction,wireRight=rw*(1-fraction);
 const leftOhm=wireLeft+MB.endOhm[0],rightOhm=wireRight+MB.endOhm[1];
 const rx=unknownOhm+MB.unknownLeadOhm,rs=MB.standardOhm+MB.standardLeadOhm;
 const g=closed?1/detectorOhm:0;
 const a=1/rx+1/rs+g,b=-g,d=1/leftOhm+1/rightOhm+g;
 const u=voltageV/rx,v=voltageV/leftOhm,det=a*d-b*b;
 const nodeC=(u*d-b*v)/det,nodeJ=(a*v-b*u)/det;
 const currentA=(nodeC-nodeJ)*g;
 const unknownA=(voltageV-nodeC)/rx,standardA=nodeC/rs;
 const wireLeftA=(voltageV-nodeJ)/leftOhm,wireRightA=nodeJ/rightOhm;
 const inputA=unknownA+wireLeftA;
 const wirePowerW=wireLeftA**2*wireLeft+wireRightA**2*wireRight;
 const dissipationW=unknownA**2*rx+standardA**2*rs+wireLeftA**2*leftOhm+wireRightA**2*rightOhm+(closed?currentA**2*detectorOhm:0);
 return {nodeC,nodeJ,currentA,inputA,wireLeftA,wireRightA,wirePowerW,leftOhm,rightOhm,
  kcl:[-unknownA+standardA+currentA,-wireLeftA+wireRightA-currentA],
  powerResidualW:voltageV*inputA-dissipationW};
}
export function contactState(s) {
 const forceN=MB.contactSpringNPerMm*Math.max(0,-s.plungerMm);
 return {gapMm:Math.max(0,s.plungerMm),forceN,closed:forceN>=.01,
  resistanceOhm:forceN>=.01?.12+.03/Math.sqrt(forceN):null};
}
export function detectorCircuit(s,device,voltageV=s.sourceVoltageV) {
 const contact=contactState(s);
 return solveMeterCircuit({lengthMm:s.positionMm,unknownOhm:device.unknownOhm,
  voltageV,temperatureK:s.wireTemperatureK,closed:contact.closed,
  detectorOhm:MB.coilOhm+(s.protected?MB.protectionOhm:0)+(contact.closed?contact.resistanceOhm:0)});
}
export function displayReading(s) {
 return {lengthMm:nearest(s.positionMm,MB.lengthResolutionMm),totalLengthMm:MB.lengthMm,
  standardOhm:MB.standardOhm,galvanometerUA:nearest(s.angleRad/MB.fullScaleAngle*MB.fullScaleUA,MB.meterResolutionUA),
  overload:Math.abs(s.angleRad)>MB.fullScaleAngle,power:s.power,protected:s.protected,
  contact:contactState(s).closed,probeRaised:s.plungerMm>=MB.probeUpMm-.03,
  traveling:Math.abs(s.velocityMmS)>.08||Math.abs(s.commandMm-s.positionMm)>.02};
}

// The handwheel requests rack travel. A force-limited assisted lead screw drives
// an inertial, viscously damped carriage; no null-sensing or resistance feedback.
// Drive winding, vernier, probe and electrical split share actual positionMm.
// The separate handwheel encoder shafts indicate accepted input setpoints.
export function advanceMeter(s,device,seconds) {
 const stiffness=MB.inertiaKgM2*MB.naturalFrequency**2;
 const damping=2*MB.dampingRatio*MB.inertiaKgM2*MB.naturalFrequency;
 const torquePerAmp=stiffness*MB.fullScaleAngle/(MB.fullScaleUA*1e-6);
 for(let elapsed=0;elapsed<seconds-1e-12;) {
  const dt=Math.min(1/960,seconds-elapsed);
  const before=s.positionMm;
  if(s.plungerMm>=MB.probeUpMm-.03&&!s.jockeyDown) {
   const drive=clamp(MB.driveStiffnessNM*(s.commandMm-s.positionMm)/1000,-MB.driveForceN,MB.driveForceN);
   const acceleration=(drive-MB.driveDampingNSM*s.velocityMmS/1000)/MB.carriageMassKg*1000;
   s.velocityMmS+=acceleration*dt;s.positionMm+=s.velocityMmS*dt;
   if(s.positionMm<MB.travelMinMm){s.positionMm=MB.travelMinMm;s.velocityMmS=Math.max(0,s.velocityMmS);}
   if(s.positionMm>MB.travelMaxMm){s.positionMm=MB.travelMaxMm;s.velocityMmS=Math.min(0,s.velocityMmS);}
  } else s.velocityMmS=0; // The probe cam engages the rack brake before contact.
  const moved=s.positionMm-before;
  s.winding[s.driveMode]+=moved/(s.driveMode==='fine'?MB.finePitchMm:MB.traversePitchMm);
  const qTarget=s.jockeyDown?-MB.probeOvertravelMm:MB.probeUpMm;
  const qAccel=(MB.probeStiffnessNM*(qTarget-s.plungerMm)-MB.probeDampingNSM*s.plungerVelocityMmS)/MB.probeMassKg;
  s.plungerVelocityMmS+=qAccel*dt;s.plungerMm+=s.plungerVelocityMmS*dt;
  s.plungerMm=clamp(s.plungerMm,-MB.probeOvertravelMm,MB.probeUpMm);
  // Linear network conductance gives an exact RC update within this substep.
  const unit=detectorCircuit(s,device,1),conductance=1/MB.sourceOhm+unit.inputA;
  const emf=s.power?device.emfV:0,equilibrium=emf/MB.sourceOhm/conductance;
  s.sourceVoltageV=equilibrium+(s.sourceVoltageV-equilibrium)*Math.exp(-dt*conductance/MB.capacitorF);
  const circuit=detectorCircuit(s,device);
  s.wireTemperatureK+=(circuit.wirePowerW-thermalConductance*(s.wireTemperatureK-MB.ambientK))/thermalCapacity*dt;
  const rest=(device.zeroError+s.zeroAdjust)*MB.fullScaleAngle;
  const acceleration=(torquePerAmp*circuit.currentA-stiffness*(s.angleRad-rest)-damping*s.angularVelocity)/MB.inertiaKgM2;
  s.angularVelocity+=acceleration*dt;s.angleRad+=s.angularVelocity*dt;
  const limit=MB.needleLimit*MB.fullScaleAngle;
  if(s.angleRad>limit){s.angleRad=limit;s.angularVelocity=Math.min(0,s.angularVelocity);}
  if(s.angleRad< -limit){s.angleRad=-limit;s.angularVelocity=Math.max(0,s.angularVelocity);}
  s.maxKclResidualA=Math.max(s.maxKclResidualA,...circuit.kcl.map(Math.abs));
  s.maxPowerResidualW=Math.max(s.maxPowerResidualW,Math.abs(circuit.powerResidualW));
  elapsed+=dt;
 }
 s.time+=seconds;
}
