
from transformers import pipeline

explainer = None


def load_explainer():
    global explainer

    if explainer is None:
        explainer = pipeline(
            "text2text-generation",
            model="google/flan-t5-small",
            device=-1
        )

    return explainer


def generate_explanation(message, category, risk_level):
    generator = load_explainer()

    prompt = (
        f"Explain in simple English why this social media message "
        f"may be classified as {category} with {risk_level} risk. "
        f"Message: {message[:300]}. "
        "Give a short explanation."
    )

    result = generator(
        prompt,
        max_new_tokens=100,
        do_sample=False
    )

    return result[0]["generated_text"].strip()


def generate_recommendation(category, risk_level):
    recommendations = {
        "Safe": (
            "The message appears safe. Continue communicating "
            "respectfully and positively."
        ),
        "Offensive": (
            "Avoid replying angrily. Stay calm, set boundaries, "
            "and use respectful communication."
        ),
        "Cyberbullying": (
            "Do not engage with the harmful message. Save evidence, "
            "block the sender, and report the content."
        ),
        "Severe Cyberbullying": (
            "Prioritize your safety. Save evidence, report and block "
            "the sender, and contact a trusted person. If there is "
            "an immediate threat, contact local emergency services."
        )
    }

    return recommendations.get(
        category,
        "Review the message carefully and seek help if needed."
    )
