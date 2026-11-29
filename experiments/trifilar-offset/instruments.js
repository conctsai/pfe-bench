import {hardware} from '../shared/hardware.js';
import {calibrationReading} from './measurement.js';
import {gateReading} from './photogate.js';
import {PLATE,CLOCK} from './geometry.js';

export function makeOffsetInstruments(stage,s){
 const {root,materials:m,box,texture,panel,cylinder,bolt,register}=stage,h=hardware(stage);
 function overlay(size,pos,tex){
  const p=panel(root,size,pos,tex,'y');
  if(p){p.material.polygonOffset=true;p.material.polygonOffsetFactor=-1;p.material.polygonOffsetUnits=-2;p.castShadow=false;}
 }
 const cert=texture(1280,820,c=>{
  const q=calibrationReading(s);
  c.fillStyle='#eae8dd';c.fillRect(0,0,1280,820);
  c.fillStyle='#233b4a';c.fillRect(34,29,1212,111);
  c.fillStyle='#f2f4ef';c.font='bold 56px sans-serif';c.fillText('TRIFILAR CALIBRATION',76,104);
  const rows=[
   `R   ${(q.R*1000).toFixed(0)} mm`,
   `r   ${(q.r*1000).toFixed(0)} mm`,
   `H  ${(q.H*1000).toFixed(0)} mm`,
   `M0  ${q.m0.toFixed(3)} kg`,
   `mc  ${q.mc.toFixed(3)} kg`,
   `J0  ${q.J.toFixed(6)} kg·m²`,
   'g   9.80665 m/s²'
  ];
  c.fillStyle='#253f4a';c.font='61px monospace';
  rows.forEach((row,i)=>c.fillText(row,78,222+88*i));
 });
 overlay([194,124],PLATE,cert);
 const bench=s.instrument.timer==='bench';
 const [x,y,z]=CLOCK;
 const front=y-2,width=bench?164:137,height=bench?144:123;
 box(root,[width,52,height],[x,front+27,z-10],bench?m.blue:m.black);
 const bottom=z-10-height/2;
 box(root,[18,23,bottom-333],[x,-10,(bottom+333)/2],m.metal);
 for(const sign of [-1,1])for(const v of [-1,1])bolt(root,[x+sign*(width/2-7),front+.4,z-10+v*(height/2-7)],2,'y');
 for(let i=0;i<9;i++)box(root,[2,31,.55],[x-35+i*8,front+31,z-9+height/2],m.ink);
 h.print(root,'PHOTOGATE',[90,7],[x,front-.1,z+38],'#eef3f1','y');
 const lcd=texture(1000,420,()=>{});
 box(root,[118,4,53],[x,front,z],m.ink);
 overlay([112,47],[x,front-2.45,z],lcd);
 for(const [id,dx,label] of [['timer:start',-35,'START / STOP'],['timer:reset',35,'RESET']]){
  const button=cylinder(root,8,6,[x+dx,front-3,z-40],m.metal,'y');
  register(id,button,['press']);
  h.print(root,label,[43,5],[x+dx,front-.12,z-54],'#e1e8e8','y');
 }
 let previous='';
 return ()=>{
  const value=gateReading(s),key=JSON.stringify(value);
  if(!lcd||key===previous)return;
  previous=key;
  const c=lcd.canvas.getContext('2d');
  c.fillStyle=bench?'#152635':'#bdccb2';c.fillRect(0,0,1000,420);
  c.fillStyle=bench?'#c8f1d2':'#233b29';
  c.font='bold 115px monospace';c.fillText(value.elapsed.toFixed(value.places)+' s',30,150);
  c.font='bold 89px monospace';c.fillText('N '+String(value.cycles).padStart(2,'0'),30,322);
  c.font='47px monospace';c.fillText(value.armed?'ARM':'STOP',798,328);
  lcd.texture.needsUpdate=true;
 };
}
