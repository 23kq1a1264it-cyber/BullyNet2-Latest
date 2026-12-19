
from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy import func

from app.models.message import Message

analytics_bp = Blueprint(
    "analytics",
    __name__,
    url_prefix="/api/analytics"
)


@analytics_bp.route("/summary", methods=["GET"])
@jwt_required()
def get_summary():
    user_id = int(get_jwt_identity())

    total = Message.query.filter_by(user_id=user_id).count()

    high = Message.query.filter_by(
        user_id=user_id,
        risk_level="High"
    ).count()

    medium = Message.query.filter_by(
        user_id=user_id,
        risk_level="Medium"
    ).count()

    low = Message.query.filter_by(
        user_id=user_id,
        risk_level="Low"
    ).count()

    categories = (
        Message.query
        .with_entities(
            Message.detection_category,
            func.count(Message.id)
        )
        .filter_by(user_id=user_id)
        .group_by(Message.detection_category)
        .all()
    )

    return jsonify({
        "total_messages": total,
        "high_risk": high,
        "medium_risk": medium,
        "low_risk": low,
        "categories": [
            {"category": name, "count": count}
            for name, count in categories
        ]
    }), 200
