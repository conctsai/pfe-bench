// Shared solid dimensions used by both the rendered frame and Rapier colliders.
export const FRAME_PARTS=[
 {size:[128,16,10],pos:[0,-40,40]},
 {size:[128,30,10],pos:[0,50,40]},
 {size:[12,82,10],pos:[-58,9,40]},
 {size:[12,82,10],pos:[58,9,40]},
];
export const STOP_PARTS=[-1,1].map(sign=>({size:[6,112,10],pos:[sign*87.01,9,45]}));
export const CELL_BOUND={radius:25,halfHeight:27,z:39};
export const OBJECTIVE_BOTTOM=82.5,SPLITTER_TOP=65+9.25/Math.sqrt(2);
