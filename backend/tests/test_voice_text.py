"""Regression cases for words previously lost by the voice tokenizer."""

import pytest

from app.services.voice_text import prepare_speech


@pytest.mark.parametrize(("locale", "native", "spoken"), [
    ("te-IN", "నీరు", "ఏడు దశాంశం ఐదు మిల్లీలీటరు"),
    ("hi-IN", "पानी", "सात दशमलव पाँच मिलीलीटर"),
    ("ta-IN", "நீர்", "ஏழு புள்ளி ஐந்து மில்லிலிட்டர்"),
    ("kn-IN", "ನೀರು", "ಏಳು ದಶಮಾಂಶ ಐದು ಮಿಲಿಲೀಟರ್"),
])
def test_quantities_and_units_are_read_in_the_selected_language(locale, native, spoken):
    [phrase] = prepare_speech(f"{native} 7.5 ml", locale)
    assert phrase == f"{native} {spoken}"


def test_native_digits_ranges_and_mixed_words_survive_preparation():
    phrases = prepare_speech("टमाटर: ५–१० kg। NPK और tomato।", "hi-IN")
    assert phrases == ["टमाटर पाँच से दस किलोग्राम", "एन पी के और टमाटर"]


def test_unrecognized_english_words_are_spelled_and_negative_values_keep_the_sign():
    [phrase] = prepare_speech("மண் ABC -2 °C", "ta-IN")
    assert phrase == "மண் ஏ பி சி மைனஸ் இரண்டு டிகிரி செல்சியஸ்"
