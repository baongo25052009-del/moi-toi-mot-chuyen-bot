#!/usr/bin/env tsx
// Safe, idempotent YouTube Data API v3 Channel Growth Optimizer for @moitoimotchuyenofficial
// Actions (never deletes videos, never alters working titles):
//   1. Upgrade channel branding description & SEO keywords (brandingSettings.channel)
//   2. Create 3 organized SEO Playlists (Horror/Mystery, What-If, Viral Shorts) & assign existing videos
//   3. Fix wrong categoryId (28 -> 1) & enrich sparse tags + description engagement CTA on existing videos
//   4. Post owner engagement question comments on videos with 0 comments to trigger Shorts/Long-Form replies
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_CONFIG } from "./types";
import { consumeQuota, getAccessToken } from "./youtube-publish";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const NEW_CHANNEL_DESCRIPTION = `🎬 MỖI TỐI MỘT CHUYỆN — Hoạt hình 3D kể chuyện Kinh Dị Đêm Khuya, Bí Ẩn rợn tóc gáy & Giả Tưởng "Sẽ Ra Sao Nếu?" cực cuốn!

Mỗi tập là một câu chuyện hoàn chỉnh, hình ảnh 3D sắc nét, âm thanh sống động và cú bẻ lái bất ngờ ở giây cuối cùng.

👻 Series nổi bật:
• Truyện Kinh Dị & Bí Ẩn Đêm Khuya (3 giờ sáng, tầng 13, bí ẩn rùng rợn)
• Sẽ Ra Sao Nếu? (Thí nghiệm sinh tồn, mất trọng lực, thế giới giả tưởng 24h)
• Hoạt Hình 3D Ngắn Đời Thường & Twist Cực Mạnh (#Shorts)

⏰ Lịch lên sóng giờ Việt Nam (UTC+7):
• Shorts mới: 19:00 – 21:00 mỗi tối
• Tập Dài đặc biệt: Thứ 4 & Thứ 7 hàng tuần

🔔 Bấm ĐĂNG KÝ + BẬT CHUÔNG để tối nào cũng có chuyện hay xem trước khi ngủ nhé!`;

const NEW_CHANNEL_KEYWORDS = [
  '"Mỗi Tối Một Chuyện"',
  '"hoạt hình 3D"',
  '"hoạt hình kinh dị"',
  '"truyện kinh dị đêm khuya"',
  '"truyện ma hoạt hình"',
  '"sẽ ra sao nếu"',
  '"kể chuyện 3D"',
  '"hoạt hình ngắn việt nam"',
  '"truyện bí ẩn"',
  '"youtube shorts kinh dị"',
  '"what if việt nam"',
].join(" ");

const PLAYLIST_SPECS = [
  {
    key: "horror",
    title: "👻 Truyện Kinh Dị & Bí Ẩn Đêm Khuya — Hoạt Hình 3D",
    description: "Tuyển tập hoạt hình 3D kinh dị, rùng rợn, tâm linh và bí ẩn đêm khuya với cú twist nổi da gà ở giây cuối. Đừng xem một mình lúc nửa đêm!",
    matchIds: new Set(["RIAo6I_WE9U", "9M8pfKhcU9Y", "jmzlTjzv7ks"]),
  },
  {
    key: "whatif",
    title: "🤯 Sẽ Ra Sao Nếu? — Hoạt Hình Giả Tưởng Kịch Tính",
    description: "Những kịch bản giả tưởng không tưởng: toàn bộ kim loại biến mất 24 giờ, kiếm 2.000đ mỗi lần ai đó nói dối, thí nghiệm trăm tỷ... Bạn sẽ sống sót thế nào?",
    matchIds: new Set(["CQnrDaoG0RQ", "_gqwPUM8Bkk", "KfIfgGFWuY4"]),
  },
  {
    key: "shorts",
    title: "🔥 Hoạt Hình 3D Ngắn Xem Là Cuốn — Mỗi Tối Một Chuyện #Shorts",
    description: "Tổng hợp các tập hoạt hình 3D ngắn dưới 60 giây có cái kết bất ngờ nhất của kênh Mỗi Tối Một Chuyện.",
    matchIds: new Set(["JyTiJux6LHI", "_gqwPUM8Bkk", "KfIfgGFWuY4", "_N5U1WTH8H0", "rxpwGUDEwhQ", "jmzlTjzv7ks", "RIAo6I_WE9U", "2r3OC6q4ztk", "9M8pfKhcU9Y"]),
  },
];

