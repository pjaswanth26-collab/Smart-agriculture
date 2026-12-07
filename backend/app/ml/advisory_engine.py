"""Rule-assisted fertilizer & irrigation advisory engine for AgroNexa."""

from __future__ import annotations

from typing import Any, Dict, List, Tuple

# Optimal (min, max) NPK ranges (kg/ha) and target pH ranges by crop
CROP_NUTRIENT_TARGETS: Dict[str, Dict[str, Tuple[float, float]]] = {
    "rice": {"N": (70, 110), "P": (35, 60), "K": (35, 60), "ph": (5.5, 7.0)},
    "wheat": {"N": (80, 120), "P": (40, 65), "K": (30, 55), "ph": (6.0, 7.5)},
    "maize": {"N": (75, 120), "P": (40, 65), "K": (25, 50), "ph": (5.8, 7.2)},
    "cotton": {"N": (90, 130), "P": (40, 60), "K": (30, 55), "ph": (6.0, 7.8)},
    "sugarcane": {"N": (110, 160), "P": (50, 80), "K": (60, 100), "ph": (6.0, 7.8)},
    "chickpea": {"N": (20, 45), "P": (45, 75), "K": (30, 60), "ph": (6.0, 7.8)},
    "soybean": {"N": (25, 50), "P": (50, 80), "K": (35, 65), "ph": (6.0, 7.2)},
    "tomato": {"N": (80, 120), "P": (50, 80), "K": (60, 100), "ph": (6.0, 7.0)},
    "potato": {"N": (90, 135), "P": (60, 90), "K": (80, 120), "ph": (5.2, 6.5)},
    "banana": {"N": (90, 130), "P": (50, 85), "K": (90, 140), "ph": (5.8, 7.0)},
    "mango": {"N": (30, 60), "P": (25, 50), "K": (40, 75), "ph": (5.5, 7.2)},
    "coffee": {"N": (80, 120), "P": (30, 55), "K": (50, 85), "ph": (5.5, 6.8)},
}

DEFAULT_NUTRIENT_TARGET: Dict[str, Tuple[float, float]] = {
    "N": (60, 100),
    "P": (35, 60),
    "K": (35, 65),
    "ph": (6.0, 7.3),
}

NUTRIENT_LABELS = {
    "N": "Nitrogen (N)",
    "P": "Phosphorus (P)",
    "K": "Potassium (K)",
}


