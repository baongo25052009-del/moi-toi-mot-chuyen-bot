#!/usr/bin/env python3
"""Build stories/buc-anh-chup-truoc-muoi-phut.json (E22) from narration.txt.

The 24 narration sentences are grouped into 16 shots (sentence boundaries
only, never split mid-sentence). Shot spans (from words.json, engine timing):
4.52 / 3.09 / 3.75 / 1.56 / 4.34 / 2.88 / 3.70 / 3.54 / 2.98 / 2.76 / 4.04 /
4.08 / 3.42 / 3.00 / 2.52 / 2.36 s. The engine splits longer shots into
2.5-3.5 s set-ups (planSetups), so the smooth-motion rhythm holds even
where a shot span is outside 2.5-3.5 s.
Re-run to regenerate; the joined `say` lines are verified against
audio/narration.txt by the script itself (AssertionError if they differ).
"""
import json, re, sys

NARR = "/home/hatch/workspace/videos_unwitnessed/batch_e21_e40/E22-photo-ten-minutes/audio/narration.txt"
OUT = "/home/hatch/workspace/videos_unwitnessed/engine-test/new4-followup/stories/buc-anh-chup-truoc-muoi-phut.json"

narr = open(NARR, encoding="utf-8").read().strip()
sents = re.split(r"(?<=[.])\s+", narr)
assert len(sents) == 24, len(sents)
assert sum(len(s.split()) for s in sents) == 241

# sentence index ranges (0-based, inclusive) per shot
GROUPS = [(0, 1), (2, 3), (4, 4), (5, 5), (6, 6), (7, 7), (8, 9), (10, 11),
          (12, 12), (13, 14), (15, 15), (16, 17), (18, 19), (20, 20),
          (21, 22), (23, 23)]

def say(a, b):
    return " ".join(sents[a:b + 1])

WHITE = "#f4f1ea"   # cake box (white)
RED = "#d8342c"     # red cloth: streak / scarf / scarf corner (red `paper` prop;
                    # no `scarf` prop exists in the catalog)
PINK = "#f7c6d9"    # strawberry cake (cake prop draws one candle)
GREY = "#9a8a7a"    # grey tabby kitten (2D `cat` prop, NOT a 3D object)
BALLOONS = [("#d9a05a", 0.20, 0.25, 0.7), ("#7a9a6a", 0.80, 0.25, 0.7),
            ("#b07a8a", 0.65, 0.20, 0.6)]

def balloons():
    return [{"type": "balloon", "color": c, "x": x, "z": z, "scale": s}
            for c, x, z, s in BALLOONS]

def nam(x=0.45, z=0.5, pose="stand", expression="neutral", facing="front", **kw):
    d = {"id": "nam", "x": x, "z": z, "pose": pose, "expression": expression,
         "facing": facing}
    d.update(kw)
    return d

def em(x=0.65, z=0.55, pose="stand", expression="neutral", facing="front", **kw):
    d = {"id": "em", "x": x, "z": z, "pose": pose, "expression": expression,
         "facing": facing}
    d.update(kw)
    return d

def box(x=0.5, z=0.4, scale=1.0, rotate=0, color=WHITE):
    return {"type": "box", "color": color, "x": x, "z": z, "scale": scale,
            "rotate": rotate}

def redpaper(x, z, scale, rotate=0):
    return {"type": "paper", "color": RED, "x": x, "z": z, "scale": scale,
            "rotate": rotate}

def cat(x=0.62, z=0.42, scale=0.7):
    return {"type": "cat", "color": GREY, "x": x, "z": z, "scale": scale}

def cake(x=0.5, z=0.35, scale=0.9, y=230):
    return {"type": "cake", "color": PINK, "x": x, "z": z, "scale": scale, "y": y}

