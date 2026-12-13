"""Credential types: which fields each kind of secret has. Values are stored encrypted by the API
and only ever decrypted by the worker at run time. Secret fields are never returned to the app."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from .nodes.spec import Option, opts


class CredentialField(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, frozen=True)
    key: str
    label: str
    kind: Literal["string", "secret", "integer", "select", "secret_text"]
    required: bool = True
    default: str | int | None = None
    placeholder: str = ""
    help: str = ""
    options: list[Option] = []
    pattern: str | None = None
    pattern_message: str | None = None


class CredentialType(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, frozen=True)
    type: str
    name: str
    fields: list[CredentialField]
    # Some types need a sign-in flow instead of pasted values; they can't be created by form yet.
    creatable: bool = True
    unavailable_reason: str = ""
    docs_url: str = ""


def _key(label: str = "API key", help_: str = "") -> CredentialField:
    return CredentialField(key="apiKey", label=label, kind="secret", help=help_)


_URL = r"^https?://[^\s]+$"
_URL_MSG = "Use a full URL starting with https:// or http://."

CREDENTIAL_TYPES: list[CredentialType] = [
    CredentialType(
        type="openai_api",
        name="OpenAI",
        docs_url="https://platform.openai.com/api-keys",
        fields=[
            _key(),
            CredentialField(
                key="organization", label="Organization ID", kind="string", required=False
            ),
            CredentialField(
                key="baseUrl",
                label="Base URL",
                kind="string",
                required=False,
                placeholder="https://api.openai.com/v1",
                help="Only for OpenAI-compatible gateways.",
                pattern=_URL,
                pattern_message=_URL_MSG,
            ),
        ],
    ),
    CredentialType(
        type="gemini_api",
        name="Google Gemini",
        docs_url="https://aistudio.google.com/apikey",
        fields=[_key()],
    ),
    CredentialType(
        type="anthropic_api",
        name="Anthropic Claude",
        docs_url="https://console.anthropic.com/settings/keys",
        fields=[_key()],
    ),
    CredentialType(
        type="deepseek_api",
        name="DeepSeek",
        docs_url="https://platform.deepseek.com/api_keys",
        fields=[_key()],
    ),
    CredentialType(
        type="ollama_server",
        name="Ollama server",
        fields=[
            CredentialField(
                key="baseUrl",
                label="Server URL",
                kind="string",
                placeholder="https://ollama.example.com",
                help="Must be reachable from the FlowMobile server, not just your phone.",
                pattern=_URL,
                pattern_message=_URL_MSG,
            ),
            CredentialField(
                key="apiKey", label="API key or bearer token", kind="secret", required=False
            ),
        ],
    ),
    CredentialType(
        type="telegram_bot",
        name="Telegram bot",
        docs_url="https://core.telegram.org/bots#how-do-i-create-a-bot",
        fields=[
            CredentialField(
                key="botToken",
                label="Bot token",
                kind="secret",
                placeholder="123456:ABC-DEF...",
                pattern=r"^\d+:[A-Za-z0-9_-]{30,}$",
                pattern_message="A bot token looks like 123456789:AA... (from @BotFather).",
            )
        ],
    ),
    CredentialType(
        type="whatsapp_cloud",
        name="WhatsApp Cloud API",
        docs_url="https://developers.facebook.com/docs/whatsapp/cloud-api/get-started",
        fields=[
            CredentialField(key="accessToken", label="Access token", kind="secret"),
            CredentialField(
                key="phoneNumberId",
                label="Phone number ID",
                kind="string",
                pattern=r"^\d+$",
                pattern_message="Digits only, from the WhatsApp API setup page.",
            ),
            CredentialField(
                key="appSecret",
                label="App secret",
                kind="secret",
                help="Used to verify the signature on incoming webhooks.",
            ),
            CredentialField(
                key="verifyToken", label="Webhook verify token", kind="secret", required=False
            ),
        ],
    ),
    CredentialType(
        type="google_oauth",
        name="Google account (sign-in)",
        creatable=False,
        unavailable_reason="Signing in with Google arrives in Phase 10.",
        fields=[],
    ),
    CredentialType(
        type="google_service_account",
        name="Google service account",
        docs_url="https://cloud.google.com/iam/docs/keys-create-delete",
        fields=[
            CredentialField(
                key="serviceAccountJson",
                label="Key file (JSON)",
                kind="secret_text",
                help="Paste the JSON key. Share the spreadsheet with the service account's email.",
            ),
        ],
    ),
    CredentialType(
        type="postgres",
        name="PostgreSQL",
        fields=[
            CredentialField(key="host", label="Host", kind="string", placeholder="db.example.com"),
            CredentialField(key="port", label="Port", kind="integer", default=5432),
            CredentialField(key="database", label="Database", kind="string"),
            CredentialField(key="user", label="User", kind="string"),
            CredentialField(key="password", label="Password", kind="secret"),
            CredentialField(
                key="sslMode",
                label="SSL",
                kind="select",
                default="require",
                options=opts(
                    ("require", "Require"),
                    ("verify-full", "Verify certificate"),
                    ("disable", "Disable"),
                ),
            ),
        ],
    ),
    CredentialType(
        type="smtp",
        name="SMTP mail server",
        fields=[
            CredentialField(
                key="host", label="Host", kind="string", placeholder="smtp.example.com"
            ),
            CredentialField(key="port", label="Port", kind="integer", default=587),
            CredentialField(
                key="security",
                label="Security",
                kind="select",
                default="starttls",
                options=opts(("starttls", "STARTTLS"), ("ssl", "SSL/TLS"), ("none", "None")),
            ),
            CredentialField(key="user", label="User", kind="string"),
            CredentialField(key="password", label="Password", kind="secret"),
            CredentialField(
                key="fromAddress",
                label="From address",
                kind="string",
                placeholder="Reports <reports@example.com>",
            ),
        ],
    ),
    CredentialType(
        type="imap",
        name="IMAP mailbox",
        fields=[
            CredentialField(
                key="host", label="Host", kind="string", placeholder="imap.example.com"
            ),
            CredentialField(key="port", label="Port", kind="integer", default=993),
            CredentialField(
                key="security",
                label="Security",
                kind="select",
                default="ssl",
                options=opts(("ssl", "SSL/TLS"), ("starttls", "STARTTLS")),
            ),
            CredentialField(key="user", label="User", kind="string"),
            CredentialField(key="password", label="Password", kind="secret"),
        ],
    ),
    CredentialType(
        type="http_bearer",
        name="HTTP bearer token",
        fields=[CredentialField(key="token", label="Token", kind="secret")],
    ),
    CredentialType(
        type="http_header",
        name="HTTP header",
        fields=[
            CredentialField(
                key="headerName",
                label="Header name",
                kind="string",
                placeholder="X-API-Key",
                pattern=r"^[A-Za-z0-9-]+$",
                pattern_message="Letters, digits and dashes only.",
            ),
            CredentialField(key="headerValue", label="Header value", kind="secret"),
        ],
    ),
    CredentialType(
        type="http_basic",
        name="HTTP basic auth",
        fields=[
            CredentialField(key="username", label="Username", kind="string"),
            CredentialField(key="password", label="Password", kind="secret"),
        ],
    ),
]

CREDENTIAL_TYPE_BY_ID = {t.type: t for t in CREDENTIAL_TYPES}
