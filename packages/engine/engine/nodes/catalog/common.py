"""Parameter groups shared by several node types."""

from ..spec import Param, ShowIf, opts

OPERATORS = opts(
    ("equals", "is equal to"),
    ("notEquals", "is not equal to"),
    ("contains", "contains"),
    ("notContains", "does not contain"),
    ("startsWith", "starts with"),
    ("endsWith", "ends with"),
    ("gt", "is greater than"),
    ("gte", "is greater than or equal to"),
    ("lt", "is less than"),
    ("lte", "is less than or equal to"),
    ("isEmpty", "is empty"),
    ("isNotEmpty", "is not empty"),
    ("regex", "matches regex"),
)

_UNARY = ["isEmpty", "isNotEmpty"]


def condition_fields() -> list[Param]:
    return [
        Param(
            key="value",
            label="Value",
            kind="string",
            required=True,
            placeholder="{{ $json.status }}",
            help="Usually an expression that reads the incoming item.",
        ),
        Param(
            key="operator",
            label="Operator",
            kind="select",
            required=True,
            default="equals",
            options=OPERATORS,
        ),
        Param(
            key="compareTo",
            label="Compare to",
            kind="string",
            placeholder="paid",
            show_if=ShowIf(field="operator", not_in=_UNARY),
        ),
    ]


def conditions(label: str = "Conditions") -> list[Param]:
    return [
        Param(
            key="conditions",
            label=label,
            kind="collection",
            required=True,
            min_items=1,
            max_items=20,
            fields=condition_fields(),
        ),
        Param(
            key="combine",
            label="Combine conditions",
            kind="select",
            default="all",
            options=opts(("all", "All must match (AND)"), ("any", "Any can match (OR)")),
        ),
    ]


def llm_params(model_placeholder: str, default_model: str | None = None) -> list[Param]:
    """Prompt, model and sampling fields used by every chat model node.

    The model is free text: provider model lists change often, so Phase 8 offers the live list from
    the provider (fetched on the server with your key) instead of a list frozen into the app."""
    return [
        Param(
            key="model",
            label="Model",
            kind="string",
            required=True,
            default=default_model,
            expressions=False,
            placeholder=model_placeholder,
            max_length=200,
            help="The model id from your provider. The provider bills your account for each call.",
        ),
        Param(
            key="systemPrompt",
            label="System prompt",
            kind="text",
            max_length=20_000,
            placeholder="You are a helpful assistant that...",
        ),
        Param(
            key="prompt",
            label="Prompt",
            kind="text",
            required=True,
            max_length=50_000,
            placeholder="Summarise this email: {{ $json.body }}",
        ),
        Param(
            key="temperature",
            label="Temperature",
            kind="number",
            default=0.7,
            min=0,
            max=2,
            help="Lower is more predictable, higher is more creative.",
        ),
        Param(
            key="maxTokens",
            label="Max output tokens",
            kind="integer",
            default=1024,
            min=1,
            max=200_000,
        ),
        Param(
            key="responseFormat",
            label="Response format",
            kind="select",
            default="text",
            options=opts(
                ("text", "Text"), ("json", "JSON object"), ("json_schema", "JSON matching a schema")
            ),
        ),
        Param(
            key="jsonSchema",
            label="JSON schema",
            kind="json",
            required=True,
            placeholder='{"type": "object", "properties": {"total": {"type": "number"}}}',
            show_if=ShowIf(field="responseFormat", in_=["json_schema"]),
        ),
    ]


def file_input(label: str = "File", help_: str = "") -> Param:
    return Param(
        key="binaryProperty",
        label=label,
        kind="string",
        required=True,
        default="file",
        expressions=False,
        pattern=r"^[A-Za-z_][A-Za-z0-9_]*$",
        pattern_message="Use letters, digits and underscores.",
        help=help_ or "Name of the incoming item's file field.",
    )
