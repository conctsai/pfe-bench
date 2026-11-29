// Distances are mm. These limits define the metering barrel and its end stops.
export const FLUID={axisY:-125,axisZ:38,barrelStart:39,barrelEnd:115,
 pistonStart:51,travel:12,pistonLength:3,stemLength:31,
 valve:[-17,-109,33],waste:[-77,-106,21],exposure:[-164,-29,40]};
export const FLUID_FRONT={horizontal:18,vertical:29,zoom:1.83,target:[-18,-28,125]};
export const metering=s=>s.instrument.readout==='mechanical'?{bore:1.5,pitch:.8}:{bore:1.7,pitch:.6};
export const volumePerMillimetre=s=>Math.PI*metering(s).bore**2;
export const TAB={size:[4,6,4],origin:[28,-135,32]};
export const TAB_STOPS=[24,44].map(x=>({size:[4,8,6],pos:[x,-135,32]}));
export const VALVE={radius:3.2,portRadius:.6};
export const portOpen=f=>2*VALVE.radius*Math.sin((1-f.valve)*Math.PI/4)<2*VALVE.portRadius;
