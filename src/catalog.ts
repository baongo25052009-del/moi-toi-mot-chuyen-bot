// Every id the story JSON may use. The zod schema is built from these lists,
// so a typo in a story file fails validation with the list of valid options.

export const BACKGROUNDS = [
  "office", // desks, windows with city view
  "bedroom", // cozy home interior, window, bed
  "livingroom", // couch, tv, lamp
  "kitchen", // counters, cabinets, fridge
  "classroom", // chalkboard, desks
  "lab", // science lab, shelves of flasks
  "store", // shop shelves and counter
  "prison", // cell block corridor
  "cell", // single small cell with barred window
  "hospital", // clean ward, bed, curtain
  "courtroom", // judge bench, wood panels
  "factory", // conveyor belts, pipes
  "bar", // saloon / bar interior
  "street", // town street with buildings
  "city", // downtown skyline, big buildings
  "suburb", // houses, lawns
  "field", // open grass hills
  "farm", // barn, fence, field
  "forest", // trees
  "desert", // dunes, cactus
  "western", // wild-west main street
  "mountain", // snowy peaks
  "beach", // sand, sea
  "sea", // open ocean, horizon
  "shipdeck", // on a wooden ship deck
  "space", // stars and a planet
  "moon", // lunar surface, earth in sky
  "cave", // dark rocky cave
  "stage", // spotlight stage / studio void for explanations
  "void", // plain gradient for graphics inserts
] as const;

export const TIMES = ["day", "sunset", "night", "dawn"] as const;

