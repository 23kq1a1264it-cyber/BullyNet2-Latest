
from flask import Blueprint, request, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from flask_jwt_extended import create_access_token
from itsdangerous import URLSafeTimedSerializer, SignatureExpired, BadSignature
from flask_mail import Message

from app import db, mail
from flask import current_app
from app.models.user import User

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def get_reset_serializer():
    return URLSafeTimedSerializer(
        current_app.config["PASSWORD_RESET_SECRET"],
        salt="bullynet-password-reset"
    )


# USER REGISTRATION
@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}

    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not all([full_name, email, username, password]):
        return jsonify({"error": "All fields are required"}), 400

    if len(password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters"
        }), 400

    existing_user = User.query.filter(
        (User.email == email) | (User.username == username)
    ).first()

    if existing_user:
        return jsonify({
            "error": "Email or username already exists"
        }), 409

    user = User(
        full_name=full_name,
        email=email,
        username=username,
        password_hash=generate_password_hash(password)
    )

    db.session.add(user)
    db.session.commit()

    return jsonify({
        "message": "Registration successful",
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "username": user.username
        }
    }), 201


# USER LOGIN
@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}

    identifier = (data.get("identifier") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return jsonify({
            "error": "Username/email and password required"
        }), 400

    user = User.query.filter(
        (User.email == identifier.lower()) |
        (User.username == identifier)
    ).first()

    if not user or not check_password_hash(
        user.password_hash, password
    ):
        return jsonify({
            "error": "Invalid login credentials"
        }), 401

    # BLOCKED USER PROTECTION
    if user.is_blocked:
        return jsonify({
            "error": (
                "Your account has been blocked by the administrator. "
                "Please contact support."
            )
        }), 403

    token = create_access_token(identity=str(user.id))

    return jsonify({
        "message": "Login successful",
        "access_token": token,
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "username": user.username,
            "is_admin": user.is_admin
        }
    }), 200


# FORGOT PASSWORD
@auth_bp.route("/forgot-password", methods=["POST"])
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()

    if not email:
        return jsonify({"error": "Email is required"}), 400

    user = User.query.filter_by(email=email).first()

    # Same response whether account exists or not
    response = {
        "message": (
            "If an eligible account exists, a password reset link "
            "will be sent to its registered email."
        )
    }

    if not user or user.is_blocked:
        return jsonify(response), 200

    token = get_reset_serializer().dumps({
        "user_id": user.id,
        "password_hash": user.password_hash
    })

    frontend_url = current_app.config.get(
        "FRONTEND_URL",
        "http://localhost:5173"
    ).rstrip("/")

    reset_link = f"{frontend_url}/reset-password?token={token}"

    try:
        message = Message(
            subject="BullyNet 2.0 - Password Reset",
            recipients=[user.email]
        )

        message.body = f"""
Hello {user.full_name},

We received a request to reset your BullyNet 2.0 account password.

Use the link below to reset your password:

{reset_link}

This link expires in 30 minutes.

If you did not request this, please ignore this email.

BullyNet 2.0 Security Team
"""

        mail.send(message)

    except Exception:
        current_app.logger.exception("Password reset email failed")

        return jsonify({
            "error": "Unable to send reset email. Please try again later."
        }), 503

    return jsonify(response), 200


# RESET PASSWORD
@auth_bp.route("/reset-password", methods=["POST"])
def reset_password():
    data = request.get_json(silent=True) or {}

    token = (data.get("token") or "").strip()
    new_password = data.get("new_password") or ""
    confirm_password = data.get("confirm_password") or ""

    if not token or not new_password or not confirm_password:
        return jsonify({
            "error": "All fields are required"
        }), 400

    if len(new_password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters"
        }), 400

    if new_password != confirm_password:
        return jsonify({
            "error": "Passwords do not match"
        }), 400

    try:
        payload = get_reset_serializer().loads(
            token,
            max_age=current_app.config["PASSWORD_RESET_TOKEN_EXPIRES"]
        )

    except SignatureExpired:
        return jsonify({
            "error": "Reset link has expired. Please request a new one."
        }), 400

    except BadSignature:
        return jsonify({
            "error": "Invalid password reset link."
        }), 400

    user_id = payload.get("user_id")
    token_password_hash = payload.get("password_hash")

    user = db.session.get(User, user_id)

    if (
        not user
        or user.is_blocked
        or user.password_hash != token_password_hash
    ):
        return jsonify({
            "error": "Invalid or expired password reset link."
        }), 400

    if check_password_hash(user.password_hash, new_password):
        return jsonify({
            "error": "New password must be different from the current password."
        }), 400

    user.password_hash = generate_password_hash(new_password)
    db.session.commit()

    return jsonify({
        "message": "Password reset successfully. Please log in."
    }), 200
