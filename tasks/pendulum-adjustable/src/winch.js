// Single-layer grooved reel. Dimensions are millimetres; no target g enters here.
export const WINCH={center:[15,0,1060],radius:15,pitch:2.2,feedStart:-5,minLength:400,maxLength:800,maxSpeed:20,acceleration:40,maxTension:12};
const helix=Math.hypot(WINCH.radius,WINCH.pitch/(2*Math.PI));
export const feedY=a=>WINCH.feedStart+WINCH.pitch*a/(2*Math.PI);
export const guideLength=a=>Math.hypot(60,feedY(a));
export const payout=a=>WINCH.maxLength+guideLength(0)-guideLength(a)-helix*a;
export function reelAngle(length){let lo=0,hi=40;for(let i=0;i<50;i++){const m=(lo+hi)/2;if(payout(m)>length)lo=m;else hi=m;}return (lo+hi)/2;}
export const maxAngle=reelAngle(WINCH.minLength);
export const REEL_PARTS=[
 {id:'forkRail',size:[8,125,8],position:[42,46,1021],material:'blue'},
 ...[-13,13].map(y=>({id:'bearingBase'+y,size:[50,6,6],position:[20,y,1021],material:'metal'})),
 ...[-13,13].map(y=>({id:'bearingPost'+y,size:[6,6,30],position:[15,y,1039],material:'metal'})),
 ...[-13,13].map(y=>({id:'bearing'+y,type:'annulus',axis:'y',innerRadius:2.6,radius:6,halfLength:3,position:[15,y,1060],material:'steel'})),
 {id:'shaft',type:'cylinder',radius:2.5,halfLength:35,position:[15,10,1060],material:'steel'},
 {id:'motor',type:'cylinder',radius:12,halfLength:13,position:[15,32,1060],material:'black'},
 {id:'reelCore',type:'annulus',axis:'y',innerRadius:2.6,radius:14.6,halfLength:8,position:[15,0,1060],material:'metal'},
 ...[-9,9].map(y=>({id:'flange'+y,type:'annulus',axis:'y',innerRadius:2.6,radius:18,halfLength:1,position:[15,y,1060],material:'metal'})),
 // The open eye attaches below the rear fork; no solid arm crosses its bore.
 {id:'guideMount',size:[26,22,6],position:[0,17,1004],material:'metal'},
 {id:'guideBridge',size:[6,95,6],position:[-10,60,1004],material:'metal'},
 {id:'guideStem',size:[6,8,25],position:[-10,105,1015],material:'metal'},
 {id:'guide',type:'annulus',axis:'z',innerRadius:3,radius:6,halfLength:3,position:[0,0,1003],material:'steel'},
 {id:'controller',size:[82,42,86],position:[-130,0,940],material:'black'},
 {id:'controllerPost',size:[7,100,7],position:[-130,65,940],material:'metal'},
 {id:'speedKnob',type:'cylinder',radius:12,halfLength:6,position:[-130,-28,943],collisionOnly:true}
];
// Rapier 0.19.3 exposes this rope limit only via its raw joint set. Keep the
// compatibility assumption local and fail early instead of replacing joints.
export function ropeLengthSetter(R,world,joint){
 if(R.version()!=='0.19.3'||!world.impulseJoints.raw.jointLimitsEnabled(joint.handle,0))throw Error('Unsupported adjustable rope binding');
 const handle=joint.handle;return mm=>{world.impulseJoints.raw.jointSetLimits(handle,0,0,mm/1000);if(joint.handle!==handle)throw Error('Rope joint was replaced');};
}
export function reelVertices(angle){
 const n=Math.max(2,Math.ceil(angle*24));return Array.from({length:n+1},(_,i)=>{const t=angle*i/n;return [15+15*Math.cos(Math.PI+t-angle),feedY(t),1060+15*Math.sin(Math.PI+t-angle)];});
}
