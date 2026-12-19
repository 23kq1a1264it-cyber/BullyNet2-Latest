
from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func, case

from app.models.user import User
from app.models.message import Message
from app.models.report import Report
from app import db


admin_bp = Blueprint(
    "admin",
    __name__,
    url_prefix="/api/admin"
)


def get_current_admin():
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)

    if not user or not user.is_admin:
        return None

    return user


# GET ALL USERS
@admin_bp.route("/users", methods=["GET"])
@jwt_required()
def get_users():

    current_admin = get_current_admin()

    if not current_admin:
        return jsonify({"error": "Admin access required"}), 403

    users = User.query.order_by(User.created_at.desc()).all()

    return jsonify({
        "total_users": len(users),
        "users": [
            {
                "id": user.id,
                "full_name": user.full_name,
                "email": user.email,
                "username": user.username,
                "is_admin": user.is_admin,
                "is_blocked": user.is_blocked,
                "created_at": (
                    user.created_at.isoformat()
                    if user.created_at else None
                )
            }
            for user in users
        ]
    }), 200


# ADMIN ANALYTICS
@admin_bp.route("/analytics", methods=["GET"])
@jwt_required()
def get_admin_analytics():

    current_admin = get_current_admin()

    if not current_admin:
        return jsonify({"error": "Admin access required"}), 403

    try:
        # USER STATISTICS
        total_users = User.query.count()
        admin_users = User.query.filter_by(is_admin=True).count()
        regular_users = User.query.filter_by(is_admin=False).count()
        blocked_users = User.query.filter_by(is_blocked=True).count()

        # MESSAGE STATISTICS
        total_messages = Message.query.count()

        risk_rows = (
            db.session.query(
                Message.risk_level,
                func.count(Message.id)
            )
            .group_by(Message.risk_level)
            .all()
        )

        risk_distribution = {
            "High": 0,
            "Medium": 0,
            "Low": 0
        }

        for risk_level, count in risk_rows:
            if risk_level:
                key = risk_level.capitalize()
                if key in risk_distribution:
                    risk_distribution[key] = count

        # CATEGORY STATISTICS
        category_rows = (
            db.session.query(
                Message.detection_category,
                func.count(Message.id)
            )
            .group_by(Message.detection_category)
            .all()
        )

        category_distribution = {}

        for category, count in category_rows:
            if category:
                category_distribution[category] = count

        cyberbullying_detections = sum(
            count
            for category, count in category_distribution.items()
            if category.lower() in [
                "cyberbullying",
                "severe cyberbullying"
            ]
        )

        # REPORT STATISTICS
        total_reports = Report.query.count()

        pending_reports = Report.query.filter(
            func.lower(Report.status) == "pending"
        ).count()

        reviewing_reports = Report.query.filter(
            func.lower(Report.status) == "reviewing"
        ).count()

        resolved_reports = Report.query.filter(
            func.lower(Report.status) == "resolved"
        ).count()

        # RECENT MESSAGE ACTIVITY
        recent_messages = (
            Message.query
            .order_by(Message.created_at.desc())
            .limit(5)
            .all()
        )

        message_activity = [
            {
                "type": "Message Analysis",
                "category": message.detection_category or "Unknown",
                "risk_level": message.risk_level or "Unknown",
                "created_at": (
                    message.created_at.isoformat()
                    if message.created_at else None
                )
            }
            for message in recent_messages
        ]

        # RECENT REPORT ACTIVITY
        recent_reports = (
            Report.query
            .order_by(Report.created_at.desc())
            .limit(5)
            .all()
        )

        report_activity = [
            {
                "type": "User Report",
                "category": report.reason,
                "status": report.status,
                "created_at": (
                    report.created_at.isoformat()
                    if report.created_at else None
                )
            }
            for report in recent_reports
        ]

        recent_activity = sorted(
            message_activity + report_activity,
            key=lambda item: item["created_at"] or "",
            reverse=True
        )[:10]

        return jsonify({
            "users": {
                "total": total_users,
                "admins": admin_users,
                "regular": regular_users,
                "blocked": blocked_users
            },
            "messages": {
                "total": total_messages,
                "cyberbullying_detections": cyberbullying_detections,
                "risk_distribution": risk_distribution,
                "category_distribution": category_distribution
            },
            "reports": {
                "total": total_reports,
                "pending": pending_reports,
                "reviewing": reviewing_reports,
                "resolved": resolved_reports
            },
            "recent_activity": recent_activity
        }), 200

    except Exception as error:
        db.session.rollback()

        return jsonify({
            "error": "Unable to load analytics",
            "details": str(error)
        }), 500


