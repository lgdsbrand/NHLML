"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState } from "react";
import {
  CalibrationChart,
  CategoryAblationChart,
  ConfidenceTiersChart,
  SeasonLogLossChart,
  SelectionCurveChart,
} from "./Charts";
import type {
  BacktestPayload,
  FeatureAnalysisPayload,
  GoalieSnapshot,
  PowerRankingsPayload,
  PowerRankingTeam,
  PredictedGame,
  PredictionsPayload,
} from "@/lib/types";

type TabId = "predictions" | "backtest" | "features" | "rankings";
type RankSortKey =
  | "rank"
  | "elo"
  | "points"
  | "xgPct5v5"
  | "corsiPct5v5"
  | "hdXgPct"
  | "goalieGsax";

interface Props {
  predictions: PredictionsPayload;
  backtest: BacktestPayload;
  featureAnalysis: FeatureAnalysisPayload;
  powerRankings: PowerRankingsPayload;
}

function formatDateShort(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3) return dateStr;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatGameTime(utcStr: string): string {
  if (!utcStr) return "TBD";
  const dt = new Date(utcStr);
  if (Number.isNaN(dt.getTime())) return "TBD";
  return (
    dt.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/New_York",
    }) + " ET"
  );
}

function formatGsax(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
}

function formatSvPct(v: number): string {
  return v.toFixed(3).replace(/^0/, "");
}

function tierClass(tier: string): string {
  if (tier === "High Conviction") return "tier-badge tier-high";
  if (tier === "Strong") return "tier-badge tier-strong";
  if (tier === "Lean") return "tier-badge tier-lean";
  return "tier-badge tier-tossup";
}

