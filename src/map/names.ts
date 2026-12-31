/** Names on the map: where they stand (x, z), from how far away they can be read (metres from the upper to the lower edge of the map), English and German.
 *  Only one region has a name so far. The next ones get a line of their own here, for example [1500, 1900, 9000, 'English', 'Deutsch']. */
export const NAMES: readonly (readonly [x: number, z: number, far: number, en: string, de: string])[] = [
  [-60, -700, 5200, 'Mirror Lakes', 'Spiegelseen'],
];
