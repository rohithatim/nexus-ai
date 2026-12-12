import asyncio
import hashlib
import os
from contextlib import asynccontextmanager, suppress
from uuid import UUID, uuid4

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.security import HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .ai import Temporary, checked, visual, workflow
from .release import ROOT, bootstrap, browser_page
from .store import FIELDS, pool, rankings, retrieve, sql, worker


@asynccontextmanager
async def lifespan(app):
    for key in (
        "DATABASE_URL",
        "SUPABASE_URL",
        "SUPABASE_KEY",
        "GEMINI_API_KEY",
    ):
        if not os.getenv(key):
            raise RuntimeError("Missing " + key)
    if os.getenv("SERVE_WEB") == "on":
        app.state.page = browser_page(
            (ROOT / "dist/index.html").read_text(encoding="utf8")
        )
    await pool.open()
    if os.getenv("BOOTSTRAP_DB") == "on":
        await bootstrap(pool)
    task = asyncio.create_task(worker()) if os.getenv("WORKER", "on") == "on" else None
    try:
        yield
    finally:
        if task:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
        await pool.close()


app = FastAPI(title="NexusAI", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_ORIGIN", "")],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)
pipeline = workflow(retrieve)

if os.getenv("SERVE_WEB") == "on":
    app.mount("/assets", StaticFiles(directory=ROOT / "dist/assets"), name="assets")

    @app.get("/", response_class=HTMLResponse, include_in_schema=False)
    async def index():
        return HTMLResponse(app.state.page, headers={"Cache-Control": "no-store"})


@app.exception_handler(httpx.HTTPError)
@app.exception_handler(Temporary)
async def unavailable(request, exc):
    return JSONResponse(
        {"detail": "Cloud provider unavailable. Retry later."}, status_code=503
    )


async def identity(credentials=Depends(HTTPBearer())):
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.get(
            os.environ["SUPABASE_URL"].rstrip("/") + "/auth/v1/user",
            headers={
                "apikey": os.environ["SUPABASE_KEY"],
                "Authorization": "Bearer " + credentials.credentials,
            },
        )
    if r.status_code in (400, 401, 403):
        raise HTTPException(401, "Sign in again")
    r.raise_for_status()
    return UUID(r.json()["id"])


async def budget(owner, cost=1):
    result = await sql(
        """insert into nexus.budget values (%s,current_date,%s) on conflict(owner_id) do update
    set bucket=current_date,used=case when nexus.budget.bucket=current_date then nexus.budget.used+excluded.used else excluded.used end
    where nexus.budget.bucket<>current_date or nexus.budget.used+excluded.used<=40 returning used""",
        owner,
        cost,
    )
    if not result:
        raise HTTPException(429, "Daily demo allowance reached")


@app.get("/health")
async def health():
    return {"ok": True}


@app.get("/ready")
async def ready():
    await sql("select id from nexus.documents limit 0")
    return {"ok": True}


@app.get("/documents")
async def documents(owner=Depends(identity)):
    return await sql(
        "select id,name,status from nexus.documents where owner_id=%s order by created desc",
        owner,
    )


@app.post("/documents", status_code=202)
async def upload(file: UploadFile, owner=Depends(identity)):
    data = await file.read(5 * 1024 * 1024 + 1)
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(413, "Maximum upload is 5 MiB")
    if not data.startswith(
        (b"%PDF-", bytes.fromhex("89504e470d0a1a0a"), bytes.fromhex("ffd8ff"))
    ):
        raise HTTPException(415, "Select a PDF, PNG or JPEG")
    await budget(owner, 5)
    result = await sql(
        """insert into nexus.documents(id,owner_id,name,digest,payload) values(%s,%s,%s,%s,%s)
        on conflict(owner_id,digest) do nothing returning id,status""",
        uuid4(),
        owner,
        (file.filename or "Upload")[:160],
        hashlib.sha256(data).hexdigest(),
        data,
    )
    if not result:
        raise HTTPException(
            409, "Already uploaded. Delete the previous copy before retrying."
        )
    return result[0]


def source(row):
    return {k: v for k, v in row.items() if k != "preview"} | {
        "image": "data:image/jpeg;base64,"
        + visual(row["preview"])["inlineData"]["data"]
    }


@app.get("/documents/{doc}")
async def pages(doc: UUID, owner=Depends(identity)):
    rows = await sql(
        FIELDS.replace("select p.id", "select p.preview,p.id")
        + "and d.id=%s order by page",
        owner,
        doc,
    )
    if not rows:
        raise HTTPException(404, "Document unavailable")
    return [source(r) for r in rows]


@app.get("/pages/{page}")
async def preview(page: UUID, owner=Depends(identity)):
    rows = await sql(
        FIELDS.replace("select p.id", "select p.preview,p.id") + "and p.id=%s",
        owner,
        page,
    )
    if not rows:
        raise HTTPException(404, "Page unavailable")
    return [source(rows[0])]


@app.delete("/documents/{doc}")
async def delete(doc: UUID, owner=Depends(identity)):
    rows = await sql(
        "delete from nexus.documents where id=%s and owner_id=%s returning id",
        doc,
        owner,
    )
    if not rows:
        raise HTTPException(404, "Document unavailable")
    return {"deleted": True}


@app.get("/search")
async def search(q: str = Query(min_length=1, max_length=800), owner=Depends(identity)):
    await budget(owner)
    return await rankings(owner, q)


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=800)
    previous: str | None = Field(default=None, max_length=800)


@app.post("/chat")
async def chat(payload: Question, owner=Depends(identity)):
    await budget(owner)
    question = (
        "Previous question: " + payload.previous + "\nCurrent question: "
        if payload.previous
        else ""
    ) + payload.question
    result = await pipeline.ainvoke(
        {"owner": owner, "question": question, "query": question}
    )
    answer, rows = checked(result)
    return {
        "q": payload.question,
        "answer": answer,
        "sources": [source(r) for r in rows],
    }
