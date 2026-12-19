
from transformers import pipeline

from app.services.slang_detector import (
    detect_slang,
    get_slang_severity
)

from app.services.language_detector import (
    detect_message_language
)

from app.services.context_detector import (
    is_negated_context
)


# Load AI model only once
classifier = None


def load_model():
    global classifier

    if classifier is None:
        classifier = pipeline(
            "text-classification",
            model="unitary/toxic-bert",
            function_to_apply="sigmoid",
            top_k=None,
            device=-1
        )

    return classifier


def calculate_severity(
    category,
    risk_level,
    threat,
    severe,
    toxicity,
    insult,
    identity_hate,
    slang_severity,
    negated_context
):
    """
    Calculate an additional severity score and explanation.
    This is a rule-based estimate, not a calibrated probability.
    """

    reasons = []

    severity_score = max(
        toxicity,
        insult,
        threat,
        severe,
        identity_hate
    ) * 100

    if threat >= 0.80:
        reasons.append("High threat indicator detected")

    if severe >= 0.85:
        reasons.append("Severe toxicity indicator detected")

    if identity_hate >= 0.65:
        reasons.append("Identity hate indicator detected")

    if insult >= 0.65:
        reasons.append("Strong insult indicator detected")

    if slang_severity == "High" and not negated_context:
        severity_score = max(severity_score, 65)
        reasons.append("High-severity slang detected")

    elif slang_severity == "Medium" and not negated_context:
        severity_score = max(severity_score, 35)
        reasons.append("Medium-severity slang detected")

    severity_score = round(min(severity_score, 100), 2)

    if category == "Severe Cyberbullying":
        severity_label = "Critical"
        reasons.append("Message classified as severe cyberbullying")

    elif risk_level == "High":
        severity_label = "High"

        if not reasons:
            reasons.append("Multiple or strong harmful indicators detected")

    elif risk_level == "Medium":
        severity_label = "Moderate"

        if not reasons:
            reasons.append("Potentially offensive content detected")

    else:
        severity_label = "Low"
        reasons.append("No strong harmful indicators detected")

    if negated_context:
        reasons.append("Possible negated context detected; human review recommended")

    return {
        "severity_score": severity_score,
        "severity_label": severity_label,
        "severity_reasons": reasons
    }


def analyze_message(message):

    if not message or not message.strip():
        raise ValueError("Message cannot be empty")

    message = message.strip()

    # Step 1: Detect language
    detected_language = detect_message_language(message)

    # Step 2: Detect slang keywords
    detected_slang = detect_slang(message)

    # Step 3: Detect possible negation
    negated_context = is_negated_context(
        message,
        detected_slang
    )

    # Step 4: Detect slang severity
    slang_severity = (
        get_slang_severity(detected_slang)
        if detected_slang else "None"
    )

    # Ignore slang rule when negation is detected
    if negated_context:
        detected_slang = []
        slang_severity = "None"

    # Step 5: Load AI model
    model = load_model()

    predictions = model(message[:512])
    scores = predictions[0]

    score_map = {
        item["label"].lower(): float(item["score"])
        for item in scores
    }

    # Step 6: Extract AI scores
    toxicity = score_map.get("toxic", 0.0)
    severe = score_map.get("severe_toxic", 0.0)
    threat = score_map.get("threat", 0.0)
    insult = score_map.get("insult", 0.0)
    obscene = score_map.get("obscene", 0.0)
    identity_hate = score_map.get("identity_hate", 0.0)

    # Step 7: Calculate AI risk score
    model_risk_score = max(
        toxicity,
        severe,
        threat,
        insult,
        obscene,
        identity_hate
    )

    model_score = max(
        score_map.values(),
        default=0.0
    )

    risk_score = model_risk_score

    # Step 8: Context-aware AI classification
    if threat >= 0.80 or severe >= 0.85:

        category = "Severe Cyberbullying"
        risk_level = "High"

    elif negated_context:

        if model_risk_score >= 0.35:
            category = "Offensive"
            risk_level = "Medium"
        else:
            category = "Safe"
            risk_level = "Low"

    elif identity_hate >= 0.65 or (
        toxicity >= 0.65 and insult >= 0.65
    ):

        category = "Cyberbullying"
        risk_level = "High"

    elif model_risk_score >= 0.35:

        category = "Offensive"
        risk_level = "Medium"

    else:

        category = "Safe"
        risk_level = "Low"

    # Step 9: Combine AI result with slang severity
    rule_based_flag = False

    if not negated_context:

        if slang_severity == "High":

            if category != "Severe Cyberbullying":
                category = "Cyberbullying"

            risk_level = "High"
            risk_score = max(risk_score, 0.65)
            rule_based_flag = True

        elif slang_severity == "Medium":

            if risk_level == "Low":
                category = "Offensive"
                risk_level = "Medium"

            risk_score = max(risk_score, 0.35)
            rule_based_flag = True

    # Step 10: Calculate additional severity analysis
    severity = calculate_severity(
        category=category,
        risk_level=risk_level,
        threat=threat,
        severe=severe,
        toxicity=toxicity,
        insult=insult,
        identity_hate=identity_hate,
        slang_severity=slang_severity,
        negated_context=negated_context
    )

    # Step 11: Generate explanation
    explanation = (
        f"Final classification: {category}. "
        f"Language: {detected_language}. "
        f"Toxicity: {toxicity:.2f}, "
        f"Threat: {threat:.2f}, "
        f"Insult: {insult:.2f}. "
        f"Slang severity: {slang_severity}. "
        f"Severity: {severity['severity_label']} "
        f"({severity['severity_score']}/100). "
        "This automated result may require human review."
    )

    if detected_slang:
        explanation += (
            " Detected slang keywords: "
            f"{', '.join(detected_slang)}."
        )

    if rule_based_flag:
        explanation += (
            " The final risk category was adjusted "
            "using slang severity rules."
        )

    if negated_context:
        explanation += (
            " Possible negation detected near a slang keyword. "
            "The result requires human review."
        )

    if detected_language in ("Telugu", "Unknown"):
        explanation += (
            " Warning: Toxicity scores may be unreliable "
            "for this language because the current model "
            "is primarily English-trained."
        )

    # Step 12: Return analysis result
    return {
        "risk_level": risk_level,
        "category": category,
        "severity_score": severity["severity_score"],
        "severity_label": severity["severity_label"],
        "severity_reasons": severity["severity_reasons"],
        "language": detected_language,
        "detected_slang": detected_slang,
        "slang_severity": slang_severity,
        "negated_context": negated_context,
        "rule_based_flag": rule_based_flag,
        "risk_score": round(risk_score * 100, 2),
        "model_risk_score": round(model_risk_score * 100, 2),
        "confidence": round(model_score * 100, 2),
        "explanation": explanation,
        "scores": score_map
    }
