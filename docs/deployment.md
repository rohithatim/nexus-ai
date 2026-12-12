# Hosted release checklist

## Publish the interactive demo

Use a GitHub repository with Actions enabled. Under **Settings → Pages** select **GitHub Actions** as the source. Push the main branch or run **Test and publish** from Actions. Open the deployment URL reported by the publish job. No provider account is needed for sample mode.

## Add the authenticated cloud workspace

1. Create a dedicated Supabase project. In SQL Editor run [the schema](../db/001.sql) once. Keep the nexus schema outside the Data API. Disable open sign-ups and create a confirmed email/password account for the demo.
2. Create a Gemini API key for a project with access to the generation and embedding models. Review the [provider terms](https://ai.google.dev/gemini-api/terms) and [quotas](https://ai.google.dev/gemini-api/docs/rate-limits). Use synthetic material, restrict who can sign in and leave billing disabled for a zero-cost prototype.
3. Create a Render Blueprint from this repository using [render.yaml](../render.yaml). Enter the values below in the hosting dashboard. The app uses a database owner connection from the server. Use a dedicated database and never expose this URL to browsers.
4. Check the deployed API at `/health` and `/ready`. The latter checks access to the document table.
5. Enter the three **public** build variables below in GitHub **Settings → Secrets and variables → Actions → Variables**. Re-run the workflow. The app loads in sample mode with an option to sign in.
6. Sign in on the published site. Open Knowledge base, upload a small synthetic PDF, wait for Ready, ask a question and click the citation. Compare semantic and keyword rankings in Playground. Delete the document and verify it is gone. Recheck isolation with a second account.

| Render environment | Value |
| --- | --- |
| DATABASE_URL | Supabase session pooler PostgreSQL URI with encoded password and SSL required |
| SUPABASE_URL | Supabase project URL |
| SUPABASE_KEY | Supabase publishable key |
| GEMINI_API_KEY | Server-only Gemini key |
| FRONTEND_ORIGIN | Exact Pages origin including scheme, without a path or trailing slash |
| GEMINI_MODEL | Optional override for the generation model |

| Public GitHub variable | Value |
| --- | --- |
| VITE_API_URL | Render HTTPS base URL without a trailing slash |
| VITE_SUPABASE_URL | Supabase project URL |
| VITE_SUPABASE_KEY | Supabase publishable key only |

All VITE variables are public. Never add database credentials, service-role keys or Gemini secrets to them. Avoid sharing an origin with untrusted Pages applications. Use a dedicated domain for real user sessions.

## Processing and recovery

The default web service runs one in-process queue consumer. It can sleep, delaying queued jobs. Open the knowledge base to resume the service. After a permanent failure, check logs for the failure class, delete the failed upload and retry with a smaller file. The upload bytes are discarded after completion. Page previews and native text persist until document deletion.

For separate workers, set WORKER to off on the web service and start the same image with `python -m api.worker` and the same private environment. Budget five database connections per process. Keep embedding model and dimensions fixed until a versioned reindex is ready.

## What to verify before scaling

Measure retrieval against an exact-search baseline per tenant, test worker recovery after lease expiry and report end-to-end latency separately from model-free load tests. Free hosting can sleep or hit quotas. Keep the static sample accessible independently of cloud service health.
