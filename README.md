# PowerPulse frontend

React + Vite + Material UI dashboard for the
[PowerPulse API](https://github.com/sinamoghtaderfar/api-Forecast-PowerPulse): observed annual
**electricity generation in Germany (TWh)** and forecasts from Prophet, Random Forest, XGBoost and a
**persistence benchmark** (every future year = last observed value).

Pages: Overview (observed history + forecasts), Model forecasts
(`/forecast?model=prophet|random-forest|xgboost|persistence`), Compare models, Methodology. Custom
forecasts are not supported by the API and are shown as unavailable.

## What the app shows — and what it does not claim

* **Benchmark and recommendation come from the API.** `metadata.benchmark_model` is labelled
  *Benchmark*, `metadata.recommended_model` *Recommended* (the API's rule: lowest mean backtest error
  relative to the benchmark over horizons 1–10; the benchmark is kept unless another model is more
  than 2 % better). The frontend never ranks models itself.
* **Backtest evidence** (`metadata.evidence`): MAE per horizon, bias, and MAE relative to the
  benchmark on the same forecasts, with the number of forecast origins (n). Shown as averages, not
  significance tests.
* **Horizon warnings** (`metadata.horizon_guidance`): an info notice for horizons with weak evidence
  (6–10 years) and a warning plus shaded, labelled years beyond the calibrated horizon (> 10 years:
  exploratory, no interval). `metadata.warnings` (e.g. a forecast reaching 0 TWh) are shown verbatim.
* **Intervals** (`metadata.intervals`): volatility-scaled split-conformal intervals targeting 95 %;
  their backtested coverage per horizon range is shown and flagged when clearly below target.
* **Observed history** (`/history`): exactly the validated observations returned by the API; nothing
  is interpolated. If the endpoint is unavailable the charts fall back to forecasts only.

## API contract used

| Request | Use |
|---|---|
| `GET /forecast/all?years_ahead=N` (1–50) | Forecast rows, growth summaries and metadata (above) |
| `GET /history` (API ≥ 1.3) | Observed generation, fetched once per session |
| `GET /health` | API status indicator |

All responses are validated and normalised in `src/utils/forecastTransforms.js`; unknown models or
malformed fields are dropped instead of rendered. Interval bounds can be `null` beyond the calibrated
horizon; charts then show the point forecast only.

## Development

```bash
npm ci
npm run dev        # http://localhost:5173, proxies /forecast/*, /history and /health to the API
npm run lint
npm test           # Vitest + Testing Library (fixtures captured from API 1.3)
npm run build
```

Start the API first (`python run.py` in the backend, port 8000).

### End-to-end tests (real backend + production build)

```bash
npx playwright install chromium        # once; or use an installed browser (below)
npm run test:e2e
```

Playwright starts two instances of `python run.py` in `../api-Forecast-PowerPulse` and `vite preview`
on port 4173, then checks that the values rendered match what the API returns:

* **healthy** API (port 8000): forecasts, roles, evidence, history, horizon warnings; with
  `E2E_REQUIRE_ALL_MODELS=1` also that all four models load and no degradation notice is shown;
* **degraded** API (port 8001): the same backend with `import xgboost` failing (stub in
  `e2e/fixtures/broken-xgboost`), checking the API's degraded health/readiness and that the app shows
  the remaining models and marks XGBoost unavailable. Variables: `E2E_BACKEND_DIR`,
`E2E_PYTHON` (a Python with the backend requirements), `E2E_BROWSER_CHANNEL=msedge|chrome` to use an
installed browser, `E2E_REQUIRE_ALL_MODELS=1` to fail if a model did not load (set in CI). The
`End-to-end` workflow runs the same tests against the backend's `main` branch (or a chosen ref via
*Run workflow*).

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | empty (same origin) | API origin for production builds, no trailing slash |
| `VITE_DEV_API_PROXY_TARGET` | `http://localhost:8000` | Backend used by the dev/preview proxy |

## Production checklist

- Serve `dist/` with an SPA fallback to `index.html` for client routes.
- Either set `VITE_API_BASE_URL` and add the frontend origin to the API's
  `POWERPULSE_CORS_ORIGINS`, or reverse-proxy `/forecast/*`, `/history` and `/health` to the API on
  the same origin. Proxy only `/forecast/` sub-paths: `/forecast` itself is a frontend route.
- The API must listen on a reachable interface (`POWERPULSE_HOST`, default `127.0.0.1`).
- Recommended deployment setup (Docker, Compose, reverse proxy, health checks, CI/CD):
  [`docs/DEPLOYMENT.md` in the API repository](https://github.com/sinamoghtaderfar/api-Forecast-PowerPulse/blob/main/docs/DEPLOYMENT.md).
