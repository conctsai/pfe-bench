export const LEFT=100,HEIGHT=200,END_MIN=650,END_MAX=1000,PULLEY_RADIUS=20,TOTAL_MM=990;
export const FRAME=[
 {id:'bench',size:[1350,610,30],p:[575,0,-315],material:'bench'},
 ...[-55,55].map(y=>({id:'rail',size:[1080,18,30],p:[570,y,15],material:'metal'})),
 ...[45,1095].flatMap(x=>[{id:'cross',size:[38,142,24],p:[x,0,12],material:'black'},...[-55,55].map(y=>({id:'leg',size:[22,22,300],p:[x,y,-150],material:'black'}))]),
 ...[570,1000].flatMap(x=>[-55,55].map(y=>({id:'stop',size:[20,25,30],p:[x,y,45],material:'black'}))),
 ...[100,1000].flatMap(x=>[{id:'board_support',size:[6,6,135],p:[x,75,97.5],material:'metal'},{id:'board_support',size:[12,24,10],p:[x,68,25],material:'black'}]),
 ...[80,1040].flatMap(x=>[{id:'ruler_support',size:[6,6,140],p:[x,-38,100],material:'metal'},{id:'ruler_support',size:[12,28,10],p:[x,-45,25],material:'black'}]),
 {id:'anchor',size:[40,100,12],p:[100,0,37],material:'black'},
 {id:'anchor',size:[16,16,151],p:[100,0,118.5],material:'metal'},
 {id:'anchor',size:[12,12,10],p:[100,0,195],material:'steel'},
 {id:'drive',size:[60,62,110],p:[145,0,91],material:'blue'},
 {id:'generator',size:[310,140,115],p:[300,-190,-235.5],material:'black'},
 {id:'backboard',size:[950,5,70],p:[550,75,200],material:'white'},
 {id:'ruler',size:[1000,22,5],p:[570,-38,172],material:'white'},
];
export function carriageParts(endX){return [
 ...[-55,55].map(y=>({size:[60,28,12],p:[endX-40,y,36.02]})),
 {size:[12,100,12],p:[endX-55,0,48.02]},
 {size:[12,12,126],p:[endX-40,38,105.02]},
 {size:[48,12,6],p:[endX-20,38,171.02]},
 {size:[2,2,2],p:[endX-40,38,175.02]},
 {size:[1,76,1],p:[endX-40,0,176.02]},
 {size:[40,1,.8],p:[endX-20,-38,176.02]},
 ];}
export function massZ(s){return HEIGHT-PULLEY_RADIUS-(TOTAL_MM-(s.endX-LEFT)-Math.PI*PULLEY_RADIUS/2)-27;}

export const LEADER_LENGTH=44;
export const activeEnd=s=>s.task==='string-stiffness'?s.endX-LEADER_LENGTH:s.endX;
export const activeSpan=s=>(activeEnd(s)-LEFT)/1000;

function clevis(x,floating=false){
 const slotHalf=floating?3.65:1.82;
 return [
  ...[-6,6].flatMap(y=>[
   {size:[13,4,4.4],p:[x,y,204],material:'metal',id:'clevis-upper'},
   {size:[13,4,10.4],p:[x,y,193],material:'metal',id:'clevis-lower'},
   ...[-1,1].map(sign=>({size:[6.5-slotHalf,4,3.6],
    p:[x+sign*(6.5+slotHalf)/2,y,200],material:'metal',id:'clevis-slot-end'})),
  ]),
  {size:[14,16,5],p:[x,0,189],material:'steel',id:'clevis-base'},
  {r:1.65,length:18,p:[x,0,HEIGHT],material:'steel',id:'clevis-pin'},
 ];
}

export function fixedParts(stiff){
 if(!stiff)return FRAME;
 return [
  ...FRAME.filter(f=>!(f.id==='anchor'&&f.p[2]===195)),
  ...clevis(LEFT),
 ];
}

export function stiffCarriageParts(endX){
 const x=endX-LEADER_LENGTH;
 return [
  ...carriageParts(endX).slice(0,-1),
  {size:[6,1,.8],p:[endX-42,-38,176.02]},
  ...clevis(x,true),
  {size:[8,43,6],p:[x,25,189],material:'black',id:'clevis-support'},
  {size:[8,12,18],p:[x,38,179],material:'black',id:'clevis-support'},
 ];
}
