"""Plant Doctor photo checks, optional vision assessment and advisory reports."""

from __future__ import annotations

import hashlib
import io
import os
from typing import Any, Dict, List, Tuple

import numpy as np
from PIL import Image, ImageOps

from app.ml.disease_detector import disease_detector
from app.services.plant_vision import (
    DEFAULT_GEMINI_MODEL, REPORT_LANGUAGES, GeminiVision, OllamaVision, VisionProvider, VisionUnavailable,
)
from app.services.rag_engine import rag_engine

MIN_RESOLUTION = 64
BLUR_VARIANCE_THRESHOLD = 18.0
MIN_BRIGHTNESS = 20.0
MAX_BRIGHTNESS = 245.0

NON_PLANT_MESSAGE = (
    "This image does not appear to contain a plant. Please upload a clear photograph of the affected plant."
)

PLANT_SPECIES_PROFILES: Dict[str, Dict[str, Any]] = {
    "tomato": {
        "common_name": "Tomato",
        "scientific_name": "Solanum lycopersicum",
        "local_names": {"hi": "Tamatar", "kn": "Tomato", "te": "Tamata", "ta": "Thakkali", "mr": "Tomato"},
        "family": "Solanaceae",
        "category": "Vegetable Crop",
        "cultivation": {
            "soil_type": "Well-drained sandy loam to clay loam rich in organic matter",
            "soil_ph": "6.0 - 7.0",
            "water": "Moderate, consistent root-zone moisture (drip preferred); avoid waterlogging",
            "sunlight": "Full sun (6-8 hours daily)",
            "temperature": "20°C - 28°C",
            "humidity": "50% - 70%",
            "season": "Kharif, Rabi & Summer (region dependent)",
            "fertilizer": "Balanced NPK based on Soil Health Card + FYM/vermicompost",
            "common_diseases": ["Early Blight", "Late Blight", "Leaf Curl", "Bacterial Wilt"],
            "common_pests": ["Whitefly", "Fruit Borer", "Thrips", "Aphids"],
            "harvesting": "Harvest at breaker to red-ripe stage depending on market distance",
            "maintenance": "Staking/trellising, pruning lower suckers, regular scouting",
        },
    },
    "potato": {
        "common_name": "Potato",
        "scientific_name": "Solanum tuberosum",
        "local_names": {"hi": "Aloo", "kn": "Alugadde", "te": "Bangaladumpa", "ta": "Urulaikizhangu", "mr": "Batata"},
        "family": "Solanaceae",
        "category": "Tuber Crop",
        "cultivation": {
            "soil_type": "Loose, well-drained sandy loam or loam",
            "soil_ph": "5.2 - 6.5",
            "water": "Critical at stolonization and tuber bulking; avoid standing water",
            "sunlight": "Full sun",
            "temperature": "15°C - 24°C",
            "humidity": "60% - 80%",
            "season": "Rabi (cool season in plains)",
            "fertilizer": "Soil-tested NPK with adequate potassium for tuber quality",
            "common_diseases": ["Late Blight", "Early Blight", "Black Scurf"],
            "common_pests": ["Aphids", "Potato Tuber Moth", "Cutworm"],
            "harvesting": "Dehaulm 10-15 days before digging when skins set",
            "maintenance": "Earthing up ridges, blight monitoring in foggy weather",
        },
    },
    "rice": {
        "common_name": "Rice (Paddy)",
        "scientific_name": "Oryza sativa",
        "local_names": {"hi": "Dhaan / Chawal", "kn": "Bhatta", "te": "Vari", "ta": "Nel", "mr": "Bhat"},
        "family": "Poaceae",
        "category": "Cereal Crop",
        "cultivation": {
            "soil_type": "Clayey loam to alluvial soils with good water retention",
            "soil_ph": "5.5 - 7.0",
            "water": "Alternate Wetting and Drying (AWD) saves water while maintaining yield",
            "sunlight": "Full sun",
            "temperature": "22°C - 32°C",
            "humidity": "70% - 85%",
            "season": "Kharif & Rabi (southern/eastern India)",
            "fertilizer": "Split Nitrogen application + basal P & K + Zinc where deficient",
            "common_diseases": ["Rice Blast", "Bacterial Leaf Blight", "Sheath Blight"],
            "common_pests": ["Stem Borer", "Brown Planthopper", "Leaf Folder"],
            "harvesting": "Harvest when 80-85% of panicle grains turn straw-colored",
            "maintenance": "Bund maintenance, weed control in first 40 days, pheromone traps",
        },
    },
    "general": {
        "common_name": "Cultivated Crop / Garden Plant",
        "scientific_name": "Species requires close-up / metadata confirmation",
        "local_names": {},
        "family": "Unconfirmed from single image",
        "category": "Agricultural Crop",
        "cultivation": {
            "soil_type": "Well-drained loamy soil rich in organic matter",
            "soil_ph": "6.0 - 7.2 (verify crop-specific target)",
            "water": "Irrigate at root zone in early morning; avoid prolonged foliage wetness",
            "sunlight": "Full to partial sunlight depending on crop",
            "temperature": "18°C - 32°C",
            "humidity": "50% - 75%",
            "season": "Kharif / Rabi / Zaid depending on crop",
            "fertilizer": "Apply only after laboratory Soil Health Card verification",
            "common_diseases": ["Leaf Spot", "Blight", "Powdery Mildew"],
            "common_pests": ["Aphids", "Whiteflies", "Caterpillars"],
            "harvesting": "Follow crop maturity indicators and avoid harvesting wet foliage",
            "maintenance": "Weekly field scouting, weed management, tool sanitation",
        },
    },
}


