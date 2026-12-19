
# Telugu-English slang detection with severity levels

SLANG_WORDS = {
    # English slang
    "idiot": "Medium",
    "stupid": "Medium",
    "loser": "Medium",
    "fool": "Low",
    "useless": "Medium",
    "moron": "Medium",
    "dumb": "Low",

    # Telugu slang (Roman script)
    "pichi": "Low",
    "vedhava": "Medium",
    "erripappa": "Medium",
    "lanja": "High",
    "donga": "Low",
    "daridram": "Low",
}


def detect_slang(message):
    if not message:
        return []

    words = message.lower().split()

    detected = []

    for word in words:
        clean_word = word.strip(".,!?;:()[]{}")

        if clean_word in SLANG_WORDS:
            detected.append(clean_word)

    return sorted(set(detected))


def get_slang_severity(detected_slang):
    """
    Return the highest severity among detected slang words.
    """

    severity_order = {
        "Low": 1,
        "Medium": 2,
        "High": 3
    }

    highest_severity = "Low"

    for word in detected_slang:
        severity = SLANG_WORDS.get(word, "Low")

        if severity_order[severity] > severity_order[highest_severity]:
            highest_severity = severity

    return highest_severity
