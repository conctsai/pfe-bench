export const DOCK_X=140;
export const DOCK_TOLERANCE=.7;
export const HANGER={radius:20,baseTop:-18,baseHeight:2,stemRadius:2.2,stemTop:23};
export const WEIGHT={outer:16,inner:4.6,slot:6.4,density:8500};
export const TRAY_TOP=100;
export const WEIGHTS=[{id:'weight:A',mass:.023,x:1078},{id:'weight:B',mass:.045,x:1126}];
export const TRAY_SOLIDS=[
 {size:[112,96,8],pos:[1102,-122,96],material:'black'},
 ...[-1,1].map(sign=>({size:[112,3,5],pos:[1102,-122+sign*46.5,102.5],material:'metal'})),
 ...[-1,1].map(sign=>({size:[3,90,5],pos:[1102+sign*54.5,-122,102.5],material:'metal'})),
 ...[1061,1143].flatMap(x=>[
  {size:[20,34,6],pos:[x,-122,-607],material:'black'},
  {size:[10,12,702],pos:[x,-122,-259],material:'metal'}
 ])
];
export const COMMON_SOLIDS=[
 {size:[1800,1500,20],pos:[500,50,-620],tag:'floor'},
 {size:[1060,560,40],pos:[460,20,80],tag:'bench'},
 ...[0,870].flatMap(x=>[-210,230].map(y=>({size:[55,55,650],pos:[x,y,-255],tag:'bench-foot'}))),
 {size:[42,6,42],pos:[1000,0,280],tag:'pulley-wheel'},
 {size:[62,33,6],pos:[979,0,216],tag:'pulley-support'},
 ...[-12,12].map(y=>({size:[8,5,68],pos:[1000,y,250],tag:'pulley-bracket'})),
 {size:[105,100,100],pos:[70,-200,150],tag:'blower'}
];

function clipX(poly,side,limit){
 const result=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length];
  const va=side*a[0]-limit,vb=side*b[0]-limit;
  if(va>=-1e-10)result.push(a);
  if((va<0&&vb>0)||(va>0&&vb<0)){
   const t=va/(va-vb);
   result.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
  }
 }
 return result;
}
function area(poly){
 return Math.abs(poly.reduce((a,p,i)=>{
  const q=poly[(i+1)%poly.length];
  return a+p[0]*q[1]-p[1]*q[0];
 },0))/2;
}

const N=48;
const inner=WEIGHT.inner/Math.cos(Math.PI/N);
const polar=(r,i)=>[r*Math.cos(i*2*Math.PI/N),r*Math.sin(i*2*Math.PI/N)];
export const PLATE_SECTIONS=Array.from({length:N},(_,i)=>{
 const piece=[polar(inner,i),polar(WEIGHT.outer,i),polar(WEIGHT.outer,i+1),polar(inner,i+1)];
 return i<N/2?[-1,1].map(side=>clipX(piece,side,WEIGHT.slot/2)): [piece];
}).flat().filter(poly=>poly.length>=3&&area(poly)>1e-8);
export const PLATE_AREA=PLATE_SECTIONS.reduce((sum,piece)=>sum+area(piece),0);
export const plateHeight=mass=>mass/(WEIGHT.density*PLATE_AREA*1e-9);
export const plateVertices=(poly,height)=>[-height/2,height/2].flatMap(z=>poly.map(([x,y])=>[x,y,z]));

export function initialWeights(){
 return WEIGHTS.map(({id,mass,x})=>{
  const height=plateHeight(mass);
  return {id,mass,height,position:[x,-122,TRAY_TOP+height/2+.002],yaw:0,velocity:0,resting:true,seat:null};
 });
}
