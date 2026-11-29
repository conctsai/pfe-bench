import {CAL} from './physics.js';
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};

// Dimensions in mm, XY is the table plane, +Z up. Stops are real control limits.
export const G=freeze({
 controls:{
  temperature:{min:300,max:760,pitch:20,quantum:.1,radius:22},
  excitation:{min:0,max:30,pitch:2,quantum:.01,radius:18},
  bias:{min:-160,max:160,pitch:10,quantum:.01,radius:16},
  trim:{min:-80,max:80,pitch:20,quantum:.1,radius:18},
  phase:{min:-180,max:180,pitch:30,quantum:.1,radius:16},
  axial:{min:-16,max:16,pitch:2,quantum:.01,radius:15},
  contact:{min:4,max:12,pitch:2,quantum:.1,radius:15},
  winding:{min:0,max:112,pitch:20,quantum:.1,radius:14}
 },
 publicCalibration:{temperatureToleranceK:2.0},
 table:{size:[1130,570,28],center:[600,25,-14]},
 standardsRack:{size:[270,78,16],center:[924,-220,14]},
 layouts:{
  bench:{
   thermalHousing:{size:[260,280,112],center:[280,0,64]},
   bridgeHousing:{size:[300,300,118],center:[924,0,67]},
   thermalFace:{size:[226,101],center:[280,59,122]},
   bridgeFace:{size:[263,108],center:[924,61,128]},
   axialScale:{size:[43,126],center:[463,26,147]},
   furnace:{center:[603,77,145],base:[603,20,18],baseSize:[278,334,24],bottom:30,height:226},
   coils:{center:[603,37,147],spacing:72,length:134,outerRadius:23},
   controls:{temperature:[241,-43,125],trim:[307,-43,125],excitation:[847,-32,131],
    bias:[921,-32,131],phase:[989,-32,131],axial:[463,10,77],contact:[350,-104,125],
    heater:[365,-53,125],channel:[1060,-25,131],range:[1060,-79,131],
    sensor:[241,-104,125],polarity:[307,-104,125],winding:[391,-104,125]},
   terminals:{drive:[801,-119,128],pickup:[844,-119,128],probe:[187,-109,122]}
  },
  module:{
   housing:{size:[718,398,132],center:[600,24,74]},
   thermalFace:{size:[231,88],center:[444,126,143]},
   bridgeFace:{size:[231,92],center:[444,20,143]},
   axialScale:{size:[43,126],center:[710,68,244]},
   furnace:{center:[819,100,236],base:[819,100,143],baseSize:[186,186,8],bottom:147,height:190},
   coils:{center:[819,78,244],spacing:56,length:134,outerRadius:23},
   controls:{temperature:[293,-48,145],trim:[293,24,145],excitation:[421,-94,145],
    bias:[487,-94,145],phase:[553,-94,145],axial:[705,58,176],contact:[293,207,145],
    heater:[603,-85,145],channel:[665,-85,145],range:[727,-85,145],
    sensor:[293,95,145],polarity:[293,153,145],winding:[355,207,145]},
   terminals:{drive:[909,-64,144],pickup:[909,-111,144],probe:[789,-107,144]}
  }
 }
});
export const layout=state=>G.layouts[state.variant];
export const FRONT=freeze({horizontal:10,vertical:48,zoom:1.05,target:[600,20,110]});
