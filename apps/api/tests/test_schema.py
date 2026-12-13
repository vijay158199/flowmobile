from sqlalchemy import text

from app.db.session import sessionmaker

EXPECTED = {
    "users",
    "workspaces",
    "workspace_members",
    "sessions",
    "api_tokens",
    "workflows",
    "workflow_versions",
    "workflow_triggers",
    "templates",
    "executions",
    "execution_steps",
    "execution_logs",
    "files",
    "credentials",
    "agents",
    "knowledge_bases",
    "kb_chunks",
    "audit_logs",
}


async def test_all_18_tables_exist():
    async with sessionmaker()() as db:
        rows = (
            (await db.execute(text("SELECT tablename FROM pg_tables WHERE schemaname='public'")))
            .scalars()
            .all()
        )
    assert EXPECTED <= set(rows)
    assert len(EXPECTED) == 18


async def test_extensions_installed():
    async with sessionmaker()() as db:
        ext = set((await db.execute(text("SELECT extname FROM pg_extension"))).scalars().all())
    assert {"citext", "vector"} <= ext
