"""Agricultural RAG Knowledge Engine grounded in ICAR, KVK, and FAO guidance."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Dict, List

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


@dataclass(frozen=True)
class KnowledgeDocument:
    doc_id: str
    title: str
    category: str
    source: str
    source_date: str
    content: str


KNOWLEDGE_CORPUS: List[KnowledgeDocument] = [
    KnowledgeDocument(
        doc_id="icar-eb-01",
        title="Early Blight (Alternaria solani) Management in Tomato & Potato",
        category="disease",
        source="ICAR-IIVR / KVK Advisory",
        source_date="2025-11",
        content=(
            "Early blight caused by Alternaria solani produces concentric dark-brown target-board rings on older lower leaves, "
            "often surrounded by yellow chlorotic halos. Warm humid weather (24-29°C) with intermittent rain accelerates spread. "
            "Immediate actions: prune and burn or deep-bury infected lower leaves, avoid overhead sprinkler irrigation late in the day, "
            "and maintain 2-3 year rotation with non-solanaceous crops. Cultural and organic options include Trichoderma viride seed/soil treatment "
            "and neem-based botanicals. Consult local KVK officers for approved protectant fungicides and exact label dosages."
        ),
    ),
    KnowledgeDocument(
        doc_id="icar-lb-02",
        title="Late Blight (Phytophthora infestans) Rapid Action Guide",
        category="disease",
        source="ICAR-CPRI / Plant Protection",
        source_date="2025-10",
        content=(
            "Late blight is an oomycete disease favored by cool nights (12-20°C), high relative humidity (>80%), fog, or continuous rain. "
            "Symptoms include water-soaked dark green to purplish-black lesions on leaves and stems with pale white fungal growth on undersides. "
            "Can destroy crops rapidly. Immediately remove and destroy severely infected plants away from the field, improve canopy aeration, "
            "avoid evening irrigation, and seek urgent KVK/agricultural officer advice for locally approved systemic/protectant sprays."
        ),
    ),
    KnowledgeDocument(
        doc_id="icar-ls-03",
        title="Cercospora & Bacterial Leaf Spot Precautions",
        category="disease",
        source="ICAR / State Agricultural Universities",
        source_date="2025-09",
        content=(
            "Leaf spot diseases cause circular tan, brown, or black lesions that may coalesce and trigger premature defoliation. "
            "Spores spread via rain splash, contaminated tools, and crop debris. Prevent spread by disinfecting pruning shears, "
            "avoiding field operations when foliage is wet, using drip or furrow irrigation instead of overhead sprinklers, "
            "and removing post-harvest residue. Use certified disease-free seed."
        ),
    ),
    KnowledgeDocument(
        doc_id="icar-pm-04",
        title="Powdery Mildew Integrated Pest Management",
        category="disease",
        source="ICAR-NHB / KVK Guide",
        source_date="2025-08",
        content=(
            "Powdery mildew appears as white to greyish talcum-like fungal patches on upper leaf surfaces, buds, and young stems. "
            "Unlike blights, it thrives in warm dry days with humid nights and shaded dense canopies. "
            "Avoid excessive nitrogen fertilization which produces succulent susceptible shoots. Improve sunlight penetration via pruning, "
            "remove heavily coated leaves, and consult local advisors on wettable sulfur or biological Ampelomyces quisqualis."
        ),
    ),
    KnowledgeDocument(
        doc_id="fao-irr-05",
        title="FAO-56 Crop Evapotranspiration & Smart Irrigation Scheduling",
        category="irrigation",
        source="FAO Irrigation & Drainage Paper 56",
        source_date="2024-12",
        content=(
            "Crop water requirement (ETc) equals reference evapotranspiration (ET0) multiplied by crop coefficient (Kc), "
            "which varies by growth stage (initial, development, mid-season, late season). Delay irrigation when significant rainfall "
            "is forecasted within 48-72 hours to prevent root-zone hypoxia, nutrient leaching, and collar rot. "
            "Irrigate during early morning or late evening to minimize evaporation losses."
        ),
    ),
    KnowledgeDocument(
        doc_id="icar-soil-06",
        title="Integrated Nutrient Management & Soil Health Card Guidance",
        category="soil",
        source="ICAR-IISS / Soil Health Card Scheme",
        source_date="2025-11",
        content=(
            "Balanced fertilization combines laboratory soil-tested NPK rates with organic manures (FYM, vermicompost, green manuring) "
            "and biofertilizers (Rhizobium, Azotobacter, PSB, KMB). Excess nitrogen increases pest and lodging susceptibility and contaminates groundwater. "
            "Acidic soils (pH < 5.5) may require agricultural lime based on buffer pH; alkaline/sodic soils (pH > 8.2) benefit from gypsum and organic matter. "
            "Always confirm exact fertilizer doses via a Soil Health Card lab test."
        ),
    ),
    KnowledgeDocument(
        doc_id="icar-ipm-07",
        title="Pesticide Safety & Personal Protective Equipment (PPE)",
        category="safety",
        source="Central Insecticides Board & ICAR",
        source_date="2025-07",
        content=(
            "Always read the official product label before mixing or spraying any crop protection chemical. "
            "Wear protective gloves, mask/respirator, goggles, and long sleeves. Never spray against strong wind or ahead of heavy rain. "
            "Observe Pre-Harvest Intervals (PHI) strictly and keep pesticides away from water bodies, children, and livestock."
        ),
    ),
]

INJECTION_PATTERNS = re.compile(
    r"(ignore previous instructions|system prompt|override|jailbreak|developer message)",
    re.IGNORECASE,
)


def sanitize_query(text: str) -> str:
    """Strip potential prompt-injection directives from user or document text."""
    cleaned = INJECTION_PATTERNS.sub("", text or "")
    return cleaned.strip()[:1000]


class AgriculturalRAGEngine:
    """TF-IDF retriever over a small, locally maintained agriculture corpus."""

    def __init__(self, documents: List[KnowledgeDocument] = KNOWLEDGE_CORPUS) -> None:
        self.documents = documents
        self._vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
        corpus_texts = [f"{d.title}. {d.content}" for d in self.documents]
        self._matrix = self._vectorizer.fit_transform(corpus_texts)

    @property
    def metadata(self) -> Dict[str, Any]:
        return {
            "source_status": "local_curated_reference",
            "document_count": len(self.documents),
            "latest_source_date": max((doc.source_date for doc in self.documents), default=None),
            "notice": "This small local reference corpus is not a live or automatically updated official database.",
        }

    def retrieve(self, query: str, top_k: int = 3, min_score: float = 0.05) -> List[Dict[str, Any]]:
        clean_q = sanitize_query(query)
        if not clean_q:
            return []

        q_vec = self._vectorizer.transform([clean_q])
        scores = cosine_similarity(q_vec, self._matrix)[0]
        ranked = np.argsort(scores)[::-1][:top_k]

        results: List[Dict[str, Any]] = []
        for idx in ranked:
            score = float(scores[int(idx)])
            if score < min_score:
                continue
            doc = self.documents[int(idx)]
            results.append(
                {
                    "doc_id": doc.doc_id,
                    "title": doc.title,
                    "category": doc.category,
                    "source": doc.source,
                    "source_date": doc.source_date,
                    "relevance_score": round(score, 3),
                    "excerpt": doc.content,
                }
            )
        return results


rag_engine = AgriculturalRAGEngine()
