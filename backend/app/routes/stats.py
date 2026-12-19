from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy import func

from app.models.message import Message

stats_bp = Blueprint(
    "stats",
    __name__,
    url_prefix="/api/stats"
)


@stats_bp.route("/", methods=["GET"])
@jwt_required()
def get_stats():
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

    return jsonify({
        "total_messages": total,
        "high_risk": high,
        "medium_risk": medium,
        "low_risk": low
    }), 200