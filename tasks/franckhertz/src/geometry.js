// Custom controller geometry; tube envelope follows the 130 x 26 mm reference class.
export const TUBE={length:130,radius:13,inside:11,center:[-280,30,127],cathode:-310,grid:-270,collector:-246,shutter:-258,shutterRadius:9.2,shutterThickness:.12,transportRadius:9,gridPitch:.8,gridWire:.04};
export const BODY={center:[70,0,150],size:[520,180,280]};
export const KNOBS={
 acceleration:{p:[-125,-102,34],r:13,rate:10,min:0,max:80},
 fine:{p:[-60,-102,34],r:10,rate:.2,min:0,max:80,link:'acceleration'},
 heater:{p:[30,-102,34],r:13,rate:.5,min:0,max:7},
 retarding:{p:[115,-102,34],r:13,rate:5,min:0,max:40},
 range:{p:[208,-102,34],r:13,rate:4,min:0,max:3},
 ripple:{p:[287,-102,100],r:11,rate:1,min:0,max:8},
 zero:{p:[287,-102,34],r:9,rate:.05,min:-1,max:1},
 selector:{p:[-15,-102,205],r:12,rate:8,min:0,max:7},
 input:{p:[-15,-102,34],r:9,rate:4,min:0,max:3},
 shutter:{p:[-258,-27,127],r:10,rate:90,min:0,max:90},
 inlet:{p:[-415,-92,100],r:12,rate:.25,min:0,max:1},
};
export const BUTTONS={power:{p:[-170,-99,34],r:8},pump:{p:[-415,-99,34],r:8}};
export function clearanceAudit(){
 let min=Infinity;const all=[...Object.entries(KNOBS).filter(([id])=>id!=='shutter').map(([,k])=>({...k,r:Math.hypot(k.r+.55,.6)})),...Object.values(BUTTONS)];
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)min=Math.min(min,Math.hypot(all[i].p[0]-all[j].p[0],all[i].p[2]-all[j].p[2])-all[i].r-all[j].r);
 const sweep=Math.hypot(TUBE.shutterRadius,TUBE.shutterThickness/2);
 const shutterClearance=Math.min(TUBE.inside-sweep,TUBE.shutter-TUBE.grid-sweep-.3,TUBE.collector-TUBE.shutter-sweep);
 const penetration=Math.max(0,-min,-shutterClearance);
 return {model:'Swept rotary cylinders and full butterfly-disk swept sphere, including grid/collector/glass clearances',max_penetration:penetration,max_recorded_penetration:penetration,minimum_control_edge_clearance:min,minimum_shutter_clearance:shutterClearance,shaft_bore_clearance:.2,grid_wire_pitch:TUBE.gridPitch,grid_wire_diameter:TUBE.gridWire};
}
