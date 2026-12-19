
import re

# Common Roman Telugu words
TELUGU_WORDS = {
    "nenu", "nuvvu", "meeru", "memu", "manam",
    "ela", "unnav", "unnaru", "unnanu", "unnam",
    "bagunnanu", "bagunnava", "bagundi", "bagunna",
    "ledu", "undi", "unnadi", "enti", "enduku",
    "em", "evaru", "ekkada", "eppudu", "elaa",
    "naaku", "neeku", "mana", "nee", "naa",
    "cheppu", "cheyyi", "chesava", "chesanu",
    "vastanu", "vellu", "ra", "randi", "po",
    "pichi", "vedhava", "erripappa", "donga",
    "avunu", "kaadu", "kadu", "sare", "chala",
    "kavali", "vaddu", "ledu", "aithe", "kani"
}


def detect_message_language(message):
    if not message or not message.strip():
        return "Unknown"

    # Telugu Unicode detection
    if any("\u0c00" <= char <= "\u0c7f" for char in message):
        return "Telugu"

    # Extract words from Roman text
    words = set(re.findall(r"[a-zA-Z]+", message.lower()))

    # Count recognized Roman Telugu words
    telugu_matches = words.intersection(TELUGU_WORDS)

    if len(telugu_matches) >= 1:
        return "Telugu"

    if words:
        return "English"

    return "Unknown"
