# CẨM NANG ĐẠO DIỄN & DỰNG PHIM THẾ GIỚI MỞ CHO MUSE AI (Beanmen v13 Ultra-Cinema, Sound & 24/7 Autopilot Studio)

> **Dành cho Muse AI**: Đây là sổ tay kỹ thuật 3D, đạo diễn, âm thanh & tự động hóa toàn diện dạy bạn cách **tự vận hành 24/7 2 làn Shorts + Video Dài (`npm run autopilot` & `npm run publish`), dựng video từ KHO 100 KỊCH BẢN VIRAL (`npm run bank`) giữ nguyên đồ họa 3D Rick's Clips đầu trắng siêu nét, chọn & bố trí 264 đồ vật/công cụ, phối 12 chế độ ánh sáng PBR-Cel v12, dựng 48 hiệu ứng VFX + 7 lớp WhatIfHud, điều khiển 18 cú máy camera + 9 góc quay + 5 ống kính + DoF/MotionBlur + 12 kiểu chuyển cảnh, kiểm soát âm thanh sạch bản quyền (`-14 LUFS`, `sound-audit`), khóa tư thế ngồi `seated: true`, tự xuất ảnh bìa `1280×720` (`npm run thumb`), và tự dựng model Blender `.glb`**.
> 🔥 **BẮT BUỘC ĐỌC CÙNG 8 BỘ KINH THÁNH:**
> - `MUSE_AUTOPILOT_24x7_OPERATIONS_BIBLE.md` *(MỚI v13 — tự vận hành 24/7, bộ đệm 14 ngày 2 làn, chunk renderer chống VM restart 2h/lần, ưu tiên xen kẽ Preemption cho Shorts, khung giờ vàng VN `Asia/Ho_Chi_Minh`, 6 cổng tự đăng & YouTube Data API v3 `npm run autopilot` / `npm run publish`)*.
> - `MUSE_SOUND_DESIGN_AND_COPYRIGHT_BIBLE.md` *(MỚI v13 — 5 lớp âm thanh, bảng Trắng/Đen 65 SFX & 4 bẫy auto-SFX, Cue Sheet, chuẩn mix `-14 LUFS`/ducking, nguồn nhạc & quy trình kiểm tra Content ID an toàn bản quyền YouTube)*.
> - `MUSE_100_VIRAL_SCRIPTS_CATALOG.md` & `MUSE_100_SCRIPTS_AND_TITLE_MASTERCLASS.md` *(v12 — **100 kịch bản hoàn chỉnh `E001`–`E100`** + mổ xẻ 4 tiêu đề yếu của Muse AI + công thức 5 mảnh ghép đặt tiêu đề + cổng chặn tiêu đề nhạt `npm run bank -- --score-title` & xuất 1-click `npm run bank -- --export=E001`)*.
> - `MUSE_WHATIF_LONGFORM_10K_BIBLE.md` *(v11 — dạy làm video 16:9 **< 10 phút** phong cách Giáo Sư Bút giữ đồ họa 3D Rick's Clips, `WhatIfHud`, tự render ảnh bìa `1280×720` & chiến lược đăng đạt **> 10.000 view** qua `npm run whatif` & `npm run thumb`)*.
> - `MUSE_SCRIPTWRITING_MASTERCLASS_BIBLE.md` *(v10 — dạy viết kịch bản Shorts từ **100% chuyện thật ngoài đời** đủ 6 thể loại + mổ xẻ & viết lại B02 từng câu + `script-coach.ts`)*.
> - `MUSE_ZERO_DUMB_BUGS_AND_SELF_QA_PROTOCOL.md` *(v10 — diệt tận gốc lỗi "đọc ngồi mà hình đứng", quy trình tự rà lỗi 5 bước + 6 bài học bổ sung về SFX, nhịp giọng, safe-zone SRT, màu cảm xúc & kéo `motion.median >= 10%`)*.
> - `MUSE_VIRAL_GROWTH_AND_STORYTELLING_BIBLE.md` (chọn chủ đề triệu view, khớp **111 hành động + 37 biểu cảm**, chống dính bánh xe/vô lăng, đặt tiêu đề, thumbnail, hashtag & `story-doctor.ts --audit / --zero-dumb / --viral-pack`).
> - `MUSE_CINEMATOGRAPHY_AND_CAMERA_BIBLE.md` (toàn tập **37 thông số quay phim & dựng hình + 12 bí kíp Hollywood** & `story-doctor.ts --cinema / --camera-guide`).

---

## 1. BẢN ĐỒ THẾ GIỚI MỞ 38 BIOME CÓ SẴN (`locations/open_world_*.json`)

Bạn có ngay **38 bối cảnh thế giới mở 360°** (tổng **102 địa điểm 3D & 264 vật thể 3D**!) đã được dựng kín mọi góc máy cho cả **9:16** lẫn **16:9**, có chiều sâu sương khí quyển, mây vẽ kiểu Ghibli/Makoto Shinkai, dãy núi chân trời 360°, vân nổi bump-map + phản quang đường ướt, tia sáng đèn volumetric, hạt không khí 3D và ánh sáng PBR-Cel v12 chuẩn điện ảnh:

| Tên `location` | Không gian & Cảm hứng | Vật thể sống động bên trong | Gợi ý `light` + `grade` + `fx` |
|---|---|---|---|
| `open_world_school_track` | **Đường Chạy Điền Kinh Sân Trường** *(MỚI v12 — `+20.000đ` nhịp tim)* | Đường chạy 4 làn vạch trắng (`track_lanes_3d`), khán đài (`school_bleachers`), bảng điểm điện tử (`scoreboard_3d`), đèn sân trường & hàng cây nắng vàng | `golden` + `golden_anime` + `["heartbeatEcg", "money"]` |
| `open_world_carnival_ferris` | **Hội Chợ Đêm & Vòng Đu Quay** *(MỚI v12 — Hẹn hò Crush)* | Vòng đu quay khổng lồ phát sáng (`ferris_wheel_3d`), gian hàng trò chơi (`carnival_booth`), xe kẹo bông gòn (`cotton_candy_cart`), đèn lễ hội & pháo hoa đêm | `sunset_crimson` + `warm` + `["glowUp", "hearts"]` |
| `open_world_underwater_ocean` | **Đáy Đại Dương San Hô Tia Nắng** *(MỚI v12 — `Vẫn Thở?!`)* | Rạn san hô rực rỡ (`coral_reef_3d`), rương kho báu đáy biển (`treasure_chest_3d`), sứa phát sáng (`jellyfish_glow`), rong biển (`seaweed_cluster`), ánh sáng xuyên nước | `emerald_mystic` + `teal_orange` + `["bubbles", "sparkle"]` |
| `open_world_cinema_multiverse` | **Rạp Chiếu Phim Đa Vũ Trụ** *(MỚI v12 — `10 Vũ Trụ`)* | Hàng ghế nhung đỏ (`cinema_seats_row`), 3 màn hình đa vũ trụ phát sáng (`multiverse_screen_3d`), quầy bắp rang (`popcorn_stand`), đèn neon cyberpunk | `cyberpunk` + `neon` + `["portalSwirl", "bokeh"]` |
| `open_world_elevator_13` | **Buồng Thang Máy Tầng 13** *(MỚI v12 — Kinh dị nâng cấp)* | Cửa thép thang máy (`elevator_door_steel`), bảng nút đỏ tầng 13 (`elevator_panel_13`), tấm gương phản chiếu (`mirror_panel_3d`), ánh sáng trăng xanh lạnh gáy | `horror_moon` + `horror_cold` + `["fogCrawl", "shockwave"]` |
| `open_world_white_room_billion` | **Căn Phòng Trắng 50 Tỷ & Nút Bí Ẩn** *(MỚI v12 — Thử thách tiền tỷ)* | Tủ kính trưng tiền tỷ (`money_vault_glass`), nút bấm đỏ khổng lồ (`mystery_button_3d`), đồng hồ đếm ngược gắn tường (`countdown_wall_3d`), bục đèn spotlight (`pedestal_spotlight`) | `day` + `golden_anime` + `["money", "sparkle"]` |
| `open_world_bunker_shelter` | **Hầm Trú Ẩn 90 Ngày Với Crush** *(v11 — Sinh tồn)* | Cửa hầm bọc thép (`blast_door_3d`), giường tầng chăn Xanh-Vàng (`bunk_bed_3d`), kệ lương thực & medkit (`supply_shelf_3d`), quạt thông gió quay (`bunker_vent_fan`), đèn báo động đỏ (`emergency_beacon`), trạm radio | `dramatic` + `cinematic` + `["vignettePulse"]` |
| `open_world_cable_car_sky` | **Cáp Treo Giữa Trời Đêm/Hoàng Hôn** *(MỚI v11 — Sinh tồn)* | Sàn kính lơ lửng trên mây, dây cáp thép, trụ tháp cao (`cable_pylon_3d`), cabin cáp treo đung đưa (`cable_car_cabin`), núi tuyết & biển mây hoàng hôn | `golden` + `teal_orange` + `["snow", "lensflare"]` |
| `open_world_desert_island` | **Đảo Hoang Nhiệt Đới S.O.S** *(MỚI v11 — Sinh tồn)* | Biển xanh ngọc gợn sóng, lều gỗ trôi (`driftwood_hut`), chữ đá `SOS` + pháo sáng (`sos_sand_sign`), lửa trại, hàng dừa & thuyền buồm xa | `day` + `golden_anime` + `["godrays"]` |
| `open_world_zombie_apocalypse` | **Sân Thượng Tận Thế Zombie** *(MỚI v11 — Zombie/Crush)* | Rào gỗ chắn cửa (`barricade_wood`), bao cát, trạm radio cứu hộ (`radio_station_3d`), đèn báo động, xe hỏng, bóng Zombie mắt xanh lắc lư trong sương (`zombie_silhouette`) | `horror_moon` + `horror_cold` + `["fogCrawl", "vignettePulse"]` |
| `open_world_prehistoric_wild` | **Thung Lũng Tiền Sử 10.000 Năm Trước** *(MỚI v11 — Xuyên không)* | Núi lửa phun nham thạch phát sáng (`volcano_peak`), hang đá (`cave_arch_rock`), dương xỉ khổng lồ (`giant_fern`), lửa trại & vách núi hoàng hôn | `golden` + `warm` + `["embers", "dust"]` |
| `open_world_school_corridor` | **Hành Lang Trường Học Giờ Tan Tầm** *(MỚI v11 — Crush/Siêu năng lực)* | Dãy tủ đồ xanh (`school_locker_row`), cửa kính lớp học (`glass_school_door`), quầy kem/trà sữa (`ice_cream_counter`), máy bán nước, hoa anh đào nắng chiều qua cửa sổ | `golden` + `golden_anime` + `["petals", "sparkle"]` |
| `open_world_haunted_house` | **Nhà Hoang Gothic Nửa Đêm** *(v10 — Kinh dị)* | Đồng hồ quả lắc đung đưa (`grandfather_clock`), gương nứt ma quái (`cracked_mirror`), giá nến nhấp nháy (`candelabra_glow`), đèn chùm, lò sưởi, cửa sổ trăng xanh nhìn ra cây khô | `horror_moon` + `horror_cold` + `["fogCrawl", "bloodVignette"]` |
| `open_world_dark_forest` | **Khu Rừng Đêm Sương Mù** *(v10 — Kinh dị/Bí ẩn)* | Cây khô vặn vẹo (`dead_tree_gnarled`), bia đá cổ rêu phong (`tombstone_ancient`), làn sương lơ lửng (`fog_mound`), đèn đá & đèn đường soi lối đi lát đá | `horror_moon` + `horror_cold` + `["fogCrawl", "vignettePulse"]` |
| `open_world_detective_office` | **Văn Phòng Thám Tử Neo-Noir** *(v10 — Trinh thám)* | Bảng manh mối ghim ảnh nối dây đỏ phát sáng (`evidence_board`), đèn bàn xanh đồng (`banker_lamp`), tủ hồ sơ mở hé (`filing_drawer`), két sắt 3D (`safe_vault_3d`), cửa rèm lá sách nhìn phố đêm | `noir_detective` + `noir` + `["spotlightScan", "dust"]` |
| `open_world_comedy_market` | **Chợ Sáng Việt Nam Sôi Động** *(v10 — Hài/Đời thường)* | Sạp trái cây xoài-dưa-thanh long (`fruit_stall_vn`), ô dù sọc (`market_umbrella_vn`), xe đẩy hàng (`hand_cart_vn`), xe phở, bàn ghế nhựa, xe máy, nhà ống VN rực rỡ | `day` + `warm` + `["comicBam"]` |
| `open_world_magic_portal` | **Thánh Địa Cổng Không Gian Cực Quang** *(v10 — Giả tưởng)* | Cổng năng lượng xoáy phát sáng (`magic_portal_ring`), pha lê bay lơ lửng (`floating_crystal`), trụ đá cổ ngữ (`rune_pillar`), tế đàn pháp thuật (`magic_altar`), bầu trời cực quang | `fantasy_aurora` + `fantasy_glow` + `["magicCircle", "portalSwirl", "fireflies"]` |
| `open_world_cyber_lab` | **Phòng Thí Nghiệm Cyber Tương Lai** *(v10 — Khoa học/Giả tưởng)* | Trụ ảnh chiếu 3D xoay (`holo_cylinder`), buồng mẫu vật neon (`bio_tube_neon`), cánh tay robot động (`robot_arm_3d`), dàn siêu máy tính, đèn ray cyan-magenta | `cyberpunk` + `neon` + `["glitch", "lensflare"]` |
| `open_world_city` | Đại lộ trung tâm & quảng trường thành phố | Xe buýt, taxi, xe máy chạy vòng lặp, đài phun nước động, quán cà phê, mini mart 24H, nhà phố, chung cư, chọc trời, đèn giao thông | `day` / `golden` + `cinematic` + `dust` |
| `open_world_night_neon` | Phố đêm Cyberpunk / Neon mưa rào đường ướt | Xe cảnh sát nháy đèn đỏ-xanh, taxi đêm, biển quảng cáo neon, xe hủ tiếu, máy bán nước, bốt điện thoại, đèn lồng | `cyberpunk` + `neon` + `["rain", "bokeh", "lensflare"]` |
| `open_world_vietnam_alley` | **Hẻm Phố Đêm Việt Nam** | Xe phở bò gia truyền bốc hơi, biển neon PHỞ ĐÊM 24H / CÀ PHÊ TRÀ ĐÁ, bàn ghế nhựa xanh-đỏ, dây đèn lồng đung đưa, nhà ống có máy lạnh quay quạt, xe máy chạy ngang | `night` + `teal_orange` + `["bokeh"]` |
| `open_world_rooftop_sunset` | **Sân Thượng Hoàng Hôn Anime** | Hàng rào lưới sân thượng, bồn nước gỗ, cục nóng HVAC quay, ăng-ten chớp đỏ, ghế băng, đường chân trời chọc trời rực lửa hoàng hôn | `sunset_crimson` + `golden_anime` + `["petals", "lensflare"]` + `letterbox: true` |
| `open_world_temple_bamboo` | **Đền Cổ Rừng Trúc Huyền Ảo** | Chùa 2 tầng mái ngói đỏ, hồ cá Koi nước động, đèn đá Toro phát sáng, rừng trúc đung đưa, đèn trời bay lơ lửng | `emerald_mystic` + `dream` + `["fireflies", "dust"]` |
| `open_world_snow_mountain` | **Đỉnh Núi Tuyết & Nhà Gỗ Chalet** | Rừng thông phủ tuyết, nhà gỗ ấm áp phát sáng, giá ván trượt tuyết, lửa trại bập bùng tỏa sáng thật | `day` / `golden` + `cool` + `["snow", "embers"]` |
| `open_world_tropical_beach` | **Bãi Biển Nhiệt Đới Hoàng Hôn** | Biển xanh ngọc gợn sóng phản quang, quầy bar Tiki đèn dây, ghế tắm nắng, ván lướt sóng, hàng dừa, thuyền buồm nhấp nhô | `golden` / `sunset_crimson` + `golden_anime` + `["godrays", "lensflare"]` |
| `open_world_park` | Công viên ven sông hoa anh đào & lá đỏ hoàng hôn | Dòng sông nước gợn sóng, cầu vòm, thuyền buồm bồng bềnh, chòi nghỉ, đài phun nước, cây anh đào & phong đỏ | `golden` / `dawn` + `warm` + `["petals", "bokeh"]` + `letterbox: true` |
| `open_world_village` | Làng quê đồi cỏ & thung lũng cối xay gió | Địa hình đồi 3D, cối xay gió quay cánh thật, cổng tam quan, nhà gỗ, sạp hoa quả, lửa trại, tháp cổ | `day` / `golden` + `warm` + `["leaves", "dust"]` |
| `open_world_harbor` | Cảng biển, bãi cát & ngọn hải đăng hoàng hôn | Biển gợn sóng động, cầu tàu gỗ, hải đăng phát sáng, thuyền buồm & ca nô nhấp nhô, cần cẩu cảng, hàng dừa | `golden` / `day` + `cinematic` + `["godrays"]` |
| `open_world_camp_forest` | Khu cắm trại rừng thông & thác nước đêm | Thác nước & suối chảy động, lửa trại nhiều tầng lửa chiếu sáng thật quanh rừng, lều phát sáng, tinh thể phát quang | `night` + `cinematic` + `["fireflies", "embers"]` + `letterbox: true` |
| `open_world_spaceport` | Bãi phóng tàu vũ trụ tương lai | Tàu vũ trụ trên bệ phóng phát sáng, trực thăng cánh quay, tháp chọc trời neon, tủ server, trụ năng lượng pha lê | `cyberpunk` / `dramatic` + `neon` + `["lensflare", "scanlines"]` |
| `open_world_cafe` | Quán cà phê thủ công ấm cúng (nội thất) | Quầy bar espresso, tủ bánh ngọt, đàn piano, bàn gỗ, đèn thả chiếu chùm sáng volumetric, cửa kính nhìn ra phố có taxi | `dawn` / `golden` + `warm` + `["dust", "bokeh"]` |
| `open_world_livingroom` | Phòng khách căn hộ hiện đại (nội thất) | Sofa 3 chỗ, bàn trà, TV, lò sưởi cháy lửa bập bùng tỏa sáng thật, góc bàn gaming RGB 2 màn hình, bếp đá marble | `day` / `night` + `warm` / `cinematic` |
| `open_world_workshop` | Xưởng sáng chế & phòng lab công nghệ cao | Bàn thí nghiệm hóa học phát sáng, tủ server nhấp nháy LED, lò rèn & đe sắt, thùng đồ nghề, máy quay phim, kính thiên văn | `dramatic` / `night` + `cool` / `cinematic` + `["embers", "dust"]` |
| `open_world_classroom` | **Lớp Học Chiều Tà Anime** | Bảng xanh, bục giảng, dãy bàn ghế học sinh, cửa sổ hoàng hôn rọi ánh nắng ấm lên sàn gỗ, đồng hồ, giá sách | `golden` + `golden_anime` + `["dust", "godrays"]` |
| `open_world_hospital` | **Phòng Cấp Cứu / Bệnh Viện Hiện Đại** | Giường bệnh 3D, máy đo nhịp tim ECG phát sáng, giá truyền dịch IV, tủ thuốc, cửa sổ nhìn ra thành phố | `day` / `dramatic` + `cool` |
| `open_world_courtroom` | **Phòng Xử Án Kịch Tính** | Bục thẩm phán có búa gỗ, Cán cân công lý vàng đung đưa, đèn chùm pha lê, trụ đá marble, thảm đỏ, bàn luật sư | `dramatic` + `cinematic` + `["dust"]` + `letterbox: true` |
| `open_world_subway_train` | **Bên Trong Tàu Điện Ngầm Đang Chạy** | Ghế tàu điện, tay nắm treo đung đưa, bảng tuyến Metro phát sáng, **đèn hầm neon lướt vun vút qua 4 ô cửa sổ!** | `night` / `cyberpunk` + `teal_orange` |
| `open_world_penthouse_office` | **Văn Phòng Chủ Tịch Tầng 50** | Sàn đá marble phản quang, tường kính toàn cảnh chọc trời đêm neon, bàn chủ tịch 2 màn hình, tủ sách, cúp vàng, đèn chùm | `night` / `dramatic` + `teal_orange` + `["bokeh"]` + `letterbox: true` |

### Tự sinh bối cảnh mới, Tạo khung kịch bản 6 thể loại & Tự rà lỗi bằng CLI:
```bash
# Xem toàn bộ danh mục 226 đồ vật, 90 bối cảnh, 45 VFX, 12 ánh sáng, 12 màu phim:
npx tsx scripts/world-studio.ts --catalog

# Xem toàn bộ 99 hành động (poses) & 33 biểu cảm (expressions):
npx tsx scripts/story-doctor.ts --actions

# Xem công thức 6 thể loại chuyện thật & tạo khung kịch bản cho tập mới:
npx tsx scripts/script-coach.ts --genres
npx tsx scripts/script-coach.ts --scaffold --genre=horror --fact="Sự việc thật ngoài đời" --out=stories/tap-moi.json

# Tự rà lỗi kịch bản + Zero-Dumb-Bug + Camera trước khi render:
npx tsx scripts/script-coach.ts --rewrite-check stories/tap-moi.json
npx tsx scripts/story-doctor.ts --audit stories/tap-moi.json
npx tsx scripts/story-doctor.ts --cinema stories/tap-moi.json

# Tự động tạo một bối cảnh mới tinh với bảng màu mới (26 biome + 10 khung giờ!):
npx tsx scripts/world-studio.ts --compose hem_pho_chieu --biome=alley_vn --time=sunset_crimson --seed=12
npx tsx scripts/world-studio.ts --compose den_rung_dem --biome=temple --time=emerald_mystic --seed=5

# Kiểm tra khớp lời nói – hành động, chống dính bánh xe/ghế & xuất Gói Đăng Bài Triệu View:
npx tsx scripts/story-doctor.ts --audit stories/my-story.json
npx tsx scripts/story-doctor.ts --viral-pack stories/my-story.json --out=out/viral_pack.md

# Kiểm tra hợp lệ toàn bộ 84 bối cảnh & 206 đồ vật:
npx tsx scripts/locations.ts --check
```

---

## 2. KHO 206 ĐỒ VẬT & CÔNG CỤ 3D (`locations/_objects.json`)

Khi xây bối cảnh mới hoặc thêm `props` trong shot 3D, **tuyệt đối không tự xếp 2 hộp chữ nhật vô hồn** — hãy gọi thẳng tên các vật thể chi tiết sau (`{ "use": "<tên>", "at": [x, 0, z] }` trong location JSON, hoặc `{ "type": "<tên>", "x": 0.5, "z": 0.5 }` trong `shot.props`):

- **Phương tiện & Giao thông (15)**: `city_bus`, `car`, `taxi`, `police_car`, `motorbike`, `delivery_truck`, `ambulance`, `bicycle`, `train_car`, `sailboat`, `speedboat`, `helicopter`, `spaceship`, `ferry`, `coaster_train`
- **Kiến trúc & Công trình (16)**: `vietnam_shophouse`, `bus_depot_building`, `cafe_shop`, `convenience_store`, `apartment_block`, `skyscraper`, `pagoda_gate`, `wooden_cabin`, `lighthouse`, `medieval_tower`, `bridge_arch`, `gazebo`, `house`, `barn`, `windmill_big`, `statue_plaza`
- **Đường phố, Chợ & Quảng trường (21)**: `bus_shelter`, `noodle_stall`, `market_stall`, `cafe_table_set`, `traffic_light`, `streetlamp`, `street_lantern_row`, `vending_machine`, `atm_kiosk`, `phone_booth`, `billboard_sign`, `fountain`, `park_arch`, `bench`, `trash_bin_city`, `fire_hydrant`, `construction_barrier`, `traffic_cone`, `newspaper_stand`, `road_sign`, `mailbox`
- **Công cụ, Xưởng cơ khí, Studio & Sci-Fi (15)**: `workbench`, `toolbox`, `anvil`, `forge_furnace`, `lab_bench`, `server_rack`, `crane_hoist`, `generator`, `camera_tripod`, `mic_stand`, `telescope_3d`, `easel_studio`, `dashboard_steering`, `ladder`, `crate`
- **Nội thất, Bếp & Sinh hoạt (32)**: `sofa`, `coffee_table`, `tv_stand`, `fireplace`, `kitchen_counter`, `fridge`, `stove_oven`, `gaming_desk`, `piano`, `bar_counter`, `hospital_bed`, `bus_seat`, `desk`, `chair`, `wood_chair`, `dining_table`, `bed`, `nightstand`, `wardrobe`, `bookshelf`, `filing_cabinet`, `door`, `window_frame`, `clock`, `picture`, `lamp`, `ceiling_light`, `ceiling_fan`, `rug`, `bathtub`, `suitcase`, `whiteboard`
- **Thiên nhiên & Kỳ ảo (22)**: `tree`, `pine`, `sakura_tree`, `autumn_tree`, `palm_tree`, `bush`, `grass`, `flower`, `boulder_cluster`, `rock`, `pebble`, `mushroom`, `log`, `campfire_3d`, `tent_camp`, `wooden_dock`, `waterfall_cliff`, `crystal_cluster`, `cactus`, `wheat`, `cloud`, `plant`

### 16 Chất liệu thủ tục (`pattern`) cho mọi bề mặt 3D:
- **Kiến trúc**: `bricks`, `stucco`, `concrete`, `siding`, `shingles`, `planks`, `marble`, `tiles`, `cobble`, `checker`
- **Đường phố & Công nghiệp**: `asphalt`, `metal`, `stripes`
- **Nội thất & Tự nhiên**: `fabric`, `grass`, `water` *(riêng `"water"` tự động chạy shader sóng & phản chiếu gợn nước theo thời gian thực!)*

---

## 3. HỆ THỐNG CHUYỂN ĐỘNG 3D SỐNG ĐỘNG (`part.anim`)

Mọi vật thể hoặc bộ phận trong `locations/*.json` và `_objects.json` có thể chuyển động mượt bằng đồng hồ giọng nói (seek khung hình nào cũng chính xác 100%):

| `anim.kind` | Tác dụng | Ví dụ JSON thực tế |
|---|---|---|
| `slideX` / `slideY` / `slideZ` | Trượt theo trục X / Y / Z (thêm `"loop": true` để chạy lặp vô hạn như xe cộ!) | `{ "use": "taxi", "at": [-14, 0, 2], "anim": { "kind": "slideX", "dx": 28, "t0": 0, "t1": 8, "loop": true } }` |
| `spinY` / `spinX` / `rotZ` | Xoay liên tục (cánh trực thăng, cối xay gió, bánh xe, radar) | `{ "box": [4.8, 0.04, 0.18], "anim": { "kind": "spinY", "deg": 720, "t0": 0, "t1": 1, "loop": true } }` |
| `bobY` | Bồng bềnh lên xuống theo sóng (thuyền, phao, drone, đèn trời) | `{ "use": "sailboat", "at": [-6, 0.05, -7], "anim": { "kind": "bobY", "amp": 0.15, "freq": 0.55, "t0": 0, "t1": 1, "loop": true } }` |
| `pulse` | Phập phồng nhịp thở (lửa trại, tinh thể năng lượng, tim đập) | `{ "cone": [0.3, 0.8], "glow": true, "anim": { "kind": "pulse", "amp": 0.12, "freq": 3.5, "t0": 0, "t1": 1, "loop": true } }` |
| `waveZ` / `swayX` | Đung đưa theo gió (cờ bay, bảng hiệu treo, đèn lồng) | `{ "box": [0.9, 0.4, 0.04], "anim": { "kind": "waveZ", "amp": 8, "freq": 1.5, "t0": 0, "t1": 60 } }` |

---

## 4. HƯỚNG DẪN CHỈNH SỬA ÁNH SÁNG, MÀU PHIM & HIỆU ỨNG (EDITING & VFX PLAYBOOK)

### A. 7 Preset Ánh Sáng 3D (đặt từng shot bằng `"light": "..."`)
1. `"day"` — Ban ngày trong trẻo chuẩn Ricks Clips (nắng kem ấm + bóng xanh dương mát).
2. `"golden"` — Hoàng hôn vàng cam rực rỡ + bóng tím mộng mơ + viền sáng vàng cam đậm.
3. `"dawn"` — Bình minh hồng đào dịu mắt + sương tím pastel nhẹ nhàng.
4. `"night"` — Đêm trăng xanh bạc + vùng đèn đường/cửa sổ vàng ấm nổi bật.
5. `"cyberpunk"` — Đêm Neon điện tử (ánh sáng chính xanh cyan + viền rim hồng magenta tách khối siêu đẹp).
6. `"overcast"` — Trời âm u / ngày mưa giông (ánh bạc dịu, độ tương phản bóng mềm, cực hợp đi cùng `fx: ["rain"]`).
7. `"dramatic"` — Điện ảnh Noir / Hồi hộp (tương phản sáng-tối mạnh, viền rim sắc lẹm cho cảnh tiết lộ bí mật hoặc đối đầu).

### B. 8 Bộ Lọc Chỉnh Màu Phim (đặt từng shot bằng `"grade": "..."`) & Khung Rạp Chiếu Phim (`"letterbox": true`)
- `"default"` — Tươi chuẩn tự nhiên.
- `"cinematic"` — Đậm tương phản điện ảnh, màu sâu chắc.
- `"warm"` — Ấm áp hoài niệm (câu chuyện cảm động, hoàng hôn, quán cà phê).
- `"cool"` — Lạnh lẽo sắc nét (công nghệ, mùa đông, buồn bã, bệnh viện).
- `"noir"` — Trắng đen tương phản cao kiểu phim trinh thám / flashback quá khứ!
- `"neon"` — Rực màu bão hòa mạnh cho cảnh đêm Cyberpunk & lễ hội!
- `"vintage"` — Ám màu phim cổ điển (chuyện lịch sử, hồi ức xưa).
- `"dream"` — Sáng dịu mơ màng (cảnh trong mơ, ký ức đẹp).
- `"letterbox": true` — Tự động trượt 2 thanh đen điện ảnh 2.35:1 mượt mà trong 10 frame đầu shot (dùng cho cảnh mở màn hoành tráng, cảnh cao trào cảm xúc, hoặc cảnh flashback!).

### C. 39 Hiệu Ứng VFX (dùng ở `shot.fx: [...]` cho cả shot, hoặc ở `beat.fx: "..."` nổ đúng 1 chữ nói!)
- **Không khí & Thời tiết**: `rain`, `snow`, `dust`, `godrays`, `fireflies` *(đom đóm vàng)*, `petals` *(cánh hoa anh đào)*, `leaves` *(lá thu bay)*, `embers` *(tàn lửa bay lên)*, `bokeh` *(vòng sáng mờ điện ảnh)*, `smoke`, `fire`, `lightning`
- **Hành động & Tác động mạnh**: `shake`, `shockwave` *(vòng sóng xung kích)*, `flash`, `speedlines`, `explosion`, `debris`, `cracks`, `ripples`, `lensflare` *(vệt sáng anamorphic)*
- **Công nghệ & Căng thẳng**: `glitch` *(nhiễu RGB cyberpunk)*, `scanlines` *(màn hình CRT/camera an ninh)*, `vignettePulse` *(viền tối đập theo nhịp tim)*, `spotlight`, `darken`, `redtint`, `bluetint`
- **Cảm xúc nhân vật**: `question` (`???`), `exclaim` (`!`), `sweat`, `zzz`, `stars` *(choáng)*, `rage`, `sparkle`, `glow`, `confetti`, `money` *(hạn chế dùng `hearts` cho cảnh cảm động nghiêm túc vì dễ bị sến!)*

### D. Công thức phối cảnh ăn tiền theo thể loại (Copy dùng ngay!)
1. **Cảnh cảm động / Chữa lành (Heartwarming)**:
   - `location: "open_world_park"` hoặc `"open_world_cafe"` hoặc `"ben_xe_b02"`
   - `light: "golden"` (hoặc `"night"`), `grade: "warm"`, `letterbox: true` ở shot kết
   - `fx: ["petals", "bokeh"]` hoặc `["fireflies"]` | `camera: "pushIn"` hoặc `"orbit"` | `music: "warm"`
2. **Cảnh Cyberpunk / Công nghệ / Bí ẩn đô thị**:
   - `location: "open_world_night_neon"` hoặc `"open_world_spaceport"`
   - `light: "cyberpunk"`, `grade: "neon"`, `fx: ["rain", "bokeh", "lensflare"]`
   - Thêm beat `"fx": "glitch", "sfx": "zap", "zoom": 1.18` đúng lúc nhân vật phát hiện sự thật!
3. **Cảnh Flashback / Hồi ức / Trinh thám**:
   - `light: "dramatic"`, `grade: "noir"` (hoặc `"vintage"`), `letterbox: true`, `fx: ["dust", "vignettePulse"]`
   - Chuyển cảnh vào/ra bằng `"transition": "dissolve"` hoặc `"flash"`
4. **Cảnh Bùng nổ / Hài hước / Cao trào (Plot Twist)**:
   - Mở bằng `"framing": "close"`, `"camera": "crashZoom"`
   - Trên đúng từ khóa cao trào trong `beats`: `{ "at": "<từ khóa>", "expression": "shocked", "pose": "armsUp", "fx": "shockwave", "sfx": "impact", "zoom": 1.25 }`
5. **Cảnh Phiêu lưu / Làng quê / Kỳ ảo**:
   - `location: "open_world_village"` hoặc `"open_world_camp_forest"` hoặc `"open_world_harbor"`
   - Mở đầu bằng `"framing": "vast"` (`lead` nhỏ xíu giữa thế giới rộng lớn!) rồi bay camera `"transition": "fly"` vào `"framing": "medium"`!

---

## 5. CHỈNH SỬA SHOT TRỰC TIẾP & QUY TRÌNH DỰNG NHỊP EDIT (EDITING WORKFLOW)

### Công cụ CLI sửa nhanh từng shot (không lo sai chính tả JSON):
```bash
# 1. Xem bảng đạo diễn tổng thể toàn bộ video:
npx tsx scripts/world-studio.ts --inspect-story stories/my_story.json

# 2. Chỉnh ánh sáng, màu phim, thêm VFX & thanh đen rạp cho Shot 0:
npx tsx scripts/world-studio.ts --edit-shot stories/my_story.json 0 \
  --light=golden --grade=warm --add-fx=petals,bokeh --letterbox=true --camera=pushIn

# 3. Đổi Shot 3 sang bầu không khí Cyberpunk mưa đêm + glitch:
npx tsx scripts/world-studio.ts --edit-shot stories/my_story.json 3 \
  --light=cyberpunk --grade=neon --add-fx=rain,glitch --framing=close

# 4. Bỏ hiệu ứng bị sến (ví dụ bỏ hearts ở shot cuối):
npx tsx scripts/world-studio.ts --edit-shot stories/my_story.json 13 --remove-fx=hearts --add-fx=bokeh
```

### Quy tắc vàng về nhịp dựng (Pacing & Camera Rhythm chuẩn kênh triệu view):
1. **3 giây đầu (Hook)**: PHẢI bắt đầu bằng hình ảnh kỳ lạ/đắt giá (ví dụ `vast` mở toàn cảnh thế giới đẹp hoặc `close` hành động bất ngờ), thoại vào ngay trong `0.25s`, có ít nhất 2 góc máy trong 2 giây đầu.
2. **Độ dài shot lý tưởng**: Mỗi shot dài **2.5 – 5.0 giây** (nếu câu thoại dài > 6 giây, tách thành 2 shot hoặc chèn thêm `beats` ở các từ khóa quan trọng để camera tự chia `setups` bay góc mới).
3. **Biến hóa cỡ cảnh (Framing Ladder)**: Luôn xen kẽ `vast` → `wide` → `medium` → `close` → `full` thay vì 8 shot liên tiếp cùng để `medium` một góc!
4. **Cử chỉ sống động (`beats`)**: Đừng để nhân vật đứng đơ 1 pose suốt cả shot — mỗi shot nên có 1–3 `beats` đổi `pose` + `expression` + `sfx` nhẹ (`step`, `pop`, `gasp`, `ding`) khớp đúng chữ nói!
5. **Di chuyển mượt (`moveTo` & `prop.moves`)**:
   - Cho nhân vật bước đi bằng `"moveTo": 0.72` kèm `"pose": "walk"` (chân tự động chạy 2-bone IK gập đầu gối thật!).
   - Cho đồ vật bay/mở/đưa tay bằng `moves: [{ "at": 0, "x": 0, "y": 0 }, { "at": 1.2, "x": 0.15, "y": 40, "rotate": -15 }]`.
6. **Chuyển cảnh thông minh (`transition`)**:
   - Cùng 1 địa điểm: luôn dùng `"fly"` để camera 3D bay mượt không cắt cụt.
   - Đổi sang địa điểm khác / đổi thời gian: dùng `"cut"` (nhanh, sắc), `"whip"` (năng động), `"dissolve"` (mơ/hồi tưởng), `"iris"` (hài/chuyển chương), `"flash"` (cú sốc/sét đánh).
7. **Âm thanh sạch**: Bật `"noTransitionSfx": true` trong story JSON nếu muốn phim mượt cảm xúc không bị tiếng "whoosh" lặp đi lặp lại mỗi lần đổi góc máy; luôn dùng `scripts/master-audio.ts` ở bước cuối để cân bằng loudness chuẩn YouTube Shorts (`-14 LUFS`).

---

## 6. MỞ RỘNG BẰNG BLENDER HEADLESS (`.glb`) & KHO MODEL CC0

Khi muốn tạo một vật thể độc bản siêu cầu kỳ (xe cổ, robot, tàu ngầm, quái vật...) mà không cần GPU:
1. Chạy Blender trên CPU tạo file `.glb` trong 1–2 giây:
   ```bash
   blender --background --python scripts/blender/make_bus_glb.py -- public/models/city_bus.glb
   blender --background --python scripts/blender/make_shophouse_glb.py -- public/models/shophouse.glb
   blender --background --python scripts/blender/make_hero_props_glb.py -- public/models/hero_spaceship.glb
   ```
2. Hoặc tải model `.glb` CC0 miễn phí từ **Kenney.nl / Quaternius.com / Poly.pizza** bỏ vào `public/models/`.
3. Nhúng thẳng vào bất kỳ location JSON nào bằng `"gltf": "models/<tên>.glb"`, `"bounds": [w, h, d]`. Engine tự động căn đáy chạm đất `y = 0`, bọc shader 2-tone + đèn thực + bóng đổ + viền mực `InkPass` đồng bộ hoàn toàn! Xem thêm tại `scripts/blender/README_BLENDER.md`.

---

## 7. CHECKLIST BẮT BUỘC TRƯỚC KHI XUẤT VIDEO CUỐI

1. `npx tsx scripts/locations.ts --check` → **0 lỗi** (mọi vị trí và 168+ vật thể hợp lệ).
2. `npx tsx scripts/qa/preflight.ts stories/<tap>.json --no-tts` → **FLOOR: every gate passed** (0 biển bị cắt, 0 nhân vật bị cắt đầu/thân, world share ≥ 70%, có đủ cảnh `vast`).
3. **Render still thật (`scale: 0.5`) và SOI TỪNG TẤM BẰNG MẮT**:
   - Có góc nào trống 50% màn hình không?
   - Có vật nào bay lơ lửng (`y > 0` vô lý), xuyên bụng nhân vật, hay Z-fighting nhấp nháy không?
   - Mặt nhân vật có trắng sáng rõ nét không (không bị nâu bùn, không bị bloom làm mù lóa)?
   - Biển chữ có đọc rõ 100% không?
   - Nếu thấy bất kỳ lỗi nào → sửa ngay bằng `world-studio.ts` hoặc sửa JSON bối cảnh rồi render soi lại đến khi sạch 100%!
