// Pure v15/v16 3D object articulation, architectural wall-mounting for indoor doors,
// surveillance camera swivel, glowing telemetry displays, and 3D specular metallic star-glints.
// Shared between Location3D renderer and Vitest geometry tests (zero React/WebGL dependency).
import type { Objects, Part } from "./schema";
import type { Extra } from "./stage";

export type RoomWallMeta = {
  hasWalls: boolean;
  ceilH: number;
  wallColor: string;
  wallPattern?: Part["pattern"];
  wallTile: number;
  trimColor: string;
};

const mkPart = (fields: Partial<Part>): Part => ({
  at: [0, 0, 0],
  turn: 0,
  scale: 1,
  glow: false,
  shadow: true,
  ...fields,
});

/** Infer indoor wall color, surface pattern, and ceiling height directly from location geometry. */
export function inferRoomWallMeta(parts: Part[], indoor: boolean): RoomWallMeta {
  const walls = parts.filter(
    (p) => p.box && p.box[1] >= 2.4 && Math.max(p.box[0], p.box[2]) >= 4.0,
  );
  // Prefer the wide back wall for color/pattern matching, fallback to any side wall
  const primary =
    walls.find((w) => w.box![0] >= w.box![2] && w.color && w.color !== "main") ??
    walls.find((w) => w.color && w.color !== "main") ??
    walls[0];
  const ceilH = walls.length
    ? Math.min(5.2, Math.max(3.4, ...walls.map((w) => w.at[1] + w.box![1])))
    : 4.0;
  const wallColor = primary?.color && primary.color !== "main" ? primary.color : "#e8edf5";
  const wallPattern = primary?.pattern;
  const wallTile = primary?.tile ?? 1.2;
  const isDarkWall = wallColor.startsWith("#") && parseInt(wallColor.slice(1, 3), 16) < 0x70;
  const trimColor = isDarkWall ? "#1e293b" : "#cbd5e1";
  return {
    hasWalls: indoor || walls.length > 0,
    ceilH,
    wallColor,
    wallPattern,
    wallTile,
    trimColor,
  };
}

const turnOf = (t: Part["turn"] | undefined): [number, number, number] =>
  typeof t === "number" ? [0, t, 0] : Array.isArray(t) ? [t[0], t[1], t[2]] : [0, 0, 0];

/**
 * Build wall-mounted architectural housing + dark interior corridor recess around indoor doors
 * and blast doors so they NEVER float in mid-floor as freestanding cutouts.
 */
