
from datetime import datetime
from app import db


class Report(db.Model):
    __tablename__ = "reports"

    id = db.Column(db.Integer, primary_key=True)

    # User who submitted the report
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id"),
        nullable=False
    )

    # Related analyzed message (optional)
    message_id = db.Column(
        db.Integer,
        db.ForeignKey("messages.id"),
        nullable=True
    )

    reported_text = db.Column(db.Text, nullable=False)

    reason = db.Column(db.String(150), nullable=False)

    description = db.Column(db.Text)

    status = db.Column(
        db.String(30),
        default="Pending",
        nullable=False
    )

    admin_note = db.Column(db.Text)

    created_at = db.Column(
        db.DateTime,
        default=datetime.utcnow
    )

    reviewed_at = db.Column(db.DateTime)
