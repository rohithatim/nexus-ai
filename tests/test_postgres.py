"""Exercise the production SQL against a fresh pgvector service in CI."""

import os
import uuid
from pathlib import Path

import httpx
import pytest

from api import ai, main, store
from evaluations.benchmark import corpus


@pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"), reason="requires disposable pgvector service"
)
async def test_cloud_contract(monkeypatch):
    from psycopg.rows import dict_row
    from psycopg_pool import AsyncConnectionPool

    pool = AsyncConnectionPool(
        os.environ["TEST_DATABASE_URL"],
        open=False,
        min_size=1,
        max_size=4,
        kwargs={"row_factory": dict_row, "prepare_threshold": None},
    )
    monkeypatch.setattr(store, "pool", pool)
    first, second = uuid.uuid4(), uuid.uuid4()

    async def embed(text, img=None):
        return "[1" + ",0" * 767 + "]"

    async def model(method, body):
        assert method.endswith(":generateContent")
        return {
            "candidates": [
                {
                    "content": {
                        "parts": [{"text": '{"answer":"Day two","citations":[1]}'}]
                    }
                }
            ]
        }

    monkeypatch.setattr(store, "embed", embed)
    monkeypatch.setattr(ai, "call", model)
    async with pool:
        async with pool.connection() as conn:
            await conn.execute(Path("db/001.sql").read_text())
        try:
            main.app.dependency_overrides[main.identity] = lambda: first
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=main.app), base_url="http://test"
            ) as client:
                files = {"file": ("sample.pdf", corpus())}
                response = await client.post("/documents", files=files)
                assert response.status_code == 202
                key = response.json()["id"]
                assert (await client.post("/documents", files=files)).status_code == 409
                job = await store.claim()
                assert not await store.claim()
                await store.process(job)
                assert len((await client.get("/documents/" + key)).json()) == 12
                results = (await client.get("/search?q=laptop")).json()
                assert results["Keyword"] and results["Semantic"] and results["Hybrid"]
                answer = (
                    await client.post("/chat", json={"question": "laptop"})
                ).json()
                assert answer["sources"][0]["image"].startswith("data:image/jpeg;")
                main.app.dependency_overrides[main.identity] = lambda: second
                assert not (await client.get("/search?q=laptop")).json()["Hybrid"]
                assert (await client.get("/documents/" + key)).status_code == 404
                assert (await client.delete("/documents/" + key)).status_code == 404
                main.app.dependency_overrides[main.identity] = lambda: first
                assert (await client.delete("/documents/" + key)).status_code == 200
                assert not await store.sql("select id from nexus.pages")
        finally:
            main.app.dependency_overrides.clear()
