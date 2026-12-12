"""Create a synthetic corpus and measure hosted retrieval against page labels."""

import asyncio
import json
import os
import statistics
import sys
import time
from pathlib import Path

import httpx
import pymupdf

DATA = [
    (
        "Onboarding",
        "New hires receive a laptop on day two.",
        "When do new hires get a laptop?",
    ),
    (
        "Travel",
        "Hotel stays require approval above 180 USD per night.",
        "What is the nightly hotel limit before approval?",
    ),
    (
        "Operations",
        "Incident reports must be filed within two business days.",
        "When must incident reports be filed?",
    ),
    (
        "Training",
        "Each engineer can spend 600 USD per year on courses.",
        "What is the annual course budget per engineer?",
    ),
    (
        "Sales",
        "Enterprise expansion contributed 1.9 million in Q4.",
        "How much growth came from enterprise expansion in Q4?",
    ),
    (
        "Support",
        "Weekend tickets are reviewed by the Dublin team.",
        "Who handles weekend support tickets?",
    ),
    (
        "Remote work",
        "Employees can work remotely on Fridays.",
        "Which weekday allows remote work?",
    ),
    (
        "Procurement",
        "Hardware orders above 500 USD require two approvers.",
        "How many approvals does a 900 USD hardware order need?",
    ),
    (
        "Recycling",
        "Return old laptops to reception on the first floor.",
        "Where should old laptops be dropped off?",
    ),
    (
        "Planning",
        "Roadmap discussions take place every six weeks.",
        "How frequently are roadmap discussions held?",
    ),
    (
        "Revenue",
        "Quarterly revenue in millions",
        "Which quarter had the largest revenue bar?",
    ),
    (
        "Retention",
        "Annual retention by region",
        "What region has the highest retention rate?",
    ),
]


def corpus():
    with pymupdf.open() as doc:
        for i, (title, body, _) in enumerate(DATA):
            p = doc.new_page(width=600, height=420)
            p.insert_text((40, 60), title, fontsize=23)
            p.insert_text((40, 105), body, fontsize=14)
            if i >= 10:
                for j, v in enumerate(
                    [12, 14, 16, 19] if i == 10 else [91, 96, 88, 85]
                ):
                    x = 55 + 125 * j
                    h = (v if i == 10 else v - 75) * 9
                    p.draw_rect((x, 340 - h, x + 70, 340), fill=(0, 0.5, 0.4))
                    p.insert_text(
                        (x, 365),
                        ("Q" + str(j + 1))
                        if i == 10
                        else ["West", "North", "East", "South"][j],
                    )
        return doc.tobytes()


def metrics(ranks):
    return {
        "recall@5": sum(0 < r <= 5 for r in ranks) / len(ranks),
        "mrr@20": statistics.mean(1 / r if r else 0 for r in ranks),
    }


async def evaluate():
    base = os.environ["NEXUS_API"].rstrip("/")
    async with httpx.AsyncClient(
        base_url=base + "/",
        headers={"Authorization": "Bearer " + os.environ["NEXUS_TOKEN"]},
        timeout=120,
    ) as client:
        name = "Meridian-test.pdf"
        response = await client.post("documents", files={"file": (name, corpus())})
        response.raise_for_status()
        doc = response.json()["id"]
        try:
            for _ in range(120):
                rows = (await client.get("documents")).raise_for_status().json()
                state = next(r["status"] for r in rows if r["id"] == doc)
                if state == "ready":
                    break
                if state == "failed":
                    raise RuntimeError("Ingestion failed")
                await asyncio.sleep(5)
            else:
                raise TimeoutError("Index not ready")
            ranks = {}
            elapsed = []
            for n, (_, _, q) in enumerate(DATA, 1):
                start = time.perf_counter()
                result = (
                    (await client.get("search", params={"q": q}))
                    .raise_for_status()
                    .json()
                )
                elapsed.append(time.perf_counter() - start)
                for m, hits in result.items():
                    position = next(
                        (
                            i
                            for i, h in enumerate(hits, 1)
                            if h["name"] == name and h["page"] == n
                        ),
                        0,
                    )
                    ranks.setdefault(m, []).append(position)
            print(
                json.dumps(
                    {
                        "questions": len(DATA),
                        "median_search_seconds": statistics.median(elapsed),
                        "results": {k: metrics(v) for k, v in ranks.items()},
                    },
                    indent=2,
                )
            )
        finally:
            (await client.delete("documents/" + doc)).raise_for_status()


if __name__ == "__main__":
    if "--write-sample" in sys.argv:
        Path("Meridian-test.pdf").write_bytes(corpus())
    else:
        asyncio.run(evaluate())
