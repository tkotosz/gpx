const number = (value: number, digits = 0) =>
  value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const kilometers = (meters: number) => `${number(meters / 1000, 1)} km`;
export const meters = (value: number) => `${number(value)} m`;
export const percent = (value: number) => `${number(Math.abs(value) < 0.5 ? 0 : value)}%`;
