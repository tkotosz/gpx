import type { Waypoint } from './gpx.ts';

// Each line is a kind of place: what it is called here, then the other names it has. Ride with GPS reads
// its point types from <cmt> (ridewithgps.com/api/v1/doc/reference/points_of_interest), Garmin its symbol
// names from <sym>, and Garmin Connect the names of its course points from <type>.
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
  'convenience store, store, shopping center, supermarket, grocery store',
  'shopping, department store',
  'camping, campground, campsite, rv park',
  'lodging, hotel, hostel',
  'shelter, lodge, residence, hut',
  'rest stop, rest area, picnic area, aid station',
  'viewpoint, scenic area, overlook',
  'monument, castle',
  'museum, church',
  'summit, mountain pass',
  'park, forest',
  'caution, danger, alert, obstacle, steep incline, sharp curve, danger area, skull and crossbones',
  'tunnel',
  'hospital, first aid, medical facility, pharmacy',
  'control, checkpoint',
  // a blue flag is what Garmin devices give any waypoint, so it tells nothing about the place
  'flag, start, stop, finish, segment start, segment end',
  'bike shop, car repair',
  'bike parking, bikeshare, bike trail',
  'parking, parking area',
  'restroom, toilet',
  'gas, gas station',
  'transit, transport, bus stop, ground transportation',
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

/** The kind that has a name, or null. */
export function kindCalled(name: string): Kind | null {
  const known = plain(name);
  // Garmin's flags come in colors: "Flag, Blue"
  return BY_NAME.get(known.startsWith('flag ') ? 'flag' : known) ?? null;
}

/** "bike_shop" and "Bike Shop" are the same name. */
const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();

/**
 * What kind of place a waypoint is, or null when the file names none that is known. The comment decides
 * before the symbol, as in Ride with GPS; the others are for files that were not made for it.
 */
export function kindOf({ comment, symbol, type }: Pick<Waypoint, 'comment' | 'symbol' | 'type'>): Kind | null {
  return kindCalled(comment) ?? kindCalled(symbol) ?? kindCalled(type);
}