export const POSES = [
  "stand", // relaxed, arms down
  "talk", // one hand gesturing
  "point", // arm extended toward facing direction
  "pointDown", // arm extended down-forward toward a desk object (E27 v3: operator points at the book on the desk for "tra")
  "pointBook", "pointBook2", // E27 v4: hand straight down onto a book flat on the desk (S10/S3 fix — pointDown overshoots past the book into the machine)
  "pointMap", // E27 v4: long up-right reach to grip the map's top corner, where the X is (S11 fix)
  "fix", // E27 v5: repairman's hand on the signal machine's face (S18)
  "fixTurn", // E27 v5: same hand shifted down-right on the machine face, so beats can turn it (S18)
  "wave",
  "armsUp", // celebrating / panic
  "shrug",
  "think", // hand on chin
  "crossed", // arms crossed
  "hips", // hands on hips
  "hold", // both hands in front holding something
  "receive", // both hands cupped at chest/shoulder height to take something handed over (E22 v4 handover)
  "holdUp", // one hand raised holding something up
  "strum", // B03: right hand low over the guitar body, alternating with hold so the arm visibly strums
  "facepalm",
  "sit",
  "sitLow", // B03: deep sit — butt at seat height (~105 drop), for sitting ON the couch prop
  "walk",
  "carryPole", // waist-side pole carry: right hand low/outboard, pole vertical beside the body, never across the face (E22 v4 fix4)
  "run",
  "fall", // flailing, tilted
  "lie", // lying on the ground
  "liePull", // lying, right arm pulling a blanket up over the head (E22 v4)
  "cower", // crouched, hands up defensively
  "push", // both arms forward
  "reach", // one arm reaching up
  "hammer", // swinging a tool overhead
  "type", // hands forward low (keyboard)
  "phone", // hand at ear
  "placeUp", // F01 v2: right hand up to the west dragon's mouth (place the ball)
  "pointDownLow", // F01 v2: right hand down low toward the toads
  "pointKnob", // F04 v2: right hand almost straight down onto the gold pachinko knob (S4 fix)
  "bow", // F01 v2: body leans forward, head drops (kui dau)
  "shakeL", "shakeR", "shakeHead", "placeCard", // F01 v2: head-shake pair; F04 v2b: shakeHead = shakeL with both arms hanging (S10 fix); F04 v3: placeCard = hand onto a countertop (S15 fix)
  // B02 R6 (01/12): new poses, additive only — old poses untouched.
  "rubEyes", // S2: right hand on the face, scrubbing (aim.ts wave ±10)
  "drive", // S2/S4/S6: seated at the wheel — LEFT hand on the rim (facing left, the left arm reaches screen-right toward the wheel), right arm hangs free to wave/point
  "nod", // S7: clear down-nod (headTilt -26, tilt -8), held ~0.5s on "gật"
  "patShoulder", // S9: right hand reaches to the seated Quân's shoulder (dy 55 = seated-shoulder height, ~58 rig units below a standing shoulder)
  "leanBack", // S7: slumped asleep — sit legs, body/head tipped back (positive tilt = away from facing)
  "lookL", "lookR", // S2: head-tilt scan pair (no headYaw/facing-per-beat in the engine); S2 is split into two shots for the real facing flip
  // v8 Masterpiece Expressive Action Library (30 fluid storytelling & viral poses — zero broken limbs!)
  "read", // both hands holding open book/paper/phone looking down
  "phoneLook", // looking closely & texting on smartphone in front of chest
  "eat", // right hand bringing food/spoon up to mouth with animated motion
  "drink", // raising cup/bottle smoothly to mouth
  "cook", // animated stirring/flipping cooking motion
  "write", // leaning slightly forward writing/drawing briskly
  "sweep", // holding broom/mop sweeping smoothly side to side
  "photo", // holding camera up to eyes taking a snapshot
  "checkWatch", // raising left wrist & looking down to check the time
  "countMoney", // brisk animated fingers counting cash excitedly
  "cheer", // celebratory rhythmic double-fist pump + joyful bounce
  "clap", // animated rhythmic clapping hands together in front of chest
  "cry", // hunched shoulders, both hands dabbing eyes sobbing
  "laughBelly", // leaning back clutching belly laughing hysterically
  "pray", // palms pressed together pleading / praying earnestly
  "shockJump", // startled airborne jump with flared arms & wide legs
  "whisper", // leaning forward with hand cupped beside mouth sharing a secret
  "salute", // crisp respectful salute to forehead
  "meditate", // peaceful zen hovering/seated pose, palms resting outward
  "collapse", // dramatic slumped knees-bent defeat / faint pose
  "sneak", // hunched low stealthy tiptoeing pose
  "punch", // kinetic forward action punch with rear guard hand
  "kick", // dynamic high martial-arts kick
  "dodge", // leaning sharply back dodging an incoming surprise
  "hero", // confident proud hands-on-hips chest-out hero stance
  "dance", // joyful rhythmic groove arms & body swing
  "pointUp", // eureka "Aha!" right finger raised high to sky
  "accuse", // dramatic Ace-Attorney forward lunge pointing directly ahead
  "rideBike", // leaning forward gripping handlebars with cycling leg motion
  "holdUmbrella", // arm held steadily up carrying an umbrella
  // v10 Multi-Genre Mastery Action Library (+20 poses: Horror, Mystery, Comedy, Fantasy -> 99 total!)
  "shiver", // trembling hugged arms from fear or cold (horror/winter)
  "peek", // cautious sideways lean peeking around a corner/doorway (horror/mystery)
  "flashlight", // arm extended sweeping a beam across the dark (horror/mystery)
  "freeze", // startled hands raised palms-out frozen in tracks (horror/surprise)
  "crawl", // low hands-and-knees stealth/escape crawl (horror/action)
  "backAway", // recoiling backward defensively with raised hands (horror/surprise)
  "inspect", // leaning closely examining a clue with magnifier/eyes (mystery)
  "openDoor", // reaching forward turning a doorknob carefully (mystery/horror)
  "unlock", // hunched working a key/lockpick into a lock (mystery)
  "takeNotes", // left hand holding notebook, right hand jotting clues briskly (mystery)
  "jawDrop", // both hands gripping cheeks in extreme comic shock (comedy/surprise)
  "slapForehead", // dramatic comic double-take forehead slap (comedy)
  "beg", // knees bent palms pressed pleading dramatically (comedy/drama)
  "flex", // confident comic double-biceps flex (comedy/action)
  "selfie", // arm extended high snapping a cheerful selfie (comedy/daily)
  "castSpell", // dynamic dual-hand arcane spellcasting stance (fantasy)
  "levitate", // mystical floating hover with glowing aura poise (fantasy)
  "swordSlash", // heroic sweeping blade slash motion (fantasy/action)
  "shieldBlock", // braced defensive guard blocking an incoming blow (fantasy/action)
  "summon", // one hand thrust skyward summoning energy/portal (fantasy)
  // v11 What-If / Giáo Sư Bút Long-Form Action Pack (+12 poses -> 111 total!)
  "handSign", // holding up a handwritten warning sign/note (e.g., "ĐỪNG MỞ!")
  "blushShy", // shy fingertips touching together at chest (Crush awkward/cute pose!)
  "checkPocket", // pulling open hoodie pocket looking down in shock (+2.000đ money pop!)
  "hugSelf", // wrapping arms tightly around torso shivering from cold/fear
  "barricade", // leaning full weight pressing both palms hard against a door/wall
  "radioTalk", // holding walkie-talkie up beside mouth talking urgently
  "buildFire", // crouched low rubbing/lighting survival fire on ground
  "pointBrain", // tapping temple confidently ("IQ 1000" big-brain pose!)
  "chinSmug", // graceful hand under chin smiling smoothly ("EQ 1000" pose!)
  "reachGlass", // palm pressed emotionally flat against glass door/window
  "protect", // arm swept wide stepping protectively in front of someone
  "dropMoney", // hands flung wide as money bills burst out everywhere
  // v14 Ricks-Style Physical Action Poses (+8 concrete acting poses -> 119 total!)
  "floatZeroG", // weightless zero-gravity drifting arms & curled buoyant legs
  "swim", // active breaststroke/freestyle swimming arms & kicking legs
  "climb", // alternating upward reaching hands & climbing knees
  "dig", // forward lunge thrusting shovel/tool downward into earth
  "chop", // two-handed overhead axe/tool chop swing downward
  "flySuper", // aerodynamic outstretched flying pose with trailing legs
  "treadWater", // upright survival treading/splashing arms in deep water
  "pressButton", // deliberate leaning lunge pressing a console button/switch
  // v15 Contact-Accurate Causal Interaction Poses (+5 poses -> 124 total!)
  "crouchPick", // deep knee-bend crouch reaching hand down to ground/foot
  "throwArm", // athletic wind-up and forward release arm throw
  "grabCollar", // forward reach and pull gripping another actor's collar/sleeve
  "holdEyeLevel", // arm raised clearly to eye height inspecting/dropping an object
  "holdHandle", // body braced holding firmly onto a door handle/railing anchor
  // v16 Visual Storytelling, Cutaway & Expressive Action Poses (+5 poses -> 129 total!)
  "sprintRace", // athletic leaning full-speed track sprint with pumping arms & high stride
  "brawlFight", // dynamic forward boxing/combat lunge with high guard hand
  "handOver", // leaning forward presenting an object clearly toward another actor
  "receiveItem", // reaching out with open hands receiving an object from another actor
  "examineFloor", // crouched/stooped attentively inspecting floor clues, cables, or key glints
] as const;

