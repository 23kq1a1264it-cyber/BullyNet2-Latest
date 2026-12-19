
from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy import func

from app.models.message import Message

dashboard_bp = Blueprint(
    "dashboard",
    __name__,
    url_prefix="/api/dashboard"
)


@dashboard_bp.route("/", methods=["GET"])
@jwt_required()
def get_dashboard():

    user_id = int(get_jwt_identity())

    total_messages = Message.query.filter_by(
        user_id=user_id
    ).count()

    high_risk = Message.query.filter_by(
        user_id=user_id,
        risk_level="High"
    ).count()

    medium_risk = Message.query.filter_by(
        user_id=user_id,
        risk_level="Medium"
    ).count()

    low_risk = Message.query.filter_by(
        user_id=user_id,
        risk_level="Low"
    ).count()

    recent_messages = Message.query.filter_by(
        user_id=user_id
    ).order_by(
        Message.created_at.desc()
    ).limit(5).all()

    recent_activity = []

    for message in recent_messages:
        recent_activity.append({
            "id": message.id,
            "message": message.message_text[:100],
            "category": message.detection_category,
            "risk_level": message.risk_level,
            "risk_score": message.risk_score,
            "created_at": message.created_at.isoformat()
        })

    return jsonify({
        "message": "Dashboard fetched successfully",
        "statistics": {
            "total_messages": total_messages,
            "high_risk": high_risk,
            "medium_risk": medium_risk,
            "low_risk": low_risk
        },
        "recent_activity": recent_activity
    }), 200
