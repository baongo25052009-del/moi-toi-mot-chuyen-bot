# QA-Âm Round 0 Baseline Audit Report (v24)

**Auditor:** QA-Âm (Independent Audio, Codec, ASR & Subtitle Verification)  
**Target Directory:** `/home/antigravity/baongo25052009-del/moi-toi-mot-chuyen-bot`  
**Audited Files:**
1. `out/_v24_baseline/v24-whatif.mp4` (`stories/v24-sample-whatif-moi-nguoi-thay-con-so-noi-doi.json`, `out/s-ra-sao-n-u-ai-n-i-d-i-s-hi-n-n-tr-n-u-shorts/s-ra-sao-n-u-ai-n-i-d-i-s-hi-n-n-tr-n-u-shorts.srt`)
2. `out/_v24_baseline/v24-horror.mp4` (`stories/v24-sample-horror-chuyen-xe-cuoi-con-hem-cu.json`, `out/ng-quay-l-i-khi-c-ti-ng-g-k-nh-xe-m-shorts/ng-quay-l-i-khi-c-ti-ng-g-k-nh-xe-m-shorts.srt`)

**Raw Metrics JSON:** `qa-reports/audio/round0-metrics.json`

---

## Executive Verdict & Scores

| Video | Overall Audio/Codec Verdict | Audio Score (1–10) | Critical Failures |
| :--- | :---: | :---: | :--- |
| `v24-whatif.mp4` | **FAIL** | **4.5 / 10** | `pix_fmt=yuvj420p` (`pc` / `bt470bg`), `LRA=1.4 LU` (`< 4.0`), zero pre-twist silence (`-28.72 dBFS` RMS min), Whisper `small` WER `25.42%` raw / `20.90%` digit-norm (`< 5%`) |
| `v24-horror.mp4` | **FAIL** | **4.0 / 10** | `pix_fmt=yuvj420p` (`pc` / `bt470bg`), `LRA=0.9 LU` (`< 4.0`), failed pre-twist silence (`0` events `< -45dB`, only `0.356s` `< -30dB`), Whisper `small` WER `34.73%` raw / `34.13%` digit-norm (`< 5%`) |

> **Root-Cause Diagnosis (Independent Verification):**  
> Both videos hit `-14.0 LUFS` integrated loudness with zero digital clipping, clean 48 kHz AAC stereo, 100% Unicode NFC/SRT parity, and non-truncated endings. However, the mix crushes dynamic range (`LRA 0.9–1.4 LU`), keeps music/ambience/SFX active during `silenceDrop: true` pauses, and masks speech intelligibility: running `faster-whisper small` on the raw TTS WAVs yields `12.99%` (`whatif`) and `13.77%` (`horror`) digit-normalized WER, whereas the rendered MP4 mix jumps to **`20.90%`** (`whatif`) and **`34.13%`** (`horror`) — a **+7.91 pp** and **+20.36 pp** degradation caused by the mix/compression.

---

## Gate-by-Gate Matrix

