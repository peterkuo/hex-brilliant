'use strict';

const HexConfig = {
  id: 'hex-brilliant',
  publicUrl: 'https://peterkuo.github.io/hex-brilliant/',
  shortUrlLabel: 'peterkuo.github.io/hex-brilliant',
  downloadPrefix: 'hex-brilliant',
  levels: [1, 2, 3, 4, 5, 6],
  defaultLevel: 3,
  defaultSize: 11,
  sizes: [7, 9, 11],
  isMaster: true,
  isBrilliant: true
};
if (typeof module !== 'undefined' && module.exports) module.exports = HexConfig;
