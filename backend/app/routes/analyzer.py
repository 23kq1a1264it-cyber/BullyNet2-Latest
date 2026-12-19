
from datetime import datetime, timedelta

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity

from app.services.analyzer import analyze_message
from app.services.ai_explainer import (
    generate_explanation,
    generate_recommendation
)
from app.models.message import Message
from app import db


analyzer_bp = Blueprint(
    "analyzer",
    __name__,
    url_prefix="/api/analyzer"
)


def process_message(message_text):
    """Run AI detection and generate safety guidance."""

    result = analyze_message(message_text)

    try:
        explanation = generate_explanation(
            message_text,
            result["category"],
            result["risk_level"]
        )

        if explanation:
            result["explanation"] = explanation

    except Exception as error:
        print("AI Explanation Error:", error)

    try:
        result["recommendation"] = generate_recommendation(
            result["category"],
            result["risk_level"]
        )

    except Exception as error:
        print("Recommendation Error:", error)

        result["recommendation"] = (
            "Review this message carefully. "
            "Avoid responding to harmful content and seek help if needed."
        )

    return result


def detect_repeated_harassment(user_id, result):
    """
    Check repeated harmful analyses by the same account
    within the previous 24 hours.
    """

    category = result.get("category", "")
    risk_level = result.get("risk_level", "")

    harmful_categories = [
        "Offensive",
        "Cyberbullying",
        "Severe Cyberbullying"
    ]

    current_is_harmful = (
        risk_level in ["Medium", "High"]
        or category in harmful_categories
    )

    if not current_is_harmful:
        return {
            "repeated_harassment": False,
            "repeated_harassment_count": 0,
            "repeated_harassment_window_hours": 24
        }

    cutoff_time = datetime.utcnow() - timedelta(hours=24)

    previous_harmful_count = Message.query.filter(
        Message.user_id == user_id,
        Message.created_at >= cutoff_time,
        db.or_(
            Message.risk_level.in_(["Medium", "High"]),
            Message.detection_category.in_(harmful_categories)
        )
    ).count()

    # Include the current message in the total
    total_harmful_count = previous_harmful_count + 1

    repeated = total_harmful_count >= 3

    return {
        "repeated_harassment": repeated,
        "repeated_harassment_count": total_harmful_count,
        "repeated_harassment_window_hours": 24
    }


# AUTOMATIC LIVE DETECTION - DOES NOT SAVE TO DATABASE
@analyzer_bp.route("/preview", methods=["POST"])
@jwt_required()
def preview():

    data = request.get_json(silent=True) or {}
    message_text = (data.get("message") or "").strip()

    if not message_text:
        return jsonify({
            "error": "Please enter a message to analyze"
        }), 400

    if len(message_text) > 5000:
        return jsonify({
            "error": "Message cannot exceed 5000 characters"
        }), 400

    try:
        result = process_message(message_text)

        return jsonify({
            "message": "Automatic detection completed",
            "result": result
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception as error:
        print("Preview Analysis Error:", error)

        return jsonify({
            "error": "Automatic AI detection failed"
        }), 500


# MANUAL ANALYSIS - SAVES TO DATABASE
@analyzer_bp.route("/analyze", methods=["POST"])
@jwt_required()
def analyze():

    data = request.get_json(silent=True) or {}
    message_text = (data.get("message") or "").strip()

    if not message_text:
        return jsonify({
            "error": "Please enter a message to analyze"
        }), 400

    if len(message_text) > 5000:
        return jsonify({
            "error": "Message cannot exceed 5000 characters"
        }), 400

    try:
        result = process_message(message_text)

        user_id = int(get_jwt_identity())

        # Check repeated harmful analyses before saving current report
        repeated_result = detect_repeated_harassment(
            user_id,
            result
        )

        result.update(repeated_result)

        if result["repeated_harassment"]:
            result["explanation"] += (
                f" Repeated harmful activity detected: "
                f"{result['repeated_harassment_count']} harmful "
                f"analyses within 24 hours. Human review is recommended."
            )

            result["recommendation"] = (
                "Repeated harmful content has been detected in this "
                "account's analysis history. Review the messages, "
                "preserve relevant evidence, and seek human support "
                "if necessary."
            )

        report = Message(
            user_id=user_id,
            platform="Manual",
            message_text=message_text,
            risk_level=result["risk_level"],
            risk_score=result["risk_score"],
            confidence_score=result["confidence"],
            detection_category=result["category"],
            explanation=result.get("explanation", "")
        )

        db.session.add(report)
        db.session.commit()

        return jsonify({
            "message": "Analysis completed successfully",
            "report_id": report.id,
            "result": result
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception as error:
        db.session.rollback()
        print("Analysis Error:", error)

        return jsonify({
            "error": "AI analysis failed",
            "details": str(error)
        }), 500
