import importlib.util
import os
import tempfile
import unittest
from unittest.mock import patch

from sqlalchemy import create_engine, text

import config


_TEMP_DIRECTORY = tempfile.TemporaryDirectory()
config.Config.SQLALCHEMY_DATABASE_URI = (
    "sqlite:///" + os.path.join(_TEMP_DIRECTORY.name, "test.db")
)

_APP_PATH = os.path.join(os.path.dirname(__file__), "..", "app.py")
_APP_SPEC = importlib.util.spec_from_file_location(
    "bullynet_server_app",
    _APP_PATH
)
server_app = importlib.util.module_from_spec(_APP_SPEC)
_APP_SPEC.loader.exec_module(server_app)

from app import db
from app.models.message import Message
from app.models.user import User
from app.routes import automatic_detection
from flask_jwt_extended import create_access_token
from app.schema_migrations import migrate_automatic_detection_schema


VALID_PAYLOAD = {
    "message": "A test message to analyze",
    "platform": "whatsapp_web",
    "event_id": "test-event-1"
}
ANALYSIS_RESULT = {
    "risk_level": "High",
    "category": "Cyberbullying",
    "risk_score": 0.9,
    "confidence": 0.88,
    "explanation": "Test explanation",
    "recommendation": "Test recommendation"
}


class AutomaticDetectionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = server_app.app
        cls.app.config.update(
            TESTING=True,
            JWT_SECRET_KEY="unit-test-jwt-signing-key-with-32-bytes",
            AUTOMATIC_DETECTION_REQUESTS_PER_MINUTE=30
        )
        cls.client = cls.app.test_client()

    def setUp(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()
            db.create_all()
            self.user = User(
                full_name="Test User",
                email="test@example.test",
                username="test-user",
                password_hash="test-hash"
            )
            self.other_user = User(
                full_name="Other User",
                email="other@example.test",
                username="other-user",
                password_hash="test-hash"
            )
            db.session.add_all([self.user, self.other_user])
            db.session.commit()
            self.user_token = create_access_token(
                identity=str(self.user.id)
            )
            self.other_user_token = create_access_token(
                identity=str(self.other_user.id)
            )

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()

    def request_analysis(self, payload=None, token=None):
        headers = {}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        return self.client.post(
            "/api/automatic-detection/analyze",
            json=VALID_PAYLOAD if payload is None else payload,
            headers=headers
        )

    def test_requires_jwt(self):
        response = self.request_analysis()
        self.assertEqual(response.status_code, 401)

    def test_rejects_invalid_input(self):
        invalid_payloads = [
            ({}, 400),
            ({**VALID_PAYLOAD, "message": "  "}, 400),
            ({**VALID_PAYLOAD, "message": "x" * 5001}, 400),
            ({**VALID_PAYLOAD, "message": "x" * 40000}, 413),
            ({**VALID_PAYLOAD, "platform": "unknown"}, 400),
            ({**VALID_PAYLOAD, "event_id": "invalid id"}, 400)
        ]

        for payload, expected_status in invalid_payloads:
            with self.subTest(payload=payload):
                response = self.request_analysis(
                    payload,
                    self.user_token
                )
                self.assertEqual(response.status_code, expected_status)

    def test_persists_authenticated_user_and_exposes_history_dashboard(self):
        payload = {
            **VALID_PAYLOAD,
            "user_id": self.other_user.id
        }
        with patch.object(
            automatic_detection,
            "process_message",
            return_value=ANALYSIS_RESULT
        ) as analyze:
            response = self.request_analysis(payload, self.user_token)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["result"], {
            "risk_level": "High",
            "category": "Cyberbullying",
            "risk_score": 0.9,
            "confidence": 0.88,
            "explanation": "Test explanation",
            "recommendation": "Test recommendation"
        })
        analyze.assert_called_once_with(VALID_PAYLOAD["message"])

        history = self.client.get(
            "/api/history/",
            headers={"Authorization": f"Bearer {self.user_token}"}
        )
        self.assertEqual(history.status_code, 200)
        self.assertEqual(history.json["total_records"], 1)
        self.assertEqual(history.json["history"][0]["platform"], "whatsapp_web")
        self.assertEqual(
            history.json["history"][0]["recommendation"],
            "Test recommendation"
        )

        other_history = self.client.get(
            "/api/history/",
            headers={"Authorization": f"Bearer {self.other_user_token}"}
        )
        self.assertEqual(other_history.json["total_records"], 0)

        dashboard = self.client.get(
            "/api/dashboard/",
            headers={"Authorization": f"Bearer {self.user_token}"}
        )
        self.assertEqual(
            dashboard.json["statistics"]["total_messages"],
            1
        )
        self.assertEqual(dashboard.json["statistics"]["high_risk"], 1)

    def test_retries_are_idempotent_but_distinct_ids_are_saved(self):
        with patch.object(
            automatic_detection,
            "process_message",
            return_value=ANALYSIS_RESULT
        ) as analyze:
            first = self.request_analysis(token=self.user_token)
            retry = self.request_analysis(token=self.user_token)
            distinct = self.request_analysis(
                {**VALID_PAYLOAD, "event_id": "test-event-2"},
                self.user_token
            )

        self.assertEqual(first.status_code, 201)
        self.assertEqual(retry.status_code, 200)
        self.assertTrue(retry.json["duplicate"])
        self.assertEqual(distinct.status_code, 201)
        self.assertEqual(analyze.call_count, 2)

        with self.app.app_context():
            self.assertEqual(
                Message.query.filter_by(user_id=self.user.id).count(),
                2
            )

    def test_event_id_collision_with_different_text_is_rejected(self):
        with patch.object(
            automatic_detection,
            "process_message",
            return_value=ANALYSIS_RESULT
        ):
            self.assertEqual(
                self.request_analysis(token=self.user_token).status_code,
                201
            )
            response = self.request_analysis(
                {**VALID_PAYLOAD, "message": "Different message text"},
                self.user_token
            )

        self.assertEqual(response.status_code, 409)

    def test_rate_limit_allows_idempotent_retry(self):
        self.app.config["AUTOMATIC_DETECTION_REQUESTS_PER_MINUTE"] = 1
        try:
            with patch.object(
                automatic_detection,
                "process_message",
                return_value=ANALYSIS_RESULT
            ):
                first = self.request_analysis(token=self.user_token)
                retry = self.request_analysis(token=self.user_token)
                limited = self.request_analysis(
                    {**VALID_PAYLOAD, "event_id": "test-event-2"},
                    self.user_token
                )

            self.assertEqual(first.status_code, 201)
            self.assertEqual(retry.status_code, 200)
            self.assertEqual(limited.status_code, 429)
            self.assertEqual(limited.headers["Retry-After"], "60")
        finally:
            self.app.config["AUTOMATIC_DETECTION_REQUESTS_PER_MINUTE"] = 30


class AutomaticDetectionMigrationTests(unittest.TestCase):
    def test_additive_migration_preserves_existing_message_row(self):
        with tempfile.TemporaryDirectory() as directory:
            engine = create_engine(
                "sqlite:///" + os.path.join(directory, "legacy.db")
            )
            with engine.begin() as connection:
                connection.execute(text(
                    "CREATE TABLE messages ("
                    "id INTEGER PRIMARY KEY, "
                    "user_id INTEGER NOT NULL, "
                    "platform VARCHAR(50), "
                    "message_text TEXT NOT NULL)"
                ))
                connection.execute(text(
                    "INSERT INTO messages "
                    "(id, user_id, platform, message_text) "
                    "VALUES (1, 7, 'Manual', 'Existing record')"
                ))

            migrate_automatic_detection_schema(engine)

            with engine.connect() as connection:
                row = connection.execute(text(
                    "SELECT id, user_id, platform, message_text, "
                    "source_event_id, recommendation "
                    "FROM messages WHERE id = 1"
                )).one()
                self.assertEqual(row[:4], (
                    1,
                    7,
                    "Manual",
                    "Existing record"
                ))
                self.assertIsNone(row[4])
                self.assertIsNone(row[5])
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
