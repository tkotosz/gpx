import type { Waypoint } from './gpx.ts';

// Each line is a kind of place: what it is called here, then the other names it has. Ride with GPS reads
// its point types from <cmt> (ridewithgps.com/api/v1/doc/reference/points_of_interest), Garmin its symbol
// names from <sym>.
const KINDS = [
  'water, drinking water, water source',
  'swimming, swimming area, beach',
  'shower',
  'ferry, boat ramp',
  'anchor, marina',
  'food, restaurant, fast food, pizza',
  'coffee, cafe',
  'bar, pub',
  'winery',
  'convenience store, shopping center, supermarket, grocery store',
  'shopping, department store',
  'camping, campground, campsite, rv park',
  'lodging, hotel, hostel',
  'shelter, lodge, residence, hut',
  'rest stop, picnic area, aid station',
  'viewpoint, scenic area, overlook',
  'monument, castle',
  'museum, church',
  'summit, mountain pass',
  'park, forest',
  'caution, danger, danger area, skull and crossbones',
  'tunnel',
  'hospital, first aid, medical facility, pharmacy',
  'control, checkpoint, flag, start, stop, finish, segment start, segment end',
  'bike shop, car repair',
  'bike parking, bikeshare, bike trail',
  'parking, parking area',
  'restroom, toilet',
  'gas, gas station',
  'transit, bus stop, ground transportation',
  'train station, railway',
  'trailhead, trail head',
  'atm, bank',
  'library',
  'telephone',
  'bridge',
  'geocache, geocache found',
  'information, info',
  'star',
] as const;

type First<Names extends string> = Names extends `${infer Name}, ${string}` ? Name : Names;
export type Kind = First<(typeof KINDS)[number]>;

const BY_NAME = new Map<string, Kind>(
  KINDS.flatMap((names) => {
    const all = names.split(', ');
    return all.map((name) => [name, all[0] as Kind] as const);
  }),
);

/** "bike_shop" and "Bike Shop" are the same name. */
const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();

/**
 * What kind of place a waypoint is, or null when the file names none that is known. The comment decides
 * before the symbol, as in Ride with GPS; the others are for files that were not made for it.
 */
export function kindOf({ comment, symbol, type }: Pick<Waypoint, 'comment' | 'symbol' | 'type'>): Kind | null {
  for (const name of [comment, symbol, type].map(plain)) {
    // Garmin's flags come in colors: "Flag, Blue"
    const kind = BY_NAME.get(name.startsWith('flag ') ? 'flag' : name);
    if (kind) return kind;
  }
  return null;
}
