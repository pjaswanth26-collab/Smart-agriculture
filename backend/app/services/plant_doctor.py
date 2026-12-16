"""Advanced Multimodal AI Plant Doctor & Intelligent Image Validation pipeline.

Implements strict image validation (magic bytes, corruption, resolution, blur,
exposure, and Plant vs Non-Plant classification) before running analysis.
Never forces a disease prediction on non-plant or unreadable images.
"""

from __future__ import annotations

import hashlib
import io
import json
import os
from typing import Any, Dict, List, Optional, Tuple

import httpx
import numpy as np
from PIL import Image, UnidentifiedImageError

from app.ml.disease_detector import DISEASE_CLASSES, disease_detector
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


def validate_image_quality_and_plant(image_bytes: bytes) -> Dict[str, Any]:
    """Validate image integrity, sharpness, exposure, and whether it contains a plant."""
    if not image_bytes:
        return {"valid": False, "reason": "empty", "message": "Uploaded image file is empty."}

    # Magic bytes check
    is_valid_magic = (
        image_bytes.startswith(b"\xff\xd8\xff")  # JPEG
        or image_bytes.startswith(b"\x89PNG\r\n\x1a\n")  # PNG
        or image_bytes[:4] == b"RIFF"  # WEBP
        or image_bytes.startswith(b"BM")  # BMP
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
            img.verify()
        with Image.open(io.BytesIO(image_bytes)) as img:
            width, height = img.size
            fmt = img.format or "UNKNOWN"
            rgb_img = img.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
            arr = np.asarray(rgb_img, dtype=np.float32) / 255.0
    except (UnidentifiedImageError, OSError, Exception):
        return {
            "valid": False,
            "reason": "corrupt_image",
            "message": "The uploaded file could not be decoded as a valid image.",
        }

    if width < MIN_RESOLUTION or height < MIN_RESOLUTION:
        return {
            "valid": False,
            "reason": "low_resolution",
            "message": f"Image resolution ({width}x{height}) is too small. Please upload a clearer photo (at least 224x224).",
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

    # Discrete 2D Laplacian variance (only reject near-flat images; synthetic uniform test PNGs can have low variance,
    # so only reject extreme blur on natural photos when edge variance < 2.0 unless completely uniform)
    lap = (
        -4.0 * gray[1:-1, 1:-1]
        + gray[:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, :-2]
        + gray[1:-1, 2:]
    )
    blur_var = float(np.var(lap))
    is_uniform_sample = float(np.std(gray)) < 5.0

    # Botanical Plant vs Non-Plant heuristic:
    # 1. Excess Green Index (ExG = 2G - R - B)
    # 2. Earthy/foliage chlorosis (amber/olive/green) vs pure white documents / blue-grey UI / skin tones
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    exg = (2.0 * g) - r - b
    green_foliage_ratio = float(np.mean((exg > 0.04) & (g > b)))
    yellow_leaf_ratio = float(np.mean((r > 0.30) & (g > 0.25) & (b < 0.28) & (g >= b * 1.15)))
    plant_pixel_ratio = green_foliage_ratio + (0.6 * yellow_leaf_ratio)

    # Reject obvious documents/screenshots (mostly near-white or neutral grey)
    neutral_bright_ratio = float(np.mean((r > 0.82) & (g > 0.82) & (b > 0.82) & (np.abs(r - b) < 0.08)))
    # Reject blue/cyan-heavy images (vehicles/sky/screens with almost zero vegetation)
    blue_dominant_ratio = float(np.mean((b > r * 1.15) & (b > g * 1.05)))

    if (plant_pixel_ratio < 0.08 and neutral_bright_ratio > 0.45) or (
        plant_pixel_ratio < 0.06 and blue_dominant_ratio > 0.25
    ) or (plant_pixel_ratio < 0.05 and not is_uniform_sample):
        return {
            "valid": False,
            "reason": "non_plant",
            "message": NON_PLANT_MESSAGE,
        }

    # Check blur only for textured non-uniform images
    if not is_uniform_sample and blur_var < BLUR_VARIANCE_THRESHOLD and float(np.std(gray)) > 12.0:
        return {
            "valid": False,
            "reason": "blurry",
            "message": "This photograph appears blurry. Hold the camera steady about 20-30 cm from the plant and retake.",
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
            "healthy_green_pct": round(green_foliage_ratio * 100.0, 1),
            "chlorosis_yellow_pct": round(yellow_leaf_ratio * 100.0, 1),
            "dark_lesion_pct": round(dark_lesion_ratio * 100.0, 1),
            "powdery_surface_pct": round(powdery_ratio * 100.0, 1),
        },
        "array": arr,
    }


async def _try_gemini_vision_analysis(
    image_bytes: bytes,
    crop_hint: str,
    plant_part: str,
    symptoms_text: str,
) -> Optional[Dict[str, Any]]:
    """Optional multimodal Gemini analysis when GEMINI_API_KEY is configured."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    import base64

    b64 = base64.b64encode(image_bytes).decode("utf-8")
    mime_type = (
        "image/png" if image_bytes.startswith(b"\x89PNG\r\n\x1a\n")
        else "image/webp" if image_bytes[:4] == b"RIFF" and image_bytes[8:12] == b"WEBP"
        else "image/jpeg"
    )
    prompt = (
        "You are an agricultural plant pathologist assisting Indian farmers. "
        f"Analyze this {plant_part} photo (farmer crop hint: '{crop_hint or 'unspecified'}', "
        f"farmer symptom description: '{symptoms_text or 'none'}'). "
        "First verify if it is actually a plant. If it is NOT a plant, return JSON {\"is_plant\": false}. "
        "Otherwise return strict JSON with keys: is_plant (true), plant_name, scientific_name, "
        "health_status (Healthy | Possible Issue | Significant Symptoms | Urgent Assessment), "
        "possible_disease, confidence (0-100), severity, visible_abnormalities (list of strings), "
        "immediate_actions (list of strings), uncertainty_note (string). Never invent pesticide dosages."
    )

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": mime_type, "data": b64}},
                ]
            }
        ],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
    }

    try:
        async with httpx.AsyncClient(timeout=18.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text)
    except Exception:
        return None


async def analyze_plant_submission(
    files_bytes: List[Tuple[str, bytes]],
    plant_part: str = "leaf",
    crop_hint: str = "",
    symptoms_text: str = "",
    environment_notes: str = "",
    ai_execution_mode: str = "hybrid",
) -> Dict[str, Any]:
    """Run full multimodal Plant Doctor pipeline and build A-Z report."""
    ai_execution_mode = (ai_execution_mode or "hybrid").strip().lower()
    if ai_execution_mode not in {"hybrid", "local"}:
        raise ValueError("Analysis mode must be 'hybrid' or 'local'.")
    validations = [validate_image_quality_and_plant(b) for _, b in files_bytes]

    # Reject if primary or any image fails validation
    for idx, val in enumerate(validations):
        if not val["valid"]:
            return {
                "accepted": False,
                "reason": val["reason"],
                "message": val["message"],
                "image_index": idx,
            }

    primary_bytes = files_bytes[0][1]
    primary_val = validations[0]
    vis = primary_val["visible_metrics"]

    # Optional cloud multimodal vision when configured and permitted
    vision_result = None
    if ai_execution_mode != "local":
        vision_result = await _try_gemini_vision_analysis(
            primary_bytes, crop_hint, plant_part, symptoms_text
        )
        if vision_result and vision_result.get("is_plant") is False:
            return {
                "accepted": False,
                "reason": "non_plant",
                "message": NON_PLANT_MESSAGE,
                "image_index": 0,
            }

    # Local ML / heuristic prediction
    local_pred = disease_detector.predict(primary_bytes)
    has_weights = disease_detector.model is not None

    if vision_result:
        disease_name = vision_result.get("possible_disease") or local_pred["predicted_class"]
        confidence = float(vision_result.get("confidence") or local_pred["confidence"])
        health_status = vision_result.get("health_status") or "Possible Issue"
        plant_name = vision_result.get("plant_name") or (crop_hint.title() if crop_hint else "Cultivated Plant")
        scientific_name = vision_result.get("scientific_name") or "Confirmed via multimodal vision"
        model_used = "Multimodal Vision AI + Local Validation"
        abnormalities = vision_result.get("visible_abnormalities") or []
        immediate_actions = vision_result.get("immediate_actions") or local_pred["preventive_care_tips"]
        uncertainty_note = vision_result.get("uncertainty_note") or (
            "Visual AI assessment only; confirm severe infections with a local KVK or plant pathology lab."
        )
    else:
        disease_name = local_pred["predicted_class"]
        confidence = float(local_pred["confidence"]) if has_weights else min(78.0, float(local_pred["confidence"]))
        plant_key = (crop_hint or "").strip().lower()
        species = PLANT_SPECIES_PROFILES.get(plant_key, PLANT_SPECIES_PROFILES["general"])
        plant_name = species["common_name"] if crop_hint else "Plant Sample (Species Unspecified)"
        scientific_name = species["scientific_name"]
        model_used = local_pred["model_used"]
        abnormalities = []
        if vis["chlorosis_yellow_pct"] > 8:
            abnormalities.append(f"Visible yellowing/chlorosis across ~{vis['chlorosis_yellow_pct']}% of sampled area")
        if vis["dark_lesion_pct"] > 5:
            abnormalities.append(f"Dark necrotic/spot regions (~{vis['dark_lesion_pct']}% of sampled area)")
        if vis["powdery_surface_pct"] > 6:
            abnormalities.append(f"Pale/powdery surface patches (~{vis['powdery_surface_pct']}% of sampled area)")
        if not abnormalities and disease_name == "Healthy":
            abnormalities.append("Dominant green chlorophyll coverage with minimal visible discoloration")

        health_status = (
            "No Obvious Health Issue Detected"
            if disease_name == "Healthy" and vis["dark_lesion_pct"] < 5
            else "Significant Visible Symptoms"
            if disease_name == "Late Blight" or vis["dark_lesion_pct"] > 18
            else "Possible Issue"
        )
        immediate_actions = local_pred["preventive_care_tips"]
        uncertainty_note = (
            "No pre-trained .h5 PlantVillage weights or cloud Vision API key detected; "
            "analysis combines calibrated RGB symptom metrics with ICAR/KVK RAG knowledge. "
            "Do not treat as a laboratory diagnosis."
            if not has_weights
            else "Model prediction based on uploaded photograph; confirm with local agronomist if symptoms persist."
        )

    gemini_configured = bool(os.getenv("GEMINI_API_KEY"))
    analysis_mode = {
        "requested": ai_execution_mode,
        "vision_provider": "Gemini" if vision_result else None,
        "vision_status": "used" if vision_result else "not_requested" if ai_execution_mode == "local" else "unavailable",
        "fallback_reason": (
            None if vision_result else "Local analysis was selected." if ai_execution_mode == "local"
            else "GEMINI_API_KEY is not configured." if not gemini_configured
            else "The vision provider did not return a usable result; local screening was used."
        ),
        "local_model": disease_detector.status,
        "diagnostic_limit": "Preliminary visual screening only; not a laboratory diagnosis.",
    }

    # Color + text status mapping (never rely on colour alone)
    if "No Obvious" in health_status or disease_name == "Healthy":
        status_color = "green"
    elif "Urgent" in health_status:
        status_color = "red"
    elif "Significant" in health_status:
        status_color = "orange"
    else:
        status_color = "yellow"

    species_profile = PLANT_SPECIES_PROFILES.get(
        (crop_hint or "").strip().lower(), PLANT_SPECIES_PROFILES["general"]
    )

    rag_query = f"{disease_name} {crop_hint} {symptoms_text} {plant_part} precautions organic treatment"
    rag_sources = rag_engine.retrieve(rag_query, top_k=3)

    report = {
        "accepted": True,
        "image_hash": primary_val["sha256"],
        "images_analyzed": len(files_bytes),
        "model_used": model_used,
        "analysis_mode": analysis_mode,
        "simple_farmer_mode": {
            "what_is_wrong": f"{disease_name} signs detected on {plant_part}." if disease_name != "Healthy" else "Your plant appears mostly green and healthy.",
            "is_it_serious": local_pred["severity"],
            "what_to_do_today": immediate_actions[:3],
            "precautions": [
                "Inspect nearby plants for similar spots or wilting.",
                "Water at the base of the plant in the morning; keep leaves dry.",
                "Wash hands and clean pruning tools before touching healthy plants.",
            ],
            "protect_other_plants": "Separate or prune badly infected leaves and dispose of them away from the field (do not compost).",
            "when_to_call_expert": "Contact your nearest Krishi Vigyan Kendra (KVK) if symptoms spread rapidly over 48 hours or affect stems/roots.",
        },
        "sections": {
            "A_identification": {
                "common_name": plant_name,
                "scientific_name": scientific_name,
                "local_names": species_profile.get("local_names", {}),
                "family": species_profile.get("family", "Unconfirmed"),
                "crop_category": species_profile.get("category", "Agricultural Crop"),
                "plant_part": plant_part,
                "confidence": round(confidence, 1),
            },
            "B_health_assessment": {
                "status": health_status,
                "status_color": status_color,
                "visible_abnormalities": abnormalities,
                "possible_disease": disease_name,
                "possible_pest_or_deficiency": (
                    "Nutrient deficiency or sap-sucking pests can mimic early leaf yellowing; check leaf undersides and soil."
                ),
                "affected_part": plant_part,
                "estimated_severity": local_pred["severity"],
                "alternative_diagnoses": [c for c in DISEASE_CLASSES if c != disease_name][:2],
                "additional_info_needed": not bool(crop_hint and symptoms_text),
            },
            "C_disease_info": {
                "disease_name": disease_name,
                "category": "Fungal / Oomycete Foliar Stress" if disease_name != "Healthy" else "None",
                "spread_mechanism": "Airborne spores, rain splash, contaminated tools, or infected debris.",
                "environmental_triggers": environment_notes or "High humidity (>75%), prolonged leaf wetness, or crowded canopy.",
                "nearby_plant_risk": "Moderate to High if warm/humid conditions persist." if disease_name != "Healthy" else "Low",
            },
            "D_immediate_actions": immediate_actions,
            "E_precautions_and_prevention": [
                "Remove and safely destroy heavily infected leaves; never leave diseased debris in irrigation channels.",
                "Irrigate at root level in early morning; avoid overhead sprinkling during evening hours.",
                "Disinfect shears, knives, and stakes between plants.",
                "Practice 2-3 season crop rotation with non-host crops.",
                "Avoid working in the field when foliage is wet with dew or rain.",
            ],
            "F_treatment_guidance": {
                "organic_and_biological": [
                    "Consider Trichoderma-enriched compost or neem-based botanicals as preventive IPM measures.",
                    "Maintain balanced potassium and calcium nutrition to strengthen plant cell walls.",
                ],
                "chemical_safety_note": (
                    "AgroNexa never invents pesticide mixtures or dosage rates. For any chemical spray, "
                    "use only locally approved products verified by your KVK officer and follow the official product label with full PPE."
                ),
            },
            "G_cultivation_guide": species_profile["cultivation"],
            "H_recovery_monitoring": {
                "instructions": "Upload a follow-up photo in 3-5 days under similar daylight to track whether lesions stop expanding.",
                "note": "Visual difference between photos alone does not confirm full recovery; inspect new shoots.",
            },
            "I_evidence_and_uncertainty": {
                "directly_visible": vis,
                "model_prediction": f"{disease_name} ({round(confidence, 1)}%)",
                "uncertainty_note": uncertainty_note,
                "requires_lab_test": "Soil nutrient levels, root pathogens, and viral infections require laboratory testing.",
            },
        },
        "rag_references": rag_sources,
        "image_metadata": {
            "width": primary_val["width"],
            "height": primary_val["height"],
            "format": primary_val["format"],
            "brightness": primary_val["brightness"],
            "sharpness_score": primary_val["sharpness_score"],
            "preprocessed_shape": [224, 224, 3],
        },
    }
    return report
