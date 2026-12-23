#!/usr/bin/env python3
"""Generate pronunciation MP3s for every word in src/kana/data.ts.

Uses Microsoft Edge neural TTS (en-US-AriaNeural). Only missing words are
generated, so after adding or changing words this fills in just the new ones.

Setup:  pip install edge-tts
Usage:  python3 scripts/generate-audio.py
Then:   node scripts/pack-assets.mjs   (repack audio into assets-pack-*.json)
"""
import asyncio
import os
import re
import sys

try:
    import edge_tts
except ImportError:
    sys.exit("edge-tts not installed. Run: pip install edge-tts")

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DATA = os.path.join(ROOT, "src/kana/data.ts")
OUT = os.path.join(ROOT, "public/audio")
VOICE = "en-US-AriaNeural"  # change to e.g. en-US-GuyNeural / en-GB-SoniaNeural

words = sorted(set(re.findall(r'\["([a-z][a-z\'-]*)",\s*"[一-鿿]', open(DATA, encoding="utf8").read())))
os.makedirs(OUT, exist_ok=True)
missing = [w for w in words if not (os.path.exists(os.path.join(OUT, w + ".mp3"))
                                   and os.path.getsize(os.path.join(OUT, w + ".mp3")) > 1000)]
print(f"{len(words)} words in data.ts, {len(missing)} need audio")


async def main():
    sem = asyncio.Semaphore(8)
    failed = []

    async def one(word):
        async with sem:
            for attempt in range(3):
                try:
                    await edge_tts.Communicate(word, VOICE, rate="-10%").save(
                        os.path.join(OUT, word + ".mp3"))
                    return
                except Exception as e:  # noqa: BLE001
                    if attempt == 2:
                        failed.append((word, str(e)[:100]))
                    await asyncio.sleep(1 + attempt)

    await asyncio.gather(*(one(w) for w in missing))
    for w, e in failed:
        print("FAILED", w, e)
    print(f"done: {len(missing) - len(failed)} generated, {len(failed)} failed")


asyncio.run(main())
