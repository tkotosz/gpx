import { expect, test } from 'vitest';
import { kindOf } from '../src/kinds.ts';

const kind = (comment = '', symbol = '', type = '') => kindOf({ comment, symbol, type });

test('the Ride with GPS type decides before the Garmin symbol', () => {
  expect(kind('bike_shop', 'Bike Trail', 'bike_shop')).toBe('bike shop');
  expect(kind('monument', 'Museum', 'overlook')).toBe('monument');
});

test('a file without a known Ride with GPS type uses the symbol, then the type', () => {
  expect(kind('Nice spot, go there', 'Scenic Area')).toBe('viewpoint');
  expect(kind('generic', 'Picnic Area')).toBe('rest stop');
  expect(kind('', 'Unheard Of', 'overlook')).toBe('viewpoint');
});

test('flags of every color are the same, and unknown places have no kind', () => {
  expect(kind('', 'Flag, Blue')).toBe('flag');
  expect(kind('', 'Flag, Green')).toBe('flag');
  expect(kind('control', 'Flag, Blue')).toBe('control');
  expect(kind()).toBeNull();
});

test('knows every type of Ride with GPS, except generic', () => {
  const types =
    'camping lodging parking food viewpoint restroom aid_station bar bike_shop bike_parking convenience_store ' +
    'first_aid hospital rest_stop trailhead geocache water control winery start stop finish atm caution coffee ' +
    'ferry gas library monument park segment_start segment_end shopping shower summit swimming transit bikeshare';
  expect(types.split(' ').filter((type) => !kind(type))).toEqual([]);
});
