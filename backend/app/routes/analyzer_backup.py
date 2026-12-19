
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