const EXTRA_TAGS_BY_VIDEO: Record<string, { tags: string[]; comment?: string }> = {
  RIAo6I_WE9U: {
    tags: ["Mỗi Tối Một Chuyện", "hoạt hình 3D", "truyện bí ẩn", "ngủ quên trên xe buýt", "xe buýt đêm", "truyện đêm khuya", "hoạt hình ngắn", "kể chuyện kinh dị", "bến xe lạ", "shorts việt nam", "hoạt hình việt nam", "cái kết bất ngờ"],
    comment: "Nếu bạn ngủ quên trên chuyến xe buýt cuối lúc 11h đêm rồi tỉnh dậy ở bến lạ hoắc, bạn sẽ bước xuống hay ngồi im trên xe? Bình luận bên dưới nhé! 👇🚌",
  },
  _N5U1WTH8H0: {
    tags: ["Mỗi Tối Một Chuyện", "tô phở không có thịt", "hoạt hình 3D", "truyện ngắn cảm động", "kể chuyện đêm khuya", "cái kết bất ngờ", "hoạt hình ngắn việt nam", "shorts hay", "câu chuyện nhân văn", "hoạt hình vui"],
    comment: "Bạn có đoán ra bí mật dưới đáy tô phở trước giây cuối không? Ai xem xong thấy ấm lòng bấm Like cho ông chủ quán nha! 🍜❤️",
  },
  KfIfgGFWuY4: {
    tags: ["Mỗi Tối Một Chuyện", "máy in đọc suy nghĩ", "hoạt hình 3D", "truyện giả tưởng", "sẽ ra sao nếu", "hoạt hình hài", "truyện văn phòng", "shorts việt nam", "cái kết bất ngờ", "kể chuyện hay"],
    comment: "Nếu văn phòng bạn có chiếc máy in đọc được suy nghĩ, điều đầu tiên bị in ra chắc chắn là gì? 😂👇",
  },
  _gqwPUM8Bkk: {
    tags: ["Mỗi Tối Một Chuyện", "sẽ ra sao nếu", "kiếm tiền khi nói dối", "crush nói dối", "hoạt hình 3D", "shorts việt nam", "truyện giả tưởng", "cái kết bất ngờ", "what if việt nam", "hoạt hình ngắn", "kể chuyện đêm khuya"],
    comment: "Bạn sẽ chọn giữ bí mật để kiếm 2.000đ mỗi lời nói dối hay hỏi thẳng Crush sự thật? Comment A hoặc B nhé! 👇💸",
  },
  CQnrDaoG0RQ: {
    tags: ["Mỗi Tối Một Chuyện", "sẽ ra sao nếu", "kim loại biến mất 24 giờ", "sinh tồn 24h", "hoạt hình 3D dài", "what if việt nam", "truyện giả tưởng", "khoa học viễn tưởng", "kể chuyện đêm khuya", "hoạt hình việt nam", "bạn có sống sót", "thảm họa giả tưởng", "truyện dài hay", "hoạt hình 3D"],
    comment: "Nếu toàn bộ kim loại biến mất trong 24 giờ ngay lúc này, thứ đầu tiên bên cạnh bạn sẽ biến mất là gì? Bình luận xem ai nguy hiểm nhất nhé! 👇⚡",
  },
  "9M8pfKhcU9Y": {
    tags: ["Mỗi Tối Một Chuyện", "tiếng chuông dưới mộ", "hoạt hình kinh dị", "truyện kinh dị đêm khuya", "bí ẩn lịch sử", "chôn sống", "hoạt hình 3D", "truyện ma ngắn", "kể chuyện rùng rợn", "shorts kinh dị", "cái kết bất ngờ"],
    comment: "Nếu nửa đêm đi ngang nghĩa trang mà nghe tiếng chuông dưới đất reo lên, bạn có dám quay lại xem không? 👻🔔",
  },
  "2r3OC6q4ztk": {
    tags: ["Mỗi Tối Một Chuyện", "bà tư bán rau", "cân thiếu 100 gam", "hoạt hình 3D", "cái kết bất ngờ", "truyện ngắn cảm động", "kể chuyện đời thường", "hoạt hình ngắn việt nam", "shorts hay", "bài học cuộc sống"],
    comment: "Lúc đầu nghe cân thiếu 100g ai cũng tưởng lừa đảo, xem đến cuối mới vỡ òa! Bạn có bất ngờ với cái kết không? 👇🥬",
  },
  JyTiJux6LHI: {
    tags: ["Mỗi Tối Một Chuyện", "hoạt hình 3D", "con mèo thông minh", "truyện ngắn hài", "cảm động gia đình", "kể chuyện đêm khuya", "hoạt hình ngắn việt nam", "shorts việt nam", "cái kết bất ngờ", "mèo mun"],
    comment: "Nhà bạn có boss mèo nào phá máy tính/điện thoại mà vô tình thành thiên tài như bé Mun chưa? 🐱📱",
  },
};

