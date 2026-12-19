
from datetime import datetime
from sqlalchemy import Index
from app import db


class Message(db.Model):
    __tablename__ = "messages"
    __table_args__ = (
        Index(
            "uq_messages_user_platform_source_event_id",
            "user_id",
            "platform",
            "source_event_id",
            unique=True
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    sender = db.Column(db.String(150))
    platform = db.Column(db.String(50), default="Manual")
    source_event_id = db.Column(db.String(128))
    message_text = db.Column(db.Text, nullable=False)
    risk_level = db.Column(db.String(20))
    risk_score = db.Column(db.Float, default=0)
    confidence_score = db.Column(db.Float, default=0)
    detection_category = db.Column(db.String(100))
    explanation = db.Column(db.Text)
    recommendation = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