export function buildWallMountedDoorParts(
  use: "door" | "blast_door_3d",
  defParts: Part[],
  open: number | undefined,
  glowColor: string | undefined,
  room: RoomWallMeta,
  turnYDeg: number,
  scale: number,
  wallMountEnabled: boolean,
): Part[] {
  const out: Part[] = [];
  const openAmt = open ?? 0;

  if (use === "door") {
    defParts.forEach((pt, pi) => {
      if (open !== undefined && pi >= 3 && pi <= 10) {
        const openDeg = openAmt * 78;
        const pivotX = -0.55;
        const pivotZ = 0.055;
        const rad = (openDeg * Math.PI) / 180;
        const rx = pt.at[0] - pivotX;
        const rz = pt.at[2] - pivotZ;
        const nx = rx * Math.cos(rad) + rz * Math.sin(rad) + pivotX;
        const nz = -rx * Math.sin(rad) + rz * Math.cos(rad) + pivotZ;
        const baseT = turnOf(pt.turn);
        out.push({ ...pt, at: [nx, pt.at[1], nz], turn: [baseT[0], baseT[1] + openDeg, baseT[2]] });
        return;
      }
      // When mounted into a wall, replace solid back casing (pi===1) with hollow left/right/top jambs
      // so opening the door looks into the deep dark corridor recess instead of a flat slab!
      if (wallMountEnabled && room.hasWalls && pi === 1) {
        out.push(mkPart({ box: [0.16, 2.40, 0.22], at: [-0.63, 0.02, 0.0], color: pt.color ?? "#ebe3d5" }));
        out.push(mkPart({ box: [0.16, 2.40, 0.22], at: [0.63, 0.02, 0.0], color: pt.color ?? "#ebe3d5" }));
        out.push(mkPart({ box: [1.44, 0.18, 0.22], at: [0, 2.24, 0.0], color: pt.color ?? "#ebe3d5" }));
        return;
      }
      if (wallMountEnabled && room.hasWalls && pi === 2) {
        // Replaced by the deeper 3D recessed corridor box below
        return;
      }
      out.push(pt);
    });
  } else {
    // blast_door_3d
    defParts.forEach((pt, pi) => {
      if (pi === 0 && wallMountEnabled && room.hasWalls) {
        // Replace solid back slab with true hollow heavy steel portal jambs + top header
        out.push(mkPart({ box: [0.34, 2.95, 0.44], at: [-1.22, 0, 0], color: "#323a44", pattern: "concrete", tile: 1 }));
        out.push(mkPart({ box: [0.34, 2.95, 0.44], at: [1.22, 0, 0], color: "#323a44", pattern: "concrete", tile: 1 }));
        out.push(mkPart({ box: [2.78, 0.36, 0.44], at: [0, 2.60, 0], color: "#323a44", pattern: "concrete", tile: 1 }));
        return;
      }
      if (open !== undefined && pi >= 2 && pi <= 6) {
        const slideX = openAmt * 1.95;
        const baseT = turnOf(pt.turn);
        const wheelSpin = pi >= 4 ? (1 - openAmt) * 180 : 0;
        out.push({
          ...pt,
          at: [pt.at[0] + slideX, pt.at[1], pt.at[2]],
          turn: [baseT[0], baseT[1], baseT[2] + wheelSpin],
        });
        return;
      }
      if (pi === 8 && (glowColor || open !== undefined)) {
        out.push({ ...pt, color: glowColor ?? (openAmt > 0.5 ? "#22c55e" : "#ff2e38") });
        return;
      }
      out.push(pt);
    });
  }

  if (!wallMountEnabled || !room.hasWalls) return out;

  // Compute flush floor-to-ceiling wall bulkhead matching room walls & ceiling
  const s = Math.max(0.5, scale);
  const localCeilH = room.ceilH / s;
  const doorHalfW = use === "blast_door_3d" ? 1.32 : 0.68;
  const frameTopY = use === "blast_door_3d" ? 2.88 : 2.38;
  const wallDepth = use === "blast_door_3d" ? 0.36 : 0.24;
  const wallZ = use === "blast_door_3d" ? -0.10 : -0.12;

  // Smart wing length: full wall-to-wall span (5.8m each side) on back-facing doors; bounded near-camera return on side-facing doors
  const radY = (turnYDeg * Math.PI) / 180;
  const isSideDoor = Math.abs(Math.sin(radY)) >= 0.5;
  let leftWingW = 5.8 / s;
  let rightWingW = 5.8 / s;
  if (isSideDoor) {
    // Local +X points along world [-sin(radY)] in Z
    const plusXPointsBack = -Math.sin(radY) < 0;
    leftWingW = (plusXPointsBack ? 1.55 : 4.8) / s;
    rightWingW = (plusXPointsBack ? 4.8 : 1.55) / s;
  }

  const wallStyle = {
    color: room.wallColor,
    ...(room.wallPattern ? { pattern: room.wallPattern, tile: room.wallTile } : {}),
    ink: false,
  };

  // Left flush floor-to-ceiling wall wing + baseboard
  out.push(
    mkPart({
      box: [leftWingW, localCeilH, wallDepth],
      at: [-(doorHalfW + leftWingW / 2) + 0.04, 0, wallZ],
      ...wallStyle,
    }),
    mkPart({
      box: [leftWingW, 0.14, wallDepth + 0.04],
      at: [-(doorHalfW + leftWingW / 2) + 0.04, 0, wallZ + 0.01],
      color: room.trimColor,
      ink: false,
    }),
  );

  // Right flush floor-to-ceiling wall wing + baseboard
  out.push(
    mkPart({
      box: [rightWingW, localCeilH, wallDepth],
      at: [doorHalfW + rightWingW / 2 - 0.04, 0, wallZ],
      ...wallStyle,
    }),
    mkPart({
      box: [rightWingW, 0.14, wallDepth + 0.04],
      at: [doorHalfW + rightWingW / 2 - 0.04, 0, wallZ + 0.01],
      color: room.trimColor,
      ink: false,
    }),
  );

  // Top header / lintel wall seamlessly joining doorframe to ceiling
  const headerH = Math.max(0.42, localCeilH - frameTopY + 0.08);
  out.push(
    mkPart({
      box: [doorHalfW * 2 + 0.16, headerH, wallDepth],
      at: [0, frameTopY - 0.04, wallZ],
      ...wallStyle,
    }),
  );

  // Deep dark corridor recess behind the doorway opening (visible when door swings/slides open!)
  const recD = 1.15;
  const recZ = wallZ - recD / 2;
  const openW = use === "blast_door_3d" ? 2.24 : 1.20;
  const openH = use === "blast_door_3d" ? 2.66 : 2.28;
  out.push(
    // Dark back wall of corridor
    mkPart({ box: [openW + 0.24, openH + 0.12, 0.12], at: [0, 0, wallZ - recD], color: "#0b1019", ink: false, shadow: false }),
    // Dark corridor side walls
    mkPart({ box: [0.12, openH + 0.12, recD], at: [-(openW / 2 + 0.04), 0, recZ], color: "#131b28", ink: false, shadow: false }),
    mkPart({ box: [0.12, openH + 0.12, recD], at: [openW / 2 + 0.04, 0, recZ], color: "#131b28", ink: false, shadow: false }),
    // Dark corridor ceiling & floor
    mkPart({ box: [openW + 0.24, 0.12, recD], at: [0, openH, recZ], color: "#0f1622", ink: false, shadow: false }),
    mkPart({ box: [openW + 0.24, 0.04, recD], at: [0, 0.01, recZ], color: "#1a2434", ink: false, shadow: false }),
    // Subtle recessed hallway overhead safety strip so open doorways have dramatic cinema depth
    mkPart({
      box: [openW * 0.65, 0.05, 0.05],
      at: [0, openH - 0.18, wallZ - recD + 0.14],
      color: "#38bdf8",
      glow: true,
      ink: false,
      shadow: false,
    }),
  );

  return out;
}

