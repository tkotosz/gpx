# gpx

Looks into GPX files: on a map in a window, or as text in the terminal. Made for checking a planned
route without uploading it anywhere.

![A route on Mallorca in the window: map, waypoint icons and elevation profile](docs/window.webp)

    gpx view a.gpx b.gpx    # a map for each, in a window of its own
    gpx details route.gpx   # distance, climbing and a list of the waypoints
    gpx pois route.gpx      # the waypoints with their descriptions
    gpx check day-*.gpx     # what Garmin or Ride with GPS would not show as meant
    gpx fix day-*.gpx       # gives waypoints the types both of them know
    gpx join -o trip.gpx day-1.gpx day-2.gpx   # the days of a trip in one file
    open route.gpx          # the same as gpx view, as is a double-click

`details`, `pois` and `check` take several files, and `--json` for everything as data. Waypoints are in
route order, each with its distance from the start and the climbing up to it.

## Checking

`gpx check` finds waypoints beside the track, which Garmin leaves out, and waypoint types that Garmin
Connect (`<type>`) or Ride with GPS (`<cmt>`) does not know. It also points at what may be a mistake: a
long straight line, an interrupted track, a day that does not start where the one before ended. It
changes nothing, and ends with 1 when there is a problem.

## Fixing

`gpx fix` gives each waypoint the type that Garmin Connect (`<type>`) and Ride with GPS (`<cmt>`) have for
its kind: a `camping` becomes `campsite` for Garmin. Types they know already stay, and so does a comment
someone wrote. Nothing else in the file changes. It writes a copy, `route-fixed.gpx` for `route.gpx`, and
never replaces one that exists. `--overwrite` changes the file itself.

Garmin has no type for some kinds, such as swimming and parking. Those become `generic`, a plain flag.

## Joining

`gpx join` puts the files into one line, in the order given, and thins it: it stays within 5 m of the
original, and 2 m in elevation. Every waypoint says which day it is from, and one that is on two days is
kept once. `--without water,food,"bike shop"` leaves out kinds of waypoints, `--route-only` all of them.
With one file it does the same for that one. A file that exists is never replaced.

## The window

It shows the route with its direction, waypoints, an elevation profile, distance and ascent. `gpx view`
without a file, or GPX Preview in the start menu, shows an empty map.

A file dropped on a window, or picked with "Open file…", replaces the route shown there.

The window is Chrome's app mode: a page without tabs or address bar. `gpx view` writes the route to
`~/.cache/gpx-preview`, next to a copy of the page, and opens that. There is no server and the file is
not uploaded: only map tiles are fetched, for the area on the screen. Routes older than a day are
removed on the next run. Without Chrome or Chromium it opens in the default browser.

Waypoints get an icon when the file says what they are: by the Ride with GPS type in `<cmt>`
(`water`, `bike_shop`), else the Garmin symbol in `<sym>` (`Drinking Water`), else `<type>`. Others
are a blue dot. Icons: Material Design Icons (Apache 2.0).

Maps: OpenFreeMap (Clean), CyclOSM (Cycling), OpenTopoMap (Hiking). None needs a key.

## Install

Needs Node 24 or newer and a Linux desktop.

    git clone https://github.com/tkotosz/gpx.git
    cd gpx
    npm install
    npm run install-app

This builds the page, links `gpx` into `~/.local/bin`, adds the app to the start menu and makes
it the default program for GPX files. The folder is used in place: after moving it, run
`npm run install-app` again. To undo, delete:

- `~/.local/bin/gpx`
- `~/.local/share/applications/chrome-*gpx-preview*.desktop`
- `~/.local/share/icons/hicolor/scalable/apps/gpx-preview.svg`

## Development

`AGENTS.md` has the commands, the layout and the rules that are easy to break.

## License

[MIT](LICENSE). Map data © OpenStreetMap contributors.
