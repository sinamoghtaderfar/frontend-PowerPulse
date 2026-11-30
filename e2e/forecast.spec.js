import { expect, test } from "@playwright/test";

/**
 * Runs against the real (healthy) API (see playwright.config.js). Expected
 * values are read from the API itself, so the test checks that what the
 * backend returns is what the user sees — not hard-coded numbers.
 * The degraded scenario is in degraded.spec.js.
 */
const API_URL = `http://127.0.0.1:${process.env.E2E_API_PORT ?? "8000"}`;
const NAMES = { prophet: "Prophet", random_forest: "Random Forest", xgboost: "XGBoost", persistence: "Persistence" };
const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let api;

test.beforeAll(async ({ request }) => {
  const [health, all, history] = await Promise.all([
    request.get(`${API_URL}/health`),
    request.get(`${API_URL}/forecast/all?years_ahead=10`),
    request.get(`${API_URL}/history`),
  ]);
  expect(health.ok(), `GET /health returned ${health.status()}`).toBe(true);
  expect(all.ok(), `GET /forecast/all returned ${all.status()}`).toBe(true);
  expect(
    history.ok(),
    `GET /history returned ${history.status()}: this frontend needs API >= 1.3 ` +
      "(api-Forecast-PowerPulse branch feat/history-endpoint-and-resilience); is the backend checkout older?"
  ).toBe(true);
  api = { health: await health.json(), all: await all.json(), history: await history.json() };
  if (process.env.E2E_REQUIRE_ALL_MODELS === "1") {
    expect(api.health.status, "all models must load in CI").toBe("healthy");
  }
});

const available = () => Object.keys(NAMES).filter((m) => api.all.forecasts[m]?.length);

test("healthy API: every model loads and renders without degradation notices", async ({ page }) => {
  test.skip(process.env.E2E_REQUIRE_ALL_MODELS !== "1", "set E2E_REQUIRE_ALL_MODELS=1 where all models can load");
  expect(api.health).toMatchObject({ status: "healthy", models_loaded: true });
  expect(api.all.metadata.unavailable_models).toEqual([]);
  expect(available()).toEqual(Object.keys(NAMES));
  await page.goto("/");
  await expect(page.getByRole("status", { name: /API online/ })).toBeVisible();
  for (const model of Object.keys(NAMES)) {
    await expect(page.getByText(`${NAMES[model]} · ${api.all.forecasts[model].at(-1).year}`)).toBeVisible();
  }
  await expect(page.getByText(/currently unavailable/)).toHaveCount(0);
});

test("overview renders the API's forecasts, roles and observed history", async ({ page }) => {
  await page.goto("/");
  const { metadata } = api.all;

  for (const model of available()) {
    const last = api.all.forecasts[model].at(-1);
    const card = page.locator(".MuiCard-root").filter({ hasText: `${NAMES[model]} · ${last.year}` });
    await expect(card).toContainText(fmt.format(last.forecast));
    if (model === metadata.benchmark_model) await expect(card).toContainText("Benchmark");
    if (model === metadata.recommended_model) await expect(card).toContainText("Recommended");
  }
  for (const model of metadata.unavailable_models) {
    await expect(page.getByText(new RegExp(`${NAMES[model]} is currently unavailable`))).toBeVisible();
  }

  const figure = page.getByRole("figure", { name: "Observed history and model forecasts" });
  const first = api.history.observations[0];
  const lastObserved = api.history.observations.at(-1);
  await expect(figure).toContainText(
    `Observed electricity generation from ${first.year} (${fmt.format(first.value)} TWh) to ${lastObserved.year} (${fmt.format(lastObserved.value)} TWh)`
  );
  const chart = figure.getByRole("img", { name: /Observed history and model forecasts/ });
  await expect(chart).toBeVisible();

  // Tooltip in the forecast period lists the forecasts of that year.
  await chart.scrollIntoViewIfNeeded();
  const box = await chart.boundingBox();
  await chart.hover({ position: { x: box.width * 0.97, y: box.height * 0.5 } });
  await expect(page.locator(".recharts-tooltip-wrapper")).toContainText("· forecast");

  // Observed values are available as an accessible table.
  await page.getByRole("button", { name: "Show observed data" }).click();
  const table = page.getByRole("table", { name: "Observed electricity generation by year" });
  await expect(table.getByRole("row")).toHaveCount(api.history.observations.length + 1);
});

test("compare page shows the API's backtest evidence", async ({ page }) => {
  await page.goto("/compare");
  const table = page.getByRole("table", { name: "Backtest error by model and horizon" });
  for (const model of available()) {
    const evidence = api.all.metadata.evidence[model];
    if (!evidence) continue;
    const row = table.getByRole("row", { name: new RegExp(escape(NAMES[model])) });
    await expect(row).toContainText(fmt.format(evidence.by_horizon["1"].mae));
  }
});

test("long horizons are flagged as exploratory", async ({ page }) => {
  await page.goto("/compare");
  await page.getByRole("button", { name: "15 years ahead" }).click();
  const lastObservedYear = api.all.metadata.assumptions.last_observed_year;
  await expect(page.getByText(`Years after ${lastObservedYear + 10} are exploratory`)).toBeVisible();
  const table = page.getByRole("table", { name: /Forecast comparison by year/ });
  await expect(table.getByText("exploratory")).toHaveCount(5);
});

test("the persistence benchmark page repeats the last observation", async ({ page }) => {
  test.skip(!available().includes("persistence"), "persistence model not loaded");
  await page.goto("/forecast?model=persistence");
  await expect(page.getByRole("heading", { level: 1, name: "Persistence forecast" })).toBeVisible();
  const values = page.getByRole("table", { name: "Persistence forecast values by year" });
  const lastObserved = fmt.format(api.history.observations.at(-1).value);
  await expect(values.getByText(lastObserved, { exact: true })).toHaveCount(10);
  await expect(page.getByRole("table", { name: "Persistence backtest error by horizon" }).getByRole("row")).toHaveCount(11);
});
