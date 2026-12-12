# NexusAI

[**Open the interactive demo**](https://rohithatim.github.io/nexus-ai/) · [Build status](https://github.com/rohithatim/nexus-ai/actions/workflows/delivery.yml) · [Cloud setup](docs/deployment.md)

**Ask questions across documents and see the page behind each answer.** NexusAI combines multimodal page embeddings, PostgreSQL full-text search and a bounded LangGraph workflow. A retrieval playground lets you inspect which pages each method found.

![NexusAI showing a sourced revenue comparison, a quarterly trend and the highlighted source page](docs/workspace.png)

## Try the sample workspace

1. Open the [demo workspace](https://rohithatim.github.io/nexus-ai/) in a desktop or mobile browser.
2. Select the second citation in the revenue answer to trace the increase to enterprise sales.
3. Open **Playground** and search for `growth`. Compare keyword matches with synonym expansion and fused rankings.
4. Try an unrelated query to see the empty-evidence state.

The public sample contains four fictional documents, four curated answers and browser-side excerpt search. It remains available when the backend sleeps. The sign-in option appears only after cloud configuration. Signed-in searches use actual embeddings and full-text retrieval.

## How a question becomes an answer

```mermaid
flowchart LR
  Client[React + TypeScript] -->|Bearer token| API[FastAPI]
  API --> Auth[Supabase Auth]
  API -->|Upload| Jobs[(Postgres leases)]
  Jobs --> Worker[PDF and image worker]
  Worker -->|Page image and text| Embed[Gemini Embedding 2]
  Embed --> Index[(pgvector + GIN)]
  API --> Graph[LangGraph]
  Graph -->|Query embedding| Index
  Index --> Fusion[Reciprocal rank fusion]
  Fusion -->|Top five pages| Vision[Gemini Flash Lite]
  Vision --> Check[Check citation IDs]
  Check --> Client
  Vision -->|Insufficient evidence, once| Graph
```

**Page-level retrieval.** Each page keeps a JPEG preview, native text and a joint 768-dimensional embedding. Scans and diagrams remain searchable via vision even without a text layer. Keyword search only sees extracted text and the filename.

**Ranking.** Both retrievers contribute up to 20 hits. For each page the API sums `1 / (60 + rank)` across lists and sends up to five distinct pages to Gemini. The model may reformulate a query once. Invalid or missing reference numbers suppress the answer. Valid references establish provenance, but do not guarantee factual accuracy.

**Concurrency.** Workers claim queued documents with `FOR UPDATE SKIP LOCKED`, refresh their six-minute lease per page and stop after three attempts. Owner-scoped SHA-256 deduplication and unique page keys make repeated submissions safe. Unfinished documents remain invisible to search.

**Isolation.** FastAPI verifies the session with Supabase Auth. Owner IDs come from verified identities. A composite foreign key prevents a page from belonging to another user's document. The API checks owner scope on every user query. Each account has one private library. No shared team roles are implemented.

## Cloud release

[Deploy the full workspace to Render](https://render.com/deploy?repo=https://github.com/rohithatim/nexus-ai) · [Deployment checklist](docs/deployment.md)

The Docker image serves the web client and API from one origin. The Render Blueprint initializes a fresh PostgreSQL schema on startup. GitHub Pages continues to serve the independent sample. Use only public or synthetic documents with the free Gemini tier.

| Layer | Implementation |
| --- | --- |
| Browser | React, TypeScript, Vite and Playwright |
| HTTP | FastAPI, Pydantic, HTTPX and Tenacity |
| AI | LangGraph, Gemini Embedding 2 and Gemini 3.1 Flash-Lite |
| Data | PostgreSQL, psycopg pool, pgvector HNSW and GIN |
| Delivery | Docker, Render blueprint and GitHub Actions |

## Engineering checks

The delivery workflow builds the interface, runs browser tests, exercises the database migration with PGlite and pgvector, runs Python checks and builds the API image before publishing Pages.

```sh
npm ci
npm run build
npx playwright install chromium
CI=true npm test
node tests/database.mjs
uv sync --frozen --python 3.12
uv run pytest -q
uv run ruff check api tests evaluations
```

### Retrieval experiment

[evaluations/benchmark.py](evaluations/benchmark.py) generates a 12-page fictional company handbook with two visual charts and a labeled question per page. It uploads the corpus to a dedicated empty test account, waits for indexing, compares keyword, semantic and hybrid retrieval, then deletes its upload. Run it in a private CI job with `NEXUS_API` and a short-lived `NEXUS_TOKEN` stored as environment secrets.

```sh
uv run python evaluations/benchmark.py
```

The report contains Recall@5, MRR@20 and median search time. Each question has one expected page. This is a smoke benchmark. No live quality, latency or throughput figures have been established.

## Boundaries and next steps

This release is a portfolio prototype. Uploads are limited to 5 MiB, 12 PDF pages and 16 megapixels per standalone image. The daily allowance per authenticated user is 40 units, with five per upload and one per chat or search. Provider calls can exceed the number of units. Chat history is held in the current tab. Results arrive after citation validation.

Before opening uploads to the public, isolate parsing in resource-limited workers, apply request limits at the edge and add global spend controls. For larger datasets, move previews to private object storage, benchmark filtered HNSW recall against exact search, and scale workers separately. Shared workspaces, reranking, streaming, tracing and a larger human-labeled evaluation are follow-up work.
