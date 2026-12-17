"""On-device transcription for browsers without a working speech service."""

import io
import json
import os
import re
from importlib.util import find_spec
from pathlib import Path
from threading import Lock

MODEL_DIR = Path(__file__).resolve().parents[2] / "data" / "voice-whisper"
_model = None
_lock = Lock()


def available() -> bool:
    return find_spec("faster_whisper") is not None and all(
        (MODEL_DIR / filename).is_file() for filename in ("model.bin", "tokenizer.json", "config.json")
    )


def available_languages() -> set[str]:
    """Read the actual installed Whisper model's language tokens."""
    if not available():
        return set()
    try:
        tokenizer = json.loads((MODEL_DIR / "tokenizer.json").read_text(encoding="utf-8"))
        return {
            match.group(1)
            for token in tokenizer.get("added_tokens", [])
            if (match := re.fullmatch(r"<\|([a-z]{2,3})\|>", token["content"]))
        }
    except (OSError, ValueError, KeyError, TypeError):
        return set()


def transcribe(audio: bytes, language: str) -> str:
    import av
    import numpy as np
    from faster_whisper import WhisperModel

    global _model
    frames = []
    count = 0
    try:
        with av.open(io.BytesIO(audio), format="webm", mode="r") as container:
            resampler = av.AudioResampler(format="flt", layout="mono", rate=16000)
            for frame in container.decode(audio=0):
                for output in resampler.resample(frame):
                    count += output.samples
                    if count > 30 * 16000:
                        raise ValueError("Record a question under 25 seconds.")
                    frames.append(output.to_ndarray().ravel())
    except (av.FFmpegError, IndexError) as exc:
        raise ValueError("The recording could not be read. Try the microphone again.") from exc
    if count < 4000:
        return ""
    samples = np.concatenate(frames)
    if max(abs(samples.min()), abs(samples.max())) < 0.005:
        return ""

    with _lock:
        if _model is None:
            _model = WhisperModel(str(MODEL_DIR), device="cpu", compute_type="int8", cpu_threads=min(4, os.cpu_count() or 1))
        segments, _ = _model.transcribe(
            samples, language=language, beam_size=1, vad_filter=True, condition_on_previous_text=False,
        )
        return " ".join(segment.text.strip() for segment in segments).strip()[:1500]