export const EXPRESSIONS = [
  "neutral",
  "smug",
  "happy",
  "laugh",
  "grin", // big toothy grin
  "surprised", // round eyes, small o mouth
  "shocked", // round eyes, gritted teeth
  "angry",
  "furious", // red face
  "sad",
  "worried", // sweat drop
  "scared",
  "suspicious", // squint
  "determined",
  "sleepy",
  "yawn", // closed eyes and an animated open mouth, distinct from armsUp
  "crazy", // spiral/wide eyes, huge grin
  "wink",
  "bored",
  "dead", // x eyes
  "love",
  // v8 Expressive Viral Faces
  "cry", // streaming animated teardrops + trembling pout
  "blush", // rosy embarrassed cheeks + shy smile
  "scheming", // sneaky genius squint + devious grin
  "starstruck", // sparkling star eyes + thrilled awe
  "sweatSmile", // awkward nervous grin + big sweat drop
  "cool", // calm confident half-lidded smirk
  // v10 Multi-Genre Viral Faces (+6 -> 33 total!)
  "terrified", // horror wide trembling pupils, pale dread brow, gaping scream
  "mindBlown", // huge sparkling awe eyes, raised brows, blown-away open grin
  "smirk", // sly confident one-sided brow raise & asymmetric grin
  "disgusted", // scrunched nose/eyes & wavy cringe mouth (comedy)
  "puppyEyes", // giant shimmering pleading eyes & upturned brows (comedy/heartwarming)
  "possessed", // eerie glowing supernatural eyes & uncanny smile (horror/fantasy)
  // v11 What-If Viral Faces (+4 -> 37 total!)
  "zombieSad", // pale misty glowing zombie eyes with bittersweet tearful brow (Crush Zombie!)
  "heartbreak", // stunned blushing heartbreak eyes with tiny cracked heart glint (+2.000đ lie!)
  "genius", // razor-sharp confident calculated eyes & smirking brow (IQ 1000!)
  "frozenCold", // trembling blue-tinted cheeks & chattering teeth (cable car / winter!)
] as const;