# USER ACTIVITY MONITORING
@admin_bp.route("/activity", methods=["GET"])
@jwt_required()
def get_user_activity():

    current_admin = get_current_admin()

    if not current_admin:
        return jsonify({"error": "Admin access required"}), 403

    try:
        # Aggregate message activity per user
        message_stats = (
            db.session.query(
                Message.user_id.label("user_id"),
                func.count(Message.id).label("message_count"),
                func.sum(
                    case(
                        (
                            func.lower(Message.detection_category).in_([
                                "cyberbullying",
                                "severe cyberbullying"
                            ]),
                            1
                        ),
                        else_=0
                    )
                ).label("cyberbullying_count"),
                func.max(Message.created_at).label("last_message_at")
            )
            .group_by(Message.user_id)
            .subquery()
        )

        # Aggregate report activity per user
        report_stats = (
            db.session.query(
                Report.user_id.label("user_id"),
                func.count(Report.id).label("report_count"),
                func.max(Report.created_at).label("last_report_at")
            )
            .group_by(Report.user_id)
            .subquery()
        )

        # Combine user and activity information
        results = (
            db.session.query(
                User,
                message_stats.c.message_count,
                message_stats.c.cyberbullying_count,
                message_stats.c.last_message_at,
                report_stats.c.report_count,
                report_stats.c.last_report_at
            )
            .outerjoin(
                message_stats,
                User.id == message_stats.c.user_id
            )
            .outerjoin(
                report_stats,
                User.id == report_stats.c.user_id
            )
            .order_by(User.created_at.desc())
            .all()
        )

        activity_users = []

        for row in results:
            user = row[0]

            message_count = int(row[1] or 0)
            cyberbullying_count = int(row[2] or 0)
            last_message_at = row[3]

            report_count = int(row[4] or 0)
            last_report_at = row[5]

            activity_dates = [
                date for date in [
                    last_message_at,
                    last_report_at
                ] if date is not None
            ]

            last_activity = (
                max(activity_dates)
                if activity_dates else None
            )

            activity_users.append({
                "user_id": user.id,
                "full_name": user.full_name,
                "username": user.username,
                "email": user.email,
                "is_admin": user.is_admin,
                "is_blocked": user.is_blocked,

                "message_count": message_count,
                "cyberbullying_detections": cyberbullying_count,
                "report_count": report_count,

                "last_activity": (
                    last_activity.isoformat()
                    if last_activity else None
                )
            })

        return jsonify({
            "total_users": len(activity_users),
            "activity": activity_users
        }), 200

    except Exception as error:
        db.session.rollback()

        return jsonify({
            "error": "Unable to load user activity",
            "details": str(error)
        }), 500


# BLOCK OR UNBLOCK USER
@admin_bp.route("/users/<int:user_id>/block", methods=["PATCH"])
@jwt_required()
def toggle_user_block(user_id):

    current_admin = get_current_admin()

    if not current_admin:
        return jsonify({"error": "Admin access required"}), 403

    if current_admin.id == user_id:
        return jsonify({
            "error": "You cannot block your own admin account"
        }), 400

    target_user = db.session.get(User, user_id)

    if not target_user:
        return jsonify({"error": "User not found"}), 404

    if target_user.is_admin:
        return jsonify({
            "error": "Admin accounts cannot be blocked"
        }), 400

    data = request.get_json(silent=True) or {}
    is_blocked = data.get("is_blocked")

    if not isinstance(is_blocked, bool):
        return jsonify({
            "error": "is_blocked must be true or false"
        }), 400

    target_user.is_blocked = is_blocked
    db.session.commit()

    return jsonify({
        "message": (
            "User blocked successfully"
            if is_blocked else "User unblocked successfully"
        ),
        "user_id": target_user.id,
        "is_blocked": target_user.is_blocked
    }), 200


# DELETE USER
@admin_bp.route("/users/<int:user_id>", methods=["DELETE"])
@jwt_required()
def delete_user(user_id):

    current_admin = get_current_admin()

    if not current_admin:
        return jsonify({"error": "Admin access required"}), 403

    if current_admin.id == user_id:
        return jsonify({
            "error": "You cannot delete your own admin account"
        }), 400

    target_user = db.session.get(User, user_id)

    if not target_user:
        return jsonify({"error": "User not found"}), 404

    if target_user.is_admin:
        return jsonify({
            "error": "Admin accounts cannot be deleted"
        }), 400

    try:
        db.session.delete(target_user)
        db.session.commit()

        return jsonify({
            "message": "User deleted successfully",
            "user_id": user_id
        }), 200

    except IntegrityError:
        db.session.rollback()

        return jsonify({
            "error": "Cannot delete this user because related records exist."
        }), 409

    except Exception:
        db.session.rollback()

        return jsonify({
            "error": "An unexpected error occurred while deleting the user."
        }), 500
