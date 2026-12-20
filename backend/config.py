
import os

BASE_DIR = os.path.abspath(os.path.dirname(__file__))


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY")
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY")

    if not SECRET_KEY or not JWT_SECRET_KEY:
        raise RuntimeError(
            "SECRET_KEY and JWT_SECRET_KEY environment variables must be set."
        )

    JWT_BLOCKLIST_ENABLED = True

    DATABASE_URL = os.environ.get("DATABASE_URL")

    if DATABASE_URL:
        if DATABASE_URL.startswith("postgres://"):
            DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)
        if DATABASE_URL.startswith("postgresql://"):
            DATABASE_URL = DATABASE_URL.replace(
                "postgresql://", "postgresql+psycopg://", 1
            )

        SQLALCHEMY_DATABASE_URI = DATABASE_URL
    else:
        SQLALCHEMY_DATABASE_URI = (
            "sqlite:///" + os.path.join(BASE_DIR, "bullynet.db")
        )

    SQLALCHEMY_TRACK_MODIFICATIONS = False
    AUTOMATIC_DETECTION_REQUESTS_PER_MINUTE = int(
        os.environ.get("AUTOMATIC_DETECTION_REQUESTS_PER_MINUTE", "30")
    )

    # PASSWORD RESET TOKEN
    PASSWORD_RESET_SECRET = os.environ.get(
        "PASSWORD_RESET_SECRET",
        SECRET_KEY
    )

    PASSWORD_RESET_TOKEN_EXPIRES = 1800

    # EMAIL CONFIGURATION
    MAIL_SERVER = "smtp.gmail.com"
    MAIL_PORT = 587
    MAIL_USE_TLS = True
    MAIL_USE_SSL = False

    MAIL_USERNAME = os.environ.get("MAIL_USERNAME")
    MAIL_PASSWORD = os.environ.get("MAIL_PASSWORD")

    MAIL_DEFAULT_SENDER = os.environ.get(
        "MAIL_USERNAME"
    )
