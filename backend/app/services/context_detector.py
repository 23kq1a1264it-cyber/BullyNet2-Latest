
import re

NEGATION_WORDS = {
    "not",
    "never",
    "no",
    "isn't",
    "aren't",
    "wasn't",
    "weren't",
    "don't",
    "doesn't",
    "didn't",
    "cannot",
    "can't",
    "won't"
}


def is_negated_context(message, slang_words):
    """
    Basic rule-based negation detection.
    Checks whether a negation word occurs
    immediately before a detected slang keyword.
    """

    if not message or not slang_words:
        return False

    words = re.findall(r"[a-zA-Z']+", message.lower())

    for index, word in enumerate(words):

        if word in slang_words:

            # Check the previous three words
            start = max(0, index - 3)
            previous_words = words[start:index]

            if any(
                negation in previous_words
                for negation in NEGATION_WORDS
            ):
                return True

    return False
