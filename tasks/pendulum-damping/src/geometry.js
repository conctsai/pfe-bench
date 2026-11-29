// Shared millimetre dimensions for rendering and collider construction.
export const PIVOT=[0,0,1000];
export const TIMER_X=310;
export const DAMPING_TIMER_X=430;
export const DAMPING_TIMER_Y=-256;
export const FIXTURES=[
 {id:'table',size:[1200,650,24],position:[0,40,-12],material:'bench'},
 {id:'backboard',size:[1100,12,1080],position:[0,160,540],material:'white'},
 {id:'leftPost',size:[25,35,1060],position:[-480,105,530],material:'blue'},
 {id:'rightPost',size:[25,35,1060],position:[480,105,530],material:'blue'},
 {id:'topBeam',size:[990,45,35],position:[0,105,1040],material:'blue'},
 {id:'arm',size:[25,125,25],position:[0,48,1025],material:'metal'},
 {id:'pivotShaft',type:'cylinder',axis:'z',radius:6,halfLength:12,position:[0,0,1012],material:'steel'},
 {id:'pivotCollar',type:'annulus',axis:'z',innerRadius:3,radius:6,halfLength:3,position:[0,0,1000],material:'steel'},
 {id:'ruler',size:[40,1,1040],position:[-85,153.5,520],material:'white'},
 ...[-480,480].flatMap(x=>[55,1020].map(z=>({id:`bolt:${x}:${z}`,type:'cylinder',radius:5,halfLength:.55,position:[x,86,z],collisionOnly:true}))),
 {id:'timer',size:[172,50,174],position:[TIMER_X,-35,400],material:'black'},
 {id:'timerStand',size:[18,25,315],position:[TIMER_X,-10,157.5],material:'metal'},
 {id:'timerFoot',size:[150,115,10],position:[TIMER_X,-10,5],material:'black'},
 {id:'timerFace',type:'cylinder',radius:75,halfLength:2.5,position:[TIMER_X,-62,412],collisionOnly:true},
 {id:'timerStart',type:'cylinder',radius:10,halfLength:3,position:[TIMER_X-40,-64,335],collisionOnly:true},
 {id:'timerReset',type:'cylinder',radius:10,halfLength:3,position:[TIMER_X+40,-64,335],collisionOnly:true}
];

export const DAMPING_FIXTURES=FIXTURES.map(f=>f.id.startsWith('timer')
 ? {...f,position:[f.position[0]+DAMPING_TIMER_X-TIMER_X,f.position[1]-195,f.position[2]]}:f);
