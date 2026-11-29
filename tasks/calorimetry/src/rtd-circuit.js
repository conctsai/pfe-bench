// Forward model of the custom two-wire digital thermometer front end.
// Components are fixed engineering choices, NOT target-RNG draws. The source
// and resistor tolerances/lead loops are independently observable at the loads.
export const RTD_MODES=['PT','SHORT','100','OPEN'];
export const RTD_CERT={size:[136,86,2],pos:[245,-122,1],face:[245,-122,2.1]};
export const RTD_SPEC=Object.freeze({R0:100,A:3.9083e-3,B:-5.775e-7,standard:100,standardUncertainty:.001,voltageQuantum:.001});
export function isRtdFixture(s){return !!s.metalCells&&s.instrument.thermometer==='digital'&&s.instrument.vessel==='jacketed';}
export function createRtdCircuits(){return {hot:{E:206.13,Rs:100.7,lead:1.72,position:0},cup:{E:193.71,Rs:98.9,lead:2.81,position:0}};}
export function platinumResistance(T){return RTD_SPEC.R0*(1+RTD_SPEC.A*T+RTD_SPEC.B*T*T);}
export function circuitSignal(channel,T){
 const mode=RTD_MODES[channel.position];
 const load=mode==='PT'?platinumResistance(T):mode==='SHORT'?0:mode==='100'?RTD_SPEC.standard:Infinity;
 // E and V are in mV. High-impedance input measures both leads and load.
 const loop=channel.lead+load,V=mode==='OPEN'?channel.E:channel.E*loop/(channel.Rs+loop);
 return {mode,V,current:mode==='OPEN'?0:channel.E*.001/(channel.Rs+loop),load};
}
export function rtdReading(s,id){
 const x=circuitSignal(s.rtd[id],id==='hot'?s.hotTemperature:s.probeTemperature);
 return {mode:x.mode,V:Math.round(x.V/RTD_SPEC.voltageQuantum)*RTD_SPEC.voltageQuantum};
}
export function turnRtd(s,id,turns){
 const c=s.rtd?.[id];if(!c)return;
 // Four rotary detents per revolution, with hard clockwise/anticlockwise stops.
 c.position=Math.max(0,Math.min(3,c.position+Math.round(turns*4)));
}
// Excitation is sampled at 1% duty. <=1.1 microwatt average sensor power;
// even h=100 W/m²K on a 2.8 mm x 4 mm wet tip gives >=3.5 mW/K.
// <0.00032 K self heating and <0.00004 K (>=1 Gohm) input loading are
// deliberately neglected, below both the native scale and existing thermal
// model accuracy. No unobservable electronic offset/noise is added.