export const HAIR = [
  "none", "short", "parted", "spiky", "curly", "bob", "long", "ponytail", "bun", "mohawk", "messy", "old",
  // v30 Expressive Character Hair Pack (+6 -> 18 total)
  "curlyPuff", "sleekBob", "sideSwept", "baldSide", "wolfCut", "ancientTopknot",
  // v31 Stick-Bean Cinema Hair Pack (+4 -> 22 total)
  "twoBlock", "highPuff", "braids", "pompadour",
] as const;

export const HATS = [
  "none", "cap", "police", "chef", "bowler", "cowboy", "hardhat", "tophat", "beanie",
  "straw", "captain", "pirate", "crown", "helmet", "beret", "headphones", "graduation", "nurse", "astronaut", "bandana",
] as const;

export const OUTFITS = [
  "shirt", "suit", "overalls", "apron", "uniform", "dress", "labcoat", "prisoner",
  "tshirt", "hoodie", "jacket", "vest", "sweater", "spacesuit", "robe", "jersey",
  // v30 Tailored Character Outfit Pack (+6 -> 22 total)
  "stripedTee", "trenchCoat", "cardigan", "zipJacket", "aoDai", "royalRobe",
  // v31 Vietnamese & Streetwear Outfit Pack (+4 -> 26 total)
  "aoBaBa", "streetHoodie", "chefApron", "policeVn",
] as const;

export const BUILDS = ["normal", "big", "skinny", "kid", "tall"] as const;

export const PROPS = [
  // furniture / room
  "desk", "table", "chair", "stool", "bed", "blanket", "couch", "shelf", "lamp", "floorlamp", "door", "window", "plant", "trashcan",
  // objects
  "box", "crate", "barrel", "bag", "briefcase", "moneybag", "money", "coins", "coin", "gem", "trophy", "key", "lock", "book", "paper",
  "letter", "card", "photo", "playcard", "ticket", "phone", "laptop", "computer", "tv", "clock", "stopwatch", "calendar", "button", "lever", "liemachine", "rampump", "firebox",
  "lightbulb", "bottle", "potion", "cup", "mug", "plate", "food", "pizza", "cake", "bucket", "paintcan", "hammer", "wrench",
  "pencil", "pencil_b07", "magnifier", "telescope", "mirror", "camera", "microphone", "megaphone", "flag", "sign", "arrowsign", "board", "chart",
  "map", "globe", "rocket", "car", "truck", "bike", "train", "ship", "boat", "rotor", "rotorship", "plane", "balloon", "bomb", "dynamite",
  "fire", "tree", "pinetree", "palm", "wheat", "cactus", "rock", "house", "building", "tower", "fence", "ladder", "rope", "chain",
  "cage", "bars", "glasscase", "pedestal", "statue", "gun", "machinegun", "sword", "shield", "skull", "heart", "star", "dice", "cards",
  "syringe", "pill", "flask", "atom", "magnet", "battery", "satellite", "ufo", "moonrock", "piggybank", "safe", "vault",
  "wheel", "gear", "pipe", "rail", "bench", "mat", "rug", "tent", "campfire", "anchor", "steeringwheel", "cannon",
  "horse", "dog", "cat", "bird", "fish", "cow", "pig", "rat",
  "monalisa", "broom", "trunk", "knockpole",
  // E26 Heron's coin fountain: bronze ritual vessel + cutaway mechanism
  "coinvessel", "coinvessel_cut", "coinlever", "drachma", "waterjet",
  // F01 Zhang Heng seismoscope: bronze vessel, 8 dragons + 8 toads + ball
  "seismoscope",
  // F02 rail joint: two rail ends + gap + fishplate, receding into the distance
  "railjoint",
  // F03 keepsake box + flower bouquet: the life left behind, sorted with care
  "keepsake", "bouquet",
  // F04 pachinko loophole: hero machine, ball tray, gold prize card, yen cash, exchange window
  "pachinko", "balltray", "prizecard", "cash", "exwindow",
  // B03 guitar hero prop
  "guitar",
  "bellpost", "gravecut", "coffin", "shovel", "gravestone", "lantern",
  // B06 printer that reads minds: hero printer + printed sheet
  "printer_b06", "sheet_b06",
  // B01 market scale + greens
  "candon", "candientu", "rauxanh",
  // B04 pho stall: hero pho bowl, beef box, herb basket, steaming pot
  "phobowl", "meatbox", "herbbasket", "phopot",
  // B04 R2 (stills R1): meat cabinet, chopsticks, VND cash
  "meatcabinet", "chopsticks", "cashvnd",
  // v11 What-If Hero Handheld Props
  "moneybill", // glowing VND banknote (+2.000đ / 500k) with optional custom label
  "walkietalkie", // survival emergency radio with blinking red LED
  "warningnote", // handwritten cardboard sign (e.g., "ĐỪNG MỞ!")
  "flashlight_prop", // glowing survival flashlight with warm light cone
  "wallet", // stitched red leather wallet/purse for hand-to-hand handover beats
  "umbrella", // handheld curved-canopy umbrella locked directly to the character's wrist (never floats detached in 3D!)
] as const;