async function ytFetch(token: string, url: string, init: RequestInit = {}) {
  const resp = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });
  const text = await resp.text();
  let json: any = {};
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { ok: resp.ok, status: resp.status, json };
}

async function main() {
  const cfg = DEFAULT_CONFIG(REPO_ROOT);
  const auth = await getAccessToken(cfg);
  if (!auth.ok) throw new Error(auth.error);
  const tok = auth.accessToken;

  // 1. Fetch current channel info & update brandingSettings (description + keywords)
  const chGet = await ytFetch(tok, "https://www.googleapis.com/youtube/v3/channels?part=snippet,brandingSettings,contentDetails&mine=true");
  if (!chGet.ok || !chGet.json.items?.[0]) throw new Error(`channels.list failed: ${JSON.stringify(chGet.json)}`);
  const ch = chGet.json.items[0];
  consumeQuota(cfg, 1);

  const curBrand = ch.brandingSettings?.channel ?? {};
  const chUpdate = await ytFetch(tok, "https://www.googleapis.com/youtube/v3/channels?part=brandingSettings", {
    method: "PUT",
    body: JSON.stringify({
      id: ch.id,
      brandingSettings: {
        channel: {
          ...curBrand,
          description: NEW_CHANNEL_DESCRIPTION,
          keywords: NEW_CHANNEL_KEYWORDS,
          defaultLanguage: "vi",
          country: curBrand.country ?? "VN",
        },
      },
    }),
  });
  consumeQuota(cfg, 50);
  console.log("1) Channel brandingSettings update:", chUpdate.ok ? "✅ OK" : `⚠️ ${chUpdate.status} ${JSON.stringify(chUpdate.json).slice(0, 220)}`);

  // 2. Create 3 organized SEO Playlists (idempotent: reuse if title exists)
  const plList = await ytFetch(tok, "https://www.googleapis.com/youtube/v3/playlists?part=snippet&mine=true&maxResults=50");
  consumeQuota(cfg, 1);
  const existingPlaylists: Map<string, string> = new Map(
    (plList.json.items ?? []).map((p: any) => [p.snippet.title, p.id]),
  );
  const playlistIds: Record<string, string> = {};

  for (const spec of PLAYLIST_SPECS) {
    let pid = existingPlaylists.get(spec.title);
    if (!pid) {
      const mk = await ytFetch(tok, "https://www.googleapis.com/youtube/v3/playlists?part=snippet,status", {
        method: "POST",
        body: JSON.stringify({
          snippet: { title: spec.title, description: spec.description, defaultLanguage: "vi" },
          status: { privacyStatus: "public" },
        }),
      });
      consumeQuota(cfg, 50);
      if (mk.ok && mk.json.id) {
        pid = mk.json.id;
        console.log(`2) Created playlist: ${spec.title} (${pid})`);
      } else {
        console.log(`2) Playlist create failed (${spec.title}):`, mk.status, JSON.stringify(mk.json).slice(0, 180));
        continue;
      }
    } else {
      console.log(`2) Reusing playlist: ${spec.title} (${pid})`);
    }
    playlistIds[spec.key] = pid!;

    // Check existing items to avoid duplicates
    const curItems = await ytFetch(tok, `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${pid}&maxResults=50`);
    consumeQuota(cfg, 1);
    const haveVids = new Set((curItems.json.items ?? []).map((it: any) => it.contentDetails.videoId));
    let added = 0;
    for (const vid of spec.matchIds) {
      if (haveVids.has(vid)) continue;
      const ins = await ytFetch(tok, "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet", {
        method: "POST",
        body: JSON.stringify({
          snippet: { playlistId: pid, resourceId: { kind: "youtube#video", videoId: vid } },
        }),
      });
      consumeQuota(cfg, 50);
      if (ins.ok) added++;
    }
    console.log(`   -> Added ${added} videos to playlist ${spec.key}`);
  }

  // Save playlist IDs for future auto-uploads!
  fs.writeFileSync(path.join(cfg.stateDir, "playlists.json"), JSON.stringify(playlistIds, null, 2));

  // 3. Enrich tags, categoryId (fix 28 -> 1) & description hashtags/CTA on existing public videos (NEVER change titles!)
  const videoIds = Object.keys(EXTRA_TAGS_BY_VIDEO);
  const vList = await ytFetch(tok, `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(",")}`);
  consumeQuota(cfg, 1);

  let updatedVideos = 0;
  let postedComments = 0;
  for (const v of vList.json.items ?? []) {
    const plan = EXTRA_TAGS_BY_VIDEO[v.id];
    if (!plan) continue;
    const oldDesc: string = v.snippet.description ?? "";
    const hasCta = oldDesc.includes("Đăng ký kênh") || oldDesc.includes("#MoiToiMotChuyen");
    const newDesc = hasCta
      ? oldDesc
      : `${oldDesc.trim()}\n\n👇 Bạn nghĩ sao về cái kết này? Bình luận bên dưới nhé!\n🔔 Đăng ký kênh Mỗi Tối Một Chuyện để xem hoạt hình 3D kinh dị & giả tưởng mới mỗi tối!\n\n#MoiToiMotChuyen #HoatHinh3D #KeChuyenDemKhuya #Shorts`;

    const needsUpdate =
      v.snippet.categoryId !== "1" ||
      (v.snippet.tags ?? []).length < 8 ||
      newDesc !== oldDesc;

    if (needsUpdate) {
      const upd = await ytFetch(tok, "https://www.googleapis.com/youtube/v3/videos?part=snippet", {
        method: "PUT",
        body: JSON.stringify({
          id: v.id,
          snippet: {
            title: v.snippet.title, // NEVER change winning title!
            description: newDesc,
            tags: plan.tags,
            categoryId: "1", // Film & Animation
            defaultLanguage: v.snippet.defaultLanguage ?? "vi",
            defaultAudioLanguage: v.snippet.defaultAudioLanguage ?? "vi",
          },
        }),
      });
      consumeQuota(cfg, 50);
      if (upd.ok) updatedVideos++;
      else console.log(`3) Video update warn (${v.id}):`, upd.status, JSON.stringify(upd.json).slice(0, 160));
    }

    // 4. Post engaging question comment on videos that currently have 0 comments
    const curComments = Number(v.statistics?.commentCount ?? 0);
    if (curComments === 0 && plan.comment) {
      const cRes = await ytFetch(tok, "https://www.googleapis.com/youtube/v3/commentThreads?part=snippet", {
        method: "POST",
        body: JSON.stringify({
          snippet: {
            videoId: v.id,
            topLevelComment: { snippet: { textOriginal: plan.comment } },
          },
        }),
      });
      consumeQuota(cfg, 50);
      if (cRes.ok) postedComments++;
      else console.log(`4) Comment warn (${v.id}):`, cRes.status, JSON.stringify(cRes.json).slice(0, 160));
    }
  }
  console.log(`3) Enriched SEO tags/category/CTA on ${updatedVideos} videos.`);
  console.log(`4) Posted ${postedComments} owner engagement question comments (videos previously at 0 comments).`);
}

main().catch((err) => {
  console.error("[youtube-optimize-channel ERROR]", err);
  process.exit(1);
});
