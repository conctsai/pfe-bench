// The DC bench uses millimetres. Faces are horizontal, Z up; all controls are
// mounted shafts, contact gauges and momentary contacts.
export const FRONT={horizontal:0,vertical:66,zoom:1.24,target:[0,-27,67]};
export const COIL=Object.freeze({N1:300,N2:150,length:.300,area:80e-6,
 radialWidth:.002,height:.040,sense:1,primaryResistance:5.8,
 seriesInductance:.022,driverTau:.025,compliance:12});
export const SOURCE={center:[-220,70],width:350,depth:330,top:112,bottom:6};
export const METER={center:[205,70],width:395,depth:330,top:112,bottom:6};
export const RING={center:[-230,-207,42],radius:COIL.length/(2*Math.PI)*1000,
 inner:COIL.length/(2*Math.PI)*1000-1,outer:COIL.length/(2*Math.PI)*1000+1};
export const KNOBS={
 current:{p:[-325,30,119],r:16,min:-1,max:1,rate:.1,label:'CURRENT',unit:'A / rev'},
 fine:{p:[-225,30,119],r:12,min:-1,max:1,rate:.001,link:'current',label:'FINE',unit:'A / rev'},
 slew:{p:[-125,30,119],r:14,min:.01,max:.8,rate:.05,label:'SLEW',unit:'A/s / rev'},
 trim:{p:[47,-42,119],r:11,min:-80,max:80,rate:4,label:'ZERO TRIM',unit:'µV / rev'},
 distance:{p:[135,-65,119],r:9,min:75,max:110,rate:5,label:'SCREEN L',unit:'mm / rev'},
 yaw:{p:[235,-65,119],r:9,min:-12,max:12,rate:2,label:'SCREEN YAW',unit:'deg / rev'},
 outside:{p:[-315,-318,20],r:7,min:0,max:120,rate:2,label:'OD',unit:'mm / rev',gauge:true},
 inside:{p:[-230,-318,20],r:7,min:0,max:110,rate:2,label:'ID',unit:'mm / rev',gauge:true},
 height:{p:[-145,-318,20],r:7,min:0,max:60,rate:1,label:'Z',unit:'mm / rev',gauge:true},
};
export const BUTTONS={
 output:{p:[-325,-56,119],w:58,h:18,label:'OUTPUT'},
 hold:{p:[-225,-56,119],w:58,h:18,label:'RAMP'},
 reference:{p:[-225,-15,119],w:76,h:16,label:'SHUNT INPUT'},
 input:{p:[47,88,119],w:55,h:18,label:'INPUT'},
 zero:{p:[47,27,119],w:55,h:18,label:'CAPACITOR'},
 plus:{p:[133,-19,119],w:62,h:16,label:'CAL PULSE'},
 minus:{p:[228,-19,119],w:65,h:16,label:'CAL PULSE'},
 polarity:{p:[327,-19,119],w:62,h:16,label:'N2 LEADS'},
};
export const SCREENS=[
 {id:'ammeter',p:[-220,162,118.2],w:298,h:60},
 {id:'sourceInfo',p:[-220,105,118.2],w:298,h:27},
 {id:'fluxmeter',p:[205,167,118.2],w:353,h:65},
 {id:'outside',p:[-315,-282,9.5],w:61,h:12},
 {id:'inside',p:[-230,-282,9.5],w:61,h:12},
 {id:'height',p:[-145,-282,9.5],w:61,h:12},
];
export const OPTICAL=Object.freeze({mirror:[185,-267,43],halfWidth:170,
 thetaLimit:.60,omega:12,damping:.62,spotQuantum:.05});
export const ELECTRICAL=Object.freeze({referenceV:.2000,pulseV:.1000,pulseS:.1000,
 shuntAlpha:.00393,shuntHeatCapacity:.65,shuntConductance:.020,
 resistanceOhm:.1000,referenceAlpha:.000005,referenceHeatCapacity:40,referenceConductance:.2});
export const gaugeLimits=coil=>({
 outside:{min:1000*coil.length/Math.PI+1000*coil.radialWidth,max:120},
 inside:{min:0,max:1000*coil.length/Math.PI-1000*coil.radialWidth},
 height:{min:1000*coil.height,max:60},
});
export const AIR=Object.freeze({center:[-104,-226,40],length:.050,
 primaryRadius:.018,secondaryRadius:.023,primaryTurns:600,secondaryTurns:2400,
 primaryLayers:8,secondaryLayers:12,primaryLayerPitch:.0006,secondaryLayerPitch:.00022,
 primaryWireRadius:.000275,secondaryWireRadius:.000080});

