export const AXIS={x:650,y:40,z:92};
export const TRAVEL=[26,65];
export const LEAD=3;
export const BEARING={length:20,width:74,height:14,z:35};
export const RAILS={offset:27,radius:3,screw:2.5,clearance:.15};
export const STOP_LENGTH=6;
export const STOP_CENTRES=[
 AXIS.x+TRAVEL[0]-BEARING.length/2-STOP_LENGTH/2,
 AXIS.x+TRAVEL[1]+BEARING.length/2+STOP_LENGTH/2
];
export const FRONT={horizontal:15,vertical:21,zoom:1.8,target:[570,-14,95]};
export const DISPLAY=[443,-118.1,144];
export const SOURCE_DISPLAY=[457,-111.1,48];
export const DRIVE=[747,AXIS.y,BEARING.z];
export const CABLE_TERMINALS={
 primary:[[582,-134,14],[625,-87,13]],
 secondary:[[638,-88,11],[644,-86,11]]
};