SHOTS = [
    # 1. HOOK: the photo fills the frame (box tilted under the chair + red
    #    streak), pullOut reveals Nam holding the intact box + the print.
    {"say": say(0, 1), "location": "porch", "framing": "medium",
     "camera": "pullOut", "focus": "prop:0",
     "actors": [nam(0.62, 0.5, "hold", "worried", "left", holding="box")],
     "props": [box(0.5, 0.4, 1.0, 18), redpaper(0.56, 0.38, 0.35, -15),
               {"type": "camera", "x": 0.78, "z": 0.3, "scale": 0.6}],
     "beats": [{"at": "nằm", "actor": "nam", "expression": "surprised"},
               {"at": "ghế", "actor": "nam", "expression": "worried"}],
     "sfx": ["shutter"]},
    # 2. The camera shows ten minutes later; the red streak on the box edge.
    {"say": say(2, 3), "location": "porch", "framing": "medium",
     "camera": "pushIn", "focus": "nam",
     "actors": [nam(0.45, 0.5, "hold", "neutral", "front", holding="camera")],
     "props": [box(0.3, 0.35, 0.9), redpaper(0.33, 0.33, 0.3)],
     "beats": [{"at": "vệt", "actor": "nam", "expression": "suspicious"},
               {"at": "đỏ", "actor": "nam", "expression": "surprised"}],
     "sfx": ["click"]},
    # 3. Nam lifts the lid: strawberry jam on the birthday cake, grips the handle.
    {"say": say(4, 4), "location": "porch", "framing": "close",
     "camera": "drift", "focus": "prop:1",
     "actors": [nam(0.5, 0.5, "hold", "neutral")],
     "props": [box(0.42, 0.4, 0.9), cake(0.42, 0.42, 0.8, y=40)],
     "beats": [{"at": "mứt", "actor": "nam", "expression": "happy"},
               {"at": "siết", "actor": "nam", "pose": "hold",
                "expression": "determined"}],
     "sfx": ["rustle"]},
    # 4. He means to avoid the porch chair.
    {"say": say(5, 5), "location": "porch", "framing": "wide",
     "camera": "drift",
     "actors": [nam(0.35, 0.5, "walk", "worried", "right", holding="box",
                    moveTo=0.62)],
     "props": [],
     "beats": [{"at": "ghế", "actor": "nam", "expression": "worried"}],
     "sfx": []},
    # 5. At the door he lifts the box high so Em cannot bump it running out.
    {"say": say(6, 6), "location": "porch", "framing": "medium",
     "camera": "drift",
     "actors": [nam(0.45, 0.5, "holdUp", "determined", "front", holding="box"),
                em(0.7, 0.55, "run", "happy", "left", enter="right")],
     "props": [],
     "beats": [{"at": "cao", "actor": "nam", "pose": "holdUp",
                "expression": "determined"},
               {"at": "đón", "actor": "em", "expression": "laugh"}],
     "sfx": ["footsteps"]},
    # 6. Cake in the middle of the table, bow off, empty box set aside.
    {"say": say(7, 7), "location": "birthday-room", "framing": "medium",
     "camera": "drift", "focus": "prop:0",
     "actors": [nam(0.44, 0.5, "hold", "neutral", "right")],
     "props": [cake(0.48, 0.35), box(0.7, 0.3, 0.8)] + balloons(),
     "beats": [{"at": "giữa", "actor": "nam", "expression": "happy"},
               {"at": "cất", "actor": "nam", "expression": "neutral"}],
     "sfx": ["paper"]},
    # 7. The candle is blown out, cake still whole; then Em hears the meow.
    {"say": say(8, 9), "location": "birthday-room", "framing": "medium",
     "camera": "drift",
     "actors": [nam(0.4, 0.5, "talk", "neutral", "right"),
                em(0.68, 0.55, "think", "surprised", "left")],
     "props": [cake()],
     "beats": [{"at": "thổi", "actor": "nam", "fx": "smoke"},
               {"at": "mèo", "actor": "em", "expression": "surprised",
                "sfx": "meow"}],
     "sfx": []},
    # 8. A kitten crouches under the porch chair; rain lashes its paws.
    {"say": say(10, 11), "location": "porch", "framing": "wide",
     "camera": "drift", "fx": ["rain"],
     "actors": [em(0.35, 0.5, "think", "worried", "right")],
     "props": [cat()],
     "beats": [{"at": "co", "actor": "em", "expression": "worried"},
               {"at": "chân", "actor": "em", "expression": "sad"}],
     "sfx": ["rain"]},
    # 9. Em pulls the red scarf off the chair, sets it on a dry spot.
    {"say": say(12, 12), "location": "porch", "framing": "medium",
     "camera": "drift", "fx": ["rain"],
     "actors": [em(0.5, 0.5, "reach", "determined", "right")],
     "props": [redpaper(0.62, 0.4, 0.6, -10), cat(0.62, 0.45)],
     "beats": [{"at": "kéo", "actor": "em", "pose": "reach"},
               {"at": "khô", "actor": "em", "expression": "happy"}],
     "sfx": ["rustle"]},
    # 10. The kitten nestles against the chair leg; Nam looks at the photo again.
    {"say": say(13, 14), "location": "porch", "framing": "medium",
     "camera": "drift", "fx": ["rain"],
     "actors": [nam(0.4, 0.5, "think", "suspicious", "right",
                    holding="camera")],
     "props": [cat(0.62, 0.45), redpaper(0.66, 0.4, 0.5)],
     "beats": [{"at": "ảnh", "actor": "nam", "expression": "suspicious"},
               {"at": "ghế", "actor": "nam", "expression": "surprised"}],
     "sfx": ["click"]},
    # 11. The chair he avoided all afternoon is exactly where Em needs a
    #     shelter for the kitten.
    {"say": say(15, 15), "location": "porch", "framing": "wide",
     "camera": "drift", "fx": ["rain"],
     "actors": [nam(0.35, 0.5, "think", "surprised", "right"),
                em(0.65, 0.55, "talk", "happy", "left")],
     "props": [cat(0.62, 0.45), redpaper(0.66, 0.4, 0.5)],
     "beats": [{"at": "mái", "actor": "nam", "expression": "surprised"},
               {"at": "mèo", "actor": "em", "expression": "happy"}],
     "sfx": []},
    # 12. Nam looks at the empty box, opens one side, tilts it into a shelter.
    {"say": say(16, 17), "location": "porch", "framing": "medium",
     "camera": "drift", "fx": ["rain"],
     "actors": [nam(0.45, 0.5, "hold", "determined")],
     "props": [box(0.5, 0.4, 1.0, 25), redpaper(0.55, 0.38, 0.4, 20)],
     "beats": [{"at": "úp", "actor": "nam", "pose": "push",
                "expression": "determined"},
               {"at": "che", "actor": "nam", "expression": "grin"}],
     "sfx": ["rustle"]},
    # 13. The kitten crawls in, dragging a scarf corner; a red corner sticks out.
    {"say": say(18, 19), "location": "porch", "framing": "close",
     "camera": "drift", "focus": "prop:0", "fx": ["rain"],
     "actors": [em(0.75, 0.5, "stand", "happy", "left")],
     "props": [box(0.5, 0.4, 1.0, 25), cat(0.52, 0.42, 0.6),
               redpaper(0.58, 0.38, 0.35, -20)],
     "beats": [{"at": "chui", "actor": "em", "expression": "surprised",
                "sfx": "meow"},
               {"at": "đỏ", "actor": "em", "fx": "sparkle"}],
     "sfx": []},
    # 14. MATCH SHOT: ten minutes later, photo and scene agree — same angle
    #     as the opening (pullOut to the opening recomposition).
    {"say": say(20, 20), "location": "porch", "framing": "wide",
     "camera": "pullOut", "fx": ["rain"],
     "actors": [nam(0.4, 0.5, "stand", "happy", "front"),
                em(0.65, 0.55, "stand", "happy", "left")],
     "props": [box(0.5, 0.38, 1.0, 18), redpaper(0.56, 0.36, 0.35, -15),
               cat(0.52, 0.42, 0.6)],
     "beats": [{"at": "khớp", "actor": "nam", "expression": "grin",
                "fx": "sparkle"}],
     "sfx": ["chime"]},
    # 15. The box really is under the chair; the red streak is the scarf corner.
    {"say": say(21, 22), "location": "porch", "framing": "medium",
     "camera": "drift", "focus": "prop:0", "fx": ["rain"],
     "actors": [nam(0.45, 0.5, "stand", "happy", "right")],
     "props": [box(0.5, 0.4, 1.0, 18), redpaper(0.56, 0.38, 0.35, -15),
               cat(0.52, 0.42, 0.6)],
     "beats": [{"at": "thật", "actor": "nam", "expression": "happy"},
               {"at": "khăn", "actor": "nam", "fx": "glow"}],
     "sfx": []},
    # 16. And the cake — Em is already on her second slice.
    {"say": say(23, 23), "location": "birthday-room", "framing": "medium",
     "camera": "drift",
     "actors": [em(0.5, 0.5, "talk", "laugh", "front"),
                nam(0.25, 0.5, "stand", "happy", "right")],
     "props": [cake()] + balloons(),
     "beats": [{"at": "hai", "actor": "em", "expression": "laugh"}],
     "sfx": ["laugh"]},
]

assert len(SHOTS) == len(GROUPS) == 16
joined = " ".join(s["say"] for s in SHOTS)
assert joined == narr, "joined say != narration.txt"

story = {
    "title": "Buc Anh Chup Truoc Muoi Phut",
    "voice": "hai-dang-vieneu",
    "rate": "+5%",
    "music": "curious",
    "noTransitionSfx": True,
    "cast": {
        "nam": {"color": "#3a6fd8", "outfit": "tshirt", "hair": "short",
                "hairColor": "#1a1a1a", "hat": "none", "build": "kid"},
        "em": {"color": "#f2c230", "outfit": "dress", "hair": "ponytail",
               "hairColor": "#2a1a10", "hat": "none", "build": "kid",
               "lashes": True},
    },
    "shots": SHOTS,
}
json.dump(story, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("wrote", OUT, "shots", len(SHOTS), "words",
      sum(len(s["say"].split()) for s in SHOTS))
print("joined say == narration.txt: OK")
