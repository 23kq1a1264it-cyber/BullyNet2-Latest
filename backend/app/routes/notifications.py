from app import db
from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.models.notification import Notification

notification_bp = Blueprint(
    "notifications",
    __name__,
    url_prefix="/api/notifications"
)


@notification_bp.route("/", methods=["GET"])
@jwt_required()
def get_notifications():

    user_id = int(get_jwt_identity())

    notifications = Notification.query.filter_by(
        user_id=user_id
    ).order_by(
        Notification.created_at.desc()
    ).all()

    result = []

    for notification in notifications:
        result.append({
            "id": notification.id,
            "message_id": notification.message_id,
            "type": notification.notification_type,
            "content": notification.content,
            "status": notification.status,
            "created_at": notification.created_at.isoformat()
        })

    return jsonify({
        "message": "Notifications fetched successfully",
        "total_notifications": len(result),
        "notifications": result
    }), 200

@notification_bp.route("/<int:notification_id>/read", methods=["PUT"])
@jwt_required()
def mark_notification_read(notification_id):

    user_id = int(get_jwt_identity())

    notification = Notification.query.filter_by(
        id=notification_id,
        user_id=user_id
    ).first()

    if not notification:
        return jsonify({
            "error": "Notification not found"
        }), 404

    notification.status = "read"
    db.session.commit()

    return jsonify({
        "message": "Notification marked as read successfully"
    }), 200
