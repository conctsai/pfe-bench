export const SWITCH={size:[47,65,80],center:[438,-164.5,78],knob:[438,-204,91],
 face:-197.1};
export const TOPOLOGY_LABELS={same:'COILS + +',open:'UPPER OPEN',opposing:'COILS + −'};
export const windingSign=position=>position<.43?1:position>.57?-1:0;
export const topologyName=position=>({1:'same',0:'open',[-1]:'opposing'})[windingSign(position)];
