#!/usr/bin/env python3
"""Build stories/knocker-upper.json (E22 MỚI) from narration.txt.

The 18 narration sentences are grouped into 13 shots (sentence boundaries
only, never split mid-sentence). Shot spans come from words.json (engine
timing) at make time; the engine splits longer shots into 2.5-3.5 s set-ups
(planSetups), so the smooth-motion rhythm holds even where a shot span is
outside 2.5-3.5 s.
Re-run to regenerate; the joined `say` lines are verified against
narration.txt by the script itself (AssertionError if they differ).

Locations: millstreet (night) / millstreet-curtain (night, client window
shows the curtain pulled aside, lit) / millstreet-dawn (dawn, windows lit
except the late-shift neighbour's, still dark) + bedroom (existing, night
tint) for the blanket beat. The pole is the engine's `knockpole` prop
(2.64 m museum stick); upstairs windows are the `mill_window_*` objects
baked into the locations. All on-screen text is Vietnamese.
"""
import json, re

NARR = "/home/hatch/workspace/videos_unwitnessed/batch_e21_e40/E22-knocker-upper/narration.txt"
OUT = "/home/hatch/workspace/videos_unwitnessed/engine-test/new4-followup/stories/knocker-upper.json"

narr = re.sub(r"\s+", " ", open(NARR, encoding="utf-8").read()).strip()
sents = re.split(r"(?<=[.]) ", narr)
assert len(sents) == 18, len(sents)
assert sum(len(s.split()) for s in sents) == 232

# sentence index ranges (0-based, inclusive) per shot
GROUPS = [(0, 1), (2, 2), (3, 3), (4, 4), (5, 5), (6, 7), (8, 8),
          (9, 10), (11, 11), (12, 13), (14, 14), (15, 16), (17, 17)]

def say(a, b):
    return " ".join(sents[a:b + 1])

def actor(id, x=0.45, z=0.5, pose="stand", expression="neutral",
          facing="front", **kw):
    d = {"id": id, "x": x, "z": z, "pose": pose, "expression": expression,
         "facing": facing}
    d.update(kw)
    return d

def knock(x=0.45, z=0.5, pose="hold", expression="neutral", **kw):
    return actor("knocker", x, z, pose, expression, **kw)

def sign(label, x=0.5, z=0.25, scale=1.0):
    return {"type": "arrowsign", "label": label, "x": x, "z": z, "scale": scale}

