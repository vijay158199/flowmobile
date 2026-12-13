import pytest

from app.core.config import Settings
from app.core.ids import uuid7


def test_production_refuses_weak_secrets():
    s = Settings(environment="production", jwt_secret="short", credentials_master_key="k" * 40)
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        s.assert_secure()


def test_production_requires_secure_cookies():
    s = Settings(
        environment="production",
        jwt_secret="j" * 40,
        credentials_master_key="k" * 40,
        cookie_secure=False,
    )
    with pytest.raises(RuntimeError, match="COOKIE_SECURE"):
        s.assert_secure()


def test_uuid7_is_version_7_and_time_ordered():
    a, b = uuid7(), uuid7()
    assert a.version == 7 and a.variant == "specified in RFC 4122"
    assert str(a)[:8] <= str(b)[:8]
