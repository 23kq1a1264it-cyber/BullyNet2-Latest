
from flask import Flask, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager

from app import db, mail
from config import Config


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    # Extensions
    CORS(app)
    db.init_app(app)
    mail.init_app(app)

    jwt = JWTManager(app)

    # BLOCKED USER ACTIVE SESSION PROTECTION
    @jwt.token_in_blocklist_loader
    def check_if_user_blocked(jwt_header, jwt_payload):
        from app.models.user import User

        user_id = jwt_payload.get("sub")

        try:
            user = db.session.get(User, int(user_id))
        except (ValueError, TypeError):
            return True

        # Reject token if user does not exist or is blocked
        return user is None or user.is_blocked

    # Register API routes
    from app.routes.auth import auth_bp
    from app.routes.user import user_bp
    from app.routes.analyze import analyze_bp
    from app.routes.history import history_bp
    from app.routes.dashboard import dashboard_bp
    from app.routes.notifications import notification_bp
    from app.routes.analyzer import analyzer_bp
    from app.routes.automatic_detection import automatic_detection_bp
    from app.routes.analytics import analytics_bp
    from app.routes.stats import stats_bp
    from app.routes.admin import admin_bp
    from app.routes.reports import reports_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(user_bp)
    app.register_blueprint(analyze_bp)
    app.register_blueprint(history_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(notification_bp)
    app.register_blueprint(analyzer_bp)
    app.register_blueprint(automatic_detection_bp)
    app.register_blueprint(analytics_bp)
    app.register_blueprint(stats_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(reports_bp)

    # Home API
    @app.route("/")
    def home():
        return jsonify({
            "project": "BullyNet 2.0",
            "status": "Running Successfully"
        })

    # Health API
    @app.route("/api/health")
    def health():
        return jsonify({
            "status": "healthy",
            "backend": "Flask",
            "database": "Connected"
        })

    # Create database tables
    with app.app_context():
        from app.models.user import User
        from app.models.message import Message
        from app.models.notification import Notification
        from app.models.report import Report

        db.create_all()
        from app.schema_migrations import migrate_automatic_detection_schema

        migrate_automatic_detection_schema(db.engine)

    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=5000,
        debug=False
    )