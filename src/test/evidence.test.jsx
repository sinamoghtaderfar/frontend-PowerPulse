import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderApp } from "./renderApp";
import { backendResponse, createBackendFetch, jsonResponse } from "./fixtures";

vi.mock("recharts", async (importOriginal) => (await import("./renderApp")).rechartsWithSize(importOriginal));

const historyCalls = (fetchMock) =>
  fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url === "/history");

describe("benchmark, evidence and history (API 1.3)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("marks the benchmark and recommended model and summarises backtest evidence", async () => {
    vi.stubGlobal("fetch", createBackendFetch());
    renderApp("/");
    const label = await screen.findByText("Persistence · 2035");
    const card = label.parentElement;
    expect(within(card).getByText("Benchmark")).toBeInTheDocument();
    expect(within(card).getByText("Recommended")).toBeInTheDocument();
    const evidence = screen.getByRole("region", { name: "What the backtests show" });
    expect(within(evidence).getByText(/No model beat the Persistence benchmark/)).toBeInTheDocument();
    expect(within(evidence).getByText(/26 % higher mean error than Persistence/)).toBeInTheDocument();
    expect(within(evidence).getByText(/n = 25 at 1 year ahead, 16 at 10 years/)).toBeInTheDocument();
  });

  it("states a non-benchmark recommendation with its evidence", async () => {
    const body = backendResponse(10, { recommended: "xgboost" });
    body.metadata.evidence.xgboost.mean_relative_mae_h1_10 = 0.95;
    vi.stubGlobal("fetch", createBackendFetch({ forecast: () => jsonResponse(body) }));
    renderApp("/");
    expect(
      await screen.findByText(
        /XGBoost had the lowest backtest error: on average 5 % lower than the Persistence benchmark/
      )
    ).toBeInTheDocument();
  });

  it("does not call a fallback recommendation better than an unavailable benchmark", async () => {
    const body = backendResponse(10, { unavailable: ["persistence"], recommended: "xgboost" });
    vi.stubGlobal("fetch", createBackendFetch({ forecast: () => jsonResponse(body) }));
    renderApp("/");
    expect(
      await screen.findByText(
        /Persistence benchmark is unavailable, so the API recommends XGBoost, the available model with the lowest backtest error \(on average 1 % higher than the benchmark/,
        undefined,
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/XGBoost had the lowest backtest error/)).not.toBeInTheDocument();
  });

  it("charts observed history before the forecasts and fetches it only once", async () => {
    const user = userEvent.setup();
    const fetchMock = createBackendFetch();
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/");
    const figure = await screen.findByRole("figure", { name: "Observed history and model forecasts" });
    await waitFor(() =>
      expect(
        within(figure).getByText(/Observed electricity generation from 1985 \(522\.5 TWh\) to 2025 \(497\.4 TWh\)/)
      ).toBeInTheDocument()
    );
    // The chart is a labelled, keyboard-focusable image, not hidden from assistive technology.
    const chart = within(figure).getByRole("img", { name: /Observed history and model forecasts/ });
    expect(chart).toHaveAttribute("tabindex", "0");
    expect(chart.closest("[aria-hidden='true']")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Show observed data" }));
    const table = screen.getByRole("table", { name: "Observed electricity generation by year" });
    expect(within(table).getAllByRole("row")).toHaveLength(42);
    expect(within(table).getByText("566.8")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "5 years ahead" }));
    expect(await screen.findByText("Prophet · 2030")).toBeInTheDocument();
    expect(historyCalls(fetchMock)).toHaveLength(1);
  });

  it("still shows forecasts when the history endpoint is unavailable, with a retry", async () => {
    const user = userEvent.setup();
    let fail = true;
    const fetchMock = createBackendFetch({
      history: () =>
        fail
          ? jsonResponse({ detail: "Historical data is not available" }, 503)
          : jsonResponse({ observations: [{ year: 2025, value: 497.44 }] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/");
    expect(await screen.findByText(/Observed history is unavailable/)).toBeInTheDocument();
    expect(screen.getByText("Prophet · 2035")).toBeInTheDocument();
    expect(screen.getByText(/Observed history is not available\. Forecasts for 2035/)).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByText(/Observed history is unavailable/)).not.toBeInTheDocument());
    expect(historyCalls(fetchMock)).toHaveLength(2);
  });

  it("warns about weakly supported and exploratory horizons", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", createBackendFetch());
    renderApp("/compare");
    await screen.findByRole("table", { name: "Forecast summary by model" });
    expect(screen.queryByText(/are exploratory/)).not.toBeInTheDocument();
    expect(screen.getByText("Limited evidence 6-10 years ahead")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "15 years ahead" }));
    expect(await screen.findByText("Years after 2035 are exploratory")).toBeInTheDocument();
    expect(screen.getByText(/Not validated; no prediction interval/)).toBeInTheDocument();
    const table = screen.getByRole("table", { name: /Forecast comparison by year/ });
    expect(within(table).getAllByText("exploratory")).toHaveLength(5);

    await user.click(screen.getByRole("button", { name: "3 years ahead" }));
    await waitFor(() => expect(screen.queryByTestId("forecast-notices")).not.toBeInTheDocument());
  });

  it("shows warnings returned by the API with model names", async () => {
    vi.stubGlobal(
      "fetch",
      createBackendFetch({
        forecast: () =>
          jsonResponse(
            backendResponse(10, { warnings: ["prophet: forecast reached the physical lower bound of 0 TWh from 2046"] })
          ),
      })
    );
    renderApp("/");
    expect(await screen.findByText("Warnings from the forecast API")).toBeInTheDocument();
    expect(screen.getByText("Prophet: forecast reached the physical lower bound of 0 TWh from 2046")).toBeInTheDocument();
  });

  it("compares backtest evidence from the API against the benchmark", async () => {
    vi.stubGlobal("fetch", createBackendFetch());
    renderApp("/compare");
    const table = await screen.findByRole("table", { name: "Backtest error by model and horizon" });
    const prophetRow = within(table).getByRole("row", { name: /Prophet/ });
    expect(within(prophetRow).getByText("20.3")).toBeInTheDocument();
    expect(within(prophetRow).getByText("×1.25")).toBeInTheDocument();
    expect(within(prophetRow).getByText("26 % higher error")).toBeInTheDocument();
    const benchmarkRow = within(table).getByRole("row", { name: /Persistence/ });
    expect(within(benchmarkRow).getByText("Reference")).toBeInTheDocument();
    expect(within(table).getByText("n = 25")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Persistence · benchmark, recommended" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("deep-links to the persistence benchmark with its evidence and history context", async () => {
    vi.stubGlobal("fetch", createBackendFetch());
    renderApp("/forecast?model=persistence");
    expect(await screen.findByRole("heading", { level: 1, name: "Persistence forecast" })).toBeInTheDocument();
    expect(await screen.findByText(/The API's benchmark\. No other model beat it/)).toBeInTheDocument();
    const values = await screen.findByRole("table", { name: "Persistence forecast values by year" });
    expect(within(values).getAllByText("497.4")).toHaveLength(10);
    const evidence = screen.getByRole("table", { name: "Persistence backtest error by horizon" });
    expect(within(evidence).getAllByRole("row")).toHaveLength(11);
    expect(within(evidence).queryByText("vs. benchmark")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Persistence/ })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(screen.getByText(/Dark line: observed values up to 2025/)).toBeInTheDocument());
    expect(screen.getByText(/intervals contained 95 % of the actual outcomes \(n = 185/)).toBeInTheDocument();
  });

  it("shows live evidence, horizon guidance and interval coverage on the methodology page", async () => {
    vi.stubGlobal("fetch", createBackendFetch());
    renderApp("/methodology");
    expect(await screen.findByRole("table", { name: "Backtest error by model and horizon" })).toBeInTheDocument();
    const coverage = screen.getByRole("table", { name: "Backtested interval coverage by model and horizon" });
    const prophetRow = within(coverage).getByRole("row", { name: /Prophet/ });
    expect(within(prophetRow).getByText("80 % · below target")).toBeInTheDocument();
    expect(screen.getByText(">10 years ahead")).toBeInTheDocument();
    expect(await screen.findByText(/41 consecutive years/)).toBeInTheDocument();
  });
});
