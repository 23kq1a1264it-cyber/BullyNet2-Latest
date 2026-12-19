
from datetime import datetime

from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required, get_jwt_identity

from app import db
from app.models.report import Report
from app.models.user import User
from app.models.message import Message


reports_bp = Blueprint(
    "reports",
    __name__,
    url_prefix="/api/reports"
)


# SUBMIT REPORT
@reports_bp.route("/", methods=["POST"])
@jwt_required()
def submit_report():

    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)

    if not user:
        return jsonify({"error": "User not found"}), 404

    if user.is_blocked:
        return jsonify({"error": "Your account is blocked"}), 403

    data = request.get_json(silent=True) or {}

    reported_text = (data.get("reported_text") or "").strip()
    reason = (data.get("reason") or "").strip()
    description = (data.get("description") or "").strip()
    message_id = data.get("message_id")

    if not reported_text or not reason:
        return jsonify({
            "error": "Reported text and reason are required"
        }), 400

    if len(reported_text) > 10000:
        return jsonify({
            "error": "Reported text is too long"
        }), 400

    if len(reason) > 150:
        return jsonify({
            "error": "Reason is too long"
        }), 400

    if message_id is not None:
        message = db.session.get(Message, message_id)

        if not message or message.user_id != user_id:
            return jsonify({
                "error": "Invalid message reference"
            }), 400

    report = Report(
        user_id=user_id,
        message_id=message_id,
        reported_text=reported_text,
        reason=reason,
        description=description,
        status="Pending"
    )

    db.session.add(report)
    db.session.commit()

    return jsonify({
        "message": "Report submitted successfully",
        "report": {
            "id": report.id,
            "reported_text": report.reported_text,
            "reason": report.reason,
            "status": report.status,
            "created_at": report.created_at.isoformat()
        }
    }), 201


# GET MY REPORTS
@reports_bp.route("/my", methods=["GET"])
@jwt_required()
def get_my_reports():

    user_id = int(get_jwt_identity())

    reports = Report.query.filter_by(
        user_id=user_id
    ).order_by(Report.created_at.desc()).all()

    return jsonify({
        "total_reports": len(reports),
        "reports": [
            {
                "id": report.id,
                "reported_text": report.reported_text,
                "reason": report.reason,
                "description": report.description,
                "status": report.status,
                "admin_note": report.admin_note,
                "created_at": (
                    report.created_at.isoformat()
                    if report.created_at else None
                )
            }
            for report in reports
        ]
    }), 200


# ADMIN: GET ALL REPORTS
@reports_bp.route("/admin", methods=["GET"])
@jwt_required()
def get_all_reports():

    user_id = int(get_jwt_identity())
    admin = db.session.get(User, user_id)

    if not admin or not admin.is_admin:
        return jsonify({"error": "Admin access required"}), 403

    reports = Report.query.order_by(
        Report.created_at.desc()
    ).all()

    return jsonify({
        "total_reports": len(reports),
        "reports": [
            {
                "id": report.id,
                "user_id": report.user_id,
                "message_id": report.message_id,
                "reported_text": report.reported_text,
                "reason": report.reason,
                "description": report.description,
                "status": report.status,
                "admin_note": report.admin_note,
                "created_at": (
                    report.created_at.isoformat()
                    if report.created_at else None
                ),
                "reviewed_at": (
                    report.reviewed_at.isoformat()
                    if report.reviewed_at else None
                )
            }
            for report in reports
        ]
    }), 200


# ADMIN: UPDATE REPORT STATUS
@reports_bp.route("/admin/<int:report_id>", methods=["PATCH"])
@jwt_required()
def update_report_status(report_id):

    user_id = int(get_jwt_identity())
    admin = db.session.get(User, user_id)

    if not admin or not admin.is_admin:
        return jsonify({"error": "Admin access required"}), 403

    report = db.session.get(Report, report_id)

    if not report:
        return jsonify({"error": "Report not found"}), 404

    data = request.get_json(silent=True) or {}

    status = data.get("status")
    admin_note = data.get("admin_note", report.admin_note)

    allowed_statuses = [
        "Pending",
        "Reviewing",
        "Resolved"
    ]

    if status not in allowed_statuses:
        return jsonify({
            "error": "Invalid status. Use Pending, Reviewing or Resolved."
        }), 400

    if not isinstance(admin_note, str):
        return jsonify({
            "error": "Admin note must be text"
        }), 400

    if len(admin_note) > 5000:
        return jsonify({
            "error": "Admin note is too long"
        }), 400

    report.status = status
    report.admin_note = admin_note.strip()

    report.reviewed_at = (
        datetime.utcnow()
        if status == "Resolved"
        else None
    )

    db.session.commit()

    return jsonify({
        "message": "Report updated successfully",
        "report_id": report.id,
        "status": report.status,
        "admin_note": report.admin_note
    }), 200
