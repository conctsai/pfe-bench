import {PIVOT,DAMPING_TIMER_X,DAMPING_TIMER_Y} from './geometry.js';

// Offset the lens framing while keeping its optical axis through the pivot.
// A front view then projects the swing plane and rear graduations concentrically.
export const DAMPING_FRONT={horizontal:0,vertical:0,zoom:.69,target:PIVOT,viewOffsetY:.39};
export const TIMER_VIEW={horizontal:0,vertical:0,zoom:4,target:[DAMPING_TIMER_X,DAMPING_TIMER_Y-4,405]};

export function paintAngleScale(stage,state){
 const {root,texture,panel}=stage;
 const width=788,height=700,centerZ=475,scale=4;
 const tex=texture(width*scale,height*scale,(c)=>{
  c.scale(scale,scale);
  c.translate(width/2,centerZ+height/2-PIVOT[2]);
  const zero=state.angleScaleZero??0;
  const point=(r,deg)=>[r*Math.sin((deg-zero)*Math.PI/180),r*Math.cos((deg-zero)*Math.PI/180)];
  const arc=(r,lo,hi)=>c.arc(0,0,r,(90-hi+zero)*Math.PI/180,(90-lo+zero)*Math.PI/180);
  c.fillStyle='#f3efe3';
  c.beginPath();arc(832,-26,26);c.arc(0,0,220,(116+zero)*Math.PI/180,(64+zero)*Math.PI/180,true);c.closePath();c.fill();
  for(const r of [220,414,610,812,832]){
   c.beginPath();arc(r,-26,26);c.strokeStyle=r===832||r===220?'#9b9f95':'#bdc4bc';c.lineWidth=r===832||r===220?1.2:.55;c.stroke();
  }
  c.strokeStyle='#89948d';c.lineWidth=.28;
  for(let i=-260;i<=260;i++)if(i%5!==0){for(const r of [220,414,610,812]){c.beginPath();c.moveTo(...point(r,i/10));c.lineTo(...point(r+5,i/10));c.stroke();}}
  c.textAlign='center';c.textBaseline='middle';c.font='11px sans-serif';
  for(let i=-52;i<=52;i++){
   const angle=i/2,major=i%10===0,whole=i%2===0;
   c.strokeStyle=i===0?'#485a55':major?'#61766e':'#9ca9a1';
   c.lineWidth=i===0?1.5:major?1.05:whole?.62:.42;
   c.beginPath();
   if(major){c.moveTo(...point(220,angle));c.lineTo(...point(832,angle));}
   else for(const r of [220,414,610,812]){c.moveTo(...point(r,angle));c.lineTo(...point(r+(whole?15:8),angle));}
   c.stroke();
   if(major)for(const r of [242,440,636,794]){
    const [x,y]=point(r,angle),label=(angle<0?'−'+Math.abs(angle):angle)+'°';
    c.fillStyle='#f3efe3';c.fillRect(x-13,y-7,26,14);
    c.fillStyle='#293b35';c.fillText(label,x,y);
   }
  }
 });
 if(!tex)return;
 const marks=panel(root,[width,height],[0,153.99,centerZ],tex,'y');
 marks.material.transparent=true;marks.material.alphaTest=.05;marks.castShadow=false;marks.userData.ignoreRay=true;
 marks.material.polygonOffset=true;marks.material.polygonOffsetFactor=-1;marks.material.polygonOffsetUnits=-2;
}


// Author reference reads the taut thread against the magnified graduations,
// with the front optical axis still through the pivot.
// No angle, extrema, period, or parameter is computed by the instrument.
export function scaleReading(s) {
 const physical=Math.atan2(s.position[0],PIVOT[2]-s.position[2])*180/Math.PI;
 return Math.round((physical+(s.angleScaleZero??0))*10)/10;
}
