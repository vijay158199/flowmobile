"""Celery application. Phase 1 wires the broker, queues and beat; real tasks arrive in Phase 6."""

import os

from celery import Celery

BROKER_URL = os.environ.get(
    "CELERY_BROKER_URL", os.environ.get("REDIS_URL", "redis://localhost:6379/0")
)
RESULT_URL = os.environ.get("CELERY_RESULT_BACKEND", BROKER_URL)

app = Celery("flowmobile", broker=BROKER_URL, backend=RESULT_URL, include=["worker.tasks"])
app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,  # a crashed worker's job is redelivered, not lost
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    task_default_queue="default",
    task_routes={"worker.tasks.run_execution": {"queue": "executions"}},
    task_time_limit=int(os.environ.get("TASK_HARD_TIME_LIMIT", "1800")),
    task_soft_time_limit=int(os.environ.get("TASK_SOFT_TIME_LIMIT", "1500")),
    broker_connection_retry_on_startup=True,
    beat_schedule={
        "heartbeat": {"task": "worker.tasks.heartbeat", "schedule": 60.0},
    },
)
