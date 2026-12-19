
from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.models.message import Message

history_bp = Blueprint(
    "history",
    __name__,
    url_prefix="/api/history"
)


@history_bp.route("/", methods=["GET"])
@jwt_required()
def get_history():

    user_id = int(get_jwt_identity())

    messages = Message.query.filter_by(
        user_id=user_id
    ).order_by(
        Message.created_at.desc()
    ).all()

    history = []

    for message in messages:
        history.append({
            "id": message.id,
            "message": message.message_text,
            "platform": message.platform,
            "category": message.detection_category,
            "risk_level": message.risk_level,
            "risk_score": message.risk_score,
            "confidence_score": message.confidence_score,
            "explanation": message.explanation,
            "recommendation": message.recommendation,
            "created_at": message.created_at.isoformat()
        })

    return jsonify({
        "message": "History fetched successfully",
        "total_records": len(history),
        "history": history
    }), 200
