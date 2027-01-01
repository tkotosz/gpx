import type { Kind } from './kinds.ts';

/** Garmin Connect reads these from <type>, by the names of its course points (from its FIT SDK). */
export const GARMIN_TYPES = new Set(
  (
    'generic summit valley water food danger left right straight first_aid fourth_category third_category ' +
    'second_category first_category hors_category sprint left_fork right_fork middle_fork slight_left sharp_left ' +
    'slight_right sharp_right u_turn segment_start segment_end campsite aid_station rest_area general_distance ' +
    'service energy_gel sports_drink mile_marker checkpoint shelter meeting_spot overlook toilet shower gear ' +
    'sharp_curve steep_incline tunnel bridge obstacle crossing store transition navaid transport alert info'
  ).split(' '),
);

/** Ride with GPS reads these from <cmt> (ridewithgps.com/api/v1/doc/reference/points_of_interest). */
export const RIDE_WITH_GPS_TYPES = new Set(
  (
    'camping lodging parking food viewpoint restroom generic aid_station bar bike_shop bike_parking ' +
    'convenience_store first_aid hospital rest_stop trailhead geocache water control winery start stop finish atm ' +
    'caution coffee ferry gas library monument park segment_start segment_end shopping shower summit swimming ' +
    'transit bikeshare'
  ).split(' '),
);

/**
 * What each kind of place is called in <cmt> and <type>. "generic" is a plain icon or flag: the service has
 * nothing that fits.
 */
export const LABELS: Record<Kind, { rideWithGps: string; garmin: string }> = {
  water: { rideWithGps: 'water', garmin: 'water' },
  swimming: { rideWithGps: 'swimming', garmin: 'generic' },
  shower: { rideWithGps: 'shower', garmin: 'shower' },
  ferry: { rideWithGps: 'ferry', garmin: 'transport' },
  anchor: { rideWithGps: 'generic', garmin: 'generic' },

  food: { rideWithGps: 'food', garmin: 'food' },
  coffee: { rideWithGps: 'coffee', garmin: 'food' },
  bar: { rideWithGps: 'bar', garmin: 'food' },
  winery: { rideWithGps: 'winery', garmin: 'food' },
  'convenience store': { rideWithGps: 'convenience_store', garmin: 'store' },
  shopping: { rideWithGps: 'shopping', garmin: 'store' },

  camping: { rideWithGps: 'camping', garmin: 'campsite' },
  lodging: { rideWithGps: 'lodging', garmin: 'shelter' },
  shelter: { rideWithGps: 'rest_stop', garmin: 'shelter' },
  'rest stop': { rideWithGps: 'rest_stop', garmin: 'shelter' },

  viewpoint: { rideWithGps: 'viewpoint', garmin: 'overlook' },
  monument: { rideWithGps: 'monument', garmin: 'overlook' },
  museum: { rideWithGps: 'monument', garmin: 'overlook' },
  summit: { rideWithGps: 'summit', garmin: 'summit' },
  park: { rideWithGps: 'park', garmin: 'generic' },

  caution: { rideWithGps: 'caution', garmin: 'danger' },
  tunnel: { rideWithGps: 'caution', garmin: 'tunnel' },
  hospital: { rideWithGps: 'hospital', garmin: 'first_aid' },

  control: { rideWithGps: 'control', garmin: 'checkpoint' },
  flag: { rideWithGps: 'generic', garmin: 'generic' },
  'bike shop': { rideWithGps: 'bike_shop', garmin: 'service' },
  'bike parking': { rideWithGps: 'bike_parking', garmin: 'generic' },
  parking: { rideWithGps: 'parking', garmin: 'generic' },
  restroom: { rideWithGps: 'restroom', garmin: 'toilet' },
  gas: { rideWithGps: 'gas', garmin: 'service' },
  transit: { rideWithGps: 'transit', garmin: 'transport' },
  'train station': { rideWithGps: 'transit', garmin: 'transport' },
  trailhead: { rideWithGps: 'trailhead', garmin: 'generic' },
  atm: { rideWithGps: 'atm', garmin: 'generic' },
  library: { rideWithGps: 'library', garmin: 'generic' },
  telephone: { rideWithGps: 'generic', garmin: 'generic' },
  bridge: { rideWithGps: 'generic', garmin: 'bridge' },
  geocache: { rideWithGps: 'geocache', garmin: 'generic' },
  information: { rideWithGps: 'generic', garmin: 'info' },
  star: { rideWithGps: 'generic', garmin: 'generic' },
};
