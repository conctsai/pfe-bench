// Z-up, fronts face -Y. All dimensions in mm; custom teaching layout.
export const SCOPE={center:[0,50,170],size:[340,300,150],faceY:-101.6,screen:[-95,-105,180],grid:[100,80]};
export const SOURCE_A={center:[-92,-10,40],size:[150,180,70]},SOURCE_B={center:[80,-10,40],size:[180,180,70]};
export const KNOBS={
 time:{p:[27,210],r:6.5,label:'TIME  ms/DIV',kind:'time',rate:12},volts1:{p:[80,210],r:6.5,label:'CH1  V/DIV',kind:'volts',rate:12},volts2:{p:[133,210],r:6.5,label:'CH2  V/DIV',kind:'volts',rate:12},
 triggerLevel:{p:[7,170],r:5.5,label:'LEVEL',min:-5,max:5,rate:1},variable:{p:[50,170],r:5.5,label:'VAR / CAL',min:0,max:1,rate:.25},vertical:{p:[95,170],r:5.5,label:'Y POSITION',min:-4,max:4,rate:2},horizontal:{p:[140,170],r:5.5,label:'X POSITION',min:-5,max:5,rate:2},
 focus:{p:[-120,112],r:5.5,label:'FOCUS',min:0,max:1,rate:.5},intensity:{p:[-80,112],r:5.5,label:'INTENSITY',min:.05,max:1,rate:.5},
 frequency:{p:[20,25],r:5.5,label:'COARSE',min:10,max:4000,rate:100},frequencyFine:{p:[60,25],r:5.5,label:'FINE',min:10,max:4000,rate:1,link:'frequency'},amplitude:{p:[100,25],r:5.5,label:'AMPL',min:.2,max:5,rate:1},phase:{p:[140,25],r:5.5,label:'PHASE',min:-Math.PI,max:Math.PI,rate:Math.PI*2}
};
export const SWITCHES={triggerSource:{p:[7,141],label:'TRIG SOURCE',values:['CH1','CH2','EXT']},coupling1:{p:[50,141],label:'CH1 CPL',values:['DC','AC','GND']},coupling2:{p:[95,141],label:'CH2 CPL',values:['DC','AC','GND']},trace:{p:[140,141],label:'TRACE',values:['CH1','CH2','DUAL']},triggerMode:{p:[7,111],label:'TRIGGER',values:['AUTO','NORMAL']},mode:{p:[50,111],label:'DISPLAY',values:['TIME','XY']},slope:{p:[95,111],label:'SLOPE',values:['+','−']},probe:{p:[-50,38],label:'PROBE',values:['×1','×10']}};
export function clearanceAudit(banked=false){
 const controls=Object.entries(KNOBS).map(([id,k])=>({id,x:k.p[0],z:k.p[1],r:k.r+.7}));let minimum=Infinity;
 for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){const a=controls[i],b=controls[j];minimum=Math.min(minimum,Math.hypot(a.x-b.x,a.z-b.z)-a.r-b.r);}
 const rectangles=[...Object.values(SWITCHES).map(k=>({p:k.p,half:[10.5,5]})),{p:[-95,180],half:[58,47]},{p:[80,55],half:[71.5,6.5]},{p:[140,111],half:[12.5,5]},{p:[-26,170],half:[12.5,5]}];
 if(banked)rectangles.push({p:[-106,28],half:[7.5,10.5]},{p:[-1,52],half:[7.5,10.5]});
 for(const k of controls)for(const r of rectangles){const dx=Math.max(0,Math.abs(k.x-r.p[0])-r.half[0]),dz=Math.max(0,Math.abs(k.z-r.p[1])-r.half[1]);minimum=Math.min(minimum,Math.hypot(dx,dz)-k.r);}
 for(const k of controls)for(const p of [[-155,112],[-30,112],[-145,20],[150,16]])minimum=Math.min(minimum,Math.hypot(k.x-p[0],k.z-p[1])-k.r-5.5);
 return {minimum_control_clearance:minimum,max_penetration:Math.max(0,-minimum),max_recorded_penetration:Math.max(0,-minimum),mode:'fixed-fixtures-disjoint-rotating-envelopes',scope:'knob swept envelopes against adjacent knobs, bezels, buttons and connectors; shafts are intentional mounts'};
}
