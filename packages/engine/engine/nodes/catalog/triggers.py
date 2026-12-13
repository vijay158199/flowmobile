from ..spec import NodeSpec, Param, ShowIf, opts

_cron_help = "Five fields: minute hour day-of-month month day-of-week. Example: 0 9 * * 1-5 (09:00 on weekdays)."

NODES = [
    NodeSpec(
        type="trigger.manual",
        name="Manual",
        category="trigger",
        phase=6,
        inputs=[],
        outputs=["main"],
        description="Start a run by tapping Run.",
        parameters=[
            Param(
                key="testData",
                label="Test data",
                kind="json",
                default={},
                help="Item passed to the next node when you run manually.",
            )
        ],
    ),
    NodeSpec(
        type="trigger.schedule",
        name="Schedule",
        category="trigger",
        phase=6,
        inputs=[],
        outputs=["main"],
        description="Run on a cron schedule or fixed interval.",
        parameters=[
            Param(
                key="mode",
                label="Run",
                kind="select",
                required=True,
                default="interval",
                options=opts(("interval", "Every fixed interval"), ("cron", "On a cron schedule")),
            ),
            Param(
                key="every",
                label="Every",
                kind="integer",
                required=True,
                default=15,
                min=1,
                max=10_000,
                show_if=ShowIf(field="mode", in_=["interval"]),
            ),
            Param(
                key="unit",
                label="Unit",
                kind="select",
                required=True,
                default="minutes",
                options=opts("minutes", "hours", "days"),
                show_if=ShowIf(field="mode", in_=["interval"]),
            ),
            Param(
                key="cron",
                label="Cron expression",
                kind="string",
                required=True,
                expressions=False,
                placeholder="0 9 * * 1-5",
                help=_cron_help,
                pattern=r"^\s*(\S+\s+){4}\S+\s*$",
                pattern_message="A cron expression has five fields.",
                show_if=ShowIf(field="mode", in_=["cron"]),
            ),
            Param(
                key="timezone",
                label="Time zone",
                kind="string",
                default="UTC",
                expressions=False,
                placeholder="Asia/Kolkata",
                pattern=r"^[A-Za-z_]+(/[A-Za-z0-9_+-]+)*$",
                pattern_message="Use an IANA time zone name, such as Asia/Kolkata.",
            ),
        ],
    ),
    NodeSpec(
        type="trigger.webhook",
        name="Webhook",
        category="trigger",
        phase=6,
        inputs=[],
        outputs=["main"],
        description="Run when a signed HTTP request arrives.",
        parameters=[
            Param(
                key="method",
                label="HTTP method",
                kind="select",
                required=True,
                default="POST",
                options=opts("POST", "GET", "PUT", "PATCH", "DELETE"),
            ),
            Param(
                key="respond",
                label="Respond",
                kind="select",
                default="immediately",
                options=opts(
                    ("immediately", "Immediately with 202 Accepted"),
                    ("responseNode", "From a Webhook Response node"),
                ),
            ),
            Param(
                key="verify",
                label="Verify requests",
                kind="select",
                default="hmac",
                options=opts(
                    ("hmac", "HMAC-SHA256 signature (recommended)"), ("none", "No verification")
                ),
                help="The URL and signing secret are created on the server when you activate the workflow.",
            ),
        ],
    ),
    NodeSpec(
        type="trigger.file_upload",
        name="File Upload",
        category="trigger",
        phase=7,
        inputs=[],
        outputs=["main"],
        description="Run when a file is uploaded from your phone.",
        parameters=[
            Param(
                key="accept",
                label="Accepted file types",
                kind="multiselect",
                default=["application/pdf"],
                options=opts(
                    ("application/pdf", "PDF"),
                    ("image/*", "Images"),
                    (
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        "Excel (.xlsx)",
                    ),
                    ("text/csv", "CSV"),
                    ("*/*", "Any file"),
                ),
            ),
            Param(
                key="maxSizeMb", label="Max size (MB)", kind="integer", default=20, min=1, max=100
            ),
            Param(
                key="multiple", label="Allow several files at once", kind="boolean", default=False
            ),
        ],
    ),
    NodeSpec(
        type="trigger.email",
        name="Email",
        category="trigger",
        phase=10,
        inputs=[],
        outputs=["main"],
        description="Run when a matching email arrives (IMAP).",
        credentials=[{"key": "imap", "label": "Mailbox", "types": ["imap"]}],
        parameters=[
            Param(key="folder", label="Folder", kind="string", default="INBOX", expressions=False),
            Param(
                key="fromFilter",
                label="Only from",
                kind="string",
                expressions=False,
                placeholder="invoices@supplier.com",
            ),
            Param(
                key="subjectContains", label="Subject contains", kind="string", expressions=False
            ),
            Param(
                key="pollMinutes",
                label="Check every (minutes)",
                kind="integer",
                default=5,
                min=1,
                max=1440,
            ),
            Param(
                key="downloadAttachments",
                label="Download attachments",
                kind="boolean",
                default=True,
            ),
            Param(key="markRead", label="Mark as read", kind="boolean", default=True),
        ],
    ),
]
