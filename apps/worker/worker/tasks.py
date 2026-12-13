import socket
import time

from worker.celery_app import app


@app.task(name="worker.tasks.ping")
def ping() -> dict:
    """Round-trip check used by health probes and tests."""
    return {"pong": True, "host": socket.gethostname(), "ts": time.time()}


@app.task(name="worker.tasks.heartbeat")
def heartbeat() -> float:
    """Fired by beat every minute; proves the scheduler and worker are both alive."""
    return time.time()
