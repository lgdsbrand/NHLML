"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  CalibrationChart,
  CategoryAblationChart,
  ConfidenceTiersChart,
  CumulativeUnitsChart,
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
  SnapshotPayload,
  SuggestedPlayRules,
  TeamLast10Game,
} from "@/lib/types";

type TabId = "predictions" | "snapshot" | "backtest" | "features" | "rankings";
type DetailsSubTab = "splits" | "away10" | "home10" | "h2h";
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
  snapshot: SnapshotPayload;
  backtest: BacktestPayload;
  featureAnalysis: FeatureAnalysisPayload;
  powerRankings: PowerRankingsPayload;
}

interface ComputedSuggestedPlay {
  id: string;
  gameId: number;
  date: string;
  matchup: string;
  market: "Moneyline" | "Over/Under";
  playLabel: string;
  odds: number;
  modelProb: number;
  vegasProb: number | null;
  edge: number;
  confidenceScore: number;
  grade: string;
  units: number;
  isCompleted: boolean;
  result?: "HIT" | "MISS" | "PUSH";
  actualUnits?: number;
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
  if (!utcStr) return "Final";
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

function formatAmerican(odds: number | null | undefined): string {
  if (odds === null || odds === undefined) return "—";
  return odds > 0 ? `+${odds}` : `${odds}`;
}

function calcToWin(stakeDollars: number, odds: number | null | undefined): number {
  const o = odds && odds !== 0 ? odds : -110;
  if (o > 0) return stakeDollars * (o / 100);
  return stakeDollars * (100 / Math.abs(o));
}

function formatMoney(v: number, signed = false): string {
  const abs = Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  if (!signed) return `$${abs}`;
  return v >= 0 ? `+$${abs}` : `-$${abs}`;
}

function formatUnits(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}u`;
}

function formatGsax(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
}

function formatSvPct(v: number): string {
  return v.toFixed(3).replace(/^0/, "");
}

function gradeClass(grade: string): string {
  if (grade.startsWith("A")) return "grade-pill grade-a";
  if (grade.startsWith("B")) return "grade-pill grade-b";
  return "grade-pill grade-c";
}

function edgeClass(edge: number | null | undefined): string {
  if (edge === null || edge === undefined) return "edge-badge edge-flat";
  if (edge >= 1.5) return "edge-badge edge-pos";
  if (edge <= -1.5) return "edge-badge edge-neg";
  return "edge-badge edge-flat";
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

function Last10Table({ games, team }: { games: TeamLast10Game[]; team: string }) {
  if (!games.length) {
    return <p style={{ fontSize: "12px", color: "#64748b" }}>No recent games found for {team}.</p>;
  }
  return (
    <div className="table-wrap">
      <table className="mini-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Matchup</th>
            <th>Score</th>
            <th>W/L</th>
            <th>ATS</th>
            <th>O/U</th>
            <th>Goalie</th>
          </tr>
        </thead>
        <tbody>
          {games.map((g) => (
            <tr key={`${team}-${g.gameId}`}>
              <td>{g.date.slice(5)}</td>
              <td>
                {g.isHome ? "vs" : "@"} {g.opponent}
              </td>
              <td>
                {g.teamGoals}–{g.oppGoals}
              </td>
              <td style={{ color: g.won ? "#0d8a55" : "#c81e3a", fontWeight: 700 }}>
                {g.won ? "W" : "L"}
              </td>
              <td style={{ color: g.atsResult === "W" ? "#0d8a55" : "#c81e3a" }}>
                {g.atsResult} ({g.spread > 0 ? `+${g.spread}` : g.spread})
              </td>
              <td style={{ color: g.ouResult === "O" ? "#0f52ba" : g.ouResult === "U" ? "#b45309" : "#64748b" }}>
                {g.ouResult} ({g.ouLine})
              </td>
              <td style={{ fontFamily: "var(--font-sans)", fontSize: "11px" }}>
                {g.goalieName}
                {g.goalieBackup ? " (BKP)" : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GameCard({
  game,
  unitSize,
}: {
  game: PredictedGame;
  unitSize: number;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsTab, setDetailsTab] = useState<DetailsSubTab>("splits");

  const homeFav = game.homeWinProb >= 50;
  const pickOdds = game.vegas
    ? homeFav
      ? game.vegas.homeML
      : game.vegas.awayML
    : null;
  const stakeDollars = game.recommendedUnits * unitSize;
  const toWinDollars = calcToWin(stakeDollars, pickOdds);

  const ouPickOdds = game.vegas
    ? game.totals.pick === "OVER"
      ? game.vegas.overOdds
      : game.vegas.underOdds
    : -110;

  return (
    <article className="game-card">
      <div className="game-card-top">
        <div className="game-meta-left">
          <span className="mono" style={{ fontWeight: 600, color: "#0b192c" }}>
            {formatDateShort(game.date)} · {game.isCompleted ? "FINAL" : formatGameTime(game.startTimeUTC)}
          </span>
          {!game.isCompleted && game.venue && <span>· {game.venue}</span>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span className={gradeClass(game.confidenceGrade)} title="Confidence Rating (0-100)">
            {game.confidenceScore}/100 · {game.confidenceGrade}
          </span>
        </div>
      </div>

      <div className="game-card-body">
        {/* Completed Yesterday Outcome Banner */}
        {game.isCompleted && game.outcome && (
          <div className="outcome-banner">
            <span>
              FINAL: <strong>{game.awayTeam} {game.outcome.awayGoals}</strong> –{" "}
              <strong>{game.homeTeam} {game.outcome.homeGoals}</strong> (Tot {game.outcome.totalGoals})
            </span>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <span className={game.outcome.mlResult === "HIT" ? "hit-badge" : "miss-badge"}>
                ML {game.outcome.mlResult} ({formatUnits(game.outcome.mlUnits)})
              </span>
              <span
                className={
                  game.outcome.ouResult === "HIT"
                    ? "hit-badge"
                    : game.outcome.ouResult === "MISS"
                      ? "miss-badge"
                      : "cat-badge"
                }
              >
                O/U {game.outcome.ouResult} ({formatUnits(game.outcome.ouUnits)})
              </span>
            </div>
          </div>
        )}

        {/* Teams Row with Overall, Road/Home Split, and L10 Records */}
        <div className="matchup-row">
          <div className="team-side away">
            <img src={game.awayLogo} alt={game.awayTeam} className="team-logo" loading="lazy" />
            <div>
              <div className="team-abbrev-row">
                <span className="team-abbrev">{game.awayTeam}</span>
                {!homeFav && <span className="pick-tag">PICK</span>}
                {game.context.awayB2B && <span className="b2b-tag">B2B</span>}
              </div>
              <div className="team-records-line">
                Ovr <strong>{game.awayRecord || "—"}</strong> · Road{" "}
                <strong>{game.awaySplitRecord || "—"}</strong> · L10{" "}
                <strong>{game.awayL10 || "—"}</strong>
              </div>
              <div className="team-sub">
                Elo <span className="mono">{game.context.awayElo.toFixed(0)}</span> · 5v5 xG{" "}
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
              <div className="team-records-line">
                Ovr <strong>{game.homeRecord || "—"}</strong> · Home{" "}
                <strong>{game.homeSplitRecord || "—"}</strong> · L10{" "}
                <strong>{game.homeL10 || "—"}</strong>
              </div>
              <div className="team-sub">
                Elo <span className="mono">{game.context.homeElo.toFixed(0)}</span> · 5v5 xG{" "}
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

        {/* Vegas DraftKings vs Model Comparison Grid */}
        <div className="odds-compare-grid">
          <div className="odds-col">
            <span className="odds-col-lbl">
              {game.vegas ? `${game.vegas.provider} ML` : "Vegas ML"}
            </span>
            <span className="odds-col-val">
              {game.vegas
                ? `${game.awayTeam} ${formatAmerican(game.vegas.awayML)} / ${game.homeTeam} ${formatAmerican(game.vegas.homeML)}`
                : "Line Not Posted Yet"}
            </span>
            <span className="odds-col-sub">
              {game.mlEdge !== null && game.vegas ? (
                <>
                  Pick Edge:{" "}
                  <span className={edgeClass(game.mlEdge)}>
                    {game.mlEdge >= 0 ? "+" : ""}
                    {game.mlEdge.toFixed(1)}%
                  </span>
                </>
              ) : (
                `Model Pick: ${game.predictedWinner} (${game.confidence.toFixed(1)}%)`
              )}
            </span>
          </div>

          <div className="odds-col">
            <span className="odds-col-lbl">Over / Under ({game.totals.line})</span>
            <span className="odds-col-val">
              {game.totals.pick} {game.totals.line}{" "}
              <span style={{ color: "#475569", fontWeight: 500 }}>
                ({formatAmerican(ouPickOdds)})
              </span>
            </span>
            <span className="odds-col-sub">
              Proj <strong>{game.totals.projectedTotal.toFixed(2)}</strong> ·{" "}
              {game.totals.edge !== null ? (
                <span className={edgeClass(game.totals.edge)}>
                  {game.totals.edge >= 0 ? "+" : ""}
                  {game.totals.edge.toFixed(1)}%
                </span>
              ) : (
                `${(game.totals.pick === "OVER" ? game.totals.overProb : game.totals.underProb).toFixed(1)}%`
              )}
            </span>
          </div>

          <div className="odds-col">
            <span className="odds-col-lbl">Model Stake Sizing</span>
            <span className="odds-col-val">
              {game.predictedWinner} · {game.recommendedUnits.toFixed(1)}u ({formatMoney(stakeDollars)})
            </span>
            <span className="odds-col-sub">
              {pickOdds !== null
                ? `To Win ${formatMoney(toWinDollars)} @ ${formatAmerican(pickOdds)}`
                : `Puck Line: ${game.vegas?.homeSpread ?? -1.5}`}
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
        {game.keyFactors.length > 0 && (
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
        )}

        {/* Expandable Details Dropdown Toggle */}
        <div className="details-toggle-row">
          <span className="mono" style={{ fontSize: "11px", color: "#64748b" }}>
            H2H (L{game.details.h2hSummary.games}): {game.awayTeam} {game.details.h2hSummary.awayWins}–
            {game.details.h2hSummary.homeWins} {game.homeTeam} · Avg Tot{" "}
            {game.details.h2hSummary.avgTotal.toFixed(1)}
          </span>
          <button
            id={`details-btn-${game.gameId}`}
            type="button"
            className={`details-btn ${detailsOpen ? "open" : ""}`}
            onClick={() => setDetailsOpen(!detailsOpen)}
          >
            {detailsOpen ? "Hide Details ▲" : "Details & Splits ▾"}
          </button>
        </div>

        {/* Expandable Details Drawer: Betting Splits, Last 10 Overall, Last 10 H2H */}
        {detailsOpen && (
          <div className="details-drawer">
            <div className="details-subtabs">
              <button
                type="button"
                className={`subtab-btn ${detailsTab === "splits" ? "active" : ""}`}
                onClick={() => setDetailsTab("splits")}
              >
                ATS &amp; O/U Splits
              </button>
              <button
                type="button"
                className={`subtab-btn ${detailsTab === "away10" ? "active" : ""}`}
                onClick={() => setDetailsTab("away10")}
              >
                {game.awayTeam} Last 10
              </button>
              <button
                type="button"
                className={`subtab-btn ${detailsTab === "home10" ? "active" : ""}`}
                onClick={() => setDetailsTab("home10")}
              >
                {game.homeTeam} Last 10
              </button>
              <button
                type="button"
                className={`subtab-btn ${detailsTab === "h2h" ? "active" : ""}`}
                onClick={() => setDetailsTab("h2h")}
              >
                Last 10 H2H ({game.details.headToHead.length})
              </button>
            </div>

            {detailsTab === "splits" && (
              <div className="splits-compare">
                <div className="split-box">
                  <div className="split-box-title">{game.awayTeam} Betting Splits (2026–27)</div>
                  {game.details.awayBettingSplits ? (
                    <>
                      <div className="split-row">
                        <span>ATS Overall (Puck Line)</span>
                        <strong>{game.details.awayBettingSplits.atsOverall}</strong>
                      </div>
                      <div className="split-row">
                        <span>ATS Road / Last 10</span>
                        <strong>
                          {game.details.awayBettingSplits.atsAway} · L10 {game.details.awayBettingSplits.atsL10}
                        </strong>
                      </div>
                      <div className="split-row">
                        <span>O/U Overall</span>
                        <strong>{game.details.awayBettingSplits.ouOverall}</strong>
                      </div>
                      <div className="split-row">
                        <span>O/U Road / Last 10</span>
                        <strong>
                          {game.details.awayBettingSplits.ouAway} · L10 {game.details.awayBettingSplits.ouL10}
                        </strong>
                      </div>
                      <div className="split-row">
                        <span>Avg GF / GA (Total)</span>
                        <strong>
                          {game.details.awayBettingSplits.avgGF.toFixed(2)} /{" "}
                          {game.details.awayBettingSplits.avgGA.toFixed(2)} (
                          {game.details.awayBettingSplits.avgTotalGoals.toFixed(2)})
                        </strong>
                      </div>
                    </>
                  ) : (
                    <div className="split-row">No split data yet</div>
                  )}
                </div>

                <div className="split-box">
                  <div className="split-box-title">{game.homeTeam} Betting Splits (2026–27)</div>
                  {game.details.homeBettingSplits ? (
                    <>
                      <div className="split-row">
                        <span>ATS Overall (Puck Line)</span>
                        <strong>{game.details.homeBettingSplits.atsOverall}</strong>
                      </div>
                      <div className="split-row">
                        <span>ATS Home / Last 10</span>
                        <strong>
                          {game.details.homeBettingSplits.atsHome} · L10 {game.details.homeBettingSplits.atsL10}
                        </strong>
                      </div>
                      <div className="split-row">
                        <span>O/U Overall</span>
                        <strong>{game.details.homeBettingSplits.ouOverall}</strong>
                      </div>
                      <div className="split-row">
                        <span>O/U Home / Last 10</span>
                        <strong>
                          {game.details.homeBettingSplits.ouHome} · L10 {game.details.homeBettingSplits.ouL10}
                        </strong>
                      </div>
                      <div className="split-row">
                        <span>Avg GF / GA (Total)</span>
                        <strong>
                          {game.details.homeBettingSplits.avgGF.toFixed(2)} /{" "}
                          {game.details.homeBettingSplits.avgGA.toFixed(2)} (
                          {game.details.homeBettingSplits.avgTotalGoals.toFixed(2)})
                        </strong>
                      </div>
                    </>
                  ) : (
                    <div className="split-row">No split data yet</div>
                  )}
                </div>
              </div>
            )}

            {detailsTab === "away10" && (
              <Last10Table games={game.details.awayLast10} team={game.awayTeam} />
            )}

            {detailsTab === "home10" && (
              <Last10Table games={game.details.homeLast10} team={game.homeTeam} />
            )}

            {detailsTab === "h2h" && (
              <div>
                <div
                  className="mono"
                  style={{
                    fontSize: "11.5px",
                    marginBottom: "8px",
                    color: "#334155",
                    background: "#eef2f7",
                    padding: "6px 10px",
                    borderRadius: "6px",
                  }}
                >
                  Last {game.details.h2hSummary.games} Meetings: <strong>{game.awayTeam}</strong>{" "}
                  {game.details.h2hSummary.awayWins} – <strong>{game.homeTeam}</strong>{" "}
                  {game.details.h2hSummary.homeWins} · Avg Total{" "}
                  <strong>{game.details.h2hSummary.avgTotal.toFixed(2)}</strong> · Over/Under 6.0:{" "}
                  <strong>
                    {game.details.h2hSummary.overs6}-{game.details.h2hSummary.unders6}
                    {game.details.h2hSummary.pushes6 > 0 ? `-${game.details.h2hSummary.pushes6}` : ""}
                  </strong>
                </div>
                <div className="table-wrap">
                  <table className="mini-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Matchup</th>
                        <th>Final</th>
                        <th>Tot</th>
                        <th>Goalies</th>
                      </tr>
                    </thead>
                    <tbody>
                      {game.details.headToHead.map((h) => (
                        <tr key={h.gameId}>
                          <td>{h.date}</td>
                          <td>
                            <span style={{ fontWeight: h.winner === h.awayTeam ? 700 : 400 }}>
                              {h.awayTeam}
                            </span>{" "}
                            @{" "}
                            <span style={{ fontWeight: h.winner === h.homeTeam ? 700 : 400 }}>
                              {h.homeTeam}
                            </span>
                          </td>
                          <td>
                            {h.awayGoals}–{h.homeGoals}
                          </td>
                          <td>{h.totalGoals}</td>
                          <td style={{ fontFamily: "var(--font-sans)", fontSize: "11px" }}>
                            {h.awayGoalie} vs {h.homeGoalie}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export default function DashboardClient({
  predictions,
  snapshot,
  backtest,
  featureAnalysis,
  powerRankings,
}: Props) {
  const [activeTab, setActiveTab] = useState<TabId>("predictions");

  // Persistent Unit Size ($) Calculator (SSR-safe via useSyncExternalStore)
  const unitSize = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("storage", onStoreChange);
      window.addEventListener("nhlml-unit-change", onStoreChange);
      return () => {
        window.removeEventListener("storage", onStoreChange);
        window.removeEventListener("nhlml-unit-change", onStoreChange);
      };
    },
    () => {
      try {
        const saved = window.localStorage.getItem("nhlml_unit_size");
        const parsed = saved ? Number(saved) : 100;
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 100;
      } catch {
        return 100;
      }
    },
    () => 100
  );

  const updateUnitSize = (val: number) => {
    const clean = Math.max(1, Math.min(100000, Math.round(val)));
    try {
      window.localStorage.setItem("nhlml_unit_size", String(clean));
      window.dispatchEvent(new Event("nhlml-unit-change"));
    } catch {
      // ignore storage errors
    }
  };

  // Interactive Suggested Play Filter Rules
  const [rules, setRules] = useState<SuggestedPlayRules>(
    predictions.defaultRules ?? {
      minConfidence: 60,
      minEdge: 2.0,
      minOdds: -220,
      maxOdds: 180,
    }
  );
  const [includeMLPlays, setIncludeMLPlays] = useState<boolean>(true);
  const [includeOUPlays, setIncludeOUPlays] = useState<boolean>(true);
  const [showRulesBar, setShowRulesBar] = useState<boolean>(true);

  // Schedule Dates (Yesterday + Today + Tomorrow + 2 Days Ahead)
  const scheduleDates = useMemo(() => {
    const counts = new Map<string, { count: number; isYesterday: boolean; isToday: boolean }>();
    for (const g of predictions.games) {
      const prev = counts.get(g.date);
      counts.set(g.date, {
        count: (prev?.count || 0) + 1,
        isYesterday: g.date === predictions.yesterdayDate,
        isToday: g.date === predictions.slateDate,
      });
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [predictions.games, predictions.yesterdayDate, predictions.slateDate]);

  const [selectedDate, setSelectedDate] = useState<string>(
    predictions.slateDate || scheduleDates[0]?.[0] || "ALL"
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

  const dateFilteredGames = useMemo(() => {
    return predictions.games.filter((g) =>
      selectedDate === "ALL" ? true : g.date === selectedDate
    );
  }, [predictions.games, selectedDate]);

  const filteredGames = useMemo(() => {
    const q = gameSearch.trim().toLowerCase();
    return dateFilteredGames.filter((g) => {
      if (selectedTier !== "ALL" && g.confidenceTier !== selectedTier) return false;
      if (q) {
        const hay = `${g.awayTeam} ${g.homeTeam} ${g.awayTeamName} ${g.homeTeamName} ${g.awayGoalie.name} ${g.homeGoalie.name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dateFilteredGames, selectedTier, gameSearch]);

  // Compute Suggested Plays dynamically for the selected date using active rules!
  const suggestedPlaysForDate = useMemo<ComputedSuggestedPlay[]>(() => {
    const plays: ComputedSuggestedPlay[] = [];
    for (const g of dateFilteredGames) {
      if (!g.vegas) continue;
      const homeFav = g.homeWinProb >= 50;

      // Moneyline candidate
      if (includeMLPlays) {
        const mlOdds = homeFav ? g.vegas.homeML : g.vegas.awayML;
        const vegasProb = homeFav ? g.vegas.homeNoVigProb : g.vegas.awayNoVigProb;
        if (
          mlOdds !== null &&
          g.mlEdge !== null &&
          g.confidenceScore >= rules.minConfidence &&
          g.mlEdge >= rules.minEdge &&
          mlOdds >= rules.minOdds &&
          mlOdds <= rules.maxOdds
        ) {
          plays.push({
            id: `ml-${g.gameId}`,
            gameId: g.gameId,
            date: g.date,
            matchup: `${g.awayTeam} @ ${g.homeTeam}`,
            market: "Moneyline",
            playLabel: `${g.predictedWinner} ML ${formatAmerican(mlOdds)}`,
            odds: mlOdds,
            modelProb: g.confidence,
            vegasProb,
            edge: g.mlEdge,
            confidenceScore: g.confidenceScore,
            grade: g.confidenceGrade,
            units: g.recommendedUnits,
            isCompleted: g.isCompleted,
            result: g.outcome?.mlResult,
            actualUnits: g.outcome
              ? g.outcome.mlResult === "HIT"
                ? calcToWin(g.recommendedUnits, mlOdds)
                : -g.recommendedUnits
              : undefined,
          });
        }
      }

      // Over/Under candidate
      if (includeOUPlays && g.vegas.overUnder !== null) {
        const pickOver = g.totals.pick === "OVER";
        const ouOdds = pickOver ? g.vegas.overOdds : g.vegas.underOdds;
        const vegasProb = pickOver ? g.vegas.overNoVigProb : g.vegas.underNoVigProb;
        const ouModelProb = pickOver ? g.totals.overProb : g.totals.underProb;
        if (
          ouOdds !== null &&
          g.totals.edge !== null &&
          g.totals.confidenceScore >= rules.minConfidence &&
          g.totals.edge >= rules.minEdge &&
          ouOdds >= rules.minOdds &&
          ouOdds <= rules.maxOdds
        ) {
          plays.push({
            id: `ou-${g.gameId}`,
            gameId: g.gameId,
            date: g.date,
            matchup: `${g.awayTeam} @ ${g.homeTeam}`,
            market: "Over/Under",
            playLabel: `${g.totals.pick} ${g.totals.line} (${formatAmerican(ouOdds)})`,
            odds: ouOdds,
            modelProb: ouModelProb,
            vegasProb,
            edge: g.totals.edge,
            confidenceScore: g.totals.confidenceScore,
            grade: g.totals.grade,
            units: g.totals.recommendedUnits,
            isCompleted: g.isCompleted,
            result: g.outcome?.ouResult,
            actualUnits: g.outcome
              ? g.outcome.ouResult === "PUSH"
                ? 0
                : g.outcome.ouResult === "HIT"
                  ? calcToWin(g.totals.recommendedUnits, ouOdds)
                  : -g.totals.recommendedUnits
              : undefined,
          });
        }
      }
    }
    return plays.sort((a, b) => b.confidenceScore + b.edge * 2 - (a.confidenceScore + a.edge * 2));
  }, [dateFilteredGames, rules, includeMLPlays, includeOUPlays]);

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
                  5-Yr Walk-Forward Model · 2-Season Starting Goalies · DraftKings Live Odds ({predictions.season})
                </div>
              </div>
            </div>

            <div className="header-meta">
              <div className="header-stat">
                <span className="header-stat-label">YTD Moneyline</span>
                <span className="header-stat-val">
                  {snapshot.moneyline.wins}-{snapshot.moneyline.losses} ({snapshot.moneyline.winPct.toFixed(1)}%)
                </span>
              </div>
              <div className="header-stat">
                <span className="header-stat-label">YTD Suggested Plays</span>
                <span className="header-stat-val" style={{ color: snapshot.suggestedPlays.netUnits >= 0 ? "#4ade80" : "#fca5a5" }}>
                  {snapshot.suggestedPlays.wins}-{snapshot.suggestedPlays.losses} ({formatUnits(snapshot.suggestedPlays.netUnits)})
                </span>
              </div>
              <div className="header-stat">
                <span className="header-stat-label">5-Yr Walk-Forward LL</span>
                <span className="header-stat-val">{ensModel.logLoss5yr.toFixed(5)}</span>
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
              Slate &amp; Suggested Plays
            </button>
            <button
              id="tab-snapshot"
              type="button"
              className={`tab-btn ${activeTab === "snapshot" ? "active" : ""}`}
              onClick={() => setActiveTab("snapshot")}
            >
              Snapshot (W-L &amp; Units)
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
              Stat Selection &amp; Goalies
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
        {/* Persistent Unit Size ($) Calculator Bar on Slate & Snapshot Tabs */}
        {(activeTab === "predictions" || activeTab === "snapshot") && (
          <div className="unit-bar">
            <div className="unit-bar-left">
              <span className="unit-label">Your Unit Size (1u):</span>
              <div className="unit-input-wrap">
                <span className="unit-dollar">$</span>
                <input
                  id="unit-size-input"
                  type="number"
                  min={1}
                  max={100000}
                  step={5}
                  className="unit-input"
                  value={unitSize}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) updateUnitSize(v || 1);
                  }}
                />
              </div>
              <div className="unit-presets">
                {[25, 50, 100, 250, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`unit-preset-btn ${unitSize === amt ? "active" : ""}`}
                    onClick={() => updateUnitSize(amt)}
                  >
                    ${amt}
                  </button>
                ))}
              </div>
            </div>
            <div className="mono" style={{ fontSize: "12px", color: "#475569" }}>
              Sizing scales automatically by Confidence &amp; Edge: <strong>0.5u ({formatMoney(unitSize * 0.5)})</strong> to{" "}
              <strong>2.5u ({formatMoney(unitSize * 2.5)})</strong> · Live odds via{" "}
              <strong>{snapshot.oddsProvider}</strong>
            </div>
          </div>
        )}

        {/* ================= TAB 1: SLATE & SUGGESTED PLAYS ================= */}
        {activeTab === "predictions" && (
          <section>
            {/* 4-Day Schedule Bar: Yesterday (Outcomes) + Today + Tomorrow + 2 Days Ahead */}
            <div className="toolbar">
              <div className="filter-pills">
                {scheduleDates.map(([d, meta]) => {
                  let prefix = "";
                  if (meta.isYesterday) {
                    prefix = `Yesterday (${snapshot.yesterdayRecap.mlWins}-${snapshot.yesterdayRecap.mlLosses} ML) · `;
                  } else if (meta.isToday) {
                    prefix = "Today · ";
                  }
                  return (
                    <button
                      key={d}
                      id={`date-tab-${d}`}
                      type="button"
                      className={`pill-btn ${selectedDate === d ? "active" : ""}`}
                      onClick={() => setSelectedDate(d)}
                    >
                      {prefix}
                      {formatDateShort(d)} ({meta.count})
                    </button>
                  );
                })}
                <button
                  type="button"
                  className={`pill-btn ${selectedDate === "ALL" ? "active" : ""}`}
                  onClick={() => setSelectedDate("ALL")}
                >
                  All 4 Days ({predictions.games.length})
                </button>
              </div>

              <div className="filter-pills">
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

            {/* Suggested Plays Section ABOVE the Games */}
            <div className="suggested-panel">
              <div className="suggested-head">
                <div>
                  <h2 className="panel-title">
                    Suggested Plays —{" "}
                    {selectedDate === "ALL"
                      ? "All 4 Days"
                      : selectedDate === predictions.yesterdayDate
                        ? `Yesterday (${formatDateShort(selectedDate)} · Graded)`
                        : formatDateShort(selectedDate)}
                    {" "}({suggestedPlaysForDate.length})
                  </h2>
                  <p className="panel-sub">
                    Filtered automatically by Confidence Rating, Model Edge vs DraftKings, and Odds Range
                  </p>
                </div>
                <button
                  type="button"
                  className="details-btn"
                  onClick={() => setShowRulesBar(!showRulesBar)}
                >
                  {showRulesBar ? "Hide Filter Rules" : "Edit Filter Rules"}
                </button>
              </div>

              {showRulesBar && (
                <div className="rules-bar">
                  <label className="rule-field">
                    Min Confidence
                    <input
                      id="rule-min-conf"
                      type="number"
                      min={35}
                      max={95}
                      className="rule-input"
                      value={rules.minConfidence}
                      onChange={(e) =>
                        setRules({ ...rules, minConfidence: Number(e.target.value) || 0 })
                      }
                    />
                  </label>
                  <label className="rule-field">
                    Min Edge (%)
                    <input
                      id="rule-min-edge"
                      type="number"
                      step={0.5}
                      min={-10}
                      max={25}
                      className="rule-input"
                      value={rules.minEdge}
                      onChange={(e) =>
                        setRules({ ...rules, minEdge: Number(e.target.value) || 0 })
                      }
                    />
                  </label>
                  <label className="rule-field">
                    Min Odds
                    <input
                      id="rule-min-odds"
                      type="number"
                      step={10}
                      className="rule-input"
                      value={rules.minOdds}
                      onChange={(e) =>
                        setRules({ ...rules, minOdds: Number(e.target.value) || -500 })
                      }
                    />
                  </label>
                  <label className="rule-field">
                    Max Odds
                    <input
                      id="rule-max-odds"
                      type="number"
                      step={10}
                      className="rule-input"
                      value={rules.maxOdds}
                      onChange={(e) =>
                        setRules({ ...rules, maxOdds: Number(e.target.value) || 500 })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className={`pill-btn ${includeMLPlays ? "active" : ""}`}
                    onClick={() => setIncludeMLPlays(!includeMLPlays)}
                  >
                    Moneyline
                  </button>
                  <button
                    type="button"
                    className={`pill-btn ${includeOUPlays ? "active" : ""}`}
                    onClick={() => setIncludeOUPlays(!includeOUPlays)}
                  >
                    Over/Under
                  </button>
                  <button
                    type="button"
                    className="unit-preset-btn"
                    onClick={() => {
                      setRules(predictions.defaultRules);
                      setIncludeMLPlays(true);
                      setIncludeOUPlays(true);
                    }}
                  >
                    Reset Rules
                  </button>
                </div>
              )}

              {suggestedPlaysForDate.length === 0 ? (
                <div style={{ fontSize: "13px", color: "#64748b", padding: "8px 2px" }}>
                  No plays on this date meet all active filter rules (Confidence ≥ {rules.minConfidence}, Edge ≥{" "}
                  {rules.minEdge}%, Odds {formatAmerican(rules.minOdds)} to {formatAmerican(rules.maxOdds)}). Note: Vegas lines typically post 24–36 hours ahead, or you can relax the rules above.
                </div>
              ) : (
                <div className="suggested-grid">
                  {suggestedPlaysForDate.map((p) => {
                    const stake = p.units * unitSize;
                    const toWin = calcToWin(stake, p.odds);
                    return (
                      <div key={p.id} className="suggested-card">
                        <div className="suggested-top">
                          <span className="suggested-market">{p.market}</span>
                          <div style={{ display: "flex", gap: "5px", alignItems: "center" }}>
                            {p.isCompleted && p.result && (
                              <span
                                className={
                                  p.result === "HIT"
                                    ? "hit-badge"
                                    : p.result === "MISS"
                                      ? "miss-badge"
                                      : "cat-badge"
                                }
                              >
                                {p.result}
                              </span>
                            )}
                            <span className={gradeClass(p.grade)}>
                              {p.confidenceScore} · {p.grade}
                            </span>
                          </div>
                        </div>
                        <div>
                          <div className="suggested-play">{p.playLabel}</div>
                          <div className="suggested-matchup">
                            {p.matchup} · Model <strong>{p.modelProb.toFixed(1)}%</strong> vs Vegas{" "}
                            {p.vegasProb !== null ? `${p.vegasProb.toFixed(1)}%` : "—"}
                          </div>
                        </div>
                        <div className="suggested-metrics">
                          <span className="edge-badge edge-pos">+{p.edge.toFixed(1)}% Edge</span>
                          <span className="stake-pill">
                            {p.units.toFixed(1)}u · {formatMoney(stake)}
                          </span>
                          <span style={{ color: "#0d8a55", fontWeight: 600 }}>
                            {p.isCompleted && p.actualUnits !== undefined
                              ? formatMoney(p.actualUnits * unitSize, true)
                              : `Win ${formatMoney(toWin)}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Confidence Tier Quick Filter */}
            <div className="section-head" style={{ marginBottom: "14px" }}>
              <div>
                <h2 className="section-title">
                  {selectedDate === predictions.yesterdayDate
                    ? `Yesterday's Graded Slate (${formatDateShort(selectedDate)})`
                    : selectedDate === "ALL"
                      ? "All 4-Day Games"
                      : `Game Matchups — ${formatDateShort(selectedDate)}`}
                </h2>
                <p className="section-desc">
                  Click <strong>Details &amp; Splits ▾</strong> on any game card for Last 10 Overall, Last 10 Head-to-Head, and ATS / O/U betting splits.
                </p>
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
              </div>
            </div>

            {filteredGames.length === 0 ? (
              <div className="panel" style={{ textAlign: "center", padding: "36px" }}>
                <p style={{ color: "#475569" }}>No games match your current filter.</p>
              </div>
            ) : (
              <div className="games-grid">
                {filteredGames.map((g) => (
                  <GameCard key={g.gameId} game={g} unitSize={unitSize} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* ================= TAB 2: SNAPSHOT (W-L & UNITS RECORDS) ================= */}
        {activeTab === "snapshot" && (
          <section>
            <div className="section-head">
              <div>
                <h2 className="section-title">{snapshot.season} Model Performance Snapshot</h2>
                <p className="section-desc">
                  Out-of-sample pre-game picks graded against actual closing {snapshot.oddsProvider} lines · Dollars scaled to your{" "}
                  <strong className="mono">{formatMoney(unitSize)}/u</strong> unit size
                </p>
              </div>
            </div>

            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">Moneyline Record (YTD)</div>
                <div className="kpi-value">
                  {snapshot.moneyline.wins}-{snapshot.moneyline.losses}
                </div>
                <div className={`kpi-sub ${snapshot.moneyline.netUnits >= 0 ? "positive" : ""}`}>
                  {snapshot.moneyline.winPct.toFixed(1)}% Win · {formatUnits(snapshot.moneyline.netUnits)} (
                  {formatMoney(snapshot.moneyline.netUnits * unitSize, true)}) · {snapshot.moneyline.roiPct >= 0 ? "+" : ""}
                  {snapshot.moneyline.roiPct.toFixed(1)}% ROI
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">Over / Under Record (YTD)</div>
                <div className="kpi-value">
                  {snapshot.overUnder.wins}-{snapshot.overUnder.losses}
                  {snapshot.overUnder.pushes > 0 ? `-${snapshot.overUnder.pushes}` : ""}
                </div>
                <div className={`kpi-sub ${snapshot.overUnder.netUnits >= 0 ? "positive" : ""}`}>
                  {snapshot.overUnder.winPct.toFixed(1)}% Win · {formatUnits(snapshot.overUnder.netUnits)} (
                  {formatMoney(snapshot.overUnder.netUnits * unitSize, true)}) · {snapshot.overUnder.roiPct >= 0 ? "+" : ""}
                  {snapshot.overUnder.roiPct.toFixed(1)}% ROI
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">Suggested Plays Record (YTD)</div>
                <div className="kpi-value">
                  {snapshot.suggestedPlays.wins}-{snapshot.suggestedPlays.losses}
                  {snapshot.suggestedPlays.pushes > 0 ? `-${snapshot.suggestedPlays.pushes}` : ""}
                </div>
                <div className={`kpi-sub ${snapshot.suggestedPlays.netUnits >= 0 ? "positive" : ""}`}>
                  {snapshot.suggestedPlays.winPct.toFixed(1)}% Win · {formatUnits(snapshot.suggestedPlays.netUnits)} (
                  {formatMoney(snapshot.suggestedPlays.netUnits * unitSize, true)}) · {snapshot.suggestedPlays.roiPct >= 0 ? "+" : ""}
                  {snapshot.suggestedPlays.roiPct.toFixed(1)}% ROI
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">Yesterday ({formatDateShort(snapshot.yesterdayRecap.date)})</div>
                <div className="kpi-value">
                  {snapshot.yesterdayRecap.mlWins}-{snapshot.yesterdayRecap.mlLosses} ML
                </div>
                <div className="kpi-sub">
                  O/U {snapshot.yesterdayRecap.ouWins}-{snapshot.yesterdayRecap.ouLosses}
                  {snapshot.yesterdayRecap.ouPushes > 0 ? `-${snapshot.yesterdayRecap.ouPushes}` : ""} · Suggested{" "}
                  {snapshot.yesterdayRecap.suggestedWins}-{snapshot.yesterdayRecap.suggestedLosses} (
                  {formatUnits(snapshot.yesterdayRecap.suggestedNetUnits)})
                </div>
              </div>
            </div>

            <div className="two-col">
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Cumulative Net Units Curve ({snapshot.season} YTD)</h3>
                    <p className="panel-sub">
                      Daily cumulative profit across Suggested Plays (weighted by confidence sizing), All Moneyline (1u), and All O/U (1u)
                    </p>
                  </div>
                </div>
                <CumulativeUnitsChart data={snapshot.cumulativeUnitsCurve} />
              </div>

              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">Market Breakdown ({snapshot.season} YTD)</h3>
                    <p className="panel-sub">
                      Default Suggested Play Rules: Conf ≥ {snapshot.defaultRules.minConfidence}, Edge ≥ +{snapshot.defaultRules.minEdge}%, Odds{" "}
                      {formatAmerican(snapshot.defaultRules.minOdds)} to {formatAmerican(snapshot.defaultRules.maxOdds)}
                    </p>
                  </div>
                </div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Market</th>
                        <th className="num">Record</th>
                        <th className="num">Win%</th>
                        <th className="num">Net Units</th>
                        <th className="num">P&amp;L (@ ${unitSize}/u)</th>
                        <th className="num">ROI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.marketBreakdown.map((m) => (
                        <tr
                          key={m.market}
                          className={m.market.startsWith("Suggested") ? "highlight-row" : ""}
                        >
                          <td style={{ fontWeight: m.market.startsWith("Suggested") ? 700 : 500 }}>
                            {m.market}
                          </td>
                          <td className="num">
                            {m.wins}-{m.losses}
                            {m.pushes > 0 ? `-${m.pushes}` : ""}
                          </td>
                          <td className="num">{m.winPct.toFixed(1)}%</td>
                          <td
                            className="num"
                            style={{
                              color: m.netUnits >= 0 ? "#0d8a55" : "#c81e3a",
                              fontWeight: 700,
                            }}
                          >
                            {formatUnits(m.netUnits)}
                          </td>
                          <td
                            className="num"
                            style={{
                              color: m.netUnits >= 0 ? "#0d8a55" : "#c81e3a",
                              fontWeight: 600,
                            }}
                          >
                            {formatMoney(m.netUnits * unitSize, true)}
                          </td>
                          <td className="num">
                            {m.roiPct >= 0 ? "+" : ""}
                            {m.roiPct.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Recent Graded Suggested Plays Ledger */}
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Recent Graded Suggested Plays Ledger</h3>
                  <p className="panel-sub">
                    Last {snapshot.recentSuggestedLedger.length} qualifying plays graded against closing DraftKings odds
                  </p>
                </div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Matchup (Final)</th>
                      <th>Market</th>
                      <th>Play</th>
                      <th className="num">DK Odds</th>
                      <th className="num">Edge</th>
                      <th className="num">Conf</th>
                      <th className="num">Risk</th>
                      <th>Result</th>
                      <th className="num">Net P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.recentSuggestedLedger.map((r, idx) => (
                      <tr key={`${r.gameId}-${r.market}-${idx}`}>
                        <td className="mono" style={{ fontSize: "12px", whiteSpace: "nowrap" }}>
                          {r.date}
                        </td>
                        <td>
                          <strong>{r.matchup}</strong>{" "}
                          <span className="mono" style={{ color: "#64748b", fontSize: "12px" }}>
                            ({r.score})
                          </span>
                        </td>
                        <td>
                          <span className="cat-badge">{r.market}</span>
                        </td>
                        <td style={{ fontWeight: 600 }}>{r.play}</td>
                        <td className="num">{r.odds}</td>
                        <td className="num" style={{ color: "#0d8a55", fontWeight: 600 }}>
                          {r.edge !== null ? `+${r.edge.toFixed(1)}%` : "—"}
                        </td>
                        <td className="num">
                          {r.confidenceScore} ({r.grade})
                        </td>
                        <td className="num">
                          {r.units.toFixed(1)}u ({formatMoney(r.units * unitSize)})
                        </td>
                        <td>
                          <span
                            className={
                              r.result === "WIN"
                                ? "hit-badge"
                                : r.result === "LOSS"
                                  ? "miss-badge"
                                  : "cat-badge"
                            }
                          >
                            {r.result}
                          </span>
                        </td>
                        <td
                          className="num"
                          style={{
                            color: r.netUnits > 0 ? "#0d8a55" : r.netUnits < 0 ? "#c81e3a" : "#64748b",
                            fontWeight: 700,
                          }}
                        >
                          {formatUnits(r.netUnits)} ({formatMoney(r.netUnits * unitSize, true)})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================= TAB 3: 5-YEAR BACKTEST ================= */}
        {activeTab === "backtest" && (
          <section>
            <div className="section-head">
              <div>
                <h2 className="section-title">5-Year Strict Walk-Forward Backtest</h2>
                <p className="section-desc">
                  Zero lookahead bias: each season ({backtest.evalSeasons5yr.join(", ")}) is predicted strictly from prior seasons; {backtest.currentSeason} YTD is a pristine out-of-sample holdout.
                  {backtest.totalsMae5yr ? ` · Totals Model MAE: ${backtest.totalsMae5yr} goals (5-Yr) / ${backtest.totalsMae2026} goals (26–27).` : ""}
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

        {/* ================= TAB 4: STAT SELECTION & GOALIE IMPACT ================= */}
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

        {/* ================= TAB 5: POWER RANKINGS & LOG ================= */}
        {activeTab === "rankings" && (
          <section>
            <div className="section-head">
              <div>
                <h2 className="section-title">32-Team Power Rankings &amp; Recent Game Log</h2>
                <p className="section-desc">
                  Composite NHLML ratings with Home/Road records, ATS &amp; O/U betting splits, 5v5 xG%, and #1 Starting Goalie 2-Season GSAx/60.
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
                      <th>Record (Home / Road / L10)</th>
                      <th className="num">ATS · O/U</th>
                      <th className="num sortable" onClick={() => handleSort("points")}>
                        PTS {rankSort === "points" ? (rankAsc ? "▲" : "▼") : ""}
                      </th>
                      <th className="num sortable" onClick={() => handleSort("elo")}>
                        Elo {rankSort === "elo" ? (rankAsc ? "▲" : "▼") : ""}
                      </th>
                      <th className="num sortable" onClick={() => handleSort("xgPct5v5")}>
                        5v5 xG% {rankSort === "xgPct5v5" ? (rankAsc ? "▲" : "▼") : ""}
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
                        <td className="mono" style={{ fontSize: "11.5px" }}>
                          <strong>{t.record}</strong>
                          <div style={{ color: "#64748b", fontSize: "10.5px" }}>
                            H {t.homeRecord || "—"} · A {t.roadRecord || "—"} · L10 {t.l10}
                          </div>
                        </td>
                        <td className="num" style={{ fontSize: "11.5px" }}>
                          <div>ATS {t.atsOverall || "—"}</div>
                          <div style={{ color: "#64748b", fontSize: "10.5px" }}>O/U {t.ouOverall || "—"}</div>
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
