"""Optional online speech synthesis for explicitly selected Microsoft voices."""

import asyncio
import os
import re
from importlib.util import find_spec


VOICES = {
    "kn-IN": "kn-IN-SapnaNeural",
    "te-IN": "te-IN-ShrutiNeural",
    "hi-IN": "hi-IN-SwaraNeural",
    "ta-IN": "ta-IN-PallaviNeural",
}


def enabled() -> bool:
    return os.getenv("ENABLE_ONLINE_VOICES", "").strip().lower() in {"1", "true"} and find_spec("edge_tts") is not None


async def synthesize(text: str, locale: str) -> bytes:
    from edge_tts import Communicate

    # Preserve words and numbers for the neural engine, but spell common initialisms.
    text = re.sub(r"\b(?:NPK|DAP|FYM|IPM|EC)\b", lambda match: " ".join(match[0]), text)

    async def collect() -> bytes:
        chunks = bytearray()
        async for packet in Communicate(text, VOICES[locale], rate="-5%").stream():
            if packet["type"] == "audio":
                chunks.extend(packet["data"])
            if len(chunks) > 2 * 1024 * 1024:
                raise RuntimeError("Speech output exceeded the size limit.")
        if not chunks:
            raise RuntimeError("No speech audio was returned.")
        return bytes(chunks)

    return await asyncio.wait_for(collect(), timeout=25)