| Gate | Requirement | `v24-whatif.mp4` | `v24-horror.mp4` | Status |
| :--- | :--- | :--- | :--- | :---: |
| **V1** | Resolution & FPS (`1080x1920`, `30fps`, `h264`) | `1080x1920`, `30/1`, `h264` (High L4.0) | `1080x1920`, `30/1`, `h264` (High L4.0) | **PASS / PASS** |
| **V2** | Pixel Format (`yuv420p`, fail if `yuvj420p`) | `yuvj420p` | `yuvj420p` | **FAIL / FAIL** |
| **V3** | Color Space & Range (`bt709`, `tv`) | `bt470bg`, `pc` (primaries/transfer unset) | `bt470bg`, `pc` (primaries/transfer unset) | **FAIL / FAIL** |
| **A1** | Audio Codec & Rate (`AAC 48kHz stereo`) | `aac` (LC), `48000 Hz`, `2 ch` (`261.1 kbps`) | `aac` (LC), `48000 Hz`, `2 ch` (`260.1 kbps`) | **PASS / PASS** |
| **A2** | Integrated Loudness (`-14.0 ± 1.0 LUFS`) | `-14.0 LUFS` (thresh `-24.0`) | `-14.0 LUFS` (thresh `-24.1`) | **PASS / PASS** |
| **A3** | True Peak (`<= -1.0 dBTP`) | `-2.3 dBFS` | `-2.4 dBFS` | **PASS / PASS** |
| **A4** | Loudness Range (`LRA >= 4.0 LU`) | `1.4 LU` (`-14.7` to `-13.3`) | `0.9 LU` (`-14.5` to `-13.6`) | **FAIL / FAIL** |
| **A5** | Pre-twist Silence (`< -45 dB`, `>= 0.4s`) | **0 events** (min `-28.72 dB` RMS in `28.0–28.7s`) | **0 events** (min `-46.72 dB` RMS / `-38.31 dB` peak for `~0.30s`; only `0.356s` `< -30dB`) | **FAIL / FAIL** |
| **A6** | Zero Clipping / Distortion (`astats`) | Peak `-2.27 dB`, `0` clipped int16, `0` NaN/Inf | Peak `-2.40 dB`, `0` clipped int16, `0` NaN/Inf | **PASS / PASS** |
| **A7** | No Cut-off Mid-Word Ending | Last word `"phút!"` ends `36.96s` (`vid 37.533s`, tail `0.57s`) | Last word `"lại!"` ends `35.44s` (`vid 36.033s`, tail `0.59s`) | **PASS / PASS** *(horror masked)* |
| **ASR** | Vietnamese Whisper WER (`< 5%`) | `small`: `25.42%` raw / `20.90%` digit-norm (`base`: `33.90%`) | `small`: `34.73%` raw / `34.13%` digit-norm (`base`: `55.09%`) | **FAIL / FAIL** |
| **SUB** | Unicode NFC & Script == SRT == Audio End | NFC `True`, SRT vs Script `0.0%` WER (`30` cues, end `36.907s`) | NFC `True`, SRT vs Script `0.0%` WER (`28` cues, end `35.411s`) | **PASS / PASS** |

---

## 1. Stream & Codec Inspection (`ffprobe`)

### `v24-whatif.mp4`
- **Container:** `mov,mp4,m4a,3gp,3g2,mj2`, duration `37.533333s`, size `49,932,743` bytes, bitrate `10,642,858 bps`
- **Video Stream (`#0`):** `h264` (`High`, level `40`), `1080x1920` (SAR `1:1`, DAR `9:16`), `r_frame_rate=30/1`, `avg_frame_rate=30/1`, `nb_frames=1126`, `duration=37.533333s`, `pix_fmt=yuvj420p` (**FAIL**), `color_range=pc` (**FAIL**), `color_space=bt470bg` (**FAIL**), `color_primaries=None`, `color_transfer=None`
- **Audio Stream (`#1`):** `aac` (`LC`), `48000 Hz`, `2` channels (`stereo`), `duration=37.533333s` (`duration_ts=1801600`), `bit_rate=261,141 bps`

### `v24-horror.mp4`
- **Container:** `mov,mp4,m4a,3gp,3g2,mj2`, duration `36.033333s`, size `30,985,538` bytes, bitrate `6,879,305 bps`
- **Video Stream (`#0`):** `h264` (`High`, level `40`), `1080x1920` (SAR `1:1`, DAR `9:16`), `r_frame_rate=30/1`, `avg_frame_rate=30/1`, `nb_frames=1081`, `duration=36.033333s`, `pix_fmt=yuvj420p` (**FAIL**), `color_range=pc` (**FAIL**), `color_space=bt470bg` (**FAIL**), `color_primaries=None`, `color_transfer=None`
- **Audio Stream (`#1`):** `aac` (`LC`), `48000 Hz`, `2` channels (`stereo`), `duration=36.033333s` (`duration_ts=1729600`), `bit_rate=260,103 bps`

---

## 2. Loudness, Silence & Clipping Analysis (`ffmpeg ebur128`, `silencedetect`, `astats`)