def evaluate_fertilizer_guidance(
    N: float,
    P: float,
    K: float,
    ph: float,
    crop_name: str,
) -> Dict[str, Any]:
    """Evaluate soil NPK and pH against target crop requirements."""
    normalized_crop = crop_name.strip().lower()
    targets = CROP_NUTRIENT_TARGETS.get(normalized_crop, DEFAULT_NUTRIENT_TARGET)

    values = {"N": N, "P": P, "K": K}
    nutrient_statuses: List[Dict[str, Any]] = []
    inorganic_suggestions: List[str] = []
    organic_amendments: List[str] = []

    for code in ("N", "P", "K"):
        val = values[code]
        opt_min, opt_max = targets[code]
        scale_ceiling = max(opt_max * 1.5, val * 1.1, 1.0)
        fill_percent = round(min(100.0, max(4.0, (val / scale_ceiling) * 100.0)), 1)

        if val < opt_min:
            status = "Low"
            deficit = round(opt_min - val, 1)
            if code == "N":
                guidance = f"Deficient by ~{deficit} kg/ha below target ({opt_min}-{opt_max})."
                inorganic_suggestions.append(
                    f"Nitrogen deficit: Consider split application of Urea or Ammonium Sulfate (avoid single heavy doses to minimize leaching)."
                )
                organic_amendments.append(
                    "Incorporate well-decomposed Farmyard Manure (FYM), Vermicompost, or Neem-coated organic cake; consider Azotobacter/Rhizobium biofertilizer."
                )
            elif code == "P":
                guidance = f"Deficient by ~{deficit} kg/ha below target ({opt_min}-{opt_max})."
                inorganic_suggestions.append(
                    "Phosphorus deficit: Basal placement of DAP or Single Super Phosphate (SSP) near the root zone supports early root establishment."
                )
                organic_amendments.append(
                    "Apply Phosphate Solubilizing Bacteria (PSB) enriched compost or rock phosphate blended with organic manure."
                )
            else:
                guidance = f"Deficient by ~{deficit} kg/ha below target ({opt_min}-{opt_max})."
                inorganic_suggestions.append(
                    "Potassium deficit: Apply Muriate of Potash (MOP) or Sulfate of Potash (SOP) to strengthen drought and disease tolerance."
                )
                organic_amendments.append(
                    "Supplement with wood ash, banana-pseudostem compost, or potash-mobilizing biofertilizers (KMB)."
                )
        elif val > opt_max:
            status = "High"
            surplus = round(val - opt_max, 1)
            guidance = f"Surplus of ~{surplus} kg/ha above target ({opt_min}-{opt_max}); reduce external input."
            inorganic_suggestions.append(
                f"{NUTRIENT_LABELS[code]} is already elevated; skip or sharply reduce synthetic {code} fertilizers this cycle."
            )
        else:
            status = "Optimal"
            guidance = f"Within ideal target band ({opt_min}-{opt_max} kg/ha)."

        nutrient_statuses.append(
            {
                "nutrient": code,
                "label": NUTRIENT_LABELS[code],
                "current_value": round(val, 1),
                "optimal_min": opt_min,
                "optimal_max": opt_max,
                "status": status,
                "fill_percent": fill_percent,
                "guidance": guidance,
            }
        )

    # pH assessment
    ph_min, ph_max = targets["ph"]
    if ph < ph_min:
        ph_status = "Acidic (Below Target)"
        ph_guidance = (
            f"Soil pH {ph:.1f} is below optimal ({ph_min:.1f}-{ph_max:.1f}). "
            "Acidic soil can lock up phosphorus; evaluate agricultural lime (calcium carbonate) or dolomite after a lab buffer-pH test."
        )
        organic_amendments.append("Add composted organic matter to buffer soil acidity and improve cation exchange capacity.")
    elif ph > ph_max:
        ph_status = "Alkaline (Above Target)"
        ph_guidance = (
            f"Soil pH {ph:.1f} is above optimal ({ph_min:.1f}-{ph_max:.1f}). "
            "High pH can reduce micronutrient (Zn, Fe) availability; consider gypsum/elemental sulfur and green manuring if confirmed by lab tests."
        )
        organic_amendments.append("Incorporate green manure (Sesbania/Dhaincha) or acidic compost to gradually moderate alkalinity.")
    else:
        ph_status = "Optimal"
        ph_guidance = f"Soil pH {ph:.1f} is well-suited for {crop_name.title()} ({ph_min:.1f}-{ph_max:.1f})."

    if not inorganic_suggestions:
        inorganic_suggestions.append(
            "Current soil NPK levels meet or exceed baseline targets; follow maintenance micro-dosing only as per crop stage."
        )
    if not organic_amendments:
        organic_amendments.append(
            "Apply 2-3 tonnes/acre of well-rotted FYM or vermicompost before sowing to sustain soil microbial health."
        )

    low_items = [n["nutrient"] for n in nutrient_statuses if n["status"] == "Low"]
    high_items = [n["nutrient"] for n in nutrient_statuses if n["status"] == "High"]
    if low_items:
        summary = f"Preliminary check for {crop_name.title()}: Low {', '.join(low_items)} detected; targeted supplementation and pH management advised."
    elif high_items:
        summary = f"Preliminary check for {crop_name.title()}: Elevated {', '.join(high_items)} detected; avoid over-fertilization."
    else:
        summary = f"Preliminary check for {crop_name.title()}: Soil N, P, K, and pH appear well balanced."

    return {
        "crop_name": crop_name.title(),
        "ph_value": round(ph, 2),
        "ph_status": ph_status,
        "ph_guidance": ph_guidance,
        "nutrient_statuses": nutrient_statuses,
        "inorganic_suggestions": inorganic_suggestions,
        "organic_amendments": organic_amendments,
        "summary": summary,
    }


def compute_irrigation_advice(
    temperature_c: float,
    humidity_pct: float,
    rainfall_mm_24h: float,
    forecast_rain_3day_total: float,
) -> Tuple[str, str]:
    """Generate actionable irrigation scheduling guidance from weather & rain outlook."""
    if rainfall_mm_24h >= 12.0 or forecast_rain_3day_total >= 20.0:
        return (
            "Delay Irrigation",
            (
                f"Significant rainfall detected or forecasted ({rainfall_mm_24h:.1f} mm recent, "
                f"{forecast_rain_3day_total:.1f} mm 3-day outlook). Delay scheduled irrigation and "
                "inspect field drainage channels to prevent waterlogging."
            ),
        )

    if temperature_c >= 33.0 and humidity_pct <= 45.0 and forecast_rain_3day_total < 5.0:
        return (
            "Standard Irrigation",
            (
                f"High evapotranspiration risk ({temperature_c:.1f}°C, {humidity_pct:.0f}% RH, minimal rain ahead). "
                "Schedule full root-zone irrigation during early morning or late evening to curb evaporation losses."
            ),
        )

    if forecast_rain_3day_total >= 6.0 or humidity_pct >= 75.0:
        return (
            "Schedule Light Irrigation",
            (
                f"Moderate humidity ({humidity_pct:.0f}%) and light showers ({forecast_rain_3day_total:.1f} mm expected). "
                "Use light supplemental irrigation only if top 5 cm of soil feels dry."
            ),
        )

    return (
        "Monitor Soil Moisture",
        (
            f"Moderate weather ({temperature_c:.1f}°C, {humidity_pct:.0f}% RH). "
            "Check topsoil moisture by hand or tensiometer before running irrigation pumps."
        ),
    )
