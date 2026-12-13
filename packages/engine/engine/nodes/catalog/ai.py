from ..spec import CredentialSlot, NodeSpec, Param, ShowIf, opts
from .common import file_input, llm_params

_PROVIDER_CREDS = {
    "openai": ["openai_api"],
    "gemini": ["gemini_api"],
    "claude": ["anthropic_api"],
    "deepseek": ["deepseek_api"],
    "ollama": ["ollama_server"],
}

_provider = Param(
    key="provider",
    label="Provider",
    kind="select",
    required=True,
    default="openai",
    options=opts(
        ("openai", "OpenAI"),
        ("gemini", "Google Gemini"),
        ("claude", "Anthropic Claude"),
        ("deepseek", "DeepSeek"),
        ("ollama", "Ollama (self-hosted)"),
    ),
)
_model = Param(
    key="model",
    label="Model",
    kind="string",
    required=True,
    expressions=False,
    max_length=200,
    placeholder="Model id from your provider",
)
_LABELS = {
    "openai": "OpenAI",
    "gemini": "Gemini",
    "claude": "Claude",
    "deepseek": "DeepSeek",
    "ollama": "Ollama",
}
# One slot per provider; only the one for the chosen provider is shown and required.
_model_cred = [
    CredentialSlot(
        key=p, label=f"{_LABELS[p]} account", types=types, show_if=ShowIf(field="provider", in_=[p])
    )
    for p, types in _PROVIDER_CREDS.items()
]


def _chat(
    type_: str, name: str, desc: str, cred: str, placeholder: str, default: str | None = None
) -> NodeSpec:
    return NodeSpec(
        type=f"ai.{type_}",
        name=name,
        category="ai",
        phase=8,
        inputs=["main"],
        outputs=["main"],
        description=desc,
        default_timeout_seconds=120,
        default_max_attempts=3,
        credentials=[CredentialSlot(key=type_, label=f"{name} account", types=[cred])],
        parameters=llm_params(placeholder, default),
    )


NODES = [
    NodeSpec(
        type="ai.agent",
        name="AI Agent",
        category="ai",
        phase=9,
        inputs=["main"],
        outputs=["main"],
        description="Reason over a task with tools, memory and a knowledge base.",
        default_timeout_seconds=600,
        credentials=_model_cred,
        parameters=[
            Param(
                key="agentId",
                label="Saved agent",
                kind="string",
                expressions=False,
                pattern=r"^[0-9a-fA-F-]{36}$",
                pattern_message="Pick an agent from the AI Agents screen.",
                help="Leave empty to define the agent here. Saved agents arrive in Phase 9.",
            ),
            _provider,
            _model,
            Param(
                key="instructions",
                label="Instructions",
                kind="text",
                required=True,
                max_length=20_000,
                placeholder="You are a research assistant. Use the tools to...",
            ),
            Param(key="task", label="Task", kind="text", required=True, default="{{ $json.text }}"),
            Param(
                key="tools",
                label="Tools",
                kind="multiselect",
                default=[],
                options=opts(
                    ("http", "HTTP requests"),
                    ("knowledge", "Knowledge base search"),
                    ("calculator", "Calculator"),
                    ("workflow", "Run another workflow"),
                ),
            ),
            Param(
                key="memory",
                label="Memory",
                kind="select",
                default="none",
                options=opts(
                    ("none", "None"), ("window", "Last N messages"), ("summary", "Running summary")
                ),
            ),
            Param(
                key="memoryWindow",
                label="Messages to remember",
                kind="integer",
                default=10,
                min=1,
                max=100,
                show_if=ShowIf(field="memory", in_=["window"]),
            ),
            Param(
                key="sessionKey",
                label="Conversation key",
                kind="string",
                default="{{ $json.chatId }}",
                show_if=ShowIf(field="memory", not_in=["none"]),
                help="Messages with the same key share memory, for example one per chat.",
            ),
            Param(
                key="maxIterations",
                label="Max tool steps",
                kind="integer",
                default=8,
                min=1,
                max=50,
            ),
            Param(
                key="maxTokens",
                label="Token budget per run",
                kind="integer",
                default=20_000,
                min=100,
                max=2_000_000,
            ),
        ],
    ),
    _chat(
        "openai",
        "OpenAI",
        "Prompt an OpenAI model, with optional structured output.",
        "openai_api",
        "Model id from platform.openai.com/docs/models",
    ),
    _chat(
        "gemini",
        "Gemini",
        "Prompt a Google Gemini model.",
        "gemini_api",
        "Model id from ai.google.dev/gemini-api/docs/models",
    ),
    _chat(
        "claude",
        "Claude",
        "Prompt an Anthropic Claude model.",
        "anthropic_api",
        "claude-sonnet-5-5",
        "claude-sonnet-5-5",
    ),
    _chat("deepseek", "DeepSeek", "Prompt a DeepSeek model.", "deepseek_api", "deepseek-chat"),
    _chat(
        "ollama", "Ollama", "Prompt a model on your own Ollama server.", "ollama_server", "llama3.2"
    ),
    NodeSpec(
        type="ai.classifier",
        name="AI Classifier",
        category="ai",
        phase=8,
        inputs=["main"],
        outputs=["category1", "category2", "category3", "other"],
        description="Sort items into categories you define.",
        default_timeout_seconds=120,
        default_max_attempts=3,
        credentials=_model_cred,
        parameters=[
            _provider,
            _model,
            Param(
                key="text",
                label="Text to classify",
                kind="string",
                required=True,
                default="{{ $json.text }}",
            ),
            Param(
                key="categories",
                label="Categories",
                kind="collection",
                required=True,
                min_items=1,
                max_items=3,
                help="Category 1 goes to the first output, and so on. Anything else goes to Other.",
                fields=[
                    Param(
                        key="name",
                        label="Name",
                        kind="string",
                        required=True,
                        expressions=False,
                        max_length=80,
                    ),
                    Param(
                        key="description",
                        label="Description",
                        kind="string",
                        expressions=False,
                        max_length=500,
                    ),
                ],
            ),
        ],
    ),
    NodeSpec(
        type="ai.summarizer",
        name="AI Summarizer",
        category="ai",
        phase=8,
        inputs=["main"],
        outputs=["main"],
        description="Condense long text into a summary.",
        default_timeout_seconds=180,
        default_max_attempts=3,
        credentials=_model_cred,
        parameters=[
            _provider,
            _model,
            Param(
                key="text", label="Text", kind="string", required=True, default="{{ $json.text }}"
            ),
            Param(
                key="style",
                label="Style",
                kind="select",
                default="paragraph",
                options=opts(
                    ("paragraph", "Paragraph"), ("bullets", "Bullet points"), ("tldr", "One line")
                ),
            ),
            Param(key="maxWords", label="Max words", kind="integer", default=150, min=10, max=5000),
            Param(
                key="language",
                label="Output language",
                kind="string",
                default="Same as input",
                expressions=False,
            ),
        ],
    ),
    NodeSpec(
        type="ai.image_understanding",
        name="Image Understanding",
        category="ai",
        phase=8,
        inputs=["main"],
        outputs=["main"],
        description="Describe or extract data from images.",
        default_timeout_seconds=180,
        default_max_attempts=3,
        credentials=_model_cred,
        parameters=[
            _provider,
            _model,
            file_input("Image field"),
            Param(
                key="instruction",
                label="What to extract",
                kind="text",
                required=True,
                default="Describe this image.",
            ),
            Param(
                key="jsonSchema",
                label="Return JSON matching",
                kind="json",
                help="Optional. Leave empty for a text answer.",
            ),
        ],
    ),
]
