from sqlalchemy import inspect, text


def migrate_automatic_detection_schema(engine):
    if engine.dialect.name != "sqlite":
        raise RuntimeError(
            "Automatic-detection schema migration currently supports SQLite only."
        )

    with engine.begin() as connection:
        inspector = inspect(connection)
        if "messages" not in inspector.get_table_names():
            return

        columns = {
            column["name"]
            for column in inspector.get_columns("messages")
        }

        if "source_event_id" not in columns:
            connection.execute(
                text("ALTER TABLE messages ADD COLUMN source_event_id VARCHAR(128)")
            )

        if "recommendation" not in columns:
            connection.execute(
                text("ALTER TABLE messages ADD COLUMN recommendation TEXT")
            )

        connection.execute(text(
            "CREATE UNIQUE INDEX IF NOT EXISTS "
            "uq_messages_user_platform_source_event_id "
            "ON messages (user_id, platform, source_event_id)"
        ))
