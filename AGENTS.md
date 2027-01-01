# Working on gpx (GPX Preview)

- `npm run build`: bundles the viewer into `dist/viewer.html`. Needed after every change
  to what the page uses. The installed command runs from this folder, so changes count at once.
- `npm run check`: type check. `npm test`: unit tests.

| Path             | What                                                                    |
| ---------------- | ----------------------------------------------------------------------- |
| `src/cli.ts`     | The `gpx` command: reads the arguments and the files                    |
| `src/view.ts`    | `gpx view`: writes the route, opens a window                            |
| `src/details.ts` | `gpx details` and `gpx pois`: what they tell, as data and as text       |
| `src/check.ts`   | `gpx check`: what is found                                              |
| `src/fix.ts`     | `gpx fix`: changes the types in the text of the file                    |
| `src/labels.ts`  | The types Garmin and Ride with GPS know, and the ones each kind gets    |
| `src/join.ts`    | `gpx join`: thinning, joining, and writing GPX                          |
| `src/gpx.ts`     | Reads GPX                                                               |
| `src/kinds.ts`   | The kinds of waypoints, and every name they have in files               |
| `src/pages.ts`   | How the command hands a route to the page                               |
| `src/route.ts`   | Distance, elevation, ascent and places along the way                    |
| `src/viewer/`    | The page: `map.ts`, `profile.ts`, `icons.ts`; `main.ts` joins them      |

- The page is opened from disk, so everything has to be inside the one file: the styles, the
  script and MapLibre's worker.
- Every window has the same address up to the "?". Chrome names an app window after it, and the desktop
  entry from `scripts/install.sh` has that name: change one and the window loses its icon.
- Ascent: elevation is averaged over 25 m to each side and changes under 1 m are ignored. Checked
  against stage 8 of the Országos Kéktúra: 1,051 m here, 1,105 m on kektura.hu.
- Direction arrows are placed by `placeArrows`, not by MapLibre's `symbol-placement: line`, which
  turns an arrow like the single step under it and shows wrong directions on dense tracks.
- A waypoint's kind comes from `src/kinds.ts`: a new name goes on the line of its kind. A new kind also
  needs an icon in `src/viewer/icons.ts` and its types in `src/labels.ts`; the type check says so.
- Where a route goes there and back, a waypoint is passed twice. `placesAlong` then takes the pass that
  keeps the order of the file.
- `gpx fix` edits the text of the file and does not write it anew, so that everything else stays as it is,
  down to the spaces.
- `gpx check` knows Garmin's course point names from its FIT SDK. Names of one word are confirmed by
  imports into Garmin Connect; how those of several words must be written in a GPX is not.
- `gpx join` keeps the whole step a waypoint lies on. Garmin leaves out a waypoint that is not exactly on
  the track, so thinning must not move the line away from it.
