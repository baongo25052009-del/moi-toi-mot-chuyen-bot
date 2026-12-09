#!/usr/bin/env python3
"""Build locations/millstreet.json (+ -curtain, -dawn) for E22 knocker-upper.

One street geometry, three states (same layout as town-button / town-button-day):
- millstreet:        night, client window DARK (asleep), neighbour window DARK (late shift)
- millstreet-curtain: night, client window = mill_window_curtain (lit + curtain half-drawn = signal)
- millstreet-dawn:    dawn, client + other windows LIT, neighbour window stays DARK (late shift)

Geometry: 5 terraced brick houses (house object, 8.6 m wide) in a row at z=-8,
fronts at z=-5; one upper window per house at y=2.4 (mill_window_* objects,
1.5x1.6 m, mounted proud of the front wall). Client house = centre (x=0),
window at x=-2.6; late-shift neighbour = house x=+8.6, window at x=+6.0.
Gas lamps flank the stage; two factory chimneys + a mill block stand far
behind the roofs (z=-30..-34) for the industrial-town read.
Re-run to regenerate; `npx tsx scripts/locations.ts --check` must say ok.
"""
import json, copy

ROOT = "/home/hatch/workspace/videos_unwitnessed/engine-test/new4-followup/locations"

HOUSES = [(-17.2, "#9a5a44"), (-8.6, "#8a4a3e"), (0, "#a85f46"),
          (8.6, "#7a4a3a"), (17.2, "#96604a")]
# upper-window x per house (left window of each house front)
WIN_X = {hx: hx - 2.6 for hx, _ in HOUSES}

def base():
    return {
        "sky": ["#0a0e24", "#16203e", "#3a2a55"],
        "terrain": {"colors": ["#6a6158", "#7a7266", "#5a5248"],
                    "height": 4, "flat": 13, "cell": 5, "seed": 7},
        "haze": ["#1a2038", 40, 260],
        "sun": {"dir": [2.42, 2.68, -9.7], "strength": 1.8,
                "color": "#c8d4f0", "range": 60},
        "ambient": 0.7,
        "shade": "#1e2438",
        "fill": 0.55,
        "ambience": "night",
        "wind": 0.2,
        "clouds": 0,
        "camera": {"from": [0, 1.6, 11], "to": [0, 1.6, 8.5],
                   "look": [0, 2.4, -14], "fov": 50},
        "stage": [0, 0, 1],
        "parts": [
            # cobbled street + pavement along the house fronts
            {"box": [44, 0.12, 20], "at": [0, 0, -2], "color": "#7d7266",
             "pattern": "tiles", "tile": 2},
            {"box": [44, 0.14, 1.8], "at": [0, 0, -5.6], "color": "#8a8074",
             "pattern": "tiles", "tile": 1.2},
            {"box": [44, 0.14, 1.8], "at": [0, 0, 6.4], "color": "#8a8074",
             "pattern": "tiles", "tile": 1.2},
            # terraced brick houses (fronts at z=-5)
            *[{"use": "house", "at": [hx, 0, -8], "color": c}
              for hx, c in HOUSES],
            # gas lamps flanking the stage (outside the 4.2 m stage span)
            {"use": "streetlamp", "at": [-6, 0, -3.5]},
            {"use": "streetlamp", "at": [6, 0, -3.5]},
            {"use": "streetlamp", "at": [-14, 0, -3.5]},
            {"use": "streetlamp", "at": [14, 0, -3.5]},
            # distant mill: two chimneys + a mill block above the rooftops.
            # Chimneys sit close behind the roofs (z=-18/-20), SHORT (9-10 m,
            # only ~3-4 m above the 5.7 m ridge) and centred on a house
            # (x=-8.6/+8.6) so a full roof sits behind each. At 13-22 m and
            # x=-13/+15 they showed as floating columns in the sky in the
            # vast set-ups (stills r1/r2: f0919, f1204).
            {"box": [1.4, 9, 1.4], "at": [-8.6, 4.5, -18], "color": "#8a4a3a"},
            {"box": [1.9, 0.6, 1.9], "at": [-8.6, 9.2, -18], "color": "#6a3a30"},
            {"box": [1.4, 10, 1.4], "at": [8.6, 5, -20], "color": "#8a4a3a"},
            {"box": [1.9, 0.6, 1.9], "at": [8.6, 10.2, -20], "color": "#6a3a30"},
            {"box": [16, 6, 8], "at": [2, 3, -32], "color": "#6a5a4e"},
            {"box": [16.4, 0.5, 8.4], "at": [2, 6.2, -32], "color": "#4a3e38"},
        ],
        "scatter": [
            {"use": "pebble", "count": 120, "area": [-20, -12, 20, 6],
             "keepOut": 2, "scale": [0.5, 1.0], "seed": 5},
        ],
    }

def window_part(kind, hx):
    return {"use": kind, "at": [WIN_X[hx], 2.4, -4.93]}

def build(name, winmap, sky=None, sun=None, ambient=None, shade=None,
          fill=None, haze=None, clouds=None, ambience=None):
    d = base()
    d["name"] = name
    for hx, kind in winmap.items():
        d["parts"].append(window_part(kind, hx))
    if sky is not None: d["sky"] = sky
    if sun is not None: d["sun"] = sun
    if ambient is not None: d["ambient"] = ambient
    if shade is not None: d["shade"] = shade
    if fill is not None: d["fill"] = fill
    if haze is not None: d["haze"] = haze
    if clouds is not None: d["clouds"] = clouds
    if ambience is not None: d["ambience"] = ambience
    with open(f"{ROOT}/{name}.json", "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"wrote {name}.json")

DARK, LIT, CURT = "mill_window_dark", "mill_window_lit", "mill_window_curtain"

# night: client (0) dark, neighbour (8.6) dark, others lit
night = {hx: LIT for hx, _ in HOUSES}
night[0] = DARK
night[8.6] = DARK
build("millstreet", night)

# night, curtain signal: client window shows the curtain pulled aside, lit
curtain = dict(night)
curtain[0] = CURT
build("millstreet-curtain", curtain)

# dawn: everyone lit except the late-shift neighbour, who is still asleep
dawn = {hx: LIT for hx, _ in HOUSES}
dawn[8.6] = DARK
build("millstreet-dawn", dawn,
      sky=["#2e2a4e", "#c98a5a", "#ffd9a0"],
      sun={"dir": [6, 2.5, -6], "strength": 2.6, "color": "#ffb36a", "range": 60},
      ambient=0.9, shade="#4a4460", fill=0.7,
      haze=["#e8c8a0", 40, 260], clouds=0.15, ambience="town")
