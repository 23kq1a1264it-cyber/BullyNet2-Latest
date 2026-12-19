
from datetime import datetime
from app import db

class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    message_id = db.Column(db.Integer, db.ForeignKey("messages.id"))
    notification_type = db.Column(db.String(50))
    content = db.Column(db.Text)
    status = db.Column(db.String(20), default="unread")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
