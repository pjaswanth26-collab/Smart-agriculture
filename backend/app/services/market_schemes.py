"""Agricultural Market Intelligence (AGMARKNET) & Verified Government Schemes."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx

AGMARKNET_RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070"

VERIFIED_SCHEMES: List[Dict[str, Any]] = [
    {
        "id": "pm-kisan",
        "name": "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
        "category": "Income Support",
        "scope": "All India",
        "eligibility": "Landholding farmer families subject to scheme exclusion criteria.",
        "benefits": "Direct income support of ₹6,000 per year in three equal installments of ₹2,000 via DBT.",
        "required_documents": ["Aadhaar Card", "Landholding / Khatauni Record", "Bank Account linked with Aadhaar"],
        "application_procedure": "Register online via PM-KISAN portal (Farmer Corner) or through your local CSC / Patwari / Agriculture Officer with e-KYC.",
        "official_url": "https://pmkisan.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "pmfby",
        "name": "Pradhan Mantri Fasal Bima Yojana (PMFBY)",
        "category": "Crop Insurance",
        "scope": "All India (State-notified crops)",
        "eligibility": "Farmers cultivating notified crops in notified areas (loanee and non-loanee).",
        "benefits": "Comprehensive crop loss coverage from pre-sowing to post-harvest against natural calamities, pests, and diseases.",
        "required_documents": ["Aadhaar Card", "Land Record / Tenancy Agreement", "Sowing Certificate", "Bank Passbook"],
        "application_procedure": "Apply via PMFBY portal, participating banks, CSCs, or crop insurance intermediaries before seasonal cut-off dates.",
        "official_url": "https://pmfby.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "shc",
        "name": "Soil Health Card (SHC) Scheme",
        "category": "Soil Testing",
        "scope": "All India",
        "eligibility": "All farmers seeking laboratory soil nutrient analysis.",
        "benefits": "Provides crop-wise soil nutrient status (N, P, K, pH, EC, micronutrients) and fertilizer dosage recommendations.",
        "required_documents": ["Farmer ID / Aadhaar", "Plot Details"],
        "application_procedure": "Contact your nearest Krishi Vigyan Kendra (KVK) or State Soil Testing Laboratory to submit soil samples.",
        "official_url": "https://soilhealth.dac.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "kcc",
        "name": "Kisan Credit Card (KCC)",
        "category": "Agricultural Credit",
        "scope": "All India",
        "eligibility": "Owner cultivators, tenant farmers, oral lessees, and SHGs/JLGs engaged in agriculture/allied activities.",
        "benefits": "Timely short-term crop credit and working capital at subsidized interest rates (subject to bank norms).",
        "required_documents": ["Aadhaar & PAN/Voter ID", "Landholding Proof", "Passport Photos"],
        "application_procedure": "Apply at any cooperative, regional rural, or commercial bank branch, or through PM-KISAN / CSC.",
        "official_url": "https://www.myscheme.gov.in/schemes/kcc",
        "last_verified": "2026-12-01",
    },
    {
        "id": "pmksy",
        "name": "Pradhan Mantri Krishi Sinchayee Yojana (Per Drop More Crop)",
        "category": "Micro-Irrigation",
        "scope": "All India (State Agriculture Dept)",
        "eligibility": "Farmers adopting drip or sprinkler micro-irrigation systems as per state guidelines.",
        "benefits": "Financial assistance/subsidy for installing drip and sprinkler irrigation equipment.",
        "required_documents": ["Aadhaar", "7/12 or Land Extract", "Bank Details", "Quotation from approved vendor"],
        "application_procedure": "Apply through your State Agriculture / Horticulture DBT portal (e.g., MahaDBT, HortNet, UP Agriculture).",
        "official_url": "https://pmksy.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "enam",
        "name": "National Agriculture Market (e-NAM)",
        "category": "Market Access",
        "scope": "Integrated Mandis across India",
        "eligibility": "Farmers, FPOs, and licensed traders in e-NAM integrated APMCs.",
        "benefits": "Transparent online mandi bidding, price discovery, and direct digital payments.",
        "required_documents": ["Aadhaar / ID Proof", "Bank Account & IFSC", "Mobile Number"],
        "application_procedure": "Register on enam.gov.in or at your local e-NAM APMC mandi helpdesk.",
        "official_url": "https://enam.gov.in/",
        "last_verified": "2026-12-01",
    },
]


async def fetch_agmarknet_prices(
    commodity: Optional[str] = None,
    state: Optional[str] = None,
    limit: int = 20,
) -> Dict[str, Any]:
    """Fetch genuine mandi prices from data.gov.in AGMARKNET API when DATA_GOV_API_KEY is set.

    Never fabricates market prices when the API key is missing or unavailable.
    """
    api_key = os.getenv("DATA_GOV_API_KEY", "").strip()
    fetched_at = datetime.now(timezone.utc).isoformat()
    if not api_key:
        return {
            "configured": False,
            "status": "not_configured",
            "fetched_at": fetched_at,
            "source": "AGMARKNET (data.gov.in)",
            "units": "INR per Quintal (100 kg)",
            "records": [],
            "message": (
                "Live AGMARKNET mandi prices require DATA_GOV_API_KEY in backend/.env "
                "(free registration at https://data.gov.in). AgroNexa never fabricates market prices."
            ),
            "official_portals": [
                {"name": "AGMARKNET Portal", "url": "https://agmarknet.gov.in/"},
                {"name": "e-NAM Live Prices", "url": "https://enam.gov.in/web/dashboard/trade-data"},
            ],
        }

    params: Dict[str, Any] = {
        "api-key": api_key,
        "format": "json",
        "limit": min(max(limit, 1), 50),
    }
    if commodity and commodity.strip():
        params["filters[commodity]"] = commodity.strip().title()
    if state and state.strip():
        params["filters[state]"] = state.strip().title()

    url = f"https://api.data.gov.in/resource/{AGMARKNET_RESOURCE_ID}"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()

        raw_records = data.get("records") or []
        records = [
            {
                "state": r.get("state", ""),
                "district": r.get("district", ""),
                "market": r.get("market", ""),
                "commodity": r.get("commodity", ""),
                "variety": r.get("variety", ""),
                "arrival_date": r.get("arrival_date", ""),
                "min_price": r.get("min_price", ""),
                "max_price": r.get("max_price", ""),
                "modal_price": r.get("modal_price", ""),
            }
            for r in raw_records
        ]
        return {
            "configured": True,
            "status": "live",
            "fetched_at": fetched_at,
            "source": "AGMARKNET (data.gov.in)",
            "units": "INR per Quintal (100 kg)",
            "records": records,
            "message": f"Retrieved {len(records)} official mandi price records." if records else "No matching mandi records found for the selected filter.",
            "official_portals": [
                {"name": "AGMARKNET Portal", "url": "https://agmarknet.gov.in/"},
                {"name": "e-NAM Live Prices", "url": "https://enam.gov.in/web/dashboard/trade-data"},
            ],
        }
    except Exception:
        return {
            "configured": True,
            "status": "unavailable",
            "fetched_at": fetched_at,
            "source": "AGMARKNET (data.gov.in)",
            "units": "INR per Quintal (100 kg)",
            "records": [],
            "message": "Unable to reach AGMARKNET right now. Please check the official portals below; no prices are shown as current.",
            "official_portals": [
                {"name": "AGMARKNET Portal", "url": "https://agmarknet.gov.in/"},
                {"name": "e-NAM Live Prices", "url": "https://enam.gov.in/web/dashboard/trade-data"},
            ],
        }


def list_verified_schemes(category: Optional[str] = None, search: Optional[str] = None) -> List[Dict[str, Any]]:
    """Filter verified government agricultural schemes."""
    items = VERIFIED_SCHEMES
    if category and category.strip():
        cat = category.strip().lower()
        items = [s for s in items if s["category"].lower() == cat]
    if search and search.strip():
        q = search.strip().lower()
        items = [
            s
            for s in items
            if q in s["name"].lower() or q in s["benefits"].lower() or q in s["eligibility"].lower()
        ]
    return items
