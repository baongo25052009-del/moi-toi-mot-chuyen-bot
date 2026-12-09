"""Narration via Microsoft Edge neural TTS (free, no API key) with per-word timestamps.

usage: .venv-tts/bin/python scripts/tts.py <text_file> <out_mp3> <out_words_json> [voice] [rate] [pitch]
writes the mp3 and a JSON list of {text, start, end} in seconds.

PROXY NOTES (Hatch sandbox, verified 10/11/2026):
- The egress proxy MITMs TLS. Two things were needed to reach
  speech.platform.bing.com through it:
  1. edge-tts hardcodes `_SSL_CTX = ssl.create_default_context(cafile=certifi.where())`
     and passes ssl=_SSL_CTX to ws_connect(), which OVERRIDES any connector
     SSL context. certifi's bundle lacks the Hatch Sandbox Egress CA, so the
     handshake always failed. Fix: replace the module-level context with the
     system default store (which includes the Hatch CA) before connecting.
  2. The server answers the WS upgrade with `Connection: upgrade, close`,
     but aiohttp requires the header to be exactly "upgrade". The venv's
     aiohttp was patched (site-packages/aiohttp/client.py, search "PATCHED
     for Hatch") to accept "upgrade" as one token of a comma list. If the
     venv is rebuilt, re-apply that one-line patch or edge-tts fails at the
     handshake with "Invalid connection header".
- The proxy URL is read from https_proxy at runtime and NEVER logged.
- Run with the project venv: .venv-tts/bin/python scripts/tts.py ...
"""
import asyncio
import json
import os
import ssl
import sys

import aiohttp
import edge_tts
import edge_tts.communicate as edge_comms

# See PROXY NOTES above: certifi bundle lacks the Hatch Egress CA.
edge_comms._SSL_CTX = ssl.create_default_context()


def _proxy():
    # Read at runtime; never print or log the value.
    return os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")


async def synthesize(text, voice, rate, pitch, tries=4):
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
    voice = sys.argv[4] if len(sys.argv) > 4 else "en-US-AndrewMultilingualNeural"
    rate = sys.argv[5] if len(sys.argv) > 5 else "+12%"
    pitch = sys.argv[6] if len(sys.argv) > 6 else "+0Hz"
    text = open(text_file, encoding="utf8").read()
    audio, words = await synthesize(text, voice, rate, pitch)
    with open(out_mp3, "wb") as f:  # only touched once everything arrived
        f.write(audio)
    # re-attach punctuation from the script so captions read naturally
    tokens = text.split()
    ti = 0
    norm = lambda s: "".join(c for c in s.lower() if c.isalnum())
    for w in words:
        for k in range(ti, min(ti + 4, len(tokens))):
            if norm(tokens[k]) == norm(w["text"]):
                w["text"] = tokens[k]
                ti = k + 1
                break
    json.dump(words, open(out_json, "w", encoding="utf8"), indent=0)
    print(f"tts: {len(words)} words, {words[-1]['end'] if words else 0:.2f}s")


asyncio.run(main())