### `v24-whatif.mp4`
- **`ebur128=peak=true`:**
  - Integrated Loudness (`I`): **`-14.0 LUFS`** (Threshold: `-24.0 LUFS`) — **PASS**
  - True Peak: **`-2.3 dBFS`** — **PASS**
  - Loudness Range (`LRA`): **`1.4 LU`** (`LRA low: -14.7 LUFS`, `LRA high: -13.3 LUFS`, Threshold: `-34.0 LUFS`) — **FAIL** (`< 4.0 LU`)
- **`silencedetect=noise=-45dB:d=0.4`:** **0 events detected.** (Also 0 events at `-40dB:d=0.3` and `-30dB:d=0.3`.)
  - **Pre-twist `silenceDrop: true` window (`28.025s–28.711s`, before Shot 9):** 50ms RMS only dips to **`-28.72 dBFS`** (peak **`-17.67 dBFS`** at `28.50–28.55s`) because background music (`curious.wav`) and ambience continue underneath. **FAIL**
- **`astats`:** `Peak level dB: -2.267624`, `RMS level dB: -16.679542`, `RMS peak dB: -11.948288`, `RMS trough dB: -28.846967`, `Min level: -0.770227`, `Max level: 0.746585`, `Flat factor: 0.0`, `NaNs/Infs/Denormals: 0`, `clipped_samples_int16: 0` — **PASS**

### `v24-horror.mp4`
- **`ebur128=peak=true`:**
  - Integrated Loudness (`I`): **`-14.0 LUFS`** (Threshold: `-24.1 LUFS`) — **PASS**
  - True Peak: **`-2.4 dBFS`** — **PASS**
  - Loudness Range (`LRA`): **`0.9 LU`** (`LRA low: -14.5 LUFS`, `LRA high: -13.6 LUFS`, Threshold: `-34.1 LUFS`) — **FAIL** (`< 4.0 LU`)
- **`silencedetect=noise=-45dB:d=0.4`:** **0 events detected.** (Also 0 events at `-40dB:d=0.3`.)
  - Multi-threshold check at `-30dB:d=0.3` finds 1 event: `30.2825s -> 30.6380s` (`duration = 0.355542s`).
  - **Pre-twist `silenceDrop: true` window (`30.023s–30.709s`, before Shot 10):** 50ms RMS drops to `-46.10` to `-46.72 dBFS` only between `30.30s` and `30.60s` (`0.30s`), while peak amplitude stays at **`-38.31` to `-39.71 dBFS`** (never `< -45 dB`), and immediately spikes to `-19.89 dB` RMS / `-3.42 dB` peak at `30.60–30.65s`. **FAIL**
- **`astats`:** `Peak level dB: -2.404183`, `RMS level dB: -16.595688`, `RMS peak dB: -12.917596`, `RMS trough dB: -46.130471`, `Min level: -0.758212`, `Max level: 0.741050`, `Flat factor: 0.0`, `NaNs/Infs/Denormals: 0`, `clipped_samples_int16: 0` — **PASS**

---

## 3. Offline Vietnamese Whisper ASR (`faster-whisper`, CPU `int8`)

### A. `v24-whatif.mp4`
- **WER Summary (against 177 normalized reference words from `shots[].say`):**
  - `faster-whisper small` on MP4: **25.42% raw** (43S, 2D, 0I = 45 edits / 177 words) | **20.90% digit-normalized** (37 edits / 177 words) — **FAIL**
  - `faster-whisper base` on MP4: **33.90% raw & digit-normalized** (60S / 177 words) — **FAIL**
  - *Diagnostic reference (`small` on raw TTS WAV):* **12.99% digit-normalized** (23S / 177 words)
- **Last Spoken Word Timestamp vs Duration:**
  - `small`: `"phút."` at `36.72s -> 36.96s` (`prob=0.994`)
  - `base`: `"phút."` at `36.68s -> 36.92s` (`prob=0.971`)
  - MP4 duration: `37.533s` (`~0.57s` post-speech tail at `-26.1` to `-29.3 dBFS` RMS; **no mid-word cutoff**).