IMAGE_MIME_TYPES = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


def validate_image_quality_and_plant(image_bytes: bytes, declared_mime: str | None = None) -> Dict[str, Any]:
    """Check image integrity, sharpness, and exposure before vision assessment."""
    if not image_bytes:
        return {"valid": False, "reason": "empty", "message": "Uploaded image file is empty."}

    # Magic bytes check
    is_valid_magic = (
        image_bytes.startswith(b"\xff\xd8\xff")  # JPEG
        or image_bytes.startswith(b"\x89PNG\r\n\x1a\n")  # PNG
        or (image_bytes[:4] == b"RIFF" and image_bytes[8:12] == b"WEBP")
    )
    if not is_valid_magic:
        return {
            "valid": False,
            "reason": "invalid_signature",
            "message": "Invalid or unsupported image signature. Please upload a valid JPG, PNG, or WEBP photo.",
        }

    sha256_hash = hashlib.sha256(image_bytes).hexdigest()

    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            if img.format not in IMAGE_MIME_TYPES or (
                declared_mime is not None and IMAGE_MIME_TYPES[img.format] != declared_mime
            ):
                return {
                    "valid": False, "reason": "mime_mismatch",
                    "message": "The file contents do not match its JPEG, PNG, or WebP upload type.",
                }
            if img.width * img.height > 24_000_000:
                return {"valid": False, "reason": "too_many_pixels", "message": "Use a photo below 24 megapixels."}
            if getattr(img, "is_animated", False):
                return {"valid": False, "reason": "animated_image", "message": "Upload a still photo instead of an animation."}
            img.verify()
        with Image.open(io.BytesIO(image_bytes)) as img:
            width, height = img.size
            fmt = img.format or "UNKNOWN"
            rgb_img = img.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
            arr = np.asarray(rgb_img, dtype=np.float32) / 255.0
    except (OSError, ValueError, Image.DecompressionBombError):
        return {
            "valid": False,
            "reason": "corrupt_image",
            "message": "The uploaded file could not be decoded as a valid image.",
        }

    if width < MIN_RESOLUTION or height < MIN_RESOLUTION:
        return {
            "valid": False,
            "reason": "low_resolution",
            "message": f"Image resolution ({width}x{height}) is too small. Please upload a clearer photo (at least 64x64).",
        }

    # Grayscale brightness & Laplacian variance for blur detection
    gray = (0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]) * 255.0
    mean_brightness = float(np.mean(gray))
    if mean_brightness < MIN_BRIGHTNESS:
        return {
            "valid": False,
            "reason": "underexposed",
            "message": "The photograph is too dark. Please retake the photo in natural daylight.",
        }
    if mean_brightness > MAX_BRIGHTNESS:
        return {
            "valid": False,
            "reason": "overexposed",
            "message": "The photograph is washed out / overexposed. Please avoid direct glare and retake.",
        }

    # Discrete 2D Laplacian variance estimates edge sharpness.
    lap = (
        -4.0 * gray[1:-1, 1:-1]
        + gray[:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, :-2]
        + gray[1:-1, 2:]
    )
    blur_var = float(np.var(lap))
    is_uniform_sample = float(np.std(gray)) < 5.0

    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    green_foliage_ratio = float(np.mean(((2 * g - r - b) > 0.04) & (g > b)))
    yellow_leaf_ratio = float(np.mean((r > 0.30) & (g > 0.25) & (b < 0.28) & (g >= b * 1.15)))
    if is_uniform_sample or (blur_var < BLUR_VARIANCE_THRESHOLD and float(np.std(gray)) > 12):
        return {
            "valid": False,
            "reason": "blurry",
            "message": "This photo lacks sharp detail. Retake it in daylight with the plant in focus.",
        }

    # Extract honest visible symptom ratios
    dark_lesion_ratio = float(np.mean((r < 0.24) & (g < 0.24) & (b < 0.20)))
    powdery_ratio = float(np.mean((r > 0.72) & (g > 0.72) & (b > 0.68) & (np.abs(r - b) < 0.12)))

    return {
        "valid": True,
        "sha256": sha256_hash,
        "width": width,
        "height": height,
        "format": fmt,
        "brightness": round(mean_brightness, 1),
        "sharpness_score": round(blur_var, 1),
        "visible_metrics": {
            "green_pixel_pct": round(green_foliage_ratio * 100.0, 1),
            "yellow_pixel_pct": round(yellow_leaf_ratio * 100.0, 1),
            "dark_pixel_pct": round(dark_lesion_ratio * 100.0, 1),
            "pale_pixel_pct": round(powdery_ratio * 100.0, 1),
        },
    }




