"""Envelope encryption for stored credentials.

Each credential gets its own random 256-bit data key (DEK). The secret JSON is sealed with
AES-256-GCM under the DEK, and the DEK is sealed under the master key from CREDENTIALS_MASTER_KEY.
Both use the credential's workspace and id as associated data, so a sealed blob copied onto
another row fails to open. Rotating the master key re-wraps DEKs only (key_version tracks it).
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
import uuid
from functools import lru_cache
from typing import Any

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .config import get_settings

KEY_VERSION = 1
_NONCE = 12
log = logging.getLogger(__name__)


class CredentialKeyError(RuntimeError):
    pass


@lru_cache
def master_key() -> bytes:
    raw = get_settings().credentials_master_key.get_secret_value().strip()
    if raw:
        try:
            key = base64.b64decode(raw, validate=True)
        except ValueError as e:
            raise CredentialKeyError("CREDENTIALS_MASTER_KEY must be base64") from e
        if len(key) != 32:
            raise CredentialKeyError("CREDENTIALS_MASTER_KEY must decode to 32 bytes")
        return key
    if get_settings().environment == "production":  # assert_secure also refuses this
        raise CredentialKeyError("CREDENTIALS_MASTER_KEY is not set")
    # Development and tests only: a fixed, public key, so local credentials survive restarts.
    log.warning("CREDENTIALS_MASTER_KEY not set: using the insecure development key")
    return hashlib.sha256(b"flowmobile-development-key-never-use-in-production").digest()


def _aad(workspace_id: uuid.UUID, credential_id: uuid.UUID, part: bytes) -> bytes:
    return b"fm-cred:" + part + b":" + workspace_id.bytes + credential_id.bytes


def seal(
    data: dict[str, Any], workspace_id: uuid.UUID, credential_id: uuid.UUID
) -> tuple[bytes, bytes]:
    """Returns (data_enc, dek_enc)."""
    dek = AESGCM.generate_key(bit_length=256)
    n1, n2 = os.urandom(_NONCE), os.urandom(_NONCE)
    plaintext = json.dumps(data, separators=(",", ":")).encode()
    data_enc = n1 + AESGCM(dek).encrypt(n1, plaintext, _aad(workspace_id, credential_id, b"data"))
    dek_enc = n2 + AESGCM(master_key()).encrypt(n2, dek, _aad(workspace_id, credential_id, b"dek"))
    return data_enc, dek_enc


def open_sealed(
    data_enc: bytes, dek_enc: bytes, workspace_id: uuid.UUID, credential_id: uuid.UUID
) -> dict[str, Any]:
    dek = AESGCM(master_key()).decrypt(
        dek_enc[:_NONCE], dek_enc[_NONCE:], _aad(workspace_id, credential_id, b"dek")
    )
    plain = AESGCM(dek).decrypt(
        data_enc[:_NONCE], data_enc[_NONCE:], _aad(workspace_id, credential_id, b"data")
    )
    return json.loads(plain)
