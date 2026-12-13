"""Runs a real worker in-process against Redis to prove the broker round-trip works."""

import os

from celery.contrib.testing.worker import start_worker

os.environ.setdefault("REDIS_URL", "redis://localhost:6379/14")

from worker.celery_app import app
from worker.tasks import heartbeat, ping


def test_ping_round_trip():
    with start_worker(app, perform_ping_check=False, queues=["default"]):
        result = ping.delay().get(timeout=20)
    assert result["pong"] is True


def test_heartbeat_is_scheduled():
    assert app.conf.beat_schedule["heartbeat"]["task"] == heartbeat.name