export const FX = [
  "sparkle", // twinkling stars around focus
  "glow", // bloom pulse on focus
  "rain",
  "snow",
  "dust", // floating dust motes in light
  "confetti",
  "debris", // flying shards
  "smoke",
  "fire",
  "speedlines",
  "flash", // white flash
  "shake", // camera shake
  "cracks", // cracks spread on screen
  "rage", // red veins + red tint
  "hearts",
  "money", // falling bills
  "zzz",
  "question", // ? marks over head
  "exclaim", // ! over head
  "sweat",
  "lightning",
  "explosion",
  "ripples",
  "stars", // dizzy stars
  "redtint",
  "bluetint",
  "darken",
  "spotlight",
  "godrays",
  // v7 Open-World Cinematic FX
  "fireflies", // drifting golden fireflies for magical night/park/forest scenes
  "petals", // drifting pink sakura blossom petals
  "leaves", // swirling golden-amber autumn leaves
  "embers", // rising glowing sparks for campfires, forges & epic drama
  "bokeh", // dreamy out-of-focus cinematic light orbs
  "glitch", // crisp cyber RGB split & scanline glitch burst
  "scanlines", // subtle CRT / monitor / sci-fi HUD scanlines
  "vignettePulse", // suspenseful heartbeat edge darken pulse
  "shockwave", // kinetic expanding impact shock ring
  "lensflare", // anamorphic cinema horizontal lens flare streak
  // v10 Multi-Genre VFX (+6 -> 45 total!)
  "fogCrawl", // eerie creeping low mist across bottom frame (horror/mystery)
  "bloodVignette", // pulsing crimson thriller vignette (horror/tension)
  "magicCircle", // rotating luminous arcane rune ring around focus (fantasy)
  "portalSwirl", // swirling neon-violet dimensional vortex (fantasy/sci-fi)
  "comicBam", // bold punchy halftone starburst lines on punchline (comedy/surprise)
  "spotlightScan", // sweeping detective/security beam cutting across the scene (mystery)
  "redSiren", // pulsing crimson lie-detector siren beacon glowing cleanly above head
  // v12 Ultra-Cinema Viral VFX (+3 -> 48 total!)
  "heartbeatEcg", // glowing pink pulsing heart + live ECG pulse wave (+20.000đ per heartbeat!)
  "bubbles", // rising shimmering underwater bubbles + ocean caustic light rays
  "glowUp", // dazzling golden-pink anime transformation sparkle aura (glow-up / level-up!)
  // v16 Visual-First Cutaway & Specular FX (+2 -> 50 total!)
  "redCross", // bold animated crimson X cutaway stamp (visual 'no racing / no fighting' without text boxes!)
  "metallicGlint", // crisp high-contrast specular metallic star-glint flash
  // v52 Cinema Rain-Story Physical FX
  "splash", // painted blue-white water wave burst + droplets kicked up by passing bus
  "drips", // shimmering clear droplets dripping off hair/coat after soaking
] as const;

export const LIGHT_PRESETS = ["day", "golden", "night", "dawn", "cyberpunk", "overcast", "dramatic", "sunset_crimson", "emerald_mystic", "horror_moon", "noir_detective", "fantasy_aurora", "diorama_warm"] as const;
export const COLOR_GRADES = ["default", "cinematic", "warm", "cool", "noir", "neon", "vintage", "dream", "golden_anime", "teal_orange", "horror_cold", "fantasy_glow"] as const;

