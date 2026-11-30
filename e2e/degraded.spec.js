import { expect, test } from "@playwright/test";

/**
 * Degraded scenario against a REAL second API instance in which XGBoost cannot
 * be imported (see playwright.config.js). The page's API requests are routed
 * to that instance, so the production build renders its real responses.
 */
const DEGRADED_API_URL = `http://127.0.0.1:${process.env.E2E_DEGRADED_API_PORT ?? "8001"}`;
const isApiPath = (url) => /^\/(forecast\/|history$|health)/.test(url.pathname);
const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

let api;

test.beforeAll(async ({ request }) => {
  const [health, ready, all, history, xgboost] = await Promise.all([
    request.get(`${DEGRADED_API_URL}/health`),
    request.get(`${DEGRADED_API_URL}/health/ready`),
    request.get(`${DEGRADED_API_URL}/forecast/all?years_ahead=10`),
    request.get(`${DEGRADED_API_URL}/history`),
    request.get(`${DEGRADED_API_URL}/forecast/xgboost`),
  ]);
  api = { health: await health.json(), all: await all.json() };
  // The API itself reports the degradation correctly ...
  expect(health.status()).toBe(200);
  expect(api.health).toMatchObject({ status: "degraded", models_loaded: false });
  expect(api.health.models).toMatchObject({ xgboost: false, persistence: true });
  expect(ready.status()).toBe(503);
  expect(xgboost.status()).toBe(503);
  // ... and keeps serving the other models and the history.
  expect(all.status()).toBe(200);
  expect(api.all.forecasts.xgboost).toEqual([]);
  expect(api.all.metadata.unavailable_models).toContain("xgboost");
  expect(api.all.forecasts.persistence).toHaveLength(10);
  expect(history.status()).toBe(200);
  expect(api.all.metadata.recommended_model).not.toBe("xgboost");
});

test.beforeEach(async ({ page }) => {
  await page.route(isApiPath, async (route) => {
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: `${DEGRADED_API_URL}${url.pathname}${url.search}` });
    await route.fulfill({ response });
  });
});

test("overview shows the remaining models and says XGBoost is unavailable", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("XGBoost is currently unavailable on the API. The remaining models are shown.")).toBeVisible();
  await expect(page.getByRole("status", { name: /API degraded.*XGBoost/ })).toBeAttached();
  const persistence = api.all.forecasts.persistence.at(-1);
  await expect(page.getByText(`Persistence · ${persistence.year}`)).toBeVisible();
  await expect(page.getByText(/^XGBoost · \d{4}$/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^XGBoost/ })).toBeDisabled();
  const figure = page.getByRole("figure", { name: "Observed history and model forecasts" });
  await expect(figure).toContainText(`${fmt.format(persistence.forecast)} TWh`);
});

test("the unavailable model's page and evidence degrade gracefully", async ({ page }) => {
  await page.goto("/forecast?model=xgboost");
  await expect(page.getByText("XGBoost is currently unavailable", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /XGBoost/ })).toBeDisabled();

  await page.goto("/compare");
  const evidence = page.getByRole("table", { name: "Backtest error by model and horizon" });
  await expect(evidence.getByRole("row", { name: /Persistence/ })).toBeVisible();
  await expect(evidence.getByRole("row", { name: /XGBoost/ })).toHaveCount(0);
});
