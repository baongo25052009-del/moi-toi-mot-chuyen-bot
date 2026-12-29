// Direct camera & 19-shot timeline for VillageV55 ("Chú Trâu Biết Đòi Nợ Ở Làng Mùa Gặt")
// Built directly on mromidev/claude-animated-shorts (MIT) story.ts camera grammar:
//   - symmetric smootherstep glides (glide), continuous gentle dolly push-ins (pushK),
//   - 7-frame sign-flipping impact kicks (kickAt), per-shot optical DOF (dofAt).
// Every sentence preserves 100% VERBATIM Vietnamese script timed to real VieNeu-TTS words.json (0.00s - 60.20s).

export const FPS = 30;
export const TOTAL = 1806; // 60.20s (includes >= 2.0s punchline hold on ông chủ hopping on 1 foot!)
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
/** Reference smootherstep camera ease (claude-animated-shorts motion.md) */
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };

export type LightName = "day" | "golden";
export type ShotMeta = {
  id: number;       // 1..19
  code: string;     // e.g. "01", "05a", "14c"
  a: number;        // start frame (inclusive)
  b: number;        // end frame (exclusive)
  stillF: number;   // peak-action frame for Step 2 storyboard still
  light: LightName;
  say: string;      // exact verbatim clause/sentence spoken in this shot
  note: string;     // short director action note
};