function GoalieAvatar({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (!src || failed) {
    return (
      <div
        className="goalie-avatar"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "11px",
          fontWeight: 700,
          color: "#334155",
        }}
      >
        {initials || "G"}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      className="goalie-avatar"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function GoalieSideBlock({
  goalie,
  side,
}: {
  goalie: GoalieSnapshot;
  side: "away" | "home";
}) {
  return (
    <div className={`goalie-side ${side}`}>
      <GoalieAvatar src={goalie.headshot} name={goalie.name} />
      <div className="goalie-info">
        <div className="goalie-name-row">
          <span className="goalie-name" title={`${goalie.name} — ${goalie.projectionNote}`}>
            {goalie.name}
          </span>
          {goalie.isBackup && (
            <span className="bkp-badge" title={goalie.projectionNote}>
              BKP
            </span>
          )}
        </div>
        <div className="goalie-stats-line">
          <span>{formatSvPct(goalie.savePct2Yr)} SV%</span>
          {" · "}
          <span className={goalie.gsax602Yr >= 0 ? "gsax-pos" : "gsax-neg"}>
            {formatGsax(goalie.gsax602Yr)}
          </span>
          <span style={{ color: "#64748b" }}> GSAx/60</span>
        </div>
      </div>
    </div>
  );
}

function GameCard({ game }: { game: PredictedGame }) {
  const homeFav = game.homeWinProb >= 50;
  return (
    <article className="game-card">
      <div className="game-card-top">
        <div className="game-meta-left">
          <span className="mono" style={{ fontWeight: 600, color: "#0b192c" }}>
            {formatDateShort(game.date)} · {formatGameTime(game.startTimeUTC)}
          </span>
          {game.venue && <span>· {game.venue}</span>}
        </div>
        <span className={tierClass(game.confidenceTier)}>{game.confidenceTier}</span>
      </div>

      <div className="game-card-body">
        {/* Teams Row */}
        <div className="matchup-row">
          <div className="team-side away">
            <img src={game.awayLogo} alt={game.awayTeam} className="team-logo" loading="lazy" />
            <div>
              <div className="team-abbrev-row">
                <span className="team-abbrev">{game.awayTeam}</span>
                {!homeFav && <span className="pick-tag">PICK</span>}
                {game.context.awayB2B && <span className="b2b-tag">B2B</span>}
              </div>
              <div className="team-sub">
                {game.awayRecord || "—"} · Elo <span className="mono">{game.context.awayElo.toFixed(0)}</span> · xG{" "}
                <span className="mono">{game.context.awayXgPct.toFixed(1)}%</span>
              </div>
            </div>
          </div>

          <div className="vs-center">@</div>

          <div className="team-side home">
            <img src={game.homeLogo} alt={game.homeTeam} className="team-logo" loading="lazy" />
            <div>
              <div className="team-abbrev-row">
                {game.context.homeB2B && <span className="b2b-tag">B2B</span>}
                {homeFav && <span className="pick-tag">PICK</span>}
                <span className="team-abbrev">{game.homeTeam}</span>
              </div>
              <div className="team-sub">
                {game.homeRecord || "—"} · Elo <span className="mono">{game.context.homeElo.toFixed(0)}</span> · xG{" "}
                <span className="mono">{game.context.homeXgPct.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Probability Split Bar */}
        <div className="prob-block">
          <div className="prob-numbers">
            <div>
              <span className={`prob-pct ${!homeFav ? "fav" : "dog"}`}>
                {game.awayWinProb.toFixed(1)}%
              </span>
              <span className="odds-chip">Fair {game.awayFairOdds}</span>
            </div>
            <div>
              <span className="odds-chip">Fair {game.homeFairOdds}</span>
              <span className={`prob-pct ${homeFav ? "fav" : "dog"}`} style={{ marginLeft: 6 }}>
                {game.homeWinProb.toFixed(1)}%
              </span>
            </div>
          </div>
          <div className="prob-bar-track">
            <div
              className={`prob-bar-away ${!homeFav ? "fav" : ""}`}
              style={{ width: `${game.awayWinProb}%` }}
            />
            <div
              className={`prob-bar-home ${homeFav ? "fav" : ""}`}
              style={{ width: `${game.homeWinProb}%` }}
            />
          </div>
          <div className="submodel-row">
            <span>
              Sub-models (Home%): Sel-LR {game.subModels.logregSelected.toFixed(1)}% · All-56{" "}
              {game.subModels.logregAll56.toFixed(1)}% · LGBM {game.subModels.lgbm.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Projected 2-Season Starting Goalies */}
        <div className="goalie-strip">
          <GoalieSideBlock goalie={game.awayGoalie} side="away" />
          <div className="goalie-divider">
            2-YR
            <br />
            GOALIES
          </div>
          <GoalieSideBlock goalie={game.homeGoalie} side="home" />
        </div>

        {/* Key Model Drivers */}
        <div className="factors-list">
          {game.keyFactors.map((f) => {
            const isHome = f.favors === game.homeTeam;
            return (
              <span key={f.feature} className="factor-chip">
                <span className={`factor-dot ${isHome ? "home" : "away"}`} />
                <strong>{f.favors}</strong> {f.label}
              </span>
            );
          })}
        </div>
      </div>
    </article>
  );
}

export default function DashboardClient({
  predictions,
  backtest,
  featureAnalysis,
  powerRankings,
}: Props) {
  const [activeTab, setActiveTab] = useState<TabId>("predictions");

  // Predictions tab filters
  const uniqueDates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of predictions.games) {
      counts.set(g.date, (counts.get(g.date) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [predictions.games]);

  const [selectedDate, setSelectedDate] = useState<string>(
    uniqueDates[0]?.[0] ?? "ALL"
  );
  const [selectedTier, setSelectedTier] = useState<string>("ALL");
  const [gameSearch, setGameSearch] = useState<string>("");

  // Features tab filters
  const [featureCat, setFeatureCat] = useState<string>("ALL");
  const [featureSearch, setFeatureSearch] = useState<string>("");
  const [onlySelectedFeatures, setOnlySelectedFeatures] = useState<boolean>(false);

  // Power Rankings tab filters
  const [confFilter, setConfFilter] = useState<string>("ALL");
  const [rankSort, setRankSort] = useState<RankSortKey>("rank");
  const [rankAsc, setRankAsc] = useState<boolean>(true);

  const filteredGames = useMemo(() => {
    const q = gameSearch.trim().toLowerCase();
    return predictions.games.filter((g) => {
      if (selectedDate !== "ALL" && g.date !== selectedDate) return false;
      if (selectedTier !== "ALL" && g.confidenceTier !== selectedTier) return false;
      if (q) {
        const hay = `${g.awayTeam} ${g.homeTeam} ${g.awayTeamName} ${g.homeTeamName} ${g.awayGoalie.name} ${g.homeGoalie.name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [predictions.games, selectedDate, selectedTier, gameSearch]);

  const categories = useMemo(
    () => Array.from(new Set(featureAnalysis.featureRankings.map((f) => f.category))),
    [featureAnalysis.featureRankings]
  );

  const filteredFeatures = useMemo(() => {
    const q = featureSearch.trim().toLowerCase();
    return featureAnalysis.featureRankings.filter((f) => {
      if (featureCat !== "ALL" && f.category !== featureCat) return false;
      if (onlySelectedFeatures && !f.selected) return false;
      if (q) {
        const hay = `${f.label} ${f.category} ${f.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [featureAnalysis.featureRankings, featureCat, featureSearch, onlySelectedFeatures]);

  const sortedTeams = useMemo(() => {
    const list = powerRankings.teams.filter((t) =>
      confFilter === "ALL" ? true : t.conference === confFilter
    );
    const valOf = (t: PowerRankingTeam, k: RankSortKey): number => {
      if (k === "rank") return t.rank;
      if (k === "elo") return t.elo;
      if (k === "points") return t.points;
      if (k === "xgPct5v5") return t.xgPct5v5;
      if (k === "corsiPct5v5") return t.corsiPct5v5;
      if (k === "hdXgPct") return t.hdXgPct;
      return t.primaryGoalie.gsax602Yr;
    };
    return [...list].sort((a, b) => {
      const diff = valOf(a, rankSort) - valOf(b, rankSort);
      return rankAsc ? diff : -diff;
    });
  }, [powerRankings.teams, confFilter, rankSort, rankAsc]);

  const handleSort = (key: RankSortKey) => {
    if (rankSort === key) {
      setRankAsc(!rankAsc);
    } else {
      setRankSort(key);
      setRankAsc(key === "rank");
    }
  };

  // Headline metrics
  const ensModel = backtest.models.find((m) => m.id === "ensemble") ?? backtest.models[0];
  const baseModel = backtest.models.find((m) => m.id === "baseline") ?? backtest.models[0];
  const goalieCat = featureAnalysis.categoryAblation.find((c) =>
    c.category.includes("Starting Goalie")
  );
  const teamGoalieCat = featureAnalysis.categoryAblation.find((c) =>
    c.category.includes("Team Goaltending")
  );

  const recentHits = powerRankings.recentGamesLog.filter((g) => g.correct).length;
  const recentTotal = powerRankings.recentGamesLog.length;

  return (
    <div>
      {/* Top Navigation Header */}
      <header className="site-header">
        <div className="header-inner">
          <div className="header-top">
            <div className="brand-block">
              <div className="brand-mark">NHL</div>
              <div>
                <h1 className="brand-title">NHLML Analytics</h1>
                <div className="brand-sub">
                  5-Year Walk-Forward Ensemble · 2-Season Individual Starting Goalies ({predictions.season})
                </div>
              </div>
            </div>

            <div className="header-meta">
              <div className="header-stat">
                <span className="header-stat-label">5-Yr Walk-Forward LL</span>
                <span className="header-stat-val">{ensModel.logLoss5yr.toFixed(5)}</span>
              </div>
              <div className="header-stat">
                <span className="header-stat-label">{backtest.currentSeason} Holdout</span>
                <span className="header-stat-val">
                  {ensModel.accuracy2026.toFixed(1)}% · {ensModel.auc2026.toFixed(4)} AUC
                </span>
              </div>
              <div className="header-stat">
                <span className="header-stat-label">Starters Matched</span>
                <span className="header-stat-val">
                  {predictions.historicalTeamGamesMatched.toLocaleString()} Team-Games
                </span>
              </div>
            </div>
          </div>

          <nav className="tab-nav" aria-label="Dashboard sections">
            <button
              id="tab-predictions"
              type="button"
              className={`tab-btn ${activeTab === "predictions" ? "active" : ""}`}
              onClick={() => setActiveTab("predictions")}
            >
              Upcoming Slate ({predictions.games.length})
            </button>
            <button
              id="tab-backtest"
              type="button"
              className={`tab-btn ${activeTab === "backtest" ? "active" : ""}`}
              onClick={() => setActiveTab("backtest")}
            >
              5-Year Backtest
            </button>
            <button
              id="tab-features"
              type="button"
              className={`tab-btn ${activeTab === "features" ? "active" : ""}`}
              onClick={() => setActiveTab("features")}
            >
              Stat Selection &amp; Goalie Impact
            </button>
            <button
              id="tab-rankings"
              type="button"
              className={`tab-btn ${activeTab === "rankings" ? "active" : ""}`}
              onClick={() => setActiveTab("rankings")}
            >
              Power Rankings &amp; Log
            </button>
          </nav>
        </div>
      </header>

      <main className="main-container">
        {/* ================= TAB 1: UPCOMING SLATE ================= */}
        {activeTab === "predictions" && (
          <section>
            <div className="section-head">
              <div>
                <h2 className="section-title">Upcoming NHL Win Probability Slate</h2>
                <p className="section-desc">
                  B2B-aware starting goalie projections (strictly current pre-game YTD + last season only) · Updated{" "}
                  <span className="mono">{predictions.generatedAt.replace("T", " ").replace("Z", " UTC")}</span>
                </p>
              </div>
            </div>

            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">Upcoming Games</div>
                <div className="kpi-value">{predictions.games.length}</div>
                <div className="kpi-sub">Across next {uniqueDates.length} NHL game days</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">High Conviction (65%+)</div>
                <div className="kpi-value">
                  {predictions.games.filter((g) => g.confidence >= 65).length}
                </div>
                <div className="kpi-sub positive">Strongest model edges on the board</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Projected Backups (BKP)</div>
                <div className="kpi-value">
                  {predictions.games.reduce(
                    (acc, g) => acc + (g.homeGoalie.isBackup ? 1 : 0) + (g.awayGoalie.isBackup ? 1 : 0),
                    0
                  )}
                </div>
                <div className="kpi-sub">Auto-detected from B2B &amp; rest rotations</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Ensemble Blend</div>
                <div className="kpi-value">
                  {backtest.ensembleWeights.logregSelected.toFixed(0)}/
                  {backtest.ensembleWeights.logregAll56.toFixed(0)}/
                  {backtest.ensembleWeights.lgbmSelected.toFixed(0)}
                </div>
                <div className="kpi-sub">Selected-LR · All-56 LR · LightGBM</div>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="toolbar">
              <div className="filter-pills">
                {uniqueDates.map(([d, cnt]) => (
                  <button
                    key={d}
                    type="button"
                    className={`pill-btn ${selectedDate === d ? "active" : ""}`}
                    onClick={() => setSelectedDate(d)}
                  >
                    {formatDateShort(d)} ({cnt})
                  </button>
                ))}
                <button
                  type="button"
                  className={`pill-btn ${selectedDate === "ALL" ? "active" : ""}`}
                  onClick={() => setSelectedDate("ALL")}
                >
                  All Upcoming ({predictions.games.length})
                </button>
              </div>

              <div className="filter-pills">
                {["ALL", "High Conviction", "Strong", "Lean"].map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    className={`pill-btn ${selectedTier === tier ? "active" : ""}`}
                    onClick={() => setSelectedTier(tier)}
                  >
                    {tier === "ALL" ? "All Tiers" : tier}
                  </button>
                ))}
                <input
                  id="search-games"
                  type="search"
                  className="search-input"
                  placeholder="Filter team or goalie..."
                  value={gameSearch}
                  onChange={(e) => setGameSearch(e.target.value)}
                />
              </div>
            </div>

            {filteredGames.length === 0 ? (
              <div className="panel" style={{ textAlign: "center", padding: "36px" }}>
                <p style={{ color: "#475569" }}>No upcoming games match your current filter.</p>
              </div>
            ) : (
              <div className="games-grid">
                {filteredGames.map((g) => (
                  <GameCard key={g.gameId} game={g} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* ================= TAB 2: 5-YEAR BACKTEST ================= */}
        {activeTab === "backtest" && (
          <section>
            <div className="section-head">
              <div>
                <h2 className="section-title">5-Year Strict Walk-Forward Backtest</h2>
                <p className="section-desc">
                  Zero lookahead bias: each season ({backtest.evalSeasons5yr.join(", ")}) is predicted strictly from prior seasons; {backtest.currentSeason} YTD is a pristine out-of-sample holdout.
                </p>
              </div>
            </div>

            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">5-Yr Ensemble Log-Loss</div>
                <div className="kpi-value">{ensModel.logLoss5yr.toFixed(5)}</div>
                <div className="kpi-sub positive">
                  +{((baseModel.logLoss5yr - ensModel.logLoss5yr) * 1000).toFixed(2)} milli-nats vs baseline
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">5-Yr Accuracy &amp; AUC</div>
                <div className="kpi-value">{ensModel.accuracy5yr.toFixed(2)}%</div>
                <div className="kpi-sub">
                  {ensModel.auc5yr.toFixed(4)} ROC-AUC across {ensModel.games5yr.toLocaleString()} games
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">{backtest.currentSeason} Holdout LL</div>
                <div className="kpi-value">{ensModel.logLoss2026.toFixed(5)}</div>
                <div className="kpi-sub positive">
                  +{((baseModel.logLoss2026 - ensModel.logLoss2026) * 1000).toFixed(2)} milli-nats vs baseline
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">{backtest.currentSeason} Holdout Acc</div>
                <div className="kpi-value">{ensModel.accuracy2026.toFixed(2)}%</div>
                <div className="kpi-sub">
                  {ensModel.auc2026.toFixed(4)} AUC across {ensModel.games2026} YTD games
                </div>
              </div>
            </div>

            <div className="two-col">
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Season-by-Season Log-Loss</h3>
                    <p className="panel-sub">Lower Log-Loss indicates sharper, better-calibrated win probabilities (* = YTD holdout)</p>
                  </div>
                </div>
                <SeasonLogLossChart data={backtest.seasonBreakdown} />
              </div>

              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Probability Calibration Curve</h3>
                    <p className="panel-sub">Predicted Home Win% vs Observed Actual Win% (circle size = sample count)</p>
                  </div>
                </div>
                <CalibrationChart bins={backtest.calibrationBins} />
              </div>
            </div>

            <div className="two-col">
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Confidence Tier Hit Rates</h3>
                    <p className="panel-sub">Actual win rate vs average model confidence across all walk-forward games</p>
                  </div>
                </div>
                <ConfidenceTiersChart tiers={backtest.confidenceTiers} />
              </div>

              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Model Architecture Comparison</h3>
                    <p className="panel-sub">5-Year Walk-Forward vs {backtest.currentSeason} Out-of-Sample Holdout</p>
                  </div>
                </div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Model</th>
                        <th className="num">5-Yr LL</th>
                        <th className="num">5-Yr Acc</th>
                        <th className="num">5-Yr AUC</th>
                        <th className="num">26–27 LL</th>
                        <th className="num">26–27 Acc</th>
                      </tr>
                    </thead>
                    <tbody>
                      {backtest.models.map((m) => (
                        <tr key={m.id} className={m.id === "ensemble" ? "highlight-row" : ""}>
                          <td style={{ fontWeight: m.id === "ensemble" ? 700 : 500 }}>{m.name}</td>
                          <td className="num">{m.logLoss5yr.toFixed(5)}</td>
                          <td className="num">{m.accuracy5yr.toFixed(2)}%</td>
                          <td className="num">{m.auc5yr.toFixed(4)}</td>
                          <td className="num">{m.logLoss2026.toFixed(5)}</td>
                          <td className="num">{m.accuracy2026.toFixed(2)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Season-by-Season Breakdown</h3>
                  <p className="panel-sub">Every individual NHL season evaluated out-of-sample</p>
                </div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Season</th>
                      <th className="num">Games</th>
                      <th className="num">Home Win%</th>
                      <th className="num">Ensemble LL</th>
                      <th className="num">Gain vs Base</th>
                      <th className="num">Accuracy</th>
                      <th className="num">ROC-AUC</th>
                      <th className="num">Brier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backtest.seasonBreakdown.map((s) => (
                      <tr key={s.season} className={s.isCurrentYTD ? "highlight-row" : ""}>
                        <td style={{ fontWeight: 600 }}>
                          {s.season} {s.isCurrentYTD ? "(YTD Holdout)" : ""}
                        </td>
                        <td className="num">{s.games.toLocaleString()}</td>
                        <td className="num">{s.homeWinRate.toFixed(1)}%</td>
                        <td className="num" style={{ fontWeight: 600 }}>
                          {s.ensembleLogLoss.toFixed(5)}
                        </td>
                        <td className="num" style={{ color: "#0d8a55", fontWeight: 600 }}>
                          +{s.gainVsBaselineMn.toFixed(2)} mn
                        </td>
                        <td className="num">{s.ensembleAccuracy.toFixed(2)}%</td>
                        <td className="num">{s.ensembleAuc.toFixed(4)}</td>
                        <td className="num">{s.ensembleBrier.toFixed(5)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================= TAB 3: STAT SELECTION & GOALIE IMPACT ================= */}
        {activeTab === "features" && (
          <section>
            <div className="section-head">
              <div>
                <h2 className="section-title">Stat Predictive Power &amp; 2-Season Starting Goalie Impact</h2>
                <p className="section-desc">
                  Walk-forward evaluation of all {featureAnalysis.totalFeatures} engineered features across 9 hockey analytics categories ({featureAnalysis.selectedCount} selected by greedy walk-forward Log-Loss optimization).
                </p>
              </div>
            </div>

            {goalieCat && (
              <div className="spotlight-banner">
                <div>
                  <h3 className="spotlight-title">
                    2-Season Individual Starting Goalies (Current YTD + Last Season Only)
                  </h3>
                  <p className="spotlight-copy">
                    Every historical game matches the exact starting goalie from official NHL per-game logs, attributing pre-game xGoalsAgainst strictly prior to puck drop and blending only with last season&apos;s MoneyPuck summary via Empirical Bayes shrinkage. Zero 3–5 year stale goalie history and zero leakage.
                  </p>
                </div>
                <div className="spotlight-metrics">
                  <div className="spotlight-stat">
                    <div className="spotlight-stat-lbl">26–27 Standalone</div>
                    <div className="spotlight-stat-val">
                      {goalieCat.standaloneGain2026 >= 0 ? "+" : ""}
                      {goalieCat.standaloneGain2026.toFixed(2)} mn
                    </div>
                  </div>
                  <div className="spotlight-stat">
                    <div className="spotlight-stat-lbl">26–27 Unique Lift</div>
                    <div className="spotlight-stat-val">
                      {goalieCat.uniqueGain2026 >= 0 ? "+" : ""}
                      {goalieCat.uniqueGain2026.toFixed(2)} mn
                    </div>
                  </div>
                  <div className="spotlight-stat">
                    <div className="spotlight-stat-lbl">vs Team Goaltending</div>
                    <div className="spotlight-stat-val">
                      {teamGoalieCat
                        ? `${(
                            goalieCat.standaloneGain2026 /
                            Math.max(Math.abs(teamGoalieCat.standaloneGain2026), 0.1)
                          ).toFixed(1)}×`
                        : "Stronger"}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="two-col">
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Category Ablation Study</h3>
                    <p className="panel-sub">
                      Standalone predictive power &amp; unique drop-one Log-Loss lift (milli-nats)
                    </p>
                  </div>
                </div>
                <CategoryAblationChart rows={featureAnalysis.categoryAblation} />
              </div>

              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Walk-Forward Feature Selection Curve</h3>
                    <p className="panel-sub">
                      5-year Log-Loss reduction as features are greedily added (green nodes = Goalie features)
                    </p>
                  </div>
                </div>
                <SelectionCurveChart curve={featureAnalysis.selectionCurve} />
                <div style={{ marginTop: "14px", display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {featureAnalysis.selectionCurve.slice(1).map((pt) => (
                    <span
                      key={pt.feature}
                      className={`cat-badge ${pt.category.includes("Goalie") ? "goalie" : ""}`}
                    >
                      #{pt.step} {pt.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* All 56 Features Table */}
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">All {featureAnalysis.totalFeatures} Feature Predictive Power Rankings</h3>
                  <p className="panel-sub">
                    Univariate walk-forward Log-Loss gain vs home-ice baseline (milli-nats; higher is stronger)
                  </p>
                </div>
                <div className="filter-pills">
                  <button
                    type="button"
                    className={`pill-btn ${onlySelectedFeatures ? "active" : ""}`}
                    onClick={() => setOnlySelectedFeatures(!onlySelectedFeatures)}
                  >
                    Selected Only ({featureAnalysis.selectedCount})
                  </button>
                  <input
                    id="search-features"
                    type="search"
                    className="search-input"
                    placeholder="Search stat..."
                    value={featureSearch}
                    onChange={(e) => setFeatureSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="filter-pills" style={{ marginBottom: "14px" }}>
                <button
                  type="button"
                  className={`pill-btn ${featureCat === "ALL" ? "active" : ""}`}
                  onClick={() => setFeatureCat("ALL")}
                >
                  All Categories
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`pill-btn ${featureCat === cat ? "active" : ""}`}
                    onClick={() => setFeatureCat(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Stat</th>
                      <th>Category</th>
                      <th className="num">5-Yr Gain (mn)</th>
                      <th className="num">26–27 Gain (mn)</th>
                      <th className="num">5-Yr AUC</th>
                      <th className="num">Seasons +</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFeatures.map((f) => {
                      const isGoalie = f.category.includes("Starting Goalie");
                      return (
                        <tr key={f.feature} className={isGoalie ? "highlight-row" : ""}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{f.label}</div>
                            <div style={{ fontSize: "11.5px", color: "#64748b" }}>{f.description}</div>
                          </td>
                          <td>
                            <span className={`cat-badge ${isGoalie ? "goalie" : ""}`}>
                              {f.category}
                            </span>
                          </td>
                          <td
                            className="num"
                            style={{
                              color: f.logLossGain5yr > 0 ? "#0d8a55" : "#c81e3a",
                              fontWeight: 600,
                            }}
                          >
                            {f.logLossGain5yr >= 0 ? "+" : ""}
                            {f.logLossGain5yr.toFixed(2)}
                          </td>
                          <td
                            className="num"
                            style={{
                              color: f.logLossGain2026 > 0 ? "#0d8a55" : "#c81e3a",
                              fontWeight: 600,
                            }}
                          >
                            {f.logLossGain2026 >= 0 ? "+" : ""}
                            {f.logLossGain2026.toFixed(2)}
                          </td>
                          <td className="num">{f.auc5yr.toFixed(4)}</td>
                          <td className="num">
                            {f.seasonsPositive}/{f.totalSeasons}
                          </td>
                          <td>
                            {f.selected ? (
                              <span className="sel-badge">Selected #{f.selectionOrder}</span>
                            ) : (
                              <span style={{ fontSize: "11.5px", color: "#94a3b8" }}>All-56</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================= TAB 4: POWER RANKINGS & LOG ================= */}
        {activeTab === "rankings" && (
          <section>
            <div className="section-head">
              <div>
                <h2 className="section-title">32-Team Power Rankings &amp; Recent Game Log</h2>
                <p className="section-desc">
                  Composite NHLML ratings blending Elo, 5-on-5 Expected Goals, High-Danger Share, and #1 Starting Goalie 2-Season GSAx/60.
                </p>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">{powerRankings.season} NHLML Power Rankings</h3>
                  <p className="panel-sub">Click any numeric column header to sort</p>
                </div>
                <div className="filter-pills">
                  {["ALL", "Eastern", "Western"].map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`pill-btn ${confFilter === c ? "active" : ""}`}
                      onClick={() => setConfFilter(c)}
                    >
                      {c === "ALL" ? "All 32 Teams" : `${c} Conference`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="sortable" onClick={() => handleSort("rank")}>
                        # {rankSort === "rank" ? (rankAsc ? "▲" : "▼") : ""}
                      </th>
                      <th>Team</th>
                      <th>Record (L10)</th>
                      <th className="num sortable" onClick={() => handleSort("points")}>
                        PTS {rankSort === "points" ? (rankAsc ? "▲" : "▼") : ""}
                      </th>
                      <th className="num sortable" onClick={() => handleSort("elo")}>
                        Elo {rankSort === "elo" ? (rankAsc ? "▲" : "▼") : ""}
                      </th>
                      <th className="num sortable" onClick={() => handleSort("xgPct5v5")}>
                        5v5 xG% {rankSort === "xgPct5v5" ? (rankAsc ? "▲" : "▼") : ""}
                      </th>
                      <th className="num sortable" onClick={() => handleSort("corsiPct5v5")}>
                        Corsi% {rankSort === "corsiPct5v5" ? (rankAsc ? "▲" : "▼") : ""}
                      </th>
                      <th className="num sortable" onClick={() => handleSort("hdXgPct")}>
                        HD xG% {rankSort === "hdXgPct" ? (rankAsc ? "▲" : "▼") : ""}
                      </th>
                      <th>#1 Starting Goalie (2-Yr)</th>
                      <th className="num sortable" onClick={() => handleSort("goalieGsax")}>
                        GSAx/60 {rankSort === "goalieGsax" ? (rankAsc ? "▲" : "▼") : ""}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedTeams.map((t) => (
                      <tr key={t.team}>
                        <td className="mono" style={{ fontWeight: 700, color: "#64748b" }}>
                          {t.rank}
                        </td>
                        <td>
                          <div className="team-cell">
                            <img src={t.teamLogo} alt={t.team} loading="lazy" />
                            <div>
                              <div style={{ fontWeight: 600 }}>{t.teamName}</div>
                              <div style={{ fontSize: "11px", color: "#64748b" }}>{t.division}</div>
                            </div>
                          </div>
                        </td>
                        <td className="mono" style={{ fontSize: "12px" }}>
                          {t.record}{" "}
                          <span style={{ color: "#64748b" }}>({t.l10})</span>
                        </td>
                        <td className="num" style={{ fontWeight: 600 }}>
                          {t.points}
                        </td>
                        <td className="num" style={{ fontWeight: 600 }}>
                          {t.elo.toFixed(1)}
                        </td>
                        <td
                          className="num"
                          style={{ color: t.xgPct5v5 >= 50 ? "#0d8a55" : "#c81e3a", fontWeight: 600 }}
                        >
                          {t.xgPct5v5.toFixed(1)}%
                        </td>
                        <td className="num">{t.corsiPct5v5.toFixed(1)}%</td>
                        <td className="num">{t.hdXgPct.toFixed(1)}%</td>
                        <td>
                          <div className="goalie-cell">
                            <img
                              src={t.primaryGoalie.headshot}
                              alt={t.primaryGoalie.name}
                              loading="lazy"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = "none";
                              }}
                            />
                            <div>
                              <div style={{ fontWeight: 600, fontSize: "12.5px" }}>
                                {t.primaryGoalie.name}
                              </div>
                              <div className="mono" style={{ fontSize: "11px", color: "#64748b" }}>
                                {formatSvPct(t.primaryGoalie.savePct2Yr)} SV% · {t.primaryGoalie.starts} GS
                              </div>
                            </div>
                          </div>
                        </td>
                        <td
                          className="num"
                          style={{
                            color: t.primaryGoalie.gsax602Yr >= 0 ? "#0d8a55" : "#c81e3a",
                            fontWeight: 700,
                          }}
                        >
                          {formatGsax(t.primaryGoalie.gsax602Yr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Completed Games Prediction Log */}
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Recent Completed Games Prediction Log ({powerRankings.season})</h3>
                  <p className="panel-sub">
                    Out-of-sample pre-game probabilities &amp; actual starting goalies · Last {recentTotal} games:{" "}
                    <strong className="mono">
                      {recentHits}-{recentTotal - recentHits} (
                      {recentTotal > 0 ? ((recentHits / recentTotal) * 100).toFixed(1) : "0.0"}%)
                    </strong>
                  </p>
                </div>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Matchup &amp; Actual Starting Goalies</th>
                      <th className="num">Final</th>
                      <th className="num">Model Pick</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {powerRankings.recentGamesLog.map((g) => (
                      <tr key={g.gameId}>
                        <td className="mono" style={{ fontSize: "12px", whiteSpace: "nowrap" }}>
                          {g.date}
                        </td>
                        <td>
                          <span style={{ fontWeight: 600 }}>{g.awayTeam}</span>{" "}
                          <span style={{ color: "#475569", fontSize: "12px" }}>
                            ({g.awayGoalie}
                            {g.awayGoalieBackup ? " · BKP" : ""})
                          </span>{" "}
                          <span style={{ color: "#94a3b8" }}>@</span>{" "}
                          <span style={{ fontWeight: 600 }}>{g.homeTeam}</span>{" "}
                          <span style={{ color: "#475569", fontSize: "12px" }}>
                            ({g.homeGoalie}
                            {g.homeGoalieBackup ? " · BKP" : ""})
                          </span>
                        </td>
                        <td className="num" style={{ fontWeight: 600 }}>
                          {g.awayGoals}–{g.homeGoals}
                        </td>
                        <td className="num">
                          <strong>{g.predictedWinner}</strong> {g.confidence.toFixed(1)}%
                        </td>
                        <td>
                          {g.correct ? (
                            <span className="hit-badge">HIT</span>
                          ) : (
                            <span className="miss-badge">MISS</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
