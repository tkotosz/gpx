import { decodeText } from './gpx.ts';
import { kindCalled, kindOf } from './kinds.ts';
import { GARMIN_TYPES, LABELS, RIDE_WITH_GPS_TYPES } from './labels.ts';

export type Change = { tag: 'cmt' | 'type'; from: string; to: string };
export type Fixed = {
  /** The whole file, with nothing else changed. */
  text: string;
  waypoints: number;
  /** One entry for each waypoint that changed. */
  changed: Change[][];
  /** Names of the waypoints that have a label a service does not know, and no kind to get a better one from. */
  unknown: string[];
};

// The file is changed as text, not read and written anew: it may hold things this tool knows nothing about.

const COMMENT = '<!--[\\s\\S]*?-->';
const INSIDE = '(?:<!\\[CDATA\\[[\\s\\S]*?\\]\\]>|[\\s\\S])*?';
const WAYPOINT = new RegExp(`${COMMENT}|(<((?:[\\w.-]+:)?)wpt\\b(?:[^>"']|"[^"]*"|'[^']*')*?(?<!/)>)(${INSIDE})(</\\2wpt\\s*>)`, 'g');
const CHILD = new RegExp(`${COMMENT}|<([\\w.:-]+)(?:\\s(?:[^>"']|"[^"]*"|'[^']*')*?)?(?:/>|>(${INSIDE})</\\1\\s*>)`, 'g');

/** The order the GPX schema asks for, up to the last label. */
const ORDER = ['ele', 'time', 'magvar', 'geoidheight', 'name', 'cmt', 'desc', 'src', 'link', 'sym', 'type'];

type Child = { name: string; text: string; start: number; end: number };

/** The elements directly in a waypoint, and not those in its extensions. */
function childrenOf(content: string, prefix: string): Child[] {
  return [...content.matchAll(CHILD)]
    .filter((match) => match[1]?.startsWith(prefix))
    .map((match) => ({
      name: match[1]!.slice(prefix.length),
      text: decodeText(match[2] ?? ''),
      start: match.index,
      end: match.index + match[0].length,
    }));
}

/** Sets a label: in the place of the old one, or else where the schema wants it, on a line like the others. */
function withLabel(content: string, prefix: string, { tag, to }: Change): string {
  const element = `<${prefix}${tag}>${to}</${prefix}${tag}>`;
  const children = childrenOf(content, prefix);
  const old = children.find(({ name }) => name === tag);
  if (old) return content.slice(0, old.start) + element + content.slice(old.end);
  const before = ORDER.slice(0, ORDER.indexOf(tag));
  const previous = children.findLast(({ name }) => before.includes(name));
  if (!previous) return element + content;
  const space = /\s*$/.exec(content.slice(0, previous.start))![0];
  return content.slice(0, previous.end) + space + element + content.slice(previous.end);
}

/** Gives every waypoint a type that Ride with GPS (<cmt>) and Garmin (<type>) know. One they know stays. */
export function fixTypes(text: string): Fixed {
  const fixed: Fixed = { text, waypoints: 0, changed: [], unknown: [] };
  fixed.text = text.replace(WAYPOINT, (whole, open?: string, prefix = '', content = '', close = '') => {
    if (open === undefined) return whole;
    fixed.waypoints++;
    const children = childrenOf(content, prefix);
    const textOf = (tag: string) => children.find(({ name }) => name === tag)?.text ?? '';
    const [comment, symbol, type] = [textOf('cmt'), textOf('sym'), textOf('type')];
    const kind = kindOf({ comment, symbol, type });
    const isCommentFine = RIDE_WITH_GPS_TYPES.has(comment);
    const isTypeFine = GARMIN_TYPES.has(type);
    if (!kind) {
      if (!isCommentFine || !isTypeFine) fixed.unknown.push(textOf('name'));
      return whole;
    }

    const changes: Change[] = [];
    // a comment that is no label is something a person wrote: it stays
    const isLabel = comment === '' || kindCalled(comment) !== null;
    if (!isCommentFine && isLabel) changes.push({ tag: 'cmt', from: comment, to: LABELS[kind].rideWithGps });
    if (!isTypeFine) changes.push({ tag: 'type', from: type, to: LABELS[kind].garmin });
    if (changes.length === 0) return whole;
    fixed.changed.push(changes);
    return open + changes.reduce((result, change) => withLabel(result, prefix, change), content) + close;
  });
  return fixed;
}
