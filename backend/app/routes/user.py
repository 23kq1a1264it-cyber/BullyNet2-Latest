
from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required, get_jwt_identity
from werkzeug.security import generate_password_hash, check_password_hash

from app import db
from app.models.user import User

user_bp = Blueprint("user", __name__, url_prefix="/api/user")


@user_bp.route("/profile", methods=["GET"])
@jwt_required()
def profile():
    user_id = get_jwt_identity()
    user = db.session.get(User, int(user_id))

    if not user:
        return jsonify({"error": "User not found"}), 404

    return jsonify({
        "message": "Profile fetched successfully",
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "username": user.username
        }
    }), 200


@user_bp.route("/profile", methods=["PUT"])
@jwt_required()
def update_profile():
    user_id = get_jwt_identity()
    user = db.session.get(User, int(user_id))

    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}

    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()

    if not full_name or not email:
        return jsonify({
            "error": "Full name and email are required"
        }), 400

    if len(full_name) > 120 or len(email) > 150:
        return jsonify({"error": "Input is too long"}), 400

    existing_email = User.query.filter(
        User.email == email,
        User.id != user.id
    ).first()

    if existing_email:
        return jsonify({"error": "Email already exists"}), 409

    user.full_name = full_name
    user.email = email

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Profile update failed"}), 500

    return jsonify({
        "message": "Profile updated successfully",
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "username": user.username
        }
    }), 200


# CHANGE PASSWORD
@user_bp.route("/change-password", methods=["POST"])
@jwt_required()
def change_password():
    user_id = get_jwt_identity()
    user = db.session.get(User, int(user_id))

    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}

    current_password = data.get("current_password") or ""
    new_password = data.get("new_password") or ""
    confirm_password = data.get("confirm_password") or ""

    if not current_password or not new_password or not confirm_password:
        return jsonify({
            "error": "All password fields are required"
        }), 400

    if not check_password_hash(user.password_hash, current_password):
        return jsonify({
            "error": "Current password is incorrect"
        }), 400

    if len(new_password) < 8:
        return jsonify({
            "error": "New password must contain at least 8 characters"
        }), 400

    if new_password != confirm_password:
        return jsonify({
            "error": "New password and confirmation do not match"
        }), 400

    if check_password_hash(user.password_hash, new_password):
        return jsonify({
            "error": "New password must be different from current password"
        }), 400

    try:
        user.password_hash = generate_password_hash(new_password)
        db.session.commit()

        return jsonify({
            "message": "Password changed successfully"
        }), 200

    except Exception:
        db.session.rollback()
        return jsonify({
            "error": "Password change failed"
        }), 500
