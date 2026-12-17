"""Prepare code-mixed farm replies for local voices that expect native script."""

import re
import unicodedata
from textwrap import wrap


_DIGITS = {
    "kn-IN": "ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು",
    "te-IN": "సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది",
    "hi-IN": "शून्य एक दो तीन चार पाँच छह सात आठ नौ",
    "ta-IN": "பூஜ்ஜியம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது",
}

_TEN_TO_TWENTY = {
    "kn-IN": "ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು ಇಪ್ಪತ್ತು",
    "te-IN": "పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు పదిహేను పదహారు పదిహేడు పద్దెనిమిది పంతొమ్మిది ఇరవై",
    "hi-IN": "दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस",
    "ta-IN": "பத்து பதினொன்று பன்னிரண்டு பதின்மூன்று பதினான்கு பதினைந்து பதினாறு பதினேழு பதினெட்டு பத்தொன்பது இருபது",
}

_LETTERS = {
    "kn-IN": "ಏ ಬಿ ಸಿ ಡಿ ಈ ಎಫ್ ಜಿ ಏಚ್ ಐ ಜೆ ಕೆ ಎಲ್ ಎಂ ಎನ್ ಓ ಪಿ ಕ್ಯೂ ಆರ್ ಎಸ್ ಟಿ ಯು ವಿ ಡಬ್ಲ್ಯೂ ಎಕ್ಸ್ ವೈ ಜೆಡ್",
    "te-IN": "ఏ బీ సీ డీ ఈ ఎఫ్ జీ హెచ్ ఐ జే కే ఎల్ ఎమ్ ఎన్ ఓ పీ క్యూ ఆర్ ఎస్ టీ యూ వీ డబ్ల్యూ ఎక్స్ వై జెడ్",
    "hi-IN": "ए बी सी डी ई एफ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई जेड",
    "ta-IN": "ஏ பி சி டி ஈ எப் ஜி எச் ஐ ஜே கே எல் எம் என் ஓ பி கியூ ஆர் எஸ் டி யூ வி டபிள்யூ எக்ஸ் வை செட்",
}

_TERMS = {
    # These follow the usual spoken local names. Unknown Latin terms are spelled out.
    "kn-IN": ("ಟೊಮೇಟೊ", "ಕಿಲೋಗ್ರಾಂ", "ಗ್ರಾಂ", "ಮಿಲಿಲೀಟರ್", "ಲೀಟರ್", "ಮಿಲಿಮೀಟರ್", "ಸೆಂಟಿಮೀಟರ್", "ಡಿಗ್ರಿ ಸೆಲ್ಸಿಯಸ್", "ಶೇಕಡಾ", "ದಶಮಾಂಶ", "ರಿಂದ", "ಮೈನಸ್", "ಪ್ರತಿ"),
    "te-IN": ("టమాటా", "కిలోగ్రాము", "గ్రాము", "మిల్లీలీటరు", "లీటరు", "మిల్లీమీటరు", "సెంటీమీటరు", "డిగ్రీల సెల్సియస్", "శాతం", "దశాంశం", "నుంచి", "మైనస్", "ప్రతి"),
    "hi-IN": ("टमाटर", "किलोग्राम", "ग्राम", "मिलीलीटर", "लीटर", "मिलीमीटर", "सेंटीमीटर", "डिग्री सेल्सियस", "प्रतिशत", "दशमलव", "से", "माइनस", "प्रति"),
    "ta-IN": ("தக்காளி", "கிலோகிராம்", "கிராம்", "மில்லிலிட்டர்", "லிட்டர்", "மில்லிமீட்டர்", "சென்டிமீட்டர்", "டிகிரி செல்சியஸ்", "சதவீதம்", "புள்ளி", "முதல்", "மைனஸ்", "ஒன்றுக்கு"),
}
_TERM_KEYS = ("tomato", "kg", "g", "ml", "l", "mm", "cm", "°c", "%", ".", "range", "negative", "/")
_QUANTITY = re.compile(r"(?P<sign>[-−])?(?P<number>\d+(?:\.\d+)?)(?:\s*(?P<unit>°\s*[cC]|%|(?:kg|ml|mm|cm|g|l)(?![a-zA-Z])))?", re.IGNORECASE)
_WORD = re.compile(r"[a-zA-Z]+")


def prepare_speech(text: str, locale: str) -> list[str]:
    """Return short phrases while keeping acronyms and exact numeric values audible."""
    digits = _DIGITS[locale].split()
    letters = dict(zip("abcdefghijklmnopqrstuvwxyz", _LETTERS[locale].split(), strict=True))
    terms = dict(zip(_TERM_KEYS, _TERMS[locale], strict=True))

    def quantity(match: re.Match) -> str:
        whole, point, fraction = match["number"].partition(".")
        value = int(whole) if len(whole) <= 2 else -1
        if 10 <= value <= 20:
            number = [_TEN_TO_TWENTY[locale].split()[value - 10]]
        else:
            number = [digits[unicodedata.decimal(character)] for character in whole]
        if point:
            number.extend([terms["."]] + [digits[unicodedata.decimal(character)] for character in fraction])
        if match["sign"]:
            number.insert(0, terms["negative"])
        if match["unit"]:
            unit = re.sub(r"\s+", "", match["unit"]).lower()
            number.append(terms[unit])
        return " " + " ".join(number) + " "

    phrases = []
    text = unicodedata.normalize("NFC", text)
    for phrase in re.split(r"\n+|(?<=[.!?।॥;])\s+", text):
        phrase = re.sub(r"(?<=\d)\s*[-–—]\s*(?=\d)", f' {terms["range"]} ', phrase)
        phrase = _QUANTITY.sub(quantity, phrase)
        phrase = _WORD.sub(
            lambda match: terms.get(match[0].lower()) or " ".join(letters[character] for character in match[0].lower()),
            phrase,
        )
        phrase = phrase.replace("/", f' {terms["/"]} ')
        phrase = "".join(character if unicodedata.category(character)[0] in "LMN" else " " for character in phrase)
        phrase = " ".join(phrase.split())
        phrases.extend(wrap(phrase, 170, break_long_words=False, break_on_hyphens=False))
    return phrases
