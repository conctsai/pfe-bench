export const G={center:[-180,0],width:360,height:280,surface:24.2,tipRadius:.7};
export const FIXTURES=[
 {id:'table',size:[920,640,24],position:[0,25,-20],material:'bench'},
 {id:'board',size:[420,330,24],position:[-180,0,10],material:'wood'},
 {id:'backing',size:[380,300,2],position:[-180,0,23],material:'white'},
 {id:'sheet',size:[360,280,.2],position:[-180,0,24.1],material:'sheet'},
 {id:'meter',size:[220,190,64],position:[205,-80,30],material:'green'},
 {id:'source',size:[220,138,50],position:[205,161,23],material:'black'},
];
export const CONTROL_SOLIDS=[
 {id:'meter:face',type:'box',size:[194,116,7],position:[205,-55,65.5]},
 {id:'source:face',type:'box',size:[204,122,2.4],position:[205,161,49.2]},
 {id:'source:voltage',type:'cylinder',radius:19,length:9.6,position:[205,114,55.1]},
 {id:'source:power',type:'cylinder',radius:8,length:7,position:[125,121,53]},
 {id:'source:reverse',type:'cylinder',radius:8,length:7,position:[285,121,53]},
 {id:'meter:zero',type:'cylinder',radius:12,length:9.6,position:[205,-147,67.1]},
 {id:'meter:power',type:'cylinder',radius:8,length:7,position:[135,-147,67]},
 {id:'meter:short',type:'cylinder',radius:8,length:7,position:[275,-147,67]},
];
export const PROBE=[
 {id:'tip',type:'ball',radius:.7,position:[0,0,.7],material:'brass'},
 {id:'sleeve',type:'cylinder',radius:1.3,length:28.6,position:[0,0,15.7],material:'white'},
 {id:'neck',type:'cylinder',radius:3,length:7,position:[0,0,33.5],material:'black'},
 {id:'grip',type:'cylinder',radius:5.2,length:44,position:[0,0,59],material:'blue'},
 {id:'cap',type:'cylinder',radius:5.5,length:6,position:[0,0,84],material:'black'},
 {id:'port',type:'cylinder',radius:2,length:4,position:[0,0,89],material:'rubber'},
];
export function insideElectrode(e,x,y){return e.kind==='disk'?(x-e.x)**2+(y-e.y)**2<=e.radius**2:Math.abs(x-e.x)<=e.width/2&&Math.abs(y-e.y)<=e.height/2;}
export function edgeDistance(e,x,y){return e.kind==='disk'?Math.hypot(x-e.x,y-e.y)-e.radius:Math.hypot(Math.max(0,Math.abs(x-e.x)-e.width/2),Math.max(0,Math.abs(y-e.y)-e.height/2));}
export function boundaryFraction(e,x,y,dx,dy){
 if(e.kind==='disk'){const ox=x-e.x,oy=y-e.y,a=dx*dx+dy*dy,b=2*(ox*dx+oy*dy),c=ox*ox+oy*oy-e.radius*e.radius;return (-b-Math.sqrt(Math.max(0,b*b-4*a*c)))/(2*a);}
 let enter=0,leave=1;for(const [p,d,lo,hi]of [[x,dx,e.x-e.width/2,e.x+e.width/2],[y,dy,e.y-e.height/2,e.y+e.height/2]]){if(Math.abs(d)<1e-12)continue;let a=(lo-p)/d,b=(hi-p)/d;if(a>b)[a,b]=[b,a];enter=Math.max(enter,a);leave=Math.min(leave,b);}return enter;
}
