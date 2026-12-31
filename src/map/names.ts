/** Names on the map: where they stand (x, z), from how far away they can be read (metres from the upper to the lower edge of the map), English and German.
 *  A name that is read from more than 3000 metres is a region and fades when one is close, all others are places. The next ones get a line of their own here, for example [1500, 1900, 9000, 'English', 'Deutsch']. */
export const NAMES: readonly (readonly [x: number, z: number, far: number, en: string, de: string])[] = [
  [-172, -24, 1500, 'First camp', 'Erstes Lager'], [158, 45, 1700, 'Meadow camp', 'Wiesenlager'], [370, 27, 1500, 'Last camp', 'Letztes Lager'],
  [-35, -532, 1500, 'Lake camp', 'Seelager'], [209, -919, 1500, 'Summit camp', 'Gipfellager'], [-416.6, 523.2, 1500, 'Coast camp', 'Küstenlager'],
  [-60, -700, 5200, 'Mirror Lakes', 'Spiegelseen'],
];
/** What the checkpoints are called, in the order of `checkpoints` in src/sim/level.ts, English and German. A new one without a name here is simply called checkpoint. */
export const SPOTS: readonly (readonly [en: string, de: string])[] = [
  ['Old training ground', 'Alter Übungsplatz'], ['Fallen slab', 'Umgestürzte Platte'], ['Broken bridge', 'Zerbrochene Brücke'], ['Foot of the tower', 'Am Fuß des Turms'], ['Washed ashore', 'Angespült'], ['Western shore', 'Westufer'], ['Lookout hill', 'Aussichtshügel'], ['End of the great slide', 'Ende der großen Rutsche'],
  ['Ruins by the shore', 'Ruinen am Ufer'], ['Lake path', 'Seeweg'], ['Flower meadow', 'Blumenwiese'], ['Old wall', 'Alte Mauer'], ['Road to the factory', 'Weg zur Fabrik'], ['Factory gate', 'Fabriktor'], ['Behind the factory', 'Hinter der Fabrik'], ['Between the lakes', 'Zwischen den Seen'],
  ['Waterfall', 'Wasserfall'], ['Northern lake', 'Nördlicher See'], ['Northern shore', 'Nordufer'], ['Landing of the drowned temple', 'Steg am versunkenen Tempel'], ['Descent to the sea', 'Abstieg zum Meer'], ['Drowned town, first roofs', 'Versunkene Stadt, erste Dächer'], ['Drowned town, roof gardens', 'Versunkene Stadt, Dachgärten'], ['Drowned town, great square', 'Versunkene Stadt, großer Platz'],
];