**Script Reference (`whatif`):**
> Nam vừa nói sắp tới trong năm phút, còi báo nói dối lập tức hú vang cả quán! Từ bảy giờ sáng nay, cả thành phố bỗng không ai nói dối nổi một câu. Ngoài chợ nắng chang chang, Ông Ba vỗ ngực thề bán lỗ vốn không lấy lãi. Tiếng báo đỏ rực nổ ra khiến Ông Ba giật mình đánh rơi tập tiền xuống đất. Nhưng khoan — lời nói dối nguy hiểm nhất hôm nay lại không nằm ở ngoài chợ! Nam chạy vội vào văn phòng đúng lúc Sếp Mai đang giơ phong bì hứa thưởng lớn. Sếp Mai tự tin trao hợp đồng cho đối tác: Năm nay công ty ta tăng thưởng gấp đôi! Nam bật nút ghi âm trên bàn rồi hỏi thẳng: Sếp có thật sự tăng lương không? Cả căn phòng im phăng phắc chờ còi hú, nhưng trên đầu Sếp Mai không hề có đèn đỏ! Hóa ra Sếp nói thật trăm phần trăm — còn Nam lại vừa nhắn cho mẹ là mình sắp tới trong năm phút!

**Whisper `small` Transcript (`v24-whatif.mp4`):**
> Nam vừa nói sắp tới trong 5 phút, coi báo nói dối lập tức vũ vang cả quán. Đưa 7 giờ sáng nay, cả thành phố bỗng không ai nói dối lối 1 câu. Mại trợ nắng chàng chàng, ông báo hỗn lực thể bán nỗi vốn không lưới lãi. Như báo đỏ dựng ngổ ra khiến ông 3 giật mình đánh rời tập tiền xuống đất. Nhưng hoài, lời nói dối nguy hiểm nhất hôm nay lại không nằm ở ngoài chợ. Nam chạy vội vào văn phòng, đúng lúc xếp mai đang dơ phòng bị hứa thưởng lớn. Xếp mai tự tin trao hợp đồng cho đối tác, năm nay công ty ta tăng thưởng gấp đôi. Nam một mút khi âm trên bàn rồi hỏi thẳng, xếp có thật sự tăng lương không? Cả căn phòng im phong pháp chưa coi hú, nhưng trên đầu xếp mai không hề có đánh đỏ. Hòa ra xếp nói thật 100%, còn ngam lại vừa nhắn cho mẹ là mình sắp tới trong 5 phút.

**Word-for-Word Diff (`small`, digit-normalized — 37 substitutions):**
`còi→coi`, `hú→vũ`, `từ→đưa`, `nổi→lối`, `ngoài→mại`, `chợ→trợ`, `chang→chàng` (×2), `ba→báo`, `vỗ→hỗn`, `ngực→lực`, `thề→thể`, `lỗ→nỗi`, `lấy→lưới`, `tiếng→như`, `rực→dựng`, `nổ→ngổ`, `rơi→rời`, `khoan→hoài`, `sếp→xếp` (×5), `giơ→dơ`, `phong→phòng`, `bì→bị`, `bật→một`, `nút→mút`, `ghi→khi`, `phăng→phong`, `phắc→pháp`, `chờ→chưa`, `còi→coi`, `đèn→đánh`, `hóa→hòa`, `nam→ngam`.
*(Notice severe degradation around SFX/multi-voice segments: `"Ông Ba vỗ ngực thề"` → `"ông báo hỗn lực thể"`, `"bật nút ghi"` → `"một mút khi"`, `"còi hú"` → `"coi vũ"` / `"coi hú"`.)*

---

### B. `v24-horror.mp4`
- **WER Summary (against 167 normalized reference words from `shots[].say`):**
  - `faster-whisper small` on MP4: **34.73% raw** (57S, 1D, 0I = 58 edits / 167 words) | **34.13% digit-normalized** (57 edits / 167 words) — **FAIL**
  - `faster-whisper base` on MP4: **55.09% raw & digit-normalized** (92S / 167 words) — **FAIL**
  - *Diagnostic reference (`small` on raw TTS WAV):* **13.77% digit-normalized** (23S / 167 words)
