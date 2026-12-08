# DivergeAI

Compare AI answers, inspect meaningful differences, and decide what to check next.

DivergeAI is a human–AI interaction research prototype built for Carnegie Mellon's 05-318/518 course (Fall 2026, Option A). It sends one question to two or three selected models through Amazon Bedrock, then uses a separately selected comparator to organize shared claims and differences. Original answers and quoted excerpts remain available for inspection.

**Agreement is not verification.** The comparator can make mistakes. Suggested checks are proposals: the application does not retrieve external sources, execute tests, or establish which answer is correct.

## Demo and interface versions

Hosted prototype: [divergeai.vijaysgr8.workers.dev](https://divergeai.vijaysgr8.workers.dev/?version=v2). The shared demo requires credentials from the project team, and live inference depends on active AWS access. Credentials are not included in this repository.

Demo video: **TBD — recording in preparation.**

| Condition | What it shows | URL parameter |
| --- | --- | --- |
| Baseline | Original answers without comparator labels or cards | `?version=baseline` |
| V1 | Shared claims, differences, source excerpts, suggested checks, and prominent claim-assessment forms | `?version=v1` |
| V2 | Clearer verification limits, tentative labels, collapsed optional assessments, and next-check/change-of-mind prompts | `?version=v2` |

V1 is the default. Its individual assessments were already optional; V2 makes that clearer. A common overall study-response form was subsequently added to all conditions. Baseline is a **multi-model** baseline; the backend still generates comparison output but the interface hides it. These versions support a proposed controlled study; their existence does not establish that the study was completed.

The **Scripted demo** mode contains illustrative scenarios and metrics. Editing its question does not regenerate those answers. Use **Live Bedrock** for real inference. Live mode is the default.

## Features

- Two or three answerers, selected per run from eight catalog entries.
- Separate comparator selection using structured-output-compatible models.
- Parallel answering with identical instructions; meaning-based comparison rather than a text diff.
- Shared claims and differences labeled as contradiction, different assumptions, uncertainty, or different recommendations.
- Numbered excerpt references resolved to original answer text and validated with Zod.
- At most one comparator repair attempt after validation failure; original answers remain available on failure.
- Initial judgment/confidence, optional claim assessments, and an overall decision form.
- Saved-run replay, comparison JSON export, and downloadable study responses.
- Local Express backend or Cloudflare Workers deployment with D1 storage.

### Models

The catalog in [`server/models.ts`](server/models.ts) is configured for `us-east-1`. Availability depends on account access, provider requirements, and quotas.

| Provider | Answer models | Comparator choices |
| --- | --- | --- |
| Amazon | Nova Pro, Lite, Micro, Premier | — |
| Mistral | Mistral Large 3, Ministral 3 14B | Either |
| Meta | Llama 3.3 70B, Llama 4 Scout | — |

Amazon entries are proprietary; Mistral and Meta entries have open weights under their respective licenses. Hosted inference is paid regardless of weight availability. Distinct providers do not guarantee independent errors. A comparator may also be an answerer; separate selection describes its role, not necessarily a different underlying model.

## Run locally

### 1. Install

Use Node.js **22.19 or newer** and npm. The npm lockfile is the installation reference for these instructions.

```sh
git clone https://github.com/vijay-raghav/DivergeAIWebAppPrototype2.git
cd DivergeAIWebAppPrototype2
npm ci
cp .env.example .env
```

### 2. Configure Amazon Bedrock

Edit your local `.env`:

- Keep `AWS_REGION=us-east-1` to use the curated model catalog.
- Set `AWS_BEARER_TOKEN_BEDROCK` to a valid Bedrock API key, **or** leave it unset and configure an authenticated `AWS_PROFILE`/standard AWS SDK credential chain.
- Keep or update the default answer/comparator IDs from `.env.example`.
- Confirm access to your selected models in your own AWS account. Seeing a model in the catalog does not establish invocation permission.

Credentials stay on the backend. Never put them in `VITE_` variables, commit filled configuration files, or paste them into issues. If using a temporary Bedrock key, refresh it when it expires and restart the local API.

See AWS documentation for [Bedrock API keys](https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys.html), the [SDK credential chain](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html), and [Converse](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html). The selected comparator must support the structured-output configuration used by this project.

### 3. Start the backend and frontend

Terminal 1:

```sh
npm run server
```

Terminal 2:

```sh
npm run dev
```

Open **http://localhost:8443/?version=v2**. Vite proxies `/api` to the Express server at `127.0.0.1:3001`. If the development server is already running in Figma Make, use that server rather than starting a duplicate. Keep `API_PORT=3001` unless you also update the Vite proxy.

`ALLOWED_ORIGINS` must include the exact frontend origin. The local API binds to loopback and does not implement the deployed password gate. It is intended for local development.

### 4. Make a comparison

1. Select two or three distinct answerers and a supported comparator.
2. Enter a question and, optionally, your initial judgment and confidence.
3. Click **Compare answers**.
4. Inspect the original answers, shared claims, differences, and supporting excerpts.
5. Treat proposed checks as unfinished work. Record what you actually verified separately.

A run uses two or three answering calls, one comparison call, and at most one additional comparison repair call. Cancelling cannot undo inference already accepted or billed by the provider. Health/configuration checks do not verify AWS permissions or perform inference.

## Deploy to Cloudflare

The Worker serves both the frontend and API; D1 stores runs and individual claim judgments. A static frontend deployment alone is insufficient.

Full instructions: [`CLOUDFLARE.md`](CLOUDFLARE.md).

For your own Cloudflare account:

```sh
npm ci
npx wrangler login
npm run cf:db:create
```

Replace the `database_id` in `wrangler.jsonc` with the ID returned for **your** database. Retain binding `DB` and the migrations directory. The checked-in database ID identifies the original deployment and is not reusable access to it. Choose a different Worker/database name if needed.

Then:

```sh
npm run cf:db:migrate
npx wrangler secret put DEMO_PASSWORD
npx wrangler secret put AWS_BEARER_TOKEN_BEDROCK
npm run cf:deploy
```

Enter secret values only at Wrangler's prompts. Use username **`demo`** and your chosen password at the deployed URL. Keep `assets.run_worker_first` enabled so the password gate covers assets as well as API routes. `.env` is not uploaded to the Worker; local development and deployed secrets are separate.

The deployment permits three concurrent comparisons and defaults to 100 comparison attempts per UTC day. `MAX_RUNS_PER_DAY` is a request quota, not a dollar budget. The shared password is not individual participant authentication or per-user data isolation.

## Architecture

```text
React interface (baseline / V1 / V2)
             |
       /api/compare
             |
Express locally / Cloudflare Worker when deployed
             |
Bedrock: 2–3 answerers in parallel
             |
Bedrock: structured comparator
             |
Resolve quote IDs → schema / quotation / coverage checks
             |
Saved result → interface / replay / JSON export
```

The comparator sees anonymous response IDs rather than vendor names. Initial human judgments are recorded but are not passed to the models. The implemented pipeline is one prompted semantic comparison; it does not contain a separate NLI classifier or asymmetric critic-role pipeline.

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Interface condition and live/scripted mode selection |
| `src/components/LiveComparison.tsx` | Live baseline and V2 interfaces |
| `src/components/LiveComparisonV1.tsx` | Preserved V1 interface |
| `src/components/StudyDecision.tsx` | Overall judgment and downloadable study response |
| `server/pipeline.ts` | Answer/comparator prompts, parallel calls, quote checks, bounded repair |
| `server/models.ts` | Allowed model catalog and selection validation |
| `shared/comparison.ts` | Schemas, result types, and difference labels |
| `server/index.ts`, `server/store.ts` | Local API and filesystem persistence |
| `worker/` | Deployed API, Bedrock adapter, authentication, and D1 integration |
| `migrations/` | D1 database schema |
| `research/study_protocol.md` | Proposed comparator and interface evaluations |

## Persistence, exports, and replay

| Record | Local Express | Deployed Worker |
| --- | --- | --- |
| Comparison runs | `.data/<run-id>.json` | D1 `runs` |
| Individual claim judgments | `.data/<run-id>.decisions.jsonl` | D1 `decisions` |
| Overall study responses | Explicit browser download | Explicit browser download |

The **Export run JSON** button exports the comparison, not the separate claim-judgment log. **Download study response** exports the overall form; it is not automatically stored on the server and can be lost if you leave the page first.

To replay, copy the ID beside **Run:**, open **Replay a saved run without inference**, paste the ID, and choose **Load run**. Load the same ID in each interface to hold content fixed. Individual claim assessments are hidden in replay; a new overall study response can still be downloaded. A stored run's initial judgment/confidence belongs to its creator, not necessarily the replay viewer.

API endpoints:

- `GET /api/health` — configuration/catalog only.
- `POST /api/compare` — JSON with `prompt`, optional `initialJudgment`, `initialConfidence`, `answerModels`, and `comparatorModel`; returns newline-delimited JSON events.
- `GET /api/runs/:id` — saved comparison.
- `POST /api/runs/:id/decisions` — individual claim judgment.

## Checks

```sh
npm test
npm run cf:test
npm run typecheck
npm run build
```

The tests use fake model calls or mocked services and do not require AWS credentials or perform paid inference. `npm run cf:check` additionally builds and bundles the Worker without publishing it. Account-specific model access still requires a real invocation in your environment.

## Research context and limitations

Discovery interviews, V1 sessions, and V2 follow-ups informed the interface revisions. They are formative evidence, not a completed controlled comparison or proof that V2 improves decision quality. Increased confidence alone does not establish appropriate reliance.

The [study protocol](research/study_protocol.md) separates offline comparator evaluation from interface evaluation with frozen answers and comparator output. Neither the protocol nor the presence of baseline/replay should be read as completed experimental results.

Current limitations include semantic comparator errors, shared model errors, missed single-model assertions or omissions, and the absence of independent factual verification. The overall form records self-reported verification, lacks participant assignment and source-use telemetry, and inherits the run's initial confidence value. It needs further instrumentation before unattended study use.

Interview transcripts, participant records, local run data, generated presentations/reports, and recordings are not included in this code publication. Use non-sensitive prompts: live questions go to AWS, and prompts/answers are retained for replay by the host.

## Team and acknowledgments

- **Vijay Raghavan:** overall implementation and code changes.
- **Selina Seohyun Lee:** user research and testing.
- **Shruti Sharma:** user research and testing.

The initial frontend was developed in Figma Make and extended using AI-assisted coding. Existing resources include React, Vite, Tailwind CSS, Lucide, Zod, Amazon Bedrock, and Cloudflare. ChainForge is a related-work precedent; its code is not integrated into this application.

Design and evaluation references:

- Amershi et al. (2019), [Guidelines for Human-AI Interaction](https://doi.org/10.1145/3290605.3300233).
- Arawjo et al. (2024), [ChainForge](https://doi.org/10.1145/3613904.3642016) and its [repository](https://github.com/ianarawjo/ChainForge).
- Buçinca et al. (2021), [To Trust or to Think](https://doi.org/10.1145/3449287).
- Schemmer et al. (2023), [Appropriate Reliance on AI Advice](https://doi.org/10.1145/3581641.3584066).
