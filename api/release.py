"""First-run bootstrap and browser-safe configuration for the managed service."""

import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


async def bootstrap(pool):
    # Serialise first boot across API replicas. Do not repair partial schemas silently.
    async with pool.connection() as conn:
        await conn.execute("select pg_advisory_xact_lock(81125322)")
        row = await (
            await conn.execute("select to_regnamespace('nexus') is null as missing")
        ).fetchone()
        if row["missing"]:
            await conn.execute((ROOT / "db/001.sql").read_text(encoding="utf8"))
        await conn.execute("""select d.owner_id,p.embedding,b.used
            from nexus.documents d join nexus.pages p on p.document=d.id
            join nexus.budget b on b.owner_id=d.owner_id limit 0""")


def browser_page(template):
    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_KEY"]
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", url):
        raise ValueError("Use the Supabase project URL")
    if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
        raise ValueError("Only a Supabase publishable key is allowed in the web app")
    tags = (
        f'<meta name="nexus-url" content="{url}">'
        f'<meta name="nexus-key" content="{key}">'
    )
    return template.replace("</head>", tags + "</head>", 1)
