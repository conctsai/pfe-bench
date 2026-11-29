const box=(size,pos,material='metal',extra={})=>({type:'box',size,pos,material,...extra});
const cyl=(r,length,pos,material='metal',extra={})=>({type:'cylinder',r,length,pos,material,...extra});
export const BALANCE={
  pivotX:-220,y:-140,loadArm:101.4,nominalArm:100,panTop:54,panRadius:28,panThickness:4.69,
  coarseZ:106,fineZ:73,gauge:[-267,-140,106],
  coarseKnob:[-205,-186,32],fineKnob:[-136,-186,32],
};
export const MASS_REST={x:-170,y:-198,top:2};
export const PAN={x:BALANCE.pivotX-BALANCE.loadArm,y:BALANCE.y,top:BALANCE.panTop,r:BALANCE.panRadius};
export function standardParts(){return [
  cyl(11,1.2,[0,0,.6],'rubber'),
  cyl(10,19.2,[0,0,10.8],'ceramic'),
  cyl(3.2,4,[0,4,22.4],'rubber'),
];}
export function massFixtures(){
  const b=BALANCE;
  return [
    box([258,80,10],[-230,b.y,5],'black'),
    box([118,42,40],[-170,-160,30],'blue',{id:'massConsole'}),
    cyl(6,62,[b.pivotX,b.y,41],'metal'),
    box([150,70,44],[-277,b.y,25],'blue',{id:'massGuard',hidden:true}),
    ...[23,33].map((z,i)=>box([b.loadArm,6,4],[b.pivotX-b.loadArm/2,b.y,z],'metal',{id:'massArm'+i,internal:true})),
    cyl(3,25.31,[PAN.x,PAN.y,36.655],'metal',{id:'massPost',internal:true}),
    // 1.69 mm aluminium dish plus 3 mm light insulating pad, about 12 g total.
    cyl(PAN.r,b.panThickness,[PAN.x,PAN.y,PAN.top-b.panThickness/2],'ceramic',{id:'massPan'}),
    box([48,24,52],b.gauge,'blue',{id:'massGauge'}),
    // Closed protective cases prevent objects entering the internal rider paths.
    box([124,34,48],[-170,b.y,b.coarseZ],'blue',{id:'massCoarseCase',hidden:true}),
    box([124,24,20],[-170,b.y,b.fineZ],'blue',{id:'massFineCase',hidden:true}),
    box([26,18,26],[-120.1,-119,33],'blue',{id:'massTrimCase',hidden:true}),
    ...[-227,-113].map(x=>box([5,8,80],[x,-134,50],'metal')),
    box([32,28,2],[MASS_REST.x,MASS_REST.y,1],'rubber',{id:'standardRest'}),
    ...[['massCoarse',b.coarseKnob],['massFine',b.fineKnob]].map(([id,p])=>
      cyl(10.8,12,p,'black',{id,axis:'y',hidden:true})),
  ].map(f=>({...f,massApparatus:true}));
}
// The parallel load linkage holds the pan level. All protected poise tracks
// have the same small angle, so the common cosine cancels at a torque null.
export function panGeometry(offset){
  const b=BALANCE,angle=Math.asin(offset/b.loadArm),c=Math.cos(angle);
  return {x:b.pivotX-b.loadArm*c,y:b.y,top:b.panTop+offset,angle};
}
