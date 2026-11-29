// Constant-head overflow bench. Dimensions are mm, Z up; hydraulics use SI.
// Deliberately separate from both released layouts.
export const CH = Object.freeze({
 g:9.80665,rho:998.2,holeMm:5,areaM2:.014,
 tank:[250,70],innerWidth:140,innerDepth:100,nozzle:[324,70,300],
 headMaxMm:320,crestMm:240,weirWidthMm:80,weirCd:.62,
 feedMaxMlS:100,feedPitchMlS:10,gatePitch:.25,
 headResolutionMm:.1,massResolutionG:.1,timeResolutionS:.01,
 coefficientTolerance:.015,
 capture:{center:[624,70],rimZ:200,width:210,depth:145,throatZ:170},
 // Fixed, separately drained apron catches low jets that miss the funnel.
 // Its right edge stops short of the weighed branch's open spout.
 waste:{leftX:455,rightX:594,frontY:35,backY:135,rightZ:118,slope:.02,thickness:1},
 splitter:{center:[624,70,148],innerSize:[62,60,44],vaneSize:[36,50,2],angleDeg:35},
 receiver:{center:[601,70],width:210,depth:145,floorZ:30,rimZ:110,spoutZ:120,spoutMm:10,dryG:420},
 // Transit through the wet funnel is a finite plug-flow approximation.
 funnelTransitS:.08,
 gate:[373,-40,267],feed:[147,-30,68],diverter:[624,20,148],
 console:{center:[912,-125,45],size:[290,210,86],screen:[912,-96,89.3]},
 plate:[479,-151,1.2],platform:{z:24,size:[220,155,4]},loadCell:{z:26.5,height:1,radius:10},
 buttonIds:['pump','reset','tare','empty'],buttonX:[827,882,937,992],buttonY:-198,
 base:{center:[580,25,-8],size:[1120,520,16]}
});
export const CH_FRONT = Object.freeze({horizontal:12,vertical:24,zoom:.88,target:[553,40,302]});
export const chHoleArea=()=>Math.PI*(CH.holeMm/2000)**2;
export const chCapacityM3=()=>CH.receiver.width*CH.receiver.depth*(CH.receiver.rimZ-CH.receiver.floorZ)*1e-9;
// Free fall to the receiving water surface (or dry floor). The level changes
// negligibly within one drop; its emission-time value determines the parcel.
export const chDropS=(catchM3=0)=>{
 const R=CH.receiver,level=R.floorZ+catchM3/(R.width*R.depth*1e-9);
 return Math.sqrt(2*Math.max(0,R.spoutZ-level)/1000/CH.g);
};
export const chBlade=gate=>({center:[CH.nozzle[0]+.7,CH.nozzle[1],CH.nozzle[2]+4.5+gate*CH.holeMm],size:[1.2,CH.holeMm+5,CH.holeMm+9]});
export function chReceiverSolids() {
 const R=CH.receiver,[x,y]=R.center,z=(R.floorZ+R.rimZ)/2,h=R.rimZ-R.floorZ;
 const parts={platform:{center:[x,y,CH.platform.z],size:CH.platform.size},floor:{center:[x,y,R.floorZ-1.5],size:[216,151,3]}};
 for(const side of [-1,1]) {
  parts['side'+side]={center:[x+side*106.5,y,z],size:[3,145,h]};
  parts['wall'+side]={center:[x,y+side*74,z],size:[216,3,h]};
  parts['rimX'+side]={center:[x+side*107.5,y,R.rimZ-2],size:[5,155,4]};
  parts['rimY'+side]={center:[x,y+side*75,R.rimZ-2],size:[220,5,4]};
 }
 return parts;
}
