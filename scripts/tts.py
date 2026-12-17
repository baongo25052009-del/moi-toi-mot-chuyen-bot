"""Narration via VieNeu-TTS v3 Turbo (48kHz native Vietnamese voices e.g. 'Ngọc Huyền', 'Hải Đăng')
with automatic fallback to Microsoft Edge neural TTS for non-VieNeu voices.

usage: python3 scripts/tts.py <text_file> <out_mp3> <out_words_json> [voice] [rate] [pitch]
writes the mp3 (48kHz high-clarity narration) and a JSON list of {text, start, end} in seconds.
"""
import asyncio
import json
import os
import re
import ssl
import subprocess
import sys
import tempfile

# Canonical VieNeu-TTS preset aliases so legacy story IDs ('ngoc-huyen-vieneu',
# 'ngoc-huyen-3.0-sieu-ngot', 'hai-dang-vieneu') resolve seamlessly to real 48kHz VieNeu voices!
VIENEU_ALIASES = {
    "ngọc huyền": "Ngọc Huyền",
    "ngoc huyen": "Ngọc Huyền",
    "ngoc-huyen": "Ngọc Huyền",
    "ngoc-huyen-vieneu": "Ngọc Huyền",
    "ngoc-huyen-3.0-sieu-ngot": "Ngọc Huyền",
    "hải đăng": "Hải Đăng",
    "hai dang": "Hải Đăng",
    "hai-dang": "Hải Đăng",
    "hai-dang-vieneu": "Hải Đăng",
    "thiện minh": "Thiện Minh",
    "thien minh": "Thiện Minh",
    "trúc ly": "Trúc Ly",
    "truc ly": "Trúc Ly",
    "mai anh": "Mai Anh",
    "ngọc linh": "Ngọc Linh",
    "đoan trang": "Đoan Trang",
    "thùy dung": "Thùy Dung",
    "quang sơn": "Quang Sơn",
    "ngọc trân": "Ngọc Trân",
    "adam bựa": "Adam bựa",
}


def resolve_vieneu_voice(voice: str):
    key = voice.strip().lower()
    if key in VIENEU_ALIASES:
        return VIENEU_ALIASES[key]
    if "vieneu" in key or "ngoc-huyen" in key or "ngoc huyen" in key:
        return "Ngọc Huyền"
    if not re.match(r"^[a-z]{2}-[A-Z]{2}-", voice.strip()):
        # Non-Edge voice name (e.g., direct Vietnamese VieNeu voice name)
        return voice.strip()
    return None


def parse_rate_factor(rate: str) -> float:
    m = re.match(r"^([+-]?\d+(?:\.\d+)?)%$", rate.strip())
    if not m:
        return 1.0
    pct = float(m.group(1))
    return max(0.75, min(1.40, 1.0 + pct / 100.0))


def synthesize_vieneu(text: str, voice_name: str, rate: str, out_mp3: str):
    import numpy as np
    import soundfile as sf
    from vieneu import Vieneu

    tts = Vieneu()
    sr = int(getattr(tts, "sample_rate", 48000) or 48000)
    rate_factor = parse_rate_factor(rate)

    # Split by shot lines (prepare.ts joins shots with '\n'); fallback to single block if no newlines
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if not lines:
        lines = [text.strip()]

    # Crisp viral Shorts breathing pause between shots (zero dead air, still natural)
    shot_gap_sec = 0.14
    raw_chunks = []
    # Track exact active speech span for every shot so words.json locks to real spoken boundaries!
    shot_spans = []  # (line_text, speech_start_sec, speech_end_sec)
    cursor_sec = 0.0

    for idx, line in enumerate(lines):
        if idx > 0:
            gap_samples = int(sr * shot_gap_sec)
            raw_chunks.append(np.zeros(gap_samples, dtype=np.float32))
            cursor_sec += gap_samples / sr

        wav = np.asarray(tts.infer(line, voice=voice_name), dtype=np.float32).reshape(-1)
        if wav.size == 0:
            continue

        # Trim excess leading/trailing silence (keep 40ms breath margin) so shots open crisply!
        abs_w = np.abs(wav)
        peak = float(np.max(abs_w)) if wav.size else 0.0
        if peak > 1e-4:
            thresh = max(peak * 0.015, 0.0025)
            nz = np.where(abs_w > thresh)[0]
            if nz.size > 0:
                pad = int(sr * 0.04)
                lo = max(0, int(nz[0]) - pad)
                hi = min(wav.size, int(nz[-1]) + pad)
                wav = wav[lo:hi]
                # Measure inner speech onset/offset inside the trimmed clip
                inner_nz = np.where(np.abs(wav) > thresh)[0]
                in_start = (int(inner_nz[0]) / sr) if inner_nz.size else 0.0
                in_end = (int(inner_nz[-1]) / sr) if inner_nz.size else (wav.size / sr)
            else:
                in_start, in_end = 0.0, wav.size / sr
        else:
            in_start, in_end = 0.0, wav.size / sr

        # Smooth 8ms fade in/out to prevent clicks at shot joins
        fade = min(int(sr * 0.008), wav.size // 4)
        if fade > 0:
            ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)
            wav[:fade] *= ramp
            wav[-fade:] *= ramp[::-1]

        shot_spans.append((line, cursor_sec + in_start, cursor_sec + in_end))
        raw_chunks.append(wav)
        cursor_sec += wav.size / sr

    if not raw_chunks:
        raise RuntimeError("VieNeu-TTS returned empty audio")

    full_wav = np.concatenate(raw_chunks)
    if hasattr(tts, "close"):
        try:
            tts.close()
        except Exception:
            pass

    # Encode 48kHz high-clarity MP3 with optional pitch-preserving tempo adjustment via FFmpeg
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        sf.write(tmp_wav, full_wav, sr, subtype="PCM_16")
        cmd = ["ffmpeg", "-y", "-i", tmp_wav]
        if abs(rate_factor - 1.0) > 0.005:
            cmd += ["-af", f"atempo={rate_factor:.4f}"]
        cmd += ["-ar", "48000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", out_mp3]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        if os.path.exists(tmp_wav):
            os.unlink(tmp_wav)

    # Build monotonic per-word timestamps locked to each shot's real spoken duration & punctuation pauses
    words = []
    for line, raw_start, raw_end in shot_spans:
        s0 = raw_start / rate_factor
        s1 = raw_end / rate_factor
        span = max(0.15, s1 - s0)
        tokens = line.split()
        if not tokens:
            continue
        weights = []
        for tok in tokens:
            letters = len(re.sub(r"[^0-9A-Za-zÀ-ỹ]", "", tok))
            w = max(1.0, 0.7 + letters * 0.34)
            if tok.endswith((".", "!", "?", "…")):
                w += 1.6
            elif tok.endswith((",", ";", ":", "—", "–")):
                w += 0.9
            weights.append(w)
        total_w = sum(weights) or 1.0
        pos = s0
        for tok, w in zip(tokens, weights):
            dur = span * (w / total_w)
            w_end = min(s1, pos + dur)
            words.append({"text": tok, "start": round(pos, 3), "end": round(max(pos + 0.04, w_end), 3)})
            pos = w_end

    print(f"tts (VieNeu-TTS 48kHz '{voice_name}', rate={rate}): {len(words)} words, {words[-1]['end'] if words else 0:.2f}s")
    return words


