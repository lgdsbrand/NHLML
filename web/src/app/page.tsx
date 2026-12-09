import fs from "node:fs";
import path from "node:path";
import DashboardClient from "@/components/DashboardClient";
import type {
  BacktestPayload,
  FeatureAnalysisPayload,
  PowerRankingsPayload,
  PredictionsPayload,
  SnapshotPayload,
} from "@/lib/types";

function readJson<T>(filename: string): T {
  const filePath = path.join(process.cwd(), "public", "data", filename);
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
}

export default function HomePage() {
  const predictions = readJson<PredictionsPayload>("predictions.json");
  const snapshot = readJson<SnapshotPayload>("snapshot.json");
  const backtest = readJson<BacktestPayload>("backtest.json");
  const featureAnalysis = readJson<FeatureAnalysisPayload>("feature_analysis.json");
  const powerRankings = readJson<PowerRankingsPayload>("power_rankings.json");

  return (
    <DashboardClient
      predictions={predictions}
      snapshot={snapshot}
      backtest={backtest}
      featureAnalysis={featureAnalysis}
      powerRankings={powerRankings}
    />
  );
}
