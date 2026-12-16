"""Local Kannada speech synthesis using the original MMS VITS model."""

import io
import os
import wave
from functools import lru_cache
from importlib.util import find_spec
from pathlib import Path

import numpy as np

MODEL_DIR = Path(__file__).resolve().parents[2] / "data" / "kannada-voice" / "native"


def available() -> bool:
    return (
        find_spec("torch") is not None
        and find_spec("transformers") is not None
        and all((MODEL_DIR / name).is_file() for name in ("model.safetensors", "config.json", "vocab.json"))
    )


@lru_cache(maxsize=1)
def _load():
    # This voice runs on PyTorch. Avoid loading an optional TensorFlow runtime.
    os.environ.setdefault("USE_TF", "0")
    import torch
    from transformers import VitsModel, VitsTokenizer

    torch.set_num_threads(2)
    tokenizer = VitsTokenizer.from_pretrained(MODEL_DIR, local_files_only=True)
    model = VitsModel.from_pretrained(MODEL_DIR, local_files_only=True, use_safetensors=True).eval()
    return model, tokenizer


def synthesize(text: str) -> bytes:
    import torch

    if not any("\u0c80" <= character <= "\u0cff" for character in text):
        raise ValueError("This local voice needs Kannada text.")
    model, tokenizer = _load()
    inputs = tokenizer(text, return_tensors="pt")
    with torch.inference_mode():
        samples = model(**inputs).waveform.cpu().numpy().ravel()
    if not samples.size or not np.isfinite(samples).all():
        raise RuntimeError("Invalid generated audio.")
    output = io.BytesIO()
    with wave.open(output, "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(model.config.sampling_rate)
        stream.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
    return output.getvalue()
