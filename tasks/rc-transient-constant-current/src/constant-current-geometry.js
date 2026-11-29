export const CC_FRONT = {
  horizontal: 10, vertical: 18, zoom: .99, target: [586, -42, 203],
};
export const CC_GEOMETRY = Object.freeze({
  bench: {center: [600, 40, -20], size: [1280, 820, 40]},
  logger: {center: [360, 65, 216], size: [680, 250, 420]},
  source: {center: [945, 65, 216], size: [400, 250, 420]},
  sample: {center: [975, -246, 66], size: [280, 170, 120]},
  calibration: {center: [360, -246, 86], size: [680, 170, 160]},
  controls: {
    timebase: [-263, -158, 9], volts: [-154, -158, 9],
    cursorA: [-35, -158, 9], cursorB: [85, -158, 9],
    acquire: [203, -158, 5], memory: [279, -158, 5],
    current: [-95, 3, 10], compliance: [95, 3, 10],
    mode: [0, -102, 10],
    route: [-270, 5, 9], probe: [-166, 5, 9], fixture: [-62, 5, 9],
  },
});
export const CC_GRAPH = [360, -68, 256];
export const CC_SOURCE = [945, -68, 243];
export const CC_SAMPLE = [975, -246, 126];
export const CC_CALIBRATION = [360, -332, 86];
export const CC_LOGGER = [360, -68, 216];
export const CC_GUARD = [940, -236, 137];
export const CC_GRAPH_VIEW = {horizontal: 0, vertical: 0, zoom: 2.12, target: CC_GRAPH};
export const CC_SOURCE_VIEW = {horizontal: 0, vertical: 0, zoom: 2.5, target: CC_SOURCE};
export const CC_SAMPLE_VIEW = {horizontal: 0, vertical: 62, zoom: 3.6, target: CC_SAMPLE};
