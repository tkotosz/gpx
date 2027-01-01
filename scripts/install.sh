#!/bin/sh
# Installs the gpx command and the GPX Preview app (start menu, GPX files), for this user only.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
data="${XDG_DATA_HOME:-$HOME/.local/share}"
page="${XDG_CACHE_HOME:-$HOME/.cache}/gpx-preview/viewer.html"
# Chrome names an app window after its address. The desktop entry needs the same name, or the window
# gets Chrome's icon.
window="chrome-_$(printf %s "$page" | tr / _)-Default"

chmod +x "$root/src/cli.ts"
mkdir -p "$HOME/.local/bin" "$data/applications" "$data/icons/hicolor/scalable/apps"
ln -sf "$root/src/cli.ts" "$HOME/.local/bin/gpx"
cp "$root/src/viewer/icon.svg" "$data/icons/hicolor/scalable/apps/gpx-preview.svg"
# from before the command was called gpx
rm -f "$HOME/.local/bin/gpx-preview" "$data/applications/gpx-preview.desktop"
cat > "$data/applications/$window.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=GPX Preview
Comment=Shows a GPX file on a map
Exec="$root/src/cli.ts" view %F
Icon=gpx-preview
StartupWMClass=$window
Categories=Utility;
Keywords=gpx;route;track;map;
MimeType=application/gpx+xml;
DESKTOP
update-desktop-database "$data/applications"
gtk-update-icon-cache -qtf "$data/icons/hicolor" 2>/dev/null || true
xdg-mime default "$window.desktop" application/gpx+xml
echo "GPX files now open with: $(xdg-mime query default application/gpx+xml)"