def _vision_image(raw: bytes, max_side: int = 1400) -> bytes:
    """Send a bounded, orientation-correct image without camera metadata."""
    with Image.open(io.BytesIO(raw)) as image:
        prepared = ImageOps.exif_transpose(image).convert("RGB")
        prepared.thumbnail((max_side, max_side))
        output = io.BytesIO()
        prepared.save(output, format="JPEG", quality=86)
        return output.getvalue()


async def analyze_plant_submission(
    files_bytes: List[Tuple[str, bytes, str]],
    plant_part: str = "leaf",
    crop_hint: str = "",
    symptoms_text: str = "",
    environment_notes: str = "",
    ai_execution_mode: str = "auto",
    language: str = "en-IN",
    provider: VisionProvider | None = None,
) -> Dict[str, Any]:
    """Assess accepted images and preserve the established saved report sections."""
    mode = ai_execution_mode.strip().lower()
    if mode not in {"auto", "local", "hybrid", "ollama"}:
        raise ValueError("Choose Automatic, Gemini, Ollama local vision, or photo quality checks.")
    if language not in REPORT_LANGUAGES:
        raise ValueError("Select a supported Plant Doctor report language.")
    if not 1 <= len(files_bytes) <= 5:
        return {"accepted": False, "message": "Upload between one and five photos."}

    validations = []
    for index, (_, raw, mime) in enumerate(files_bytes):
        check = validate_image_quality_and_plant(raw, mime)
        if not check["valid"]:
            return {**check, "accepted": False, "message": f"Photo {index + 1}: {check['message']}"}
        validations.append(check)

    vision = None
    use_ollama = False
    reason = "Local mode checks photo quality only."
    vision_status = "not_requested"
    if mode != "local":
        key = os.getenv("GEMINI_API_KEY", "").strip()
        ollama_url = os.getenv("OLLAMA_BASE_URL", "").strip()
        ollama_model = os.getenv("OLLAMA_VISION_MODEL", "").strip()
        use_ollama = mode == "ollama" or (mode == "auto" and not key)
        if provider is None:
            if use_ollama:
                if not (ollama_url and ollama_model):
                    message = ("Configure GEMINI_API_KEY or install and configure an Ollama vision model."
                               if mode == "auto" else "Configure OLLAMA_BASE_URL and OLLAMA_VISION_MODEL for local analysis.")
                    raise VisionUnavailable(message)
                provider = OllamaVision(ollama_url, ollama_model, language)
            else:
                if not key:
                    raise VisionUnavailable("Gemini image analysis needs GEMINI_API_KEY in the backend environment. Try Automatic or Ollama local vision.")
                model = (os.getenv("GEMINI_MODEL", "").strip() or os.getenv("PLANT_VISION_MODEL", "").strip() or DEFAULT_GEMINI_MODEL)
                provider = GeminiVision(key, model, language)
        context = f"Part: {plant_part}. Crop hint: {crop_hint}. Symptoms: {symptoms_text}. Field notes: {environment_notes}."
        max_side = 480 if use_ollama else 1400
        vision = await provider.assess([_vision_image(raw, max_side) for _, raw, _ in files_bytes], context)
        vision_status = "used"
        reason = None

    if vision and vision.subject == "unrelated":
        return {"accepted": False, "reason": "non_plant", "message": NON_PLANT_MESSAGE}

    plant = vision if vision and vision.subject == "plant" else None
    identity = plant if plant and plant.identity_certainty in {"moderate", "high"} else None
    common = identity.common_name if identity else None
    scientific = identity.scientific_name if identity else None
    family = identity.family if identity else None
    certainty = identity.identity_certainty if any((common, scientific, family)) else "unconfirmed"
    findings = {
        key: [item.model_dump() for item in getattr(plant, key)] if plant else []
        for key in ("diseases", "pests", "nutrients")
    }
    observations = vision.observations if vision else []
    disease = findings["diseases"][0] if findings["diseases"] else None
    assessment_status = plant.health.capitalize() if plant else ("Inconclusive" if vision else "Analysis unavailable")
    limitations = [
        "Photo screening cannot confirm a cause or measure soil nutrient levels.",
        "Identification certainty is the model's qualitative assessment. It has no field calibration.",
    ]
    if reason:
        limitations.append(reason)
    if vision and vision.subject == "unclear":
        limitations.append("The photos do not clearly establish a single plant subject.")
    if vision:
        limitations.extend(vision.limitations)
    if vision and use_ollama:
        limitations.append("The local vision model is a general-purpose model. Treat its findings as screening leads and confirm them with a local expert.")
    actions = [
        "Photograph the whole plant, affected areas, and both sides of a leaf in daylight.",
        "Check nearby plants and record when symptoms began and whether they are spreading.",
        "Contact your local Krishi Vigyan Kendra or agricultural extension officer if damage spreads quickly.",
    ]
    precautions = [
        "Clean tools between plants and avoid handling wet foliage when possible.",
        "Inspect fresh growth and leaf undersides regularly. Check water and drainage before changing inputs.",
    ]
    treatment = [
        "Start with field scouting and confirm the likely cause before choosing treatment.",
        "Use a soil or tissue test before changing fertilizer inputs for a suspected deficiency.",
        "Ask your local agricultural extension officer about crop-specific integrated pest management options.",
    ]
    if findings["pests"]:
        actions.insert(0, "Inspect leaf undersides and capture a close photo of any insect, eggs, or feeding marks.")
    if findings["diseases"]:
        precautions.append("Avoid moving symptomatic plant material between plots until the cause is checked.")
    if findings["nutrients"]:
        actions.insert(0, "Compare older and newer leaves and note recent watering and fertilizer changes.")
    followup = "Take new photos from the same angles in 3–5 days. Seek help sooner if damage spreads rapidly."
    if vision:
        actions = vision.immediate_actions or actions
        precautions = (vision.precautions + vision.prevention) or precautions
        if plant:
            treatment = plant.treatments or treatment
        followup = vision.follow_up or followup
    reference_query = " ".join(item["name"] for group in findings.values() for item in group)
    references = rag_engine.retrieve(reference_query, top_k=3) if reference_query else []
    first = validations[0]
    profile = PLANT_SPECIES_PROFILES.get((common or "").lower(), {})
    # The existing trained leaf classifier is supplementary and only runs on a
    # provider-confirmed plant leaf. Its closed set is unsuitable for ID or triage.
    local_screen = None
    if plant and plant_part == "leaf" and disease_detector.model is not None:
        try:
            prediction = disease_detector.predict(files_bytes[0][1])
            local_screen = {
                "label": prediction["predicted_class"],
                "model": prediction["model_used"],
                "limit": "Supplementary closed-set leaf model. It may miss or misclassify conditions outside its training classes.",
            }
        except (OSError, RuntimeError, ValueError):
            limitations.append("The supplementary leaf model could not complete screening.")

    return {
        "accepted": True,
        "language": language,
        "image_hash": first["sha256"],
        "images_analyzed": len(files_bytes) if vision else 0,
        "images_checked": len(files_bytes),
        "model_used": provider.name if vision and provider else "Photo quality checks",
        "analysis_mode": {
            "requested": mode,
            "vision_provider": provider.name if vision and provider else None,
            "vision_status": vision_status,
            "fallback_reason": reason,
            "local_model": disease_detector.status,
            "diagnostic_limit": limitations[0],
        },
        "simple_farmer_mode": {
            "what_is_wrong": vision.health_summary if vision and vision.health_summary else assessment_status,
            "is_it_serious": disease["severity"] if disease else "Unconfirmed",
            "what_to_do_today": actions,
            "precautions": precautions,
            "protect_other_plants": precautions[0],
            "when_to_call_expert": actions[-1],
        },
        "sections": {
            "A_identification": {
                "common_name": common or "Unidentified plant",
                "scientific_name": scientific,
                "family": family,
                "certainty": certainty,
                "confidence": None,
                "local_names": profile.get("local_names", {}),
                "crop_category": profile.get("category"),
                "plant_part": plant_part,
            },
            "B_health_assessment": {
                "status": assessment_status,
                "summary": vision.health_summary if vision else None,
                "status_color": "orange" if plant and plant.health == "significant damage" else "yellow",
                "visible_abnormalities": observations,
                "possible_disease": disease["name"] if disease else "Undetermined",
                "possible_pest_or_deficiency": "See the separate pest and nutrient findings.",
                "affected_part": plant_part,
                "estimated_severity": disease["severity"] if disease else "Unconfirmed",
                "alternative_diagnoses": plant.alternatives if plant else [],
                "additional_info_needed": not bool(plant and identity),
                "findings": findings,
            },
            "C_disease_info": {"disease_name": disease["name"] if disease else "Undetermined", "findings": findings["diseases"]},
            "D_immediate_actions": actions,
            "E_precautions_and_prevention": precautions,
            "F_treatment_guidance": {
                "organic_and_biological": treatment,
                "chemical_safety_note": "Confirm the cause with a local advisor before considering any crop protection product.",
            },
            "G_cultivation_guide": profile.get("cultivation", {}),
            "H_recovery_monitoring": {"instructions": followup},
            "I_evidence_and_uncertainty": {
                "directly_visible": observations,
                "uncertainty_note": " ".join(limitations),
                "requires_lab_test": "Use soil or tissue testing to measure nutrient levels.",
                "limitations": limitations,
                "local_leaf_screening": local_screen,
            },
        },
        "rag_references": references,
        "image_metadata": {
            **{key: first[key] for key in ("width", "height", "format", "brightness", "sharpness_score")},
            "preprocessed_shape": [224, 224, 3],
        },
    }