/** Append an animated 3D specular metallic 4-point star-glint directly onto a metallic prop. */
export function appendMetallicGlintParts(parts: Part[], phaseSec: number, yCenter = 0.20): Part[] {
  const pulse = 0.55 + 0.45 * Math.sin(phaseSec * 7.2);
  const armLen = 0.11 * (0.72 + 0.45 * pulse);
  const armThin = 0.012;
  const spinDeg = (phaseSec * 42) % 360;
  return [
    ...parts,
    // Crisp gleaming core flash
    mkPart({
      ball: 0.022 * (0.8 + 0.35 * pulse),
      at: [0.02, yCenter, 0.03],
      color: "#ffffff",
      glow: true,
      ink: false,
      shadow: false,
    }),
    // Horizontal diamond glint ray
    mkPart({
      box: [armLen, armThin, armThin],
      at: [0.02, yCenter, 0.04],
      turn: [0, 0, spinDeg * 0.15],
      color: "#fef08a",
      glow: true,
      ink: false,
      shadow: false,
    }),
    // Vertical diamond glint ray
    mkPart({
      box: [armThin, armLen, armThin],
      at: [0.02, yCenter, 0.04],
      turn: [0, 0, spinDeg * 0.15],
      color: "#ffffff",
      glow: true,
      ink: false,
      shadow: false,
    }),
    // Diagonal specular accent ray
    mkPart({
      box: [armLen * 0.68, armThin * 0.75, armThin * 0.75],
      at: [0.02, yCenter, 0.04],
      turn: [0, 0, 45 + spinDeg * 0.15],
      color: "#fde047",
      glow: true,
      ink: false,
      shadow: false,
    }),
  ];
}

/**
 * v34: Articulate `treasure_chest_3d` and `iron_chest_3d` lids (0 = flat shut with brass padlock, contents hidden;
 * 1 = lid swung back -58° around rear hinge revealing gold or forged-iron decoy block inside).
 */
