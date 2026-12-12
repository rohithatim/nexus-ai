import asyncio
import io
import logging
import os
import uuid

import pymupdf
from PIL import Image, ImageOps
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from .ai import embed, fuse

pool = AsyncConnectionPool(
    os.getenv("DATABASE_URL", ""),
    open=False,
    min_size=1,
    max_size=5,
    kwargs={"row_factory": dict_row, "prepare_threshold": None},
)


async def sql(statement, *args):
    async with pool.connection() as conn:
        cursor = await conn.execute(statement, args)
        return await cursor.fetchall() if cursor.description else []


def render(data):
    if data.startswith(b"%PDF-"):
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            if doc.needs_pass or not 1 <= len(doc) <= 12:
                raise ValueError("Invalid page count or encrypted PDF")
            pages = []
            for p in doc:
                scale = 1250 / max(p.rect.width, p.rect.height)
                pix = p.get_pixmap(
                    matrix=pymupdf.Matrix(scale, scale),
                    colorspace=pymupdf.csRGB,
                    alpha=False,
                )
                pages.append(
                    (
                        p.get_text()[:9000].replace(chr(0), ""),
                        pix.tobytes("jpeg", jpg_quality=78),
                    )
                )
            return pages
    with Image.open(io.BytesIO(data), formats=["PNG", "JPEG"]) as im:
        if im.width * im.height > 16000000:
            raise ValueError("Image too large")
        im.thumbnail((1250, 1250))
        buf = io.BytesIO()
        ImageOps.exif_transpose(im).convert("RGB").save(buf, "JPEG", quality=80)
        return [("", buf.getvalue())]


async def process(job):
    doc = job["id"]
    pages = await asyncio.to_thread(render, job["payload"])
    for index, (body, img) in enumerate(pages, 1):
        lease = await sql(
            """update nexus.documents set available=now()+interval '6 minutes' where id=%s and attempts=%s and status='processing' returning id""",
            doc,
            job["attempts"],
        )
        if not lease:
            return
        text = job["name"] + "\n" + body
        vec = await embed("title: " + job["name"] + " | text: " + body, img)
        await sql(
            """insert into nexus.pages(id,owner_id,document,page,body,preview,embedding)
        select %s,owner_id,id,%s,%s,%s,%s::vector from nexus.documents where id=%s and attempts=%s
        on conflict(document,page) do nothing""",
            uuid.uuid4(),
            index,
            text,
            img,
            vec,
            doc,
            job["attempts"],
        )
    await sql(
        "update nexus.documents set status='ready',payload=null where id=%s and attempts=%s",
        doc,
        job["attempts"],
    )


async def claim():
    jobs = await sql("""update nexus.documents set status='processing',attempts=attempts+1,available=now()+interval '6 minutes'
            where id=(select id from nexus.documents where status in ('queued','processing') and available<=now()
            order by available for update skip locked limit 1) returning *""")
    return jobs[0] if jobs else None


async def worker():
    while True:
        try:
            job = await claim()
            if not job:
                await asyncio.sleep(5)
                continue
            try:
                if job["attempts"] > 3:
                    raise ValueError("Retry limit")
                await process(job)
            except Exception as exc:
                logging.warning(
                    "Ingestion %s failed (%s)", job["id"], type(exc).__name__
                )
                failed = job["attempts"] >= 3 or isinstance(exc, ValueError)
                await sql(
                    """update nexus.documents set status=%s,available=now()+interval '60 seconds',
                payload=case when %s then null else payload end where id=%s and attempts=%s""",
                    "failed" if failed else "queued",
                    failed,
                    job["id"],
                    job["attempts"],
                )
        except Exception as exc:
            logging.warning("Queue unavailable (%s)", type(exc).__name__)
            await asyncio.sleep(15)


FIELDS = "select p.id,d.name,p.page,left(p.body,4000) as text from nexus.pages p join nexus.documents d on d.id=p.document where p.owner_id=%s and d.status='ready' "


async def rankings(owner, q):
    vec = await embed("task: search result | query: " + q)
    dense, keyword = await asyncio.gather(
        sql(FIELDS + "order by p.embedding <=> %s::vector limit 20", owner, vec),
        sql(
            FIELDS
            + "and p.words @@ websearch_to_tsquery('english',%s) order by ts_rank_cd(p.words,websearch_to_tsquery('english',%s)) desc limit 20",
            owner,
            q,
            q,
        ),
    )
    return {"Keyword": keyword, "Semantic": dense, "Hybrid": fuse(dense, keyword)[:20]}


async def retrieve(owner, q):
    rows = (await rankings(owner, q))["Hybrid"][:5]
    if rows:
        previews = await sql(
            "select id,preview from nexus.pages where owner_id=%s and id=any(%s)",
            owner,
            [r["id"] for r in rows],
        )
        images = {p["id"]: p["preview"] for p in previews}
        return [dict(r, preview=images[r["id"]]) for r in rows if r["id"] in images]
    return []