// Exact timestamps aligned directly to real VieNeu-TTS words.json (out/v55-step2/words.json):
// S00: 0.00-4.73 | S01: 4.73-9.30 | S02: 9.30-13.80 | S03: 13.80-18.03 | S04: 18.03-22.13
// S05: 22.13-26.33 | S06: 26.33-30.23 | S07: 30.23-34.30 | S08: 34.30-38.30 | S09: 38.30-42.30
// S10: 42.30-46.73 | S11: 46.73-50.27 | S12: 50.27-54.40 | S13: 54.40-60.20 (held +1.4s finale!)
export const SHOTS: ShotMeta[] = [
  {
    id: 1, code: "01", a: 0, b: 142, stillF: 96, light: "day",
    say: "Giữa mùa gặt vàng ươm, ông chủ ruộng keo kiệt lại định quỵt sạch tiền công của cậu bé.",
    note: "Toàn cảnh ≤1.5s lướt vào trung cảnh sân gạch: ông chủ kính trễ mũi nhún vai khinh khỉnh, cậu bé chống nạnh.",
  },
  {
    id: 2, code: "02", a: 142, b: 279, stillF: 218, light: "day",
    say: "Quanh sân gạch đỏ, đàn trâu bò, heo hồng với mấy chú gà trống đều ngoái cổ hóng chuyện.",
    note: "Trâu, bò đốm, heo hồng, 2 gà trống đồng loạt quay đầu hóng chuyện; bà cụ khoanh tay đứng xem.",
  },
  {
    id: 3, code: "03a", a: 279, b: 348, stillF: 312, light: "day",
    say: "Tiền đâu mà trả? Con trâu già nhà cậu",
    note: "Cận mặt ông chủ đang cãi (kính trễ mũi lộ rõ mắt & mày giận dữ, chỉ tay, miệng nói theo từng tiếng).",
  },
  {
    id: 4, code: "03b", a: 348, b: 414, stillF: 382, light: "day",
    say: "đi chậm như rùa, cày xong hết nắng rồi!",
    note: "Trung cận chú trâu già bước từng bước chậm rãi bên cạnh đống rơm vàng.",
  },
  {
    id: 5, code: "04", a: 414, b: 541, stillF: 478, light: "day",
    say: "Cậu bé chỉ mỉm cười hiền, khẽ ra hiệu về phía gốc chuối xanh bên đống rơm.",
    note: "Trung cận cậu bé mỉm cười hiền lành (không huýt sáo), khẽ đưa tay ra hiệu sang bụi chuối xanh & đống rơm.",
  },
  {
    id: 6, code: "05a", a: 541, b: 594, stillF: 572, light: "day",
    say: "Chú trâu đồng liền hừ mũi thật to,",
    note: "CẬN ĐẦU TRÂU phụt 2 luồng hơi trắng dày từ lỗ mũi thẳng sang ông chủ giật bắn lùi lại!",
  },
  {
    id: 7, code: "05b", a: 594, b: 664, stillF: 632, light: "day",
    say: "mèo vàng với chó con đứng chắn ngay lối giếng.",
    note: "Cận thấp (phía trên phụ đề): mèo vàng & chó con ngồi chắn ngang trước giếng đá, ông chủ phanh khựng lại.",
  },
  {
    id: 8, code: "06", a: 664, b: 790, stillF: 730, light: "day",
    say: "Ái chà, ông định xù nợ giữa ban ngày à? Cậu bé cày từ sáng sớm đấy!",
    note: "Trung cận bà cụ chống nạnh chỉ thẳng ông chủ nói từng tiếng; ông chủ co rúm mắt liếc láo liên trên kính trễ.",
  },
  {
    id: 9, code: "07", a: 790, b: 907, stillF: 850, light: "day",
    say: "Giấy tờ đâu mà đòi? Không có dấu đỏ thì đừng hòng lấy một xu của tôi!",
    note: "Cận mặt OTS ông chủ bên bờ ao sen vênh mặt cãi cùn, lộ rõ đôi mắt & mày trên gọng kính trễ.",
  },
  {
    id: 10, code: "08", a: 907, b: 1029, stillF: 985, light: "day",
    say: "Đứng bên ao sen nở rộ, bà cụ thong thả rút quyển sổ hợp đồng dấu đỏ ra.",
    note: "Trung cận bà cụ bên ao sen nở hoa hồng, giơ quyển sổ 'HỢP ĐỒNG' dấu đỏ tầm ngực (không che mặt), ông chủ sốc.",
  },
  {
    id: 11, code: "09", a: 1029, b: 1149, stillF: 1095, light: "day",
    say: "Dưới mặt ao trong vắt, đàn vịt và cá chép bơi tụ lại chờ xem màn lật kèo.",
    note: "Cận-trung mặt ao sen xanh trong: 2 vịt trắng + 3 cá chép cam bơi tụ sát bờ gỗ giữa hoa sen.",
  },
  {
    id: 12, code: "10", a: 1149, b: 1269, stillF: 1218, light: "day",
    say: "Thấy hết đường chối, ông chủ hốt hoảng cắm cổ chạy biến dọc bờ ao trốn nợ!",
    note: "[Đoạn 10s - Phần 1] Tracking ngang: ông chủ cắm cổ chạy chân bám đất từ sàn gỗ sang sân gạch, bỏ xa cậu bé.",
  },
  {
    id: 13, code: "11", a: 1269, b: 1402, stillF: 1344, light: "day",
    say: "Vừa rẽ qua bụi chuối xanh, lão lại vấp phải chú heo hồng rồi ngã lăn kềnh.",
    note: "[Đoạn 10s - Phần 2] Heo chạy ngang trước chân, vấp lưng heo, DÉP VĂNG RA SÂN, đập đất có bóng & tung bụi mù!",
  },
  {
    id: 14, code: "12a", a: 1402, b: 1445, stillF: 1424, light: "day",
    say: "Cậu bé thong thả",
    note: "Động tác nối mạch: bà cụ trao quyển sổ 'HỢP ĐỒNG' sang tay cậu bé (ông chủ ngồi ôm đầu, dép rơi trên sân).",
  },
  {
    id: 15, code: "12b", a: 1445, b: 1508, stillF: 1478, light: "day",
    say: "nhắc nhẹ khoản phạt chậm trả đã ghi rõ trong trang sổ.",
    note: "Trung cận cậu bé cầm sổ tầm ngực (không che mặt) chỉ vào điều khoản phạt; ông chủ ngồi bệt ôm cục u mếu máo.",
  },
  {
    id: 16, code: "13a", a: 1508, b: 1562, stillF: 1536, light: "day",
    say: "Bị cả làng nhìn chằm chằm,",
    note: "Cận phản ứng: bà cụ + 2 dân làng mới (bác nón lá, cô áo bà ba) + trâu, heo, gà đồng loạt quay đầu nhìn gườm!",
  },
  {
    id: 17, code: "13b", a: 1562, b: 1632, stillF: 1598, light: "day",
    say: "lão run rẩy rút nguyên xấp tiền trả đủ gấp đôi.",
    note: "Trung cảnh ông chủ run rẩy đưa xấp tiền xanh tầm ngực cho cậu bé (chiếc dép rơi vẫn nằm trên sân gạch).",
  },
  {
    id: 18, code: "14a", a: 1632, b: 1672, stillF: 1652, light: "day",
    say: "Cậu bé cười tít mắt,",
    note: "Trung cận cậu bé cười tít mắt giơ xấp tiền lệch sang vai (tuyệt đối không che mặt!), bà cụ vỗ tay.",
  },
  {
    id: 19, code: "14b", a: 1672, b: 1732, stillF: 1705, light: "day",
    say: "còn lão chủ mếu máo mất luôn chiếc dép",
    note: "CẬN GÀ THA DÉP (phía trên phụ đề): 3 chú gà trống xúm lại, con đầu đàn ngậm chặt chiếc dép chạy vọt đi!",
  },
  {
    id: 20, code: "14c", a: 1732, b: TOTAL, stillF: 1770, light: "day",
    say: "cho đàn gà trống!",
    note: "CÚ CHỐT (giữ 2.4s): Ông chủ đứng lò cò 1 chân (1 chân còn dép, 1 chân đất co lên), với tay mếu máo khóc!",
  },
];

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];

