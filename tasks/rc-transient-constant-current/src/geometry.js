export const FRONT = {
 horizontal: 15, vertical: 19, zoom: 1.12, target: [610, 15, 172],
};

export const geometries = {
 bench: {center:[625,100,-20], size:[1300,850,40]},
 scope: {
  center:[440,45,176], size:[680,230,340],
  screen: {columns:10, rows:8, zeroDivisionsFromBottom:1},
  controls: {timebase:{detentsPerTurn:12}, volts:{detentsPerTurn:12}},
 },
 source: {center:[1000,-65,86], size:[250,190,160]},
 sample: {center:[1000,210,71], size:[250,160,130]},
 resistance: {detentsPerTurn:4},
};

export const GRAPH = [283,-76,203];
export const SOURCE = [1000,-95,166];
export const DIAL_VIEW = {horizontal:0,vertical:70,zoom:4.8,target:SOURCE};
export const GRAPH_VIEW = {horizontal:0,vertical:0,zoom:2.9,target:GRAPH};