def _proxy():
    return os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")


async def synthesize_edge(text, voice, rate, pitch, tries=4):
    import aiohttp
    import edge_tts
    import edge_tts.communicate as edge_comms

    edge_comms._SSL_CTX = ssl.create_default_context()
    for attempt in range(1, tries + 1):
        audio, words = bytearray(), []
        try:
            connector = aiohttp.TCPConnector(ssl=ssl.create_default_context())
            comm = edge_tts.Communicate(
                text, voice, rate=rate, pitch=pitch, boundary="WordBoundary",
                connector=connector, proxy=_proxy(),
                connect_timeout=30, receive_timeout=60,
            )
            async for chunk in comm.stream():
                if chunk["type"] == "audio":
                    audio += chunk["data"]
                elif chunk["type"] == "WordBoundary":
                    start = chunk["offset"] / 1e7
                    words.append({"text": chunk["text"], "start": round(start, 3), "end": round(start + chunk["duration"] / 1e7, 3)})
            return bytes(audio), words
        except Exception as e:
            if attempt == tries:
                raise
            print(f"tts: attempt {attempt} failed ({type(e).__name__}), retrying")
            await asyncio.sleep(3 * attempt)


async def main():
    text_file, out_mp3, out_json = sys.argv[1:4]
    voice = sys.argv[4] if len(sys.argv) > 4 else "Ngọc Huyền"
    rate = sys.argv[5] if len(sys.argv) > 5 else "+5%"
    pitch = sys.argv[6] if len(sys.argv) > 6 else "+0Hz"
    text = open(text_file, encoding="utf8").read()

    vieneu_voice = resolve_vieneu_voice(voice)
    if vieneu_voice:
        try:
            words = synthesize_vieneu(text, vieneu_voice, rate, out_mp3)
            json.dump(words, open(out_json, "w", encoding="utf8"), indent=0, ensure_ascii=False)
            return
        except Exception as e:
            print(f"tts: VieNeu-TTS failed ({e}), falling back to edge-tts vi-VN-HoaiMyNeural", file=sys.stderr)
            voice = "vi-VN-HoaiMyNeural"

    flat_text = " ".join(ln.strip() for ln in text.splitlines() if ln.strip())
    audio, words = await synthesize_edge(flat_text, voice, rate, pitch)
    with open(out_mp3, "wb") as f:
        f.write(audio)
    tokens = flat_text.split()
    ti = 0
    norm = lambda s: "".join(c for c in s.lower() if c.isalnum())
    for w in words:
        for k in range(ti, min(ti + 4, len(tokens))):
            if norm(tokens[k]) == norm(w["text"]):
                w["text"] = tokens[k]
                ti = k + 1
                break
    json.dump(words, open(out_json, "w", encoding="utf8"), indent=0, ensure_ascii=False)
    print(f"tts (edge-tts '{voice}'): {len(words)} words, {words[-1]['end'] if words else 0:.2f}s")


asyncio.run(main())
