import {CONTROL,CABINET} from './geometry.js';
// Neutral circuit/calibration markings, not a worked temperature inversion.
export function makeThermometryPanel(st,world,screen,h,calibration){
  const {root,box,texture,register,materials:m}=st,front=CABINET.front;
  box(root,[357,.6,49],[CABINET.x,front-.3,163],m.blue);
  const c=world.ntcCalibration();
  const tex=texture(1800,350,g=>{
    g.fillStyle='#ece7d7';g.fillRect(0,0,1800,350);g.fillStyle='#233536';g.textAlign='left';
    g.font='600 34px monospace';
    const lines=[
      'NTC / B: BASE  J: JACKET / 24 V compliance',
      '         R25 [ohm]    beta [K]     Rp [ohm]',
      `B        ${c.base.R25}         ${c.base.beta}         ${c.base.parallel}`,
      `J        ${c.jacket.R25}        ${c.jacket.beta}         ${c.jacket.parallel}`,
      `G [mW/K]: B ${(c.base.G*1000).toFixed(3)} J ${(c.jacket.G*1000).toFixed(3)}; C [mJ/K]: B ${c.base.C*1000} J ${c.jacket.C*1000}`,
      `Matched I -> [NTC || Rp]; Rp on BASE; Rref=${c.reference.toFixed(2)} ohm`,
    ];
    lines.forEach((t,i)=>g.fillText(t,28,36+i*48));
  });
  calibration.panel('ntc',[222,44],[-58,front-.7,163],tex,c,34*44/350);
  screen('reference',91,162,65,37,'I REFERENCE','mV',3);
  h.print(root,'24 V COMPLIANCE',[65,4],[91,front-.8,184],'#e4edf2','y');
  const knob=st.knob(root,CONTROL.excitation,12,'y');register('excitation',knob,['turn']);
  h.print(root,'EXCITATION',[60,5],[151,front-.8,183],'#e4edf2','y');
  h.print(root,'0-300 uA',[60,4],[151,front-.8,147],'#e4edf2','y');
  h.print(root,'DOCK POWER / RF DATA',[160,4],[-85,front-.8,139],'#e4edf2','y');
  h.print(root,'100 uA/rev',[60,4],[151,front-.8,140],'#e4edf2','y');
  return {update(){h.spin(knob,-world.state.excitation/100*2*Math.PI);}};
}