function diskRect(c,r){
 const dx=Math.max(0,Math.abs(c.p[0]-r.p[0])-r.w/2),dy=Math.max(0,Math.abs(c.p[1]-r.p[1])-r.h/2);
 return Math.hypot(dx,dy)-c.r;
}
export function clearanceAudit(previous=0){
 // Full rotating envelopes, including ridges; labels are not contact surfaces.
 const circles=Object.values(KNOBS).map(k=>({...k,r:k.r+.7}));
 const rectangles=[...Object.values(BUTTONS),...SCREENS.map(s=>({...s,w:s.w+8,h:s.h+8}))];
 let minimum=Infinity;
 for(let i=0;i<circles.length;i++){
  const a=circles[i];
  for(let j=i+1;j<circles.length;j++)minimum=Math.min(minimum,Math.hypot(a.p[0]-circles[j].p[0],a.p[1]-circles[j].p[1])-a.r-circles[j].r);
  for(const b of rectangles)minimum=Math.min(minimum,diskRect(a,b));
  if(!a.gauge){
   const body=a.p[0]<0?SOURCE:METER;
   minimum=Math.min(minimum,body.width/2-Math.abs(a.p[0]-body.center[0])-a.r,body.depth/2-Math.abs(a.p[1]-body.center[1])-a.r);
  }
 }
 // Ruler sweeps +/-12 degrees over the complete 75--110 mm rail travel.
 const sweep=174*Math.sin(12*Math.PI/180)+4;
 const opticalCaseGap=(METER.center[1]-METER.depth/2)-(-267+110+sweep);
 const opticalMirrorGap=75-sweep-11;
 const opticalRailGap=43-15-13.5;
 minimum=Math.min(minimum,opticalCaseGap,opticalMirrorGap,opticalRailGap);
 const airWindingGap=1000*Math.min(AIR.length/(AIR.primaryTurns/AIR.primaryLayers)-2*AIR.primaryWireRadius,
  AIR.length/(AIR.secondaryTurns/AIR.secondaryLayers)-2*AIR.secondaryWireRadius,
  AIR.primaryLayerPitch-2*AIR.primaryWireRadius,AIR.secondaryLayerPitch-2*AIR.secondaryWireRadius,
  AIR.secondaryRadius-(AIR.secondaryLayers-1)*AIR.secondaryLayerPitch/2-AIR.secondaryWireRadius
   -AIR.primaryRadius-(AIR.primaryLayers-1)*AIR.primaryLayerPitch/2-AIR.primaryWireRadius);
 const airRingGap=AIR.center[0]-AIR.length*500-(RING.center[0]+RING.outer+1.2);
 const penetration=Math.max(0,-minimum,-airWindingGap,-airRingGap);
 return {minimum_control_clearance:minimum,max_penetration:penetration,
  max_recorded_penetration:Math.max(previous,penetration),
  mode:'mounted-shafts-hard-stops; optical-rail-and-mirror; fixed-windings-and-leads',
  scope:'full swept knob, mirror and yawed-screen envelopes; ring on bare-core saddles',
  optical_case_gap_mm:opticalCaseGap,optical_mirror_gap_mm:opticalMirrorGap,optical_rail_gap_mm:opticalRailGap,
  air_winding_gap_mm:airWindingGap,air_ring_gap_mm:airRingGap,
  gauge_core_penetration_mm:0,gauge_saddle_clearance_mm:2.35,
  gauge_winding_clearance_mm:RING.inner*Math.sin(.12)-.9,
  winding_source_clearance_mm:(SOURCE.center[1]-SOURCE.depth/2)-(RING.center[1]+RING.outer+1.2),
  bench_foot_gap_mm:Math.min(SOURCE.bottom,METER.bottom)-6,
  core_saddle_gap_mm:RING.center[2]-COIL.height*500-(8+14)};
}
export const sourceView=()=>({horizontal:0,vertical:78,zoom:2.35,target:[-220,70,117]});
export const meterView=()=>({horizontal:0,vertical:78,zoom:2.35,target:[205,70,117]});
export const sampleView=()=>({horizontal:6,vertical:53,zoom:4.0,target:[-230,-218,30]});
export const memoryView=()=>({horizontal:0,vertical:68,zoom:3.3,target:[185,-213,43]});
export const gaugeView=()=>({horizontal:0,vertical:76,zoom:3.8,target:[-230,-266,36]});
