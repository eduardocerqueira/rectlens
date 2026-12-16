# Deployment

The public instance runs at **https://rectlens.eduardocerqueira.com**. Swagger is at `/docs`, MCP at `/mcp`, and the A2A agent card at `/.well-known/agent-card.json`. It is a temporary deployment for review. The service's own address, https://rectlens-834995535195.us-central1.run.app, serves the same app.

## Where it runs

| Piece | Choice |
|---|---|
| Runtime | Google Cloud Run, service `rectlens` in `us-central1`, project `rectlens-review` |
| Image | The repo's `Dockerfile`, built for `linux/amd64` and stored in Artifact Registry: `us-central1-docker.pkg.dev/rectlens-review/rectlens/rectlens` |
| Domain | Cloud Run domain mapping, with a Cloudflare DNS record `rectlens CNAME ghs.googlehosted.com` that is **DNS only** (not proxied), so Google can issue the certificate |
| Cost | Inside the Cloud Run and Artifact Registry free tiers at review traffic. A budget alert fires at $0.50 and $1 |

Cloud Run scales to zero. The first request after an idle period starts the container, which takes a few seconds.

## Settings for a public instance

| Setting | Value | Why |
|---|---|---|
| Server-side LLM key | not set | Visitors bring their own key for advanced mode, so nobody spends the owner's credits |
| `RECTLENS_LLM_ALLOW_CUSTOM_BASE_URL` | `false` | Stops visitors from making the server call a URL of their choice, such as the cloud metadata server |
| `RECTLENS_PUBLIC_URL` | `https://rectlens.eduardocerqueira.com` | The A2A agent card advertises this address |
| `RECTLENS_WEB_ANALYTICS_TOKEN` | the Cloudflare site token | Page views by country, see below |
| Max instances | 1 | Caps compute, and therefore cost |
| Service account | `rectlens-run`, no roles | The container can reach no other Google Cloud resource |
| CPU / memory | 1 vCPU, 512 MiB | Enough for the API, UI and SQLite |

Monitoring data lives in the container's in-memory filesystem. It starts empty whenever Cloud Run starts a new instance. The log-level endpoint has no authentication, so a visitor can change the level of this instance.

## Usage and alerts

- **Visitors:** Cloudflare Web Analytics, which is free. When `RECTLENS_WEB_ANALYTICS_TOKEN` is set, the server adds Cloudflare's beacon script to the UI page. The dashboard (Cloudflare → Analytics & Logs → Web Analytics) shows page views and visits by country, path, browser and referrer. According to Cloudflare, it does not collect visitors' personal data. It counts browser visits only. API, CLI, MCP and A2A calls show on the app's own **Monitoring** page, by client.
- **Load:** Cloud Run's metrics tab in the Google Cloud console shows requests, latency, instances, CPU and memory. Google Cloud metrics are free.
- **Alerts:** these email the project owner. Alerting is free until at least September 2027.

| Alert | Fires when |
|---|---|
| rectlens: high traffic | more than 1,000 requests in 5 minutes |
| rectlens: server errors | more than 5 HTTP 5xx responses in 5 minutes |
| rectlens: CPU above 80% | p95 CPU utilization above 80% for 5 minutes |
| rectlens: memory above 85% | p95 memory utilization above 85% of 512 MiB for 5 minutes |

The budget alert covers spending.

## Continuous deployment

Every merge to `main` deploys itself. The `deploy` job in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs after `lint`, `test` and `container` pass on `main`:

1. It builds the image and tags it `<VERSION>-<short commit SHA>`.
2. It pushes the image to Artifact Registry.
3. It moves the Cloud Run service to the new image. Only the image changes: the scaling limits, environment variables and service account stay as they are.
4. It fails unless the new revision answers `/api/v1/health`.

GitHub Actions shows each run as a deployment to the `production` environment.

| Piece | Setting |
|---|---|
| Credentials | No stored key. GitHub signs in to Google with its OIDC token through Workload Identity Federation (pool `github`, provider `rectlens-main`). The provider accepts only repository ID 1499459326, owner ID 5891263 and ref `refs/heads/main`, so a fork, a renamed repo or another branch cannot deploy |
| Deployer | Service account `rectlens-deployer`. It can push to this image repository, deploy this one service and run it as `rectlens-run`, and nothing else |
| Image retention | Artifact Registry keeps the 3 newest images and deletes older ones after a day, which stays inside the 0.5 GB free storage |

## Redeploy by hand

From the repo root, on `main`:

```sh
P=rectlens-review R=us-central1 V=$(cat VERSION)
IMG=$R-docker.pkg.dev/$P/rectlens/rectlens:$V
docker buildx build --platform linux/amd64 --provenance=false -t "$IMG" --push .
gcloud run deploy rectlens --project $P --region $R --image "$IMG" --quiet
```

The service keeps its settings across deploys. To create it from scratch:

```sh
gcloud run deploy rectlens --project $P --region $R --image "$IMG" \
  --port 8000 --allow-unauthenticated \
  --service-account rectlens-run@$P.iam.gserviceaccount.com \
  --min-instances 0 --max-instances 1 --cpu 1 --memory 512Mi \
  --set-env-vars RECTLENS_LLM_ALLOW_CUSTOM_BASE_URL=false,RECTLENS_PUBLIC_URL=https://rectlens.eduardocerqueira.com
gcloud beta run domain-mappings create --service rectlens \
  --domain rectlens.eduardocerqueira.com --project $P --region $R
```

Add the DNS record before creating the mapping. Google issues the certificate only after it sees the record, and it can take from a few minutes to about an hour; Google allows up to 24 hours. If the mapping is created first, Google backs off and retries less and less often.

## Shut down

Deleting the project removes the service, the image, the domain mapping and the service account, and stops all billing for it. Google keeps a deleted project for 30 days, during which it can be restored.

```sh
gcloud projects delete rectlens-review
```

Then delete the `rectlens` CNAME record in Cloudflare, and the budget named "rectlens-review 1 USD" in the billing account.