export function buildArticulatedChestParts(defParts: Part[], openAmt: number): Part[] {
  const clamped = Math.max(0, Math.min(1, openAmt));
  const out: Part[] = [];
  // Parts 0 (body box) & 1 (brass rim) stay anchored; Part 2 is the hinged lid; Parts 3+ are interior contents
  defParts.forEach((pt, pi) => {
    if (pi <= 1) {
      out.push(pt);
      return;
    }
    if (pi === 2) {
      // Hinge axis runs along rear top lip: y = 0.68, z = -0.42
      const openDeg = clamped * 58;
      const rad = (openDeg * Math.PI) / 180;
      // Local vector from hinge (0, 0.68, -0.42) to closed lid center (0, 0.68, 0) is (0, 0, +0.42)
      const dy = 0.42 * Math.sin(rad);
      const dz = 0.42 * Math.cos(rad);
      out.push({
        ...pt,
        at: [0, 0.68 + dy, -0.42 + dz],
        turn: [-openDeg, 0, 0],
      });
      return;
    }
    // Interior contents (gold/gems or heavy iron block + note) only visible once lid opens (> 0.12)
    if (clamped > 0.12) {
      const reveal = Math.min(1, (clamped - 0.12) / 0.35);
      const baseScale = typeof pt.scale === "number" ? [pt.scale, pt.scale, pt.scale] : pt.scale ?? [1, 1, 1];
      out.push({
        ...pt,
        scale: [baseScale[0], baseScale[1] * (0.25 + 0.75 * reveal), baseScale[2]],
      });
    }
  });

  // Prominent brass front padlock when closed/locked!
  if (clamped < 0.25) {
    out.push(
      mkPart({ box: [0.18, 0.20, 0.08], at: [0, 0.48, 0.45], color: "#d4a028", round: 0.015 }),
      mkPart({ box: [0.05, 0.08, 0.09], at: [0, 0.54, 0.46], color: "#27272a", ink: false }),
      mkPart({
        tube: [
          [-0.055, 0.66, 0.45],
          [-0.055, 0.76, 0.45],
          [0.055, 0.76, 0.45],
          [0.055, 0.66, 0.45],
        ],
        r: 0.018,
        color: "#cbd5e1",
      }),
    );
  }
  return out;
}

/** v34: Articulate `safe_vault_3d` steel door + brass dial wheel swinging open around left hinge (-82°). */
export function buildArticulatedVaultParts(defParts: Part[], openAmt: number): Part[] {
  const clamped = Math.max(0, Math.min(1, openAmt));
  const out: Part[] = [];
  const openDeg = -clamped * 82;
  const rad = (openDeg * Math.PI) / 180;
  const pivotX = -0.42;
  const pivotZ = 0.44;

  defParts.forEach((pt, pi) => {
    // Parts 1..4 are front steel door slab + brass wheel + spokes
    if (pi >= 1 && pi <= 4) {
      const rx = pt.at[0] - pivotX;
      const rz = pt.at[2] - pivotZ;
      const nx = rx * Math.cos(rad) + rz * Math.sin(rad) + pivotX;
      const nz = -rx * Math.sin(rad) + rz * Math.cos(rad) + pivotZ;
      const baseT = turnOf(pt.turn);
      const wheelSpin = pi >= 3 ? clamped * 160 : 0;
      out.push({
        ...pt,
        at: [nx, pt.at[1], nz],
        turn: [baseT[0], baseT[1] + openDeg, baseT[2] + wheelSpin],
      });
      return;
    }
    out.push(pt);
  });

  if (clamped > 0.1) {
    // Dark recessed steel interior cavity + stacked gold bars inside when vault swings open
    out.push(
      mkPart({ box: [0.80, 1.00, 0.08], at: [0, 0.12, 0.43], color: "#0f172a", ink: false, shadow: false }),
      mkPart({ box: [0.58, 0.14, 0.24], at: [0, 0.22, 0.26], color: "#eab308", glow: false }),
      mkPart({ box: [0.46, 0.14, 0.20], at: [0, 0.36, 0.26], color: "#facc15", glow: false }),
    );
  }
  return out;
}

/**
 * v34: Real ON/OFF light articulation for lanterns, lamps, lotus candles & campfires.
 * - lit <= 0.5: strips emissive glow, darkens silk/bulb to unlit charcoal/parchment, and emits rising smoke wisps when just extinguished!
 * - lit > 0.5: vivid warm glow + soft translucent golden aura halo so ON vs OFF reads unmistakably in a 1-second glance.
 */
