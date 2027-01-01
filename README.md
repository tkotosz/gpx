# gpx

Looks into GPX files: on a map in a window, or as text in the terminal. Made for checking a planned
route without uploading it anywhere.

![A route on Mallorca in the window: map, waypoint icons and elevation profile](docs/window.webp)

    gpx view a.gpx b.gpx    # a map for each, in a window of its own
    gpx details route.gpx   # distance, climbing and a list of the waypoints
    gpx pois route.gpx      # the waypoints with their descriptions
    open route.gpx          # the same as gpx view, as is a double-click

`details` and `pois` take several files, and `--json` for everything in them as data. Waypoints are in
route order, each with its distance from the start.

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