// ---------------- Camera Grammar (claude-animated-shorts story.ts) ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type ShotCam = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => ShotCam };

const mixCam = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3,
  look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k,
  roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: ShotCam): Cam => ({ fov: 38, roll: 0, ...c });
const runKeys = (keys: Key[], f: number): Cam => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mixCam(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const pushK = (f: number, f0: number, rate: number) => Math.exp(-rate * Math.max(0, f - f0));
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): ShotCam => ({
  pos: [
    look[0] + (pos[0] - look[0]) * k,
    look[1] + (pos[1] - look[1]) * k,
    look[2] + (pos[2] - look[2]) * k,
  ],
  look,
  ...rest,
});

// Exact sprint & pig-trip physics helper shared between world.ts and camera tracking!
export function run10X(f: number): number {
  // Shot 12 (1149..1269): ông chủ sprints across wooden deck (x=15.0) leftward toward brick yard & banana tree (x=8.4)
  const u = clamp01((f - 1149) / 120);
  return 15.2 - 6.8 * u;
}
export function trip11State(f: number) {
  // Shot 13 (1269..1402, 4.43s):
  //  u=0.00..0.32 (f 1269..1311): ông chủ sprints past banana tree (x 8.2 -> 5.5) while pig trots across z=3.4->1.85!
  //  u=0.32..0.41 (f 1311..1323): WINDUP / TRIP — front toe hooks pig's back at x=5.5, sandal pops flying!
  //  u=0.41..0.56 (f 1323..1343): TUMBLE — low parabolic dive (peak y=0.55m, NEVER flying high in the sky!)
  //  u=0.56..0.64 (f 1343..1354): GROUND SLAM + tiny 8cm bounce at x=4.15, dust burst explodes, camera impact kick!
  //  u=0.64..1.00 (f 1354..1402): SPLAT settled flat on red bricks (y=0.02m, shadow right underneath, stars circling!)
  const u = clamp01((f - 1269) / 133);
  let x = 8.0, y = 0, phase: "run" | "trip" | "tumble" | "splat" = "run", dustT = -1;
  let pigX = 5.45, pigZ = 3.6, pigYaw = Math.PI * 0.5;
  let sandalPos: V3 = [5.5, 0.1, 1.9], sandalVisible = false, sandalRotZ = 0;

  if (u < 0.32) {
    const k = u / 0.32;
    x = 8.0 - 2.5 * k;
    pigZ = 3.5 - 1.6 * k; // pig trots directly across ông chủ's path!
    pigYaw = -Math.PI * 0.5;
  } else if (u < 0.41) {
    const k = (u - 0.32) / 0.09;
    x = 5.5 - 0.25 * k;
    phase = "trip";
    pigZ = 1.9;
    pigYaw = -Math.PI * 0.5;
    sandalVisible = true;
    sandalPos = [5.4 - 0.35 * k, 0.12 + 0.55 * k, 1.95 + 0.15 * k];
    sandalRotZ = k * 2.2;
  } else if (u < 0.56) {
    const k = (u - 0.41) / 0.15;
    x = 5.25 - 1.1 * k;
    // Low realistic parabolic dive peaking at 0.48m — lands solidly at y=0!
    y = 0.48 * Math.sin(k * Math.PI);
    phase = "tumble";
    // Pig jumps startled slightly back/away
    pigX = 5.45 + 0.75 * smooth(k);
    pigZ = 1.9 - 0.55 * smooth(k);
    pigYaw = -0.35;
    sandalVisible = true;
    sandalPos = [5.05 - 0.25 * k, Math.max(0.02, 0.67 - 0.65 * k * k), 2.1 + 0.22 * k];
    sandalRotZ = 2.2 + k * 2.8;
  } else {
    const k = (u - 0.56) / 0.44;
    x = 4.15 - 0.12 * smooth(Math.min(1, k * 3));
    // Crisp micro-bounce on brick impact then dead flat on bricks!
    y = k < 0.14 ? 0.09 * Math.sin((k / 0.14) * Math.PI) : 0;
    phase = "splat";
    dustT = clamp01((u - 0.56) / 0.34);
    pigX = 6.2; pigZ = 1.35; pigYaw = Math.PI * 0.85;
    sandalVisible = true;
    sandalPos = [4.80, 0.02, 2.32]; // rests right on bricks clearly above subtitle!
    sandalRotZ = 0.18;
  }
  return { u, x, y, phase, dustT, pigX, pigZ, pigYaw, sandalPos, sandalVisible, sandalRotZ };
}

