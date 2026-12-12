import io
from uuid import uuid4

import pymupdf
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from api import ai, main, store


def test_render():
    with pymupdf.open() as doc:
        page = doc.new_page()
        page.insert_text((72, 72), "Hello Meridian")
        [(text, img)] = store.render(doc.tobytes())
    assert "Meridian" in text
    assert Image.open(io.BytesIO(img)).format == "JPEG"
    assert store.render(img)[0][0] == ""


def test_rrf():
    a, b, c = [{"id": i} for i in range(3)]
    assert ai.fuse([a, b], [b, c]) == [b, a, c]


@pytest.mark.parametrize("ids", [[0], [-1], [2], [], [1, 3]])
def test_invalid_reference(ids):
    assert not ai.checked(
        {"result": ai.Answer(answer="Unsupported", citations=ids), "rows": [{}]}
    )[1]


async def test_rewrite(monkeypatch):
    calls = []

    async def retrieve(owner, q):
        calls.append(q)
        return [{"text": "A", "preview": b"image"}]

    async def fake(method, body):
        out = ai.Answer(
            answer="A", citations=[1] if len(calls) > 1 else [], reformulation="again"
        )
        return {
            "candidates": [{"content": {"parts": [{"text": out.model_dump_json()}]}}]
        }

    monkeypatch.setattr(ai, "call", fake)
    state = await ai.workflow(retrieve).ainvoke(
        {"owner": "one", "question": "test", "query": "first"}
    )
    assert calls == ["first", "again"] and ai.checked(state)[0] == "A"


def test_protected():
    client = TestClient(main.app)
    assert client.get("/health").status_code == 200
    for path in ["/documents", "/search?q=test"]:
        assert client.get(path).status_code in (401, 403)


def test_tenant_delete(monkeypatch):
    user, doc = uuid4(), uuid4()

    async def sql(stmt, *args):
        assert "owner_id=%s" in stmt and args == (doc, user)
        return []

    monkeypatch.setattr(main, "sql", sql)
    main.app.dependency_overrides[main.identity] = lambda: user
    try:
        client = TestClient(main.app)
        assert client.delete("/documents/" + str(doc)).status_code == 404
        assert (
            client.post("/documents", files={"file": ("fake.pdf", b"no")}).status_code
            == 415
        )
    finally:
        main.app.dependency_overrides.clear()