export const SFX = [
  "whoosh", "swoosh", "pop", "click", "ding", "sparkle", "chime", "impact", "thud", "boom", "crash", "glass",
  "cash", "coins", "tick", "clock", "heartbeat", "rumble", "splash", "water", "wind", "rain", "thunder", "slide",
  "boing", "scratch", "type", "alarm", "buzz", "beep", "bell", "gasp", "laugh", "crowd", "footsteps", "door",
  "knock", "paper", "stamp", "riser", "drop", "suspense", "magic", "fail", "success", "punch", "zap", "fire",
  "engine", "horn", "gunshot", "metal", "creak", "squeak", "meow", "bark", "shutter",
  // movement layer: the flying camera and the acting (placed automatically, also usable by hand)
  "swish", "whip", "step", "rustle", "blip", "sub", "shimmer", "birds",
] as const;

/** Stereo beds that play under a whole shot, one per kind of place: public/ambience/<name>.wav. A location names its own. */
export const AMBIENCE = ["field", "forest", "desert", "town", "room", "hall", "night", "battlefield", "sea", "rain"] as const;

export const CAMERA_MOVES = [
  "pushIn", "pullOut", "panLeft", "panRight", "panUp", "panDown", "drift", "static", "crashZoom", "orbit",
  // v9 Hollywood Cinematography Moves
  "locked", // pure 0-drift tripod stillness (deadpan comedy / tense stare)
  "arcLeft", // smooth counterclockwise hero orbit around subject
  "arcRight", // smooth clockwise hero orbit around subject
  "craneUp", // rising grand crane + slight pull-back reveal
  "craneDown", // descending crane settling down onto subject
  "dollyZoom", // Hitchcock Vertigo effect: distance & FOV move inversely so background warps while hero stays locked
  "flyThrough", // camera glides physically forward through 3D space
  "tracking", // smooth lateral tracking locked onto a walking/running subject
] as const;

export const CAM_ANGLES = [
  "auto", // automatic planner choice
  "eye", // neutral eye-level (+2 deg)
  "low", // heroic low angle looking up (-6 deg)
  "worm", // monumental worm's-eye angle near floor (-10 deg)
  "high", // elevated vulnerable/overview angle (+20 deg)
  "bird", // dramatic overhead bird's-eye view (+33 deg)
  "ots", // Over-The-Shoulder 3/4 oblique conversation angle
  "pov", // First-Person Point-Of-View intimate perspective
  "dutch", // tilted dramatic horizon (+-10 deg psychological tension)
] as const;

export const LENS_PRESETS = [
  "ultraWide", // 72 deg (~18mm epic wide space & dramatic depth)
  "wide", // 60 deg (~24mm dynamic action & deep focus)
  "standard", // 48 deg (~35mm natural cinema look)
  "portrait", // 36 deg (~50mm flattering medium/close character)
  "telephoto", // 26 deg (~85mm intense compressed background)
] as const;

export const CAM_EASES = [
  "linear", // steady mechanical glide
  "easeIn", // slow start accelerating into climax
  "easeOut", // fast launch gliding softly into a stop
  "easeInOut", // classic smooth cinema S-curve
  "punch", // snappy exponential kick then smooth settle
  "holdThenGo", // intentional stillness for first 35%, then purposeful camera move
  "goThenHold", // brisk move for first 65%, then crisp locked landing
] as const;

export const CAM_OFFSETS = ["center", "leftThird", "rightThird"] as const;
export const CAM_SHAKES = ["none", "subtle", "handheld", "run", "impact", "earthquake"] as const;
export const DOF_MODES = ["off", "subtle", "cinematic", "rackIn", "rackOut"] as const;

export const FRAMINGS = ["vast", "wide", "full", "medium", "close", "extreme"] as const;
export const TRANSITIONS = [
  "fly", "dissolve", "cut", "iris", "whip", "flash", "zoom",
  // v9 Cinema Transitions
  "wipePass", // foreground silhouette object sweeps smoothly across screen revealing next scene
  "matchCut", // crisp graphic-aligned snap transition with subtle scale settle
  "whipLeft", // high-energy horizontal whip-pan leftward
  "whipRight", // high-energy horizontal whip-pan rightward
  "whipUp", // high-energy vertical whip-pan upward
] as const;
export const MUSIC = ["curious", "tense", "warm", "mystery", "upbeat", "sad", "none"] as const;
export const INSERTS = ["none", "document", "phone", "chart", "map", "counter", "bigtext", "versus", "timeline", "list"] as const;
export const VIDEO_FORMATS = ["9:16", "16:9"] as const;
