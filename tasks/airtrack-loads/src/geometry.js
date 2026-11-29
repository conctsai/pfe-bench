export const TRACK={pivot:[500,0,235],length:1000,stopLeft:30,stopRight:960,min:91.01,max:898.99};
export const SUPPORT_X=[80,920];
export const CART=[
 {size:[110,76,5],pos:[0,0,253.5],material:'steel'},
 {size:[110,4,28],pos:[0,-40,236],material:'blue'},
 {size:[110,4,28],pos:[0,40,236],material:'blue'},
 {size:[110,84,8],pos:[0,0,260],material:'blue'},
 {size:[100,60,15],pos:[0,0,271.5],material:'metal'},
 {size:[18,18,38],pos:[0,0,298],material:'metal'},
 {size:[8,8,25],pos:[49,0,291.5],material:'metal'},
 {size:[5,4,25],pos:[0,0,329.5],material:'steel'}
];
export const GATE=[
 {size:[70,128,8],pos:[0,0,204],material:'black'},
 {size:[16,12,190],pos:[0,-58,303],material:'blue'},
 {size:[16,12,190],pos:[0,58,303],material:'blue'},
 {size:[16,128,12],pos:[0,0,404],material:'blue'},
 {size:[18,12,20],pos:[0,-47,350],material:'black'},
 {size:[18,12,20],pos:[0,47,350],material:'black'}
];
export const FIXED=[
 {size:[1000,70,30],pos:[500,0,235],material:'metal',id:'rail'},
 {size:[12,90,50],pos:[30,0,256],material:'rubber',id:'left-stop'},
 {size:[12,90,50],pos:[960,0,256],material:'rubber',id:'right-stop'}
];
export function trackPoint(s,p){const t=s.slope*Math.PI/180,c=Math.cos(t),n=Math.sin(t),x=p[0]-500,z=p[2]-235;return [500+c*x-n*z,p[1],235+n*x+c*z];}
export const cartDrop=s=>s.air?0:-1;
export function ropeGeometry(s){
 const d=945-(s.x??140),h=20+cartDrop(s),radius=20,phi=Math.atan2(h,-d)-Math.acos(radius/Math.hypot(d,h)),straight=Math.sqrt(d*d+h*h-radius*radius),theta=s.slope*Math.PI/180,angle=theta+phi,path=straight+radius*angle,centre=trackPoint(s,[1000,0,280]);
 return {centre,angle,path,straight,ratio:Math.sin(phi),normalRatio:-Math.cos(phi),ratioDerivative:-1000*Math.cos(phi)**2/straight,hanger:[centre[0]+radius,0,centre[2]-(849+10*Math.PI-path)-26]};
}
export function hangerPoint(s){return ropeGeometry(s).hanger;}
