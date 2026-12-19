import math
import re
from datetime import datetime, timedelta, timezone

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from sqlalchemy.exc import IntegrityError
from werkzeug.exceptions import RequestEntityTooLarge

from app import db
from app.models.message import Message
from app.routes.analyzer import process_message


automatic_detection_bp = Blueprint(
    "automatic_detection",
    __name__,
    url_prefix="/api/automatic-detection"
)

SUPPORTED_PLATFORMS = frozenset({
    "whatsapp_web",
    "instagram_web",
    "telegram_web"
})
EVENT_ID_PATTERN = re.compile(r"[A-Za-z0-9._:-]{1,128}\Z")
MAX_REQUEST_BODY_BYTES = 32 * 1024


def _is_finite_number(value):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def _result_from_message(message):
    return {
        "risk_level": message.risk_level,
        "category": message.detection_category,
        "risk_score": message.risk_score,
        "confidence": message.confidence_score,
        "explanation": message.explanation or "",
        "recommendation": message.recommendation or ""
    }


def _duplicate_response(message):
    return jsonify({
        "message": "Automatic analysis was already saved.",
        "record_id": message.id,
        "duplicate": True,
        "result": _result_from_message(message)
    }), 200


@automatic_detection_bp.route("/analyze", methods=["POST"])
@jwt_required()
def analyze_automatic_message():
    request.max_content_length = MAX_REQUEST_BODY_BYTES
    if (
        request.content_length is not None
        and request.content_length > MAX_REQUEST_BODY_BYTES
    ):
        return jsonify({"error": "Request body is too large."}), 413

    try:
        data = request.get_json(silent=True)
    except RequestEntityTooLarge:
        return jsonify({"error": "Request body is too large."}), 413

    if not isinstance(data, dict):
        return jsonify({"error": "A JSON request body is required."}), 400

    message_text = data.get("message")
    if not isinstance(message_text, str):
        return jsonify({"error": "Message must be a string."}), 400

    message_text = message_text.strip()
    if not message_text:
        return jsonify({"error": "Please enter a message to analyze."}), 400

    if len(message_text) > 5000:
        return jsonify({
            "error": "Message cannot exceed 5000 characters."
        }), 400

    platform = data.get("platform")
    if not isinstance(platform, str):
        return jsonify({"error": "A supported platform is required."}), 400

    platform = platform.strip().lower()
    if platform not in SUPPORTED_PLATFORMS:
        return jsonify({"error": "Unsupported platform."}), 400

    event_id = data.get("event_id")
    if (
        not isinstance(event_id, str)
        or not EVENT_ID_PATTERN.fullmatch(event_id)
    ):
        return jsonify({"error": "A valid event_id is required."}), 400

    try:
        user_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid authenticated user."}), 401

    existing = Message.query.filter_by(
        user_id=user_id,
        platform=platform,
        source_event_id=event_id
    ).first()

    if existing:
        if existing.message_text != message_text:
            return jsonify({
                "error": "event_id was already used for a different message."
            }), 409
        return _duplicate_response(existing)

    max_requests = current_app.config.get(
        "AUTOMATIC_DETECTION_REQUESTS_PER_MINUTE",
        30
    )
    if not isinstance(max_requests, int) or max_requests < 1:
        current_app.logger.error(
            "Invalid automatic-detection request limit configuration."
        )
        return jsonify({"error": "Automatic detection is unavailable."}), 503

    cutoff = (
        datetime.now(timezone.utc) - timedelta(minutes=1)
    ).replace(tzinfo=None)
    recent_requests = Message.query.filter(
        Message.user_id == user_id,
        Message.platform.in_(SUPPORTED_PLATFORMS),
        Message.created_at >= cutoff
    ).count()

    if recent_requests >= max_requests:
        return jsonify({
            "error": "Automatic analysis request limit reached. Try again shortly."
        }), 429, {"Retry-After": "60"}

    try:
        result = process_message(message_text)
    except ValueError as error:
        return jsonify({"error": str(error)}), 400
    except Exception:
        current_app.logger.exception("Automatic detection analysis failed.")
        return jsonify({"error": "Automatic message analysis failed."}), 500

    if (
        not isinstance(result, dict)
        or not isinstance(result.get("risk_level"), str)
        or not isinstance(result.get("category"), str)
        or not _is_finite_number(result.get("risk_score"))
        or not _is_finite_number(result.get("confidence"))
        or not isinstance(result.get("explanation"), str)
        or not isinstance(result.get("recommendation"), str)
    ):
        current_app.logger.error(
            "Automatic detection analyzer returned an invalid result."
        )
        return jsonify({"error": "Analyzer returned an invalid result."}), 502

    record = Message(
        user_id=user_id,
        platform=platform,
        source_event_id=event_id,
        message_text=message_text,
        risk_level=result["risk_level"],
        risk_score=float(result["risk_score"]),
        confidence_score=float(result["confidence"]),
        detection_category=result["category"],
        explanation=result["explanation"],
        recommendation=result["recommendation"]
    )
    db.session.add(record)

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        existing = Message.query.filter_by(
            user_id=user_id,
            platform=platform,
            source_event_id=event_id
        ).first()
        if existing:
            if existing.message_text != message_text:
                return jsonify({
                    "error": "event_id was already used for a different message."
                }), 409
            return _duplicate_response(existing)

        current_app.logger.exception(
            "Automatic detection record violated a database constraint."
        )
        return jsonify({"error": "Unable to save automatic analysis."}), 500
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Automatic detection persistence failed.")
        return jsonify({"error": "Unable to save automatic analysis."}), 500

    return jsonify({
        "message": "Automatic analysis saved successfully.",
        "record_id": record.id,
        "duplicate": False,
        "result": _result_from_message(record)
    }), 201
