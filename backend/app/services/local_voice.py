"""Local speech synthesis using the original MMS VITS voice models."""

import io
import os
import unicodedata
import wave
from functools import lru_cache
from importlib.util import find_spec
from pathlib import Path

import numpy as np
from app.services.voice_text import prepare_speech

DATA_DIR = Path(__file__).resolve().parents[2] / "data"
VOICES = {
    "kn-IN": ("Kannada", "\u0c80", "\u0cff"),
    "te-IN": ("Telugu", "\u0c00", "\u0c7f"),
    "hi-IN": ("Hindi", "\u0900", "\u097f"),
    "ta-IN": ("Tamil", "\u0b80", "\u0bff"),
}


def _model_dir(locale: str) -> Path:
    if locale == "kn-IN":
        return DATA_DIR / "kannada-voice" / "native"
    return DATA_DIR / "local-voices" / locale


def available(locale: str) -> bool:
    return (
        locale in VOICES
        and find_spec("torch") is not None
        and find_spec("transformers") is not None
        and all((_model_dir(locale) / name).is_file() for name in (
            "model.safetensors", "config.json", "vocab.json", "tokenizer_config.json",
        ))
    )


@lru_cache(maxsize=2)
def _load(locale: str):
    # This voice runs on PyTorch. Avoid loading an optional TensorFlow runtime.
    os.environ.setdefault("USE_TF", "0")
    import torch
    from transformers import VitsModel, VitsTokenizer

    torch.set_num_threads(2)
    directory = _model_dir(locale)
    tokenizer = VitsTokenizer.from_pretrained(directory, local_files_only=True)
    model = VitsModel.from_pretrained(directory, local_files_only=True, use_safetensors=True).eval()
    model.speaking_rate = 0.92
    return model, tokenizer


def synthesize(text: str, locale: str) -> bytes:
    if locale not in VOICES:
        raise ValueError("Select a supported local voice.")
    language, start, end = VOICES[locale]
    if not any(start <= character <= end and unicodedata.category(character).startswith("L") for character in text):
        raise ValueError(f"This local voice needs {language} text.")

    import torch

    model, tokenizer = _load(locale)
    phrases = prepare_speech(text, locale)
    sample_rate = model.config.sampling_rate
    pieces = []
    with torch.inference_mode():
        for phrase in phrases:
            inputs = tokenizer(phrase, return_tensors="pt")
            samples = model(**inputs).waveform.cpu().numpy().ravel()
            if not samples.size or not np.isfinite(samples).all():
                raise RuntimeError("Invalid generated audio.")
            if pieces:
                pieces.append(np.zeros(round(sample_rate * 0.2), dtype=np.float32))
            peak = float(np.max(np.abs(samples)))
            pieces.append(samples * min(0.9 / peak, 3) if peak else samples)
    if not pieces:
        raise RuntimeError("Invalid generated audio.")
    samples = np.concatenate(pieces)
    output = io.BytesIO()
    with wave.open(output, "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(sample_rate)
        stream.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
    return output.getvalue()