export function applyLightToggleParts(parts: Part[], useName: string, lit: number, smokePhase?: number): Part[] {
  const isOn = lit > 0.5;
  let glowAnchor: [number, number, number] = [0, 0.85, 0];
  let glowColor = "#ffba32";

  const out: Part[] = parts.map((pt) => {
    if (!pt.glow) return pt;
    glowAnchor = [pt.at[0], pt.at[1], pt.at[2]];
    if (pt.color && pt.color !== "main") glowColor = pt.color;
    if (!isOn) {
      const offColor =
        pt.pattern === "lantern_silk" || useName === "magic_lantern_3d"
          ? "#4a423b"
          : useName === "lotus_candle_3d"
            ? "#332c28"
            : "#383a40";
      return {
        ...pt,
        glow: false,
        color: offColor,
        anim: undefined,
      };
    }
    return {
      ...pt,
      glow: true,
    };
  });

  if (isOn) {
    // Soft translucent warm halo around the glowing lamp/lantern core so lit state pops dramatically
    const haloR = useName === "magic_lantern_3d" ? 0.38 : useName === "lotus_candle_3d" ? 0.18 : 0.24;
    const haloY = useName === "magic_lantern_3d" ? glowAnchor[1] + 0.22 : glowAnchor[1] + 0.08;
    out.push(
      mkPart({
        ball: haloR,
        at: [glowAnchor[0], haloY, glowAnchor[2]],
        color: glowColor,
        opacity: 0.24,
        glow: true,
        ink: false,
        shadow: false,
      }),
    );
  } else if (smokePhase !== undefined && smokePhase >= 0 && smokePhase < 2.6) {
    // Curling pale smoke wisps rising from the newly extinguished lantern/candle!
    const topY = useName === "magic_lantern_3d" ? glowAnchor[1] + 0.58 : glowAnchor[1] + 0.24;
    for (let k = 0; k < 3; k++) {
      const age = smokePhase + k * 0.22;
      const rise = Math.min(0.85, age * 0.34);
      const sway = Math.sin(age * 4.5 + k * 1.9) * 0.09;
      const op = Math.max(0.08, 0.42 * (1 - smokePhase / 2.6) * (1 - k * 0.16));
      out.push(
        mkPart({
          ball: 0.055 + k * 0.022 + rise * 0.04,
          at: [glowAnchor[0] + sway, topY + rise, glowAnchor[2] + (k - 1) * 0.03],
          color: "#cbd5e1",
          opacity: op,
          glow: false,
          ink: false,
          shadow: false,
        }),
      );
    }
  }

  return out;
}

/**
 * Pure articulation pass for all 3D extras in a shot:
 * - Auto wall-mounted indoor `door` & `blast_door_3d` (with swinging/sliding animation + dark corridor recess)
 * - Depressible glowing `mystery_button_3d` / `glass_pedestal_3d`
 * - Swiveling `security_cam_3d` with scanning beam
 * - Switchable `monitor_wall_3d` display + pulsing `speaker_3d` PA rings
 * - v34: Articulated `treasure_chest_3d` / `iron_chest_3d` lids & `safe_vault_3d` doors (`state.open`)
 * - v34: Real ON/OFF light extinguishing/ignition + smoke wisps (`state.lit`) on lanterns/lamps/candles
 * - Animated 3D metallic star-glints (`state.glint === true`)
 */