// Per-shot director camera curves (measured 9:16 portrait framing: medium ~48-58% height, CU ~65-75%, zero edge cropping, low shots sit ABOVE y=1340px!)
const CAMS: Record<number, Key[]> = {
  // Shot 1 (0..142): short establishing wide (<=1.5s) gliding into clean 2-shot (~50% height, full breathing room both sides)
  1: [
    { f: 0, s: (f) => dolly([0.05, 2.05, 9.2], [0.05, 1.08, 1.8], pushK(f, 0, 0.002), { fov: 42 }) },
    { f: 34, dur: 38, s: (f) => dolly([0.04, 1.32, 7.25], [0.04, 0.96, 1.8], pushK(f, 34, 0.0018), { fov: 40 }) },
  ],
  // Shot 2 (142..279): clean group medium showing ALL 4 animal groups (cow, buffalo, pink pig, 2 roosters) turning heads!
  2: [
    { f: 142, s: (f) => dolly([-0.25, 1.62, 6.7], [0.0, 0.72, -0.45], pushK(f, 142, 0.0016), { fov: 43 }) },
    { f: 185, dur: 44, s: (f) => dolly([0.15, 1.50, 6.15], [0.05, 0.68, -0.55], pushK(f, 185, 0.0018), { fov: 42 }) },
  ],
  // Shot 3a (279..348): CLOSE-UP on ông chủ arguing (~64% height, lowered glasses + angry eyes + full pointing arm!)
  3: [
    { f: 279, s: (f) => dolly([0.62, 1.36, 5.45], [0.76, 1.22, 1.8], pushK(f, 279, 0.0026), { fov: 36, roll: -0.025 }) },
  ],
  // Shot 3b (348..414): Full medium on old water buffalo plodding slowly beside golden haystack!
  4: [
    { f: 348, s: (f) => dolly([5.25, 1.45, 4.45], [5.45, 0.88, -1.65], pushK(f, 348, 0.002), { fov: 42 }) },
  ],
  // Shot 4 (414..541): Medium close-up on cậu bé smiling gently & signaling right toward banana tree + golden haystack clearly visible behind!
  5: [
    { f: 414, s: (f) => dolly([3.25, 1.26, 6.45], [4.15, 0.96, 0.85], pushK(f, 414, 0.002), { fov: 41 }) },
  ],
  // Shot 5a (541..594): CLOSE-UP on full buffalo head blasting 2 white steam clouds right at shocked ông chủ (both 100% in frame!)
  6: [
    { f: 541, s: (f) => dolly([2.25, 1.32, 5.15], [2.25, 0.96, -1.15], pushK(f, 541, 0.0026), { fov: 42, roll: 0.03 }) },
  ],
  // Shot 5b (594..664): LOW MEDIUM-CLOSE showing stone well behind + cat & dog facing front-right blocking path + braking ông chủ (ALL ABOVE y=1340!)
  7: [
    { f: 594, s: (f) => dolly([-2.28, 1.18, 6.65], [-2.28, 0.56, 1.15], pushK(f, 594, 0.002), { fov: 42 }) },
  ],
  // Shot 6 (664..790): Clean two-shot medium-close: bà cụ scolding & pointing right at nervous ông chủ (~54% height, both 100% inside!)
  8: [
    { f: 664, s: (f) => dolly([0.04, 1.32, 6.75], [0.04, 1.02, 1.8], pushK(f, 664, 0.002), { fov: 39 }) },
  ],
  // Shot 7 (790..907): OTS CLOSE-UP on ông chủ on wooden deck arguing smugly (~65% height, full arm inside!)
  9: [
    { f: 790, s: (f) => dolly([15.25, 1.38, 5.45], [16.38, 1.20, 1.55], pushK(f, 790, 0.0022), { fov: 36, roll: 0.025 }) },
  ],
  // Shot 8 (907..1029): Clean two-shot beside bright turquoise lotus pond: bà cụ reveals red-stamped "HỢP ĐỒNG" & ông chủ recoils!
  10: [
    { f: 907, s: (f) => dolly([16.12, 1.36, 6.95], [16.12, 1.02, 1.6], pushK(f, 907, 0.0018), { fov: 40 }) },
    { f: 960, dur: 28, s: (f) => dolly([16.12, 1.32, 6.45], [16.12, 1.02, 1.6], pushK(f, 960, 0.002), { fov: 39 }) },
  ],
  // Shot 9 (1029..1149): High-angle into bright sparkling turquoise lotus pond (2 ducks + 3 orange koi swimming together ABOVE subtitle!)
  11: [
    { f: 1029, s: (f) => dolly([16.1, 3.85, 1.25], [16.1, 0.02, -5.2], pushK(f, 1029, 0.002), { fov: 42 }) },
  ],
  // Shot 10 (1149..1269): [10s Test Pt 1] Lateral tracking medium following ông chủ sprinting left from wooden deck!
  12: [
    { f: 1149, s: (f) => { const rx = run10X(f); return dolly([rx + 0.35, 1.32, 6.35], [rx + 0.05, 0.96, 1.8], pushK(f, 1149, 0.0012), { fov: 39, roll: -0.02 }); } },
  ],
  // Shot 11 (1269..1402): [10s Test Pt 2] Beside banana tree: pig runs across, trip, sandal pops, FULL sprawled crash + shadow + dust (ALL ABOVE y=1340!)
  13: [
    { f: 1269, s: (f) => { const st = trip11State(f); return dolly([st.x + 0.4, 1.32, 7.1], [st.x + 0.1, 0.54, 1.8], pushK(f, 1269, 0.0016), { fov: 41, roll: -0.04 }); } },
    { f: 1320, dur: 26, s: (f) => dolly([4.82, 1.28, 7.55], [4.82, 0.52, 1.75], pushK(f, 1320, 0.0018), { fov: 42, roll: -0.045 }) },
  ],
  // Shot 12a (1402..1445): Clean 3-shot contract pass (bà cụ -> cậu bé) with dazed seated ông chủ + dropped sandal all 100% in frame!
  14: [
    { f: 1402, s: (f) => dolly([3.64, 1.32, 8.20], [3.64, 0.92, 1.9], pushK(f, 1402, 0.0018), { fov: 42 }) },
  ],
  // Shot 12b (1445..1508): Clean medium: cậu bé holds unclipped "HỢP ĐỒNG" at chest pointing calmly; crying ông chủ sits rubbing bump + sandal!
  15: [
    { f: 1445, s: (f) => dolly([3.86, 1.25, 6.75], [3.86, 0.88, 1.9], pushK(f, 1445, 0.002), { fov: 40 }) },
  ],
  // Shot 13a (1508..1562): Tight glare reaction: bà cụ + 2 villagers + buffalo, pig & rooster ALL 100% inside frame staring straight!
  16: [
    { f: 1508, s: (f) => dolly([0.40, 1.38, 7.65], [0.40, 1.02, 1.4], pushK(f, 1508, 0.0024), { fov: 42 }) },
  ],
  // Shot 13b (1562..1632): Clean medium: trembling crying ông chủ handing green cash bundle at chest height to cậu bé (+ dropped sandal on bricks!)
  17: [
    { f: 1562, s: (f) => dolly([3.68, 1.26, 6.95], [3.68, 0.88, 1.9], pushK(f, 1562, 0.0018), { fov: 40 }) },
  ],
  // Shot 14a (1632..1672): Clean medium-close: cậu bé laughs holding cash to side (ZERO face overlap!), bà cụ clapping!
  18: [
    { f: 1632, s: (f) => dolly([2.75, 1.26, 6.55], [2.75, 0.96, 1.9], pushK(f, 1632, 0.0022), { fov: 40 }) },
  ],
  // Shot 14b (1672..1732): LOW MEDIUM-CLOSE on ALL 3 roosters + FULL sandal clamped in lead rooster's beak sprinting right (well ABOVE y=1340!)
  19: [
    { f: 1672, s: (f) => { const u = clamp01((f - 1672) / 60); const rx = 4.9 + 1.55 * u; return dolly([rx - 0.12, 0.98, 6.15], [rx - 0.12, 0.30, 2.25], pushK(f, 1672, 0.0018), { fov: 40 }); } },
  ],
  // Shot 14c (1732..1806, 2.46s PUNCHLINE HOLD!): Ông chủ hopping on 1 foot crying reaching right as rooster escapes with sandal in frame!
  20: [
    { f: 1732, s: (f) => dolly([5.02, 1.26, 7.25], [5.02, 0.90, 1.85], pushK(f, 1732, 0.0018), { fov: 41, roll: 0.02 }) },
  ],
};

// 7-frame sign-flipping impact kicks (claude-animated-shorts motion.md) on buffalo snort & ground crash!
const KICKS: [number, number][] = [
  [554 / FPS, 1.1],  // buffalo snorts steam!
  [1343 / FPS, 1.5], // ông chủ slams onto red brick courtyard!
];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};

export const camAt = (id: number, f: number): Cam => {
  const c = runKeys(CAMS[id] ?? CAMS[1], f);
  const a = kickAt(f / FPS);
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return {
    ...c,
    look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m],
    roll: c.roll + a * 0.004,
  };
};

// Per-shot optical DOF (sharp on establishing/wide, subtle silky background blur on close-ups!)
export const dofForShot = (id: number): { dofStrength: number; focusRange: number } => {
  if ([3, 6, 7, 8, 9, 10, 15, 16, 18, 19, 20].includes(id)) return { dofStrength: 0.0045, focusRange: 1.8 };
  return { dofStrength: 0, focusRange: 4.0 };
};
