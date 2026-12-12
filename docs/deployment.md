# Hosted release checklist

## Publish the interactive demo

Use a GitHub repository with Actions enabled. Under **Settings → Pages** select **GitHub Actions** as the source. Push the main branch or run **Test and publish** from Actions. Open the deployment URL reported by the publish job. No provider account is needed for sample mode.

## Add the authenticated cloud workspace

1. Create a dedicated [Supabase project](https://supabase.com/dashboard/new). Keep the nexus schema outside the Data API. Disable open sign-ups and create a confirmed email/password account for the demo. The Render Blueprint applies [the schema](../db/001.sql) if it is absent. A partial schema fails startup instead of overwriting existing data.
2. Create a Gemini API key for a project with access to the generation and embedding models. Review the [provider terms](https://ai.google.dev/gemini-api/terms) and [quotas](https://ai.google.dev/gemini-api/docs/rate-limits). Use synthetic material, restrict who can sign in and leave billing disabled for a zero-cost prototype.
3. [Deploy to Render](https://render.com/deploy?repo=https://github.com/rohithatim/nexus-ai) using [render.yaml](../render.yaml). Review the free plan and enter the four required values below in the hosting dashboard. The app uses a database owner connection from the server. Use a dedicated database and never expose this URL to browsers.
4. Check the deployed API at `/health` and `/ready`. The latter checks access to the document table.
5. Open the Render URL in a browser. The app loads in sample mode with an option to sign in. This setup requires no additional GitHub variables.
6. Sign in on the published site. Open Knowledge base, upload a small synthetic PDF, wait for Ready, ask a question and click the citation. Compare semantic and keyword rankings in Playground. Delete the document and verify it is gone. Recheck isolation with a second account.

| Render environment | Value |
| --- | --- |
| DATABASE_URL | Supabase session pooler PostgreSQL URI with encoded password and SSL required |
| SUPABASE_URL | Supabase project URL |
| SUPABASE_KEY | Supabase publishable key starting with sb_publishable_ |
| GEMINI_API_KEY | Server-only Gemini key |
| FRONTEND_ORIGIN | Optional for a separate frontend only. Exact Pages origin including scheme, without a path or trailing slash |
| GEMINI_MODEL | Optional override for the generation model |

## Optional independent vision check

To validate Gemini before deploying a persistent backend, add a free-tier **GEMINI_API_KEY** as a repository Actions secret. From Actions, manually run **Verify hosted Gemini vision** on main. The test embeds a synthetic chart and asks for the tallest bar without providing its label in text. It checks the answer and the citation. It uses model quota and never runs on pushes or pull requests. Remove the secret after the check if no longer needed.

## Optional separate Pages frontend

Only for a split deployment, set FRONTEND_ORIGIN on Render, enter these three **public** variables in GitHub Actions settings and rerun Test and publish. Leave them unset for the independent demo.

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
