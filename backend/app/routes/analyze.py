
from datetime import datetime, timedelta

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity

from sqlalchemy import or_

from app import db
from app.models.message import Message
from app.models.notification import Notification
from app.services.analyzer import analyze_message


analyze_bp = Blueprint(
    "analyze",
    __name__,
    url_prefix="/api/analyze"
)


@analyze_bp.route("/", methods=["POST"])
@jwt_required()
def analyze():

    data = request.get_json(silent=True) or {}

    message_text = (data.get("message") or "").strip()

    if not message_text:
        return jsonify({
            "error": "Please enter a message"
        }), 400

    if len(message_text) > 5000:
        return jsonify({
            "error": "Message cannot exceed 5000 characters"
        }), 400

    user_id = int(get_jwt_identity())

    # Step 1: AI message analysis
    result = analyze_message(message_text)

    # Step 2: Check previous harmful messages
    cutoff_time = datetime.utcnow() - timedelta(hours=24)

    previous_harmful_count = Message.query.filter(
        Message.user_id == user_id,
        Message.created_at >= cutoff_time,
        or_(
            Message.risk_level.in_(["High", "Severe"]),
            Message.detection_category.in_([
                "Cyberbullying",
                "Severe Cyberbullying"
            ])
        )
    ).count()

    current_risk = str(result["risk_level"]).lower()
    current_category = str(result["category"]).lower()

    current_is_harmful = (
        current_risk in ["high", "severe"]
        or current_category in [
            "cyberbullying",
            "severe cyberbullying"
        ]
    )

    # Include the current message in the count
    total_harmful_count = (
        previous_harmful_count
        + (1 if current_is_harmful else 0)
    )

    repeated_harassment = (
        current_is_harmful
        and total_harmful_count >= 3
    )

    # Step 3: Save message
    new_message = Message(
        user_id=user_id,
        message_text=message_text,
        platform="Manual",
        risk_level=result["risk_level"],
        risk_score=result["risk_score"],
        detection_category=result["category"],
        explanation=result["explanation"]
    )

    db.session.add(new_message)
    db.session.flush()

    # Step 4: Add repeated harassment information
    if repeated_harassment:
        result["repeated_harassment"] = True
        result["repeated_harmful_count"] = total_harmful_count

        result["explanation"] += (
            f" Repeated harassment warning: "
            f"{total_harmful_count} potentially harmful messages "
            "were detected from this account within 24 hours. "
            "Human review is recommended."
        )
    else:
        result["repeated_harassment"] = False
        result["repeated_harmful_count"] = total_harmful_count

    # Step 5: Create notification
    if current_is_harmful:

        notification_content = (
            "Warning! A potentially harmful message was detected. "
            "Please review the analysis."
        )

        if repeated_harassment:
            notification_content = (
                "Repeated Harassment Alert! Multiple potentially "
                "harmful messages were detected from this account "
                "within 24 hours."
            )

        notification = Notification(
            user_id=user_id,
            message_id=new_message.id,
            notification_type=(
                "Repeated Harassment Alert"
                if repeated_harassment
                else "High Risk Alert"
            ),
            content=notification_content,
            status="unread"
        )

        db.session.add(notification)

    # Step 6: Save database changes
    db.session.commit()

    return jsonify({
        "message": "Message analyzed successfully",
        "analysis": result,
        "record_id": new_message.id
    }), 200
