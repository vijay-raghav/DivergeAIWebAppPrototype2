# Cloudflare deployment

The Worker serves the built React app and `/api` on the same origin. Bedrock calls use a server-side bearer secret. Saved runs and judgments live in D1. Local Express development continues to use the local filesystem.

## Initial deployment

```sh
npm install
npm run cf:login
```

For this account the `divergeai` database is already created and bound in `wrangler.jsonc`. For another account: run `npm run cf:db:create` and replace `database_id` in that file with the returned ID, retaining binding name `DB`.

```sh
npm run cf:db:migrate
npm run cf:deploy
npx wrangler secret put DEMO_PASSWORD
npx wrangler secret put AWS_BEARER_TOKEN_BEDROCK
```

Enter a strong invite password at the first prompt and a fresh us-east-1 Bedrock API key at the second prompt. Do not put secret values in command arguments, source, or `wrangler.jsonc`. Deployment stays closed (503) without a password. With a password configured, all pages, assets, and API routes require HTTP Basic authentication: username `demo`, password chosen above. This works over the deployed HTTPS URL. Share both URL and credentials directly with your testers. Browser password caching can require a private window when switching credentials.

This deployment also accepts the existing password secret named `haii_demo`. If both names exist, `DEMO_PASSWORD` takes precedence. The username remains `demo`.

The existing local `.env` is **not uploaded** automatically. To refresh an expired Bedrock key, run `npx wrangler secret put AWS_BEARER_TOKEN_BEDROCK` again; this updates the deployed Worker. No frontend rebuild is needed. Use `npx wrangler secret list` to check names without reading values.

## Update deployment

```sh
npm run cf:test
npm test
npm run typecheck
npm run cf:check
npm run cf:deploy
```

`cf:check` bundles locally without publishing. `cf:deploy` builds React and uploads the Worker/assets. Cloudflare prints the actual `workers.dev` URL. A custom domain is optional. Static asset requests always pass through the password gate (`run_worker_first`); do not disable that setting.

## Local Worker development

```sh
cp .dev.vars.example .dev.vars
# Fill in the values locally.
npm run cf:db:local
npm run cf:dev
```

Visit `http://localhost:8787` with username `demo` and your local password. Local D1 and `.dev.vars` are separate from remote bindings/secrets. `.env` and `.dev.vars` files remain ignored by Git. Test and local fake-token configurations cannot perform real inference until you enter valid credentials.

## Limits and records

Three concurrent comparisons are coordinated through expiring D1 leases, rather than a global variable in a Worker isolate. The default quota is 100 comparison attempts per UTC day across the demo, configurable using `MAX_RUNS_PER_DAY` (1–1000). An attempt consumes quota once it acquires a slot; errors also consume quota. This is a request quota, not a dollar cap. A run has up to three answer calls, one comparator call, and one validation repair. Disconnects trigger cancellation where the runtime reports them; already accepted inference may still be billed.

Runs and decisions persist across deploys. Everyone with the shared demo password belongs to the same study access group; this is not individual participant authentication. Saved-run IDs can be shared within that group. Do not collect sensitive participant information in prompts. Rotate the password after the pilot and remove/disable the Worker when done.

Export study data to a local SQL file:

```sh
npx wrangler d1 export divergeai --remote --output study-export.sql
```

The exported file contains study content. Store it appropriately and exclude it from source control. The local `.data` history is not automatically migrated to D1.

Check the Cloudflare dashboard under Workers & Pages → divergeai for deployments and runtime logs. The app returns sanitized provider failures, including expired Bedrock keys, rather than exposing the key. Both two/three-model selection and comparator selection remain available.