export function articulateExtras(
  baseObjs: Objects,
  extraList: Extra[],
  room: RoomWallMeta,
  timeSec = 0,
): { objs: Objects; mapped: Extra[] } {
  let custom: Objects | null = null;
  const mapped = extraList.map((e, idx) => {
    const st = e.state;
    const isDoor = e.use === "door" || e.use === "blast_door_3d";
    const wantWallMount = isDoor && room.hasWalls && st?.wallMount !== false;
    const hasArticulation =
      wantWallMount ||
      !!(
        st &&
        (st.open !== undefined ||
          st.pressed ||
          st.lit !== undefined ||
          st.glowColor ||
          st.aimDeg !== undefined ||
          st.glint ||
          st.soundPulse)
      );
    if (!hasArticulation) return e;
    const def = baseObjs[e.use];
    if (!def) return e;

    const key = `${e.use}__v16_${idx}`;
    const turnY = typeof e.turn === "number" ? e.turn : e.turn[1];
    let newParts: Part[];

    if (e.use === "door" || e.use === "blast_door_3d") {
      newParts = buildWallMountedDoorParts(
        e.use,
        def.parts,
        st?.open,
        st?.glowColor,
        room,
        turnY,
        e.scale,
        st?.wallMount !== false,
      );
    } else if ((e.use === "treasure_chest_3d" || e.use === "iron_chest_3d") && st?.open !== undefined) {
      newParts = buildArticulatedChestParts(def.parts, st.open);
    } else if (e.use === "safe_vault_3d" && st?.open !== undefined) {
      newParts = buildArticulatedVaultParts(def.parts, st.open);
    } else if (e.use === "security_cam_3d") {
      const aimDeg = st?.aimDeg ?? 0;
      const rad = (aimDeg * Math.PI) / 180;
      const pivotX = 0;
      const pivotZ = 0.06;
      newParts = def.parts.map((pt, pi) => {
        let next = pt;
        if (pi >= 3) {
          const rx = pt.at[0] - pivotX;
          const rz = pt.at[2] - pivotZ;
          const nx = rx * Math.cos(rad) + rz * Math.sin(rad) + pivotX;
          const nz = -rx * Math.sin(rad) + rz * Math.cos(rad) + pivotZ;
          const baseT = turnOf(pt.turn);
          next = { ...next, at: [nx, pt.at[1], nz], turn: [baseT[0], baseT[1] + aimDeg, baseT[2]] };
        }
        if ((pi === 5 || pi === 6) && st?.glowColor) {
          next = { ...next, color: st.glowColor };
        }
        return next;
      });
    } else if (e.use === "monitor_wall_3d") {
      newParts = def.parts.map((pt, pi) =>
        pi === 1 && st?.glowColor ? { ...pt, color: st.glowColor } : pt,
      );
    } else if (e.use === "speaker_3d") {
      newParts = def.parts.map((pt, pi) =>
        pi === 3 && st?.glowColor ? { ...pt, color: st.glowColor } : pt,
      );
      const pulseAmt = st?.soundPulse ?? (st?.glowColor ? 0.8 : 0);
      if (pulseAmt > 0.05) {
        const wave1 = 0.34 + ((timeSec * 1.4) % 0.45);
        const wave2 = 0.34 + (((timeSec * 1.4) + 0.22) % 0.45);
        newParts.push(
          mkPart({ cyl: [wave1, wave1, 0.018], at: [0, -0.06, 0], color: st?.glowColor ?? "#38bdf8", opacity: 0.28 * pulseAmt, glow: true, ink: false, shadow: false }),
          mkPart({ cyl: [wave2, wave2, 0.018], at: [0, -0.14, 0], color: st?.glowColor ?? "#38bdf8", opacity: 0.18 * pulseAmt, glow: true, ink: false, shadow: false }),
        );
      }
    } else {
      newParts = def.parts.map((pt) => {
        if ((e.use === "mystery_button_3d" || e.use === "glass_pedestal_3d") && pt.ball !== undefined) {
          const drop = (st?.pressed ?? 0) * 0.10;
          return {
            ...pt,
            at: [pt.at[0], pt.at[1] - drop, pt.at[2]],
            color: st?.glowColor ?? pt.color,
          };
        }
        return pt;
      });
    }

    if (st?.lit !== undefined) {
      newParts = applyLightToggleParts(newParts, e.use, st.lit, st.smokePhase);
    }

    if (st?.glint) {
      const yHint = e.use === "key_3d" || e.use === "coin_gold_3d" ? 0.16 : 0.24;
      newParts = appendMetallicGlintParts(newParts, st.glintPhase ?? timeSec, yHint);
    }

    if (!custom) custom = { ...baseObjs };
    custom[key] = { ...def, parts: newParts };
    return { ...e, use: key };
  });
  return { objs: custom ?? baseObjs, mapped };
}
