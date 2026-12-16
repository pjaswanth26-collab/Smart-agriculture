"""Cross-platform hardware detection & performance profile selector."""

from __future__ import annotations

import os
import platform
import shutil
from dataclasses import asdict, dataclass
from typing import List


@dataclass(frozen=True)
class HardwareProfile:
    os_name: str
    os_release: str
    architecture: str
    cpu_cores: int
    ram_total_gb: float
    accelerators: List[str]
    recommended_mode: str
    inference_provider: str


def _detect_ram_gb() -> float:
    try:
        import psutil  # type: ignore

        return round(psutil.virtual_memory().total / (1024 ** 3), 2)
    except Exception:
        pass

    if platform.system() == "Windows":
        try:
            import ctypes

            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("sullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            stat = MEMORYSTATUSEX()
            stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
                return round(stat.ullTotalPhys / (1024 ** 3), 2)
        except Exception:
            pass
    elif hasattr(os, "sysconf"):
        try:
            pages = os.sysconf("SC_PHYS_PAGES")
            page_size = os.sysconf("SC_PAGE_SIZE")
            return round((pages * page_size) / (1024 ** 3), 2)
        except Exception:
            pass

    return 0.0


def _detect_accelerators() -> List[str]:
    found: List[str] = ["CPU"]

    try:
        import tensorflow as tf  # type: ignore

        gpus = tf.config.list_physical_devices("GPU")
        if gpus:
            found.append("TensorFlow-GPU")
    except Exception:
        pass

    try:
        import onnxruntime as ort  # type: ignore

        for ep in ort.get_available_providers():
            if ep != "CPUExecutionProvider":
                found.append(ep)
    except Exception:
        pass

    if shutil.which("nvidia-smi") and "NVIDIA-CUDA" not in found:
        found.append("NVIDIA-GPU")

    if platform.system() == "Darwin" and platform.machine() == "arm64":
        found.append("Apple-MPS-Capable")

    return found


def detect_hardware_profile() -> dict:
    """Detect CPU, RAM, OS, and available accelerators for universal compatibility."""
    cpu_cores = os.cpu_count() or 1
    ram_gb = _detect_ram_gb()
    accelerators = _detect_accelerators()
    has_gpu = len(accelerators) > 1

    if has_gpu and ram_gb >= 12:
        recommended = "high_performance"
    elif ram_gb > 0 and ram_gb < 6:
        recommended = "lite"
    else:
        recommended = "balanced"

    provider = accelerators[1] if has_gpu else "CPU"

    profile = HardwareProfile(
        os_name=platform.system(),
        os_release=platform.release(),
        architecture=platform.machine(),
        cpu_cores=cpu_cores,
        ram_total_gb=ram_gb,
        accelerators=accelerators,
        recommended_mode=recommended,
        inference_provider=provider,
    )
    return asdict(profile)