- **Last Spoken Word Timestamp & Ending Cut-off Check:**
  - Script final phrase: `"Tờ giấy ghi: Có thứ gì đó đã đi theo cậu từ con hẻm cũ — và ngay sau lưng, tiếng bước chân dừng lại!"`
  - `small` on MP4: `[33.66s -> 35.44s]` `"Và ngay sau lưng, tiếng bước chân dừng lạnh"` — last word `"lạnh"` at `35.26s -> 35.44s` (`prob=0.72`).
  - `base` on MP4: `[33.66s -> 35.40s]` `"và ngày sau lưng, tiếng bước chân dừng lại."` — last word `"lại."` at `35.28s -> 35.40s` (`prob=0.68`).
  - Raw TTS WAV (`small`): `"và ngay sau lưng, tiếng bước chân dừng lại."` — last word `"lại."` at `35.24s -> 35.42s` (`prob=0.813`, `raw_tts_duration = 35.449s`).
  - MP4 duration: `36.033s`. Tail RMS fades smoothly from `-24.85 dB` (`35.40–35.45s`) to `-46.57 dB` (`36.00–36.05s`) over `~0.59s`.
  - **Conclusion on ending:** `"và ngay sau lưng, tiếng bước chân dừng lại!"` is **NOT cut off mid-word**; all words are present in the MP4 audio. However, the `"knock"` SFX peak (`-2.51 dB` at `35.35–35.40s`) overlaps the final word `"lại!"`, causing `small` to mishear `"lại"` as `"lạnh"`.

**Script Reference (`horror`):**
> Ba tiếng gõ kính vang sát gáy Minh trên chuyến tàu cuối trống không! Mười phút trước, Minh chạy hối hả qua con hẻm vắng để kịp tàu đêm. Dưới ánh đèn phố lập lòe, Minh có cảm giác ai đó lặng lẽ bám theo. Vừa bước lên toa tàu, Minh thấy ông khách áo tối đang cúi viết tờ giấy. Nhưng khoan — nhìn vào ô cửa kính tối đen, ghế phía sau hoàn toàn trống không! Tim đập loạn xạ, Minh đánh rơi phong bì rồi vội cúi xuống nhặt trên sàn. Ông khách bất ngờ nghiêng sát nói khẽ: Đừng quay lại nhìn kính cửa đêm nay! Tàu vừa dừng ga cuối, Minh lao tới kéo mạnh cửa toa chạy thoát ra ngoài. Minh run rẩy mở tờ giấy trong tay — hóa ra người lạ trên tàu chỉ muốn cảnh báo! Tờ giấy ghi: Có thứ gì đó đã đi theo cậu từ con hẻm cũ — và ngay sau lưng, tiếng bước chân dừng lại!

**Whisper `small` Transcript (`v24-horror.mp4`):**
> Ba tiếng gó kính và sát khế nguyên trên chiến tàu cuối chống không 10 phút trước Nên chạy nối hạ qua quan hệ phóng để kịp tàu đêm Dù đến đèn phố lực lời, nhưng có cảm giác ai đó lạo lệ bám theo Bữa mức lên toa tàu, mình thấy ông khách áo tối đang cuối phía tờ giấy Như khoan nhìn vào ô cửa kính tối đen, ghế phía sau hoàn toàn chống không Tiên đập đoạn sạng, mình đánh dơi công vì rồi bộ cuối xuống nhặt trên sàn Ông khách bất ngờ nguyên sát nói khẽ, được quay lại như kính cửa đêm nay Tàu thừa dừng gàng cuối, nguyên lau tù kéo hạnh cửa chế thoát ra ngoài Mình dù giảy nổ tù tối chân tay, hóa ra người lạ trên tàu chỉ muốn cảnh báo Tờ giấy đi, có thứ gì đó đã bị theo cậu từ con hèn cũ Và ngay sau lưng, tiếng bước chân dừng lạnh