SHOTS = [
    # 0. HOOK: night street, the man with the pole under your house.
    {"say": say(0, 1), "location": "millstreet", "time": "night",
     "framing": "wide", "camera": "drift",
     "actors": [knock(0.45, 0.5, "stand", "determined", holding="knockpole")],
     "beats": [{"at": "sào", "actor": "knocker", "expression": "determined"}],
     "sfx": ["wind", "footsteps"]},
    # 1. He taps the right upstairs window, then waits for you to appear.
    {"say": say(2, 2), "location": "millstreet", "time": "night",
     "framing": "medium", "camera": "pushIn",
     "actors": [knock(0.30, 0.5, "reach", "neutral", holding="knockpole")],
     "beats": [{"at": "gõ", "actor": "knocker", "expression": "determined",
                "sfx": "knock"}],
     "sfx": ["knock"]},
    # 2. Industrial towns: early-shift workers had to reach the mill at dawn.
    {"say": say(3, 3), "location": "millstreet", "time": "night",
     "framing": "wide", "camera": "drift",
     "actors": [actor("worker", 0.3, 0.5, "walk", "determined", "right",
                      moveTo=0.7),
                knock(0.78, 0.45, "stand", "neutral", facing="left")],
     "props": [sign("CA SỚM", 0.3, 0.3)],
     "beats": [{"at": "xưởng", "actor": "worker", "expression": "determined"}],
     "sfx": ["footsteps"]},
    # 3. The early-shift worker pays the knocker to wake him.
    {"say": say(4, 4), "location": "millstreet", "time": "night",
     "framing": "medium", "camera": "drift",
     "actors": [actor("worker", 0.35, 0.5, "hold", "neutral", "right",
                      holding="bag"),
                knock(0.65, 0.5, "hold", "happy", facing="left")],
     "beats": [{"at": "trả", "actor": "worker", "expression": "happy"}],
     "sfx": ["coins"]},
    # 4. Every morning he walks the street, pole long enough for upstairs.
    {"say": say(5, 5), "location": "millstreet", "time": "night",
     "framing": "wide", "camera": "drift",
     "actors": [knock(0.25, 0.5, "walk", "neutral", facing="right",
                      holding="knockpole", moveTo=0.75)],
     "beats": [{"at": "sào", "actor": "knocker", "expression": "determined"}],
     "sfx": ["footsteps", "wind"]},
    # 5. The hard part: knowing whom he woke. Three taps.
    {"say": say(6, 7), "location": "millstreet", "time": "night",
     "framing": "medium", "camera": "pushIn",
     "actors": [knock(0.30, 0.5, "reach", "determined", holding="knockpole")],
     "props": [sign("GÕ 3 TIẾNG", 0.5, 0.25)],
     "beats": [{"at": "ba", "actor": "knocker", "expression": "determined",
                "sfx": "knock"}],
     "sfx": ["knock"]},
    # 6. Inside: the man in bed just pulls the blanket over his head.
    # bedroom-night (own location; bedroom.json is shared by perfect-nap /
    # mona-lisa): night sky so the window reads night, actor set back
    # (z 0.25) + bed prop sunk (y -60) so the lying bean sits ON the
    # mattress instead of on the floor (stills r1: f0675).
    {"say": say(8, 8), "location": "bedroom-night", "time": "night",
     "framing": "medium", "camera": "drift",
     "actors": [actor("worker", 0.5, 0.25, "lie", "sleepy")],
     "props": [{"type": "bed", "color": "#4f78c9", "x": 0.5, "z": 0.4, "y": -60}],
     "beats": [{"at": "trùm", "actor": "worker", "expression": "sleepy",
                "fx": "zzz"}],
     "sfx": ["rustle"]},
    # 7. Outside, he still waits. He taps again.
    {"say": say(9, 10), "location": "millstreet", "time": "night",
     "framing": "medium", "camera": "drift",
     "actors": [knock(0.45, 0.5, "stand", "neutral", holding="knockpole")],
     "beats": [{"at": "đợi", "actor": "knocker", "expression": "neutral"},
               {"at": "nữa", "actor": "knocker", "expression": "determined",
                "sfx": "knock"}],
     "sfx": ["knock", "wind"]},
    # 8. Only when the curtain slides aside and the client signals does he move on.
    {"say": say(11, 11), "location": "millstreet-curtain", "time": "night",
     "framing": "medium", "camera": "pushIn",
     "actors": [knock(0.45, 0.5, "wave", "happy")],
     "props": [sign("ĐÃ DẬY", 0.5, 0.25)],
     "beats": [{"at": "rèm", "actor": "knocker", "expression": "surprised"},
               {"at": "hiệu", "actor": "knocker", "expression": "happy"}],
     "sfx": ["chime"]},
    # 9. Next door: same floor, same street. The pole glides past that window.
    {"say": say(12, 13), "location": "millstreet", "time": "night",
     "framing": "wide", "camera": "drift",
     "actors": [knock(0.3, 0.5, "walk", "neutral", facing="right",
                      holding="knockpole", moveTo=0.6)],
     "beats": [{"at": "lướt", "actor": "knocker", "expression": "neutral"}],
     "sfx": ["footsteps"]},
    # 10. That neighbour works the late shift — and he still has a whole
    # row of clients to wake before the mill starts.
    {"say": say(14, 14), "location": "millstreet", "time": "night",
     "framing": "wide", "camera": "drift",
     "actors": [knock(0.3, 0.5, "walk", "neutral", facing="right",
                      holding="knockpole", moveTo=0.65)],
     "props": [sign("CA MUỘN", 0.78, 0.3)],
     "beats": [{"at": "muộn", "actor": "knocker", "expression": "neutral"}],
     "sfx": ["footsteps"]},
    # 11. Dawn: windows lit, he takes the pole down; the woken yawn in the mill.
    {"say": say(15, 16), "location": "millstreet-dawn", "time": "dawn",
     "framing": "wide", "camera": "drift",
     "actors": [actor("worker", 0.3, 0.5, "walk", "sleepy", "right",
                      moveTo=0.55),
                actor("worker2", 0.55, 0.45, "walk", "sleepy", "right",
                      moveTo=0.68),
                knock(0.86, 0.5, "stand", "happy", facing="front",
                      holding="knockpole")],
     "beats": [{"at": "ngáp", "actor": "worker", "expression": "sleepy"}],
     "sfx": ["footsteps", "birds"]},
    # 11. Kicker: tomorrow, before anyone must wake, the street's alarm
    # clock is already out on the street.
    {"say": say(17, 17), "location": "millstreet-dawn", "time": "dawn",
     "framing": "full", "camera": "pullOut",
     "actors": [knock(0.45, 0.5, "stand", "smug", holding="knockpole")],
     "beats": [{"at": "rồi", "actor": "knocker", "expression": "grin"}],
     "sfx": ["chime"],
     "insert": {"type": "bigtext", "title": "ĐỒNG HỒ BÁO THỨC",
                "lines": ["CỦA CẢ DÃY PHỐ"], "color": "#f2c230"}},
]

story = {
    "title": "Nguoi Kiem Tien Bang Cach Go Cua So Luc Ca Pho Ngu",
    "voice": "hai-dang-vieneu",
    "rate": "+5%",
    "music": "mystery",
    "noTransitionSfx": True,
    "cast": {
        "knocker": {
            "color": "#2e2a26", "outfit": "suit", "hat": "cap",
            "hatColor": "#1e1a16", "hair": "old", "hairColor": "#c8c0b0",
            "mustache": True, "tie": "#2a2118",
        },
        "worker": {
            "color": "#4a5a6a", "outfit": "shirt", "hat": "cap",
            "hatColor": "#3a2a1a", "hair": "short", "hairColor": "#2a1a10",
        },
        "worker2": {
            "color": "#5a6a4a", "outfit": "shirt", "hat": "cap",
            "hatColor": "#2a2a22", "hair": "short", "hairColor": "#1a1a10",
        },
    },
    "shots": SHOTS,
}

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(story, f, ensure_ascii=False, indent=2)
    f.write("\n")

# verify: say-join must equal the narration verbatim
joined = " ".join(s["say"] for s in SHOTS)
assert joined == narr, "say-join differs from narration.txt"
assert sum(len(s["say"].split()) for s in SHOTS) == 232
print(f"wrote {OUT}: {len(SHOTS)} shots, 232 words, say-join == narration.txt")