**Word-for-Word Diff (`small`, digit-normalized — 56 substitutions, 1 deletion):**
`gõ→gó`, `vang→và`, `gáy→khế`, `minh→nguyên`, `chuyến→chiến`, `trống→chống`, `minh→nên`, `hối→nối`, `hả→hạ`, `con→quan`, `hẻm→hệ`, `vắng→phóng`, `dưới→dù`, `ánh→đến`, `lập→lực`, `lòe→lời`, `minh→nhưng`, `lặng→lạo`, `lẽ→lệ`, `vừa→bữa`, `bước→mức`, `minh→mình` (×3), `cúi→cuối` (×2), `viết→phía`, `nhưng→như`, `trống→chống`, `tim→tiên`, `loạn→đoạn`, `xạ→sạng`, `rơi→dơi`, `phong→công`, `bì→vì`, `vội→bộ`, `nghiêng→nguyên`, `đừng→được`, `nhìn→như`, `vừa→thừa`, `ga→gàng`, `minh→nguyên`, `lao→lau`, `tới→tù`, `mạnh→hạnh`, **`toa→[DEL]`**, `chạy→chế`, `run→dù`, `rẩy→giảy`, `mở→nổ`, `tờ→tù`, `giấy→tối`, `trong→chân`, `ghi→đi`, `đi→bị`, `hẻm→hèn`, `lại→lạnh`.

---

## 4. Unicode NFC, Vietnamese Spelling & SRT Coverage

| Check | `v24-whatif` | `v24-horror` |
| :--- | :---: | :---: |
| Story JSON Unicode NFC | `True` (`0` `\ufffd`) | `True` (`0` `\ufffd`) |
| SRT Unicode NFC | `True` (`0` `\ufffd`) | `True` (`0` `\ufffd`) |
| `words.json` & `script.txt` Unicode NFC | `True` | `True` |
| Vietnamese Spelling & Diacritics | Clean (valid Vietnamese) | Clean (valid Vietnamese) |
| SRT vs Script Word WER | **`0.00%`** (`30` cues) | **`0.00%`** (`28` cues) |
| First SRT Cue Start | `0.033s` | `0.033s` |
| Last SRT Cue End vs Video Duration | `36.907s` vs `37.533s` (tail `0.626s`) | `35.411s` vs `36.033s` (tail `0.622s`) |
| Final-Second Coverage (`[dur-1.0s, dur]`) | Cue 30 active `36.533–36.907s`; speech ends `36.96s` | Cue 28 active `35.033–35.411s`; speech ends `35.44s` |
| Pre-twist SRT Gap (`silenceDrop: true`) | `0.686s` (`28.025 -> 28.711s`) | `0.686s` (`30.023 -> 30.709s`) |
| Notable SRT Chunking Observations | 2 short 1-word orphan cues `< 0.3s`: cue 15 `"chợ!"` (`0.288s`), cue 18 `"lớn."` (`0.294s`) | Clean chunk durations (`>= 0.767s`) |

---

## 5. Key Findings for Next Round

1. **Fix Video Pixel Format & Color Metadata:** Both MP4s are encoded as `yuvj420p` / `pc` (full range) / `bt470bg` with missing `color_primaries`/`color_transfer`. Enforce `yuv420p`, `color_range=tv`, `colorspace=bt709`, `color_primaries=bt709`, `color_trc=bt709`.
2. **Fix Dynamic Range (`LRA >= 4.0 LU`) & Reduce BGM/Ambience/SFX Masking:** Both mixes (`music ~0.37`, `ambience ~0.60–0.68`, `sfx 1.5`) crush LRA to `0.9–1.4 LU` and spike Whisper WER from `~13%` (raw TTS) to `20.9–34.1%` (MP4). Sidechain-duck BGM/ambience much deeper under speech and relax limiter/loudnorm compression.
3. **Enforce True Pre-Twist Silence (`< -45 dB` for `>= 0.4s`):** `silenceDrop: true` currently only pauses speech (`0.686s` in `words.json`/`SRT`) while BGM/ambience/SFX tails continue (`-28.7 dB` RMS in `whatif`; only `0.356s < -30 dB` in `horror`). Mute/fade out all BGM, ambience, and SFX tails during `silenceDrop` to achieve genuine `< -45 dB` for `0.5–1.0s`.
4. **Separate Final `"knock"` SFX from Final Spoken Word in `horror`:** In `v24-horror.mp4`, the `"knock"` transient (`-2.51 dB` at `35.35–35.40s`) overlaps `"lại!"` (`35.26–35.44s`); shifting/delaying or ducking the final SFX slightly will preserve clarity on `"dừng lại!"`.
