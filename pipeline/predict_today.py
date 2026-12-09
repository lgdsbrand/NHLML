"""
Production model training, live B2B-aware goalie projection, upcoming NHL game predictions,
and 32-team power rankings export for NHLML.
"""

from __future__ import annotations

import json
import shutil
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import requests

from backtest_and_select import _make_lgbm, _make_logreg
from fetch_data import CURRENT_SEASON_START, HEADERS, RAW_DIR, ROOT_DIR, normalize_team
from features import FEATURE_COLS, FEATURE_META, _franchise_key, extract_live_matchup_features
from goalie_features import project_upcoming_starter

OUTPUT_DIR = ROOT_DIR / "data" / "outputs"
WEB_DATA_DIR = ROOT_DIR / "web" / "public" / "data"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)


def _prob_to_american_odds(prob: float) -> str:
    p = float(np.clip(prob, 0.02, 0.98))
    if p >= 0.5:
        odds = -round((p / (1.0 - p)) * 100.0)
        return f"{odds}"
    odds = round(((1.0 - p) / p) * 100.0)
    return f"+{odds}"


def _confidence_tier(conf_pct: float) -> str:
    if conf_pct >= 65.0:
        return "High Conviction"
    if conf_pct >= 60.0:
        return "Strong"
    if conf_pct >= 55.0:
        return "Lean"
    return "Toss-Up"


def _fetch_game_landing(game_id: int) -> dict[str, Any]:
    url = f"https://api-web.nhle.com/v1/gamecenter/{game_id}/landing"
    try:
        r = requests.get(url, headers=HEADERS, timeout=20)
        r.raise_for_status()
        return r.json()
    except Exception:
        return {}


def _load_standings_map() -> dict[str, dict[str, Any]]:
    path = RAW_DIR / "nhl_standings.json"
    if not path.exists():
        return {}
    raw = json.loads(path.read_text())
    out: dict[str, dict[str, Any]] = {}
    for row in raw.get("standings", []):
        abbrev = normalize_team((row.get("teamAbbrev") or {}).get("default", ""))
        if not abbrev:
            continue
        out[abbrev] = {
            "teamAbbrev": abbrev,
            "teamName": (row.get("teamName") or {}).get("default", abbrev),
            "teamCommonName": (row.get("teamCommonName") or {}).get("default", abbrev),
            "teamLogo": row.get("teamLogo", f"https://assets.nhle.com/logos/nhl/svg/{abbrev}_light.svg"),
            "conference": row.get("conferenceName", ""),
            "division": row.get("divisionName", ""),
            "gamesPlayed": int(row.get("gamesPlayed", 0)),
            "wins": int(row.get("wins", 0)),
            "losses": int(row.get("losses", 0)),
            "otLosses": int(row.get("otLosses", 0)),
            "points": int(row.get("points", 0)),
            "pointPctg": round(float(row.get("pointPctg", 0.5)) * 100.0, 1),
            "goalDifferential": int(row.get("goalDifferential", 0)),
            "goalFor": int(row.get("goalFor", 0)),
            "goalAgainst": int(row.get("goalAgainst", 0)),
            "record": f"{row.get('wins', 0)}-{row.get('losses', 0)}-{row.get('otLosses', 0)}",
            "homeRecord": f"{row.get('homeWins', 0)}-{row.get('homeLosses', 0)}-{row.get('homeOtLosses', 0)}",
            "roadRecord": f"{row.get('roadWins', 0)}-{row.get('roadLosses', 0)}-{row.get('roadOtLosses', 0)}",
            "l10Record": f"{row.get('l10Wins', 0)}-{row.get('l10Losses', 0)}-{row.get('l10OtLosses', 0)}",
            "streak": f"{row.get('streakCode', '')}{row.get('streakCount', '')}",
        }
    return out


def generate_live_predictions_and_rankings(
    df: pd.DataFrame,
    live_context: dict[str, Any],
    analysis_out: dict[str, Any],
) -> None:
    """Train final production ensemble on all games and export dashboard JSON payloads."""
    selected_features: list[str] = analysis_out["selectedFeatures"]
    best_c_all: float = float(analysis_out["bestCAll56"])
    ens_w = analysis_out["ensembleWeights"]
    w_lr_sel = float(ens_w["logreg_selected"])
    w_lr_all = float(ens_w["logreg_all56"])
    w_lgb = float(ens_w["lgbm_selected"])

    print("=== Training Final Production Ensemble on All Historical Games ===")
    y_all = df["home_win"].to_numpy()
    lr_sel = _make_logreg(c_val=0.12)
    lr_sel.fit(df[selected_features].to_numpy(), y_all)

    lr_all = _make_logreg(c_val=best_c_all)
    lr_all.fit(df[FEATURE_COLS].to_numpy(), y_all)

    lgbm_sel = _make_lgbm()
    lgbm_sel.fit(df[selected_features].to_numpy(), y_all)

    # Extract scaler & coefficients from lr_sel for per-game factor explainability
    sel_scaler = lr_sel.named_steps["scaler"]
    sel_coefs = lr_sel.named_steps["clf"].coef_[0]

    standings_map = _load_standings_map()
    schedule_path = RAW_DIR / "nhl_schedule.json"
    sched = json.loads(schedule_path.read_text()) if schedule_path.exists() else {}

    # Collect upcoming regular-season games over the next 4 calendar days
    upcoming_raw: list[tuple[str, dict[str, Any]]] = []
    days_collected = 0
    for day in sched.get("gameWeek", []):
        date_str = str(day.get("date", ""))
        day_games = [
            g
            for g in day.get("games", [])
            if int(g.get("gameType", 0)) == 2
            and str(g.get("gameState", "")) in {"FUT", "PRE", "LIVE", "CRIT"}
        ]
        if day_games:
            days_collected += 1
            for g in day_games:
                upcoming_raw.append((date_str, g))
        if days_collected >= 4:
            break

    print(f"Fetching NHL gamecenter landings for {len(upcoming_raw)} upcoming games...")
    landings: dict[int, dict[str, Any]] = {}
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {pool.submit(_fetch_game_landing, int(g["id"])): int(g["id"]) for _, g in upcoming_raw}
        for fut in as_completed(futs):
            gid = futs[fut]
            landings[gid] = fut.result()

    team_state = live_context["team_state"]
    goalie_state = live_context["goalie_state"]
    predicted_games: list[dict[str, Any]] = []

    for date_str, g in upcoming_raw:
        gid = int(g["id"])
        home_abbrev = normalize_team((g.get("homeTeam") or {}).get("abbrev", ""))
        away_abbrev = normalize_team((g.get("awayTeam") or {}).get("abbrev", ""))
        if home_abbrev not in team_state or away_abbrev not in team_state:
            continue

        land = landings.get(gid, {})
        gcomp = ((land.get("matchup") or {}).get("goalieComparison")) or {}
        home_leaders = (gcomp.get("homeTeam") or {}).get("leaders") or []
        away_leaders = (gcomp.get("awayTeam") or {}).get("leaders") or []

        home_goalie_snap, home_goalie_feats = project_upcoming_starter(
            home_abbrev, date_str, home_leaders, goalie_state
        )
        away_goalie_snap, away_goalie_feats = project_upcoming_starter(
            away_abbrev, date_str, away_leaders, goalie_state
        )

        feats, ctx = extract_live_matchup_features(
            home_abbrev, away_abbrev, date_str, home_goalie_feats, away_goalie_feats, live_context
        )

        x_sel = np.array([[feats[c] for c in selected_features]], dtype=float)
        x_all = np.array([[feats[c] for c in FEATURE_COLS]], dtype=float)

        p_sel = float(lr_sel.predict_proba(x_sel)[0, 1])
        p_all = float(lr_all.predict_proba(x_all)[0, 1])
        p_lgb = float(lgbm_sel.predict_proba(x_sel)[0, 1])
        p_home = float(np.clip(w_lr_sel * p_sel + w_lr_all * p_all + w_lgb * p_lgb, 0.03, 0.97))
        p_away = 1.0 - p_home

        pick_home = p_home >= 0.5
        pred_winner = home_abbrev if pick_home else away_abbrev
        conf = max(p_home, p_away) * 100.0

        # Per-game key drivers (signed log-odds contribution in favor of predicted winner)
        z_sel = sel_scaler.transform(x_sel)[0]
        contribs = z_sel * sel_coefs
        key_factors = []
        for idx in np.argsort(np.abs(contribs))[::-1][:4]:
            col = selected_features[idx]
            val = float(contribs[idx])
            favors = home_abbrev if val >= 0 else away_abbrev
            key_factors.append(
                {
                    "feature": col,
                    "label": FEATURE_META[col]["label"],
                    "category": FEATURE_META[col]["category"],
                    "favors": favors,
                    "impact": round(abs(val), 3),
                    "signedHomeImpact": round(val, 3),
                }
            )

        h_st = standings_map.get(home_abbrev, {})
        a_st = standings_map.get(away_abbrev, {})

        predicted_games.append(
            {
                "gameId": gid,
                "date": date_str,
                "startTimeUTC": g.get("startTimeUTC", ""),
                "gameState": g.get("gameState", "FUT"),
                "venue": (g.get("venue") or {}).get("default", ""),
                "awayTeam": away_abbrev,
                "awayTeamName": a_st.get("teamCommonName", away_abbrev),
                "awayLogo": (g.get("awayTeam") or {}).get(
                    "logo", a_st.get("teamLogo", f"https://assets.nhle.com/logos/nhl/svg/{away_abbrev}_light.svg")
                ),
                "awayRecord": a_st.get("record", ""),
                "homeTeam": home_abbrev,
                "homeTeamName": h_st.get("teamCommonName", home_abbrev),
                "homeLogo": (g.get("homeTeam") or {}).get(
                    "logo", h_st.get("teamLogo", f"https://assets.nhle.com/logos/nhl/svg/{home_abbrev}_light.svg")
                ),
                "homeRecord": h_st.get("record", ""),
                "homeWinProb": round(p_home * 100.0, 1),
                "awayWinProb": round(p_away * 100.0, 1),
                "homeFairOdds": _prob_to_american_odds(p_home),
                "awayFairOdds": _prob_to_american_odds(p_away),
                "predictedWinner": pred_winner,
                "confidence": round(conf, 1),
                "confidenceTier": _confidence_tier(conf),
                "subModels": {
                    "logregSelected": round(p_sel * 100.0, 1),
                    "logregAll56": round(p_all * 100.0, 1),
                    "lgbm": round(p_lgb * 100.0, 1),
                },
                "homeGoalie": home_goalie_snap,
                "awayGoalie": away_goalie_snap,
                "context": ctx,
                "keyFactors": key_factors,
            }
        )

    # Sort games chronologically by date then startTimeUTC
    predicted_games.sort(key=lambda x: (x["date"], x["startTimeUTC"], x["gameId"]))

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    today_date = predicted_games[0]["date"] if predicted_games else datetime.now(timezone.utc).strftime("%Y-%m-%d")

    predictions_payload = {
        "generatedAt": now_iso,
        "season": f"{CURRENT_SEASON_START}-{str(CURRENT_SEASON_START + 1)[-2:]}",
        "slateDate": today_date,
        "totalHistoricalGames": int(len(df)),
        "historicalTeamGamesMatched": int(live_context["team_games_matched"]),
        "games": predicted_games,
    }

    # Build 32-Team Power Rankings
    elo_map = live_context["latest_elo"]
    rankings_rows: list[dict[str, Any]] = []
    for team, ts in team_state.items():
        st = standings_map.get(team, {})
        e_info = elo_map.get(_franchise_key(team), {"elo": 1500.0, "elo_margin": 1500.0})
        elo_val = float(e_info["elo"])
        # Primary #1 goalie snapshot for this team
        roster_g = goalie_state["team_goalies"].get(team, [])
        g1 = roster_g[0] if roster_g else None
        g1_gsax2yr = float(g1["g_gsax60_2yr_shrunk"]) if g1 else 0.0

        # Composite NHLML Power Rating (Elo + 5v5 xG% + Starting Goalie 2-yr GSAx)
        power_score = (
            (elo_val - 1500.0) * 0.55
            + (ts["xg_pct_5on5_20"] - 0.50) * 600.0
            + (ts["hd_xg_pct_20"] - 0.50) * 220.0
            + g1_gsax2yr * 18.0
        )

        rankings_rows.append(
            {
                "team": team,
                "teamName": st.get("teamName", team),
                "teamLogo": st.get("teamLogo", f"https://assets.nhle.com/logos/nhl/svg/{team}_light.svg"),
                "conference": st.get("conference", ""),
                "division": st.get("division", ""),
                "record": st.get("record", f"{ts['wins']}-{ts['gp_season'] - ts['wins']}-0"),
                "points": st.get("points", ts["points"]),
                "pointPctg": st.get("pointPctg", round(ts["pts_pct_season"] * 100.0, 1)),
                "goalDiff": st.get("goalDifferential", 0),
                "l10": st.get("l10Record", ts["l10_record"]),
                "streak": st.get("streak", ""),
                "elo": round(elo_val, 1),
                "powerScore": round(power_score, 1),
                "xgPct5v5": round(ts["xg_pct_5on5_20"] * 100.0, 1),
                "corsiPct5v5": round(ts["corsi_pct_5on5_20"] * 100.0, 1),
                "hdXgPct": round(ts["hd_xg_pct_20"] * 100.0, 1),
                "ppPct": round(ts["pp_pct_season"] * 100.0, 1),
                "pkPct": round(ts["pk_pct_season"] * 100.0, 1),
                "teamGsax60": round(ts["team_gsax60_season"], 2),
                "primaryGoalie": {
                    "playerId": int(g1["playerId"]) if g1 else 0,
                    "name": g1["name"] if g1 else "TBD",
                    "headshot": f"https://assets.nhle.com/mugs/nhl/{CURRENT_SEASON_START}{CURRENT_SEASON_START + 1}/{team}/{g1['playerId']}.png"
                    if g1
                    else "",
                    "starts": int(g1["ytd_starts"]) if g1 else 0,
                    "savePct2Yr": round(float(g1["g_svpct_2yr_shrunk"]), 3) if g1 else 0.904,
                    "gsax602Yr": round(g1_gsax2yr, 2),
                    "gsax60ThisYr": round(float(g1["g_gsax60_this_yr_shrunk"]), 2) if g1 else 0.0,
                },
            }
        )

    rankings_rows.sort(key=lambda r: r["powerScore"], reverse=True)
    for rank_idx, r in enumerate(rankings_rows, start=1):
        r["rank"] = rank_idx

    power_rankings_payload = {
        "generatedAt": now_iso,
        "season": f"{CURRENT_SEASON_START}-{str(CURRENT_SEASON_START + 1)[-2:]}",
        "teams": rankings_rows,
        "recentGamesLog": analysis_out["recentGamesLog"],
    }

    backtest_payload = {
        "generatedAt": now_iso,
        **analysis_out["backtest"],
    }

    feature_analysis_payload = {
        "generatedAt": now_iso,
        **analysis_out["featureAnalysis"],
    }

    payloads = {
        "predictions.json": predictions_payload,
        "backtest.json": backtest_payload,
        "feature_analysis.json": feature_analysis_payload,
        "power_rankings.json": power_rankings_payload,
    }

    for fname, obj in payloads.items():
        text = json.dumps(obj, indent=2)
        (OUTPUT_DIR / fname).write_text(text)
        (WEB_DATA_DIR / fname).write_text(text)
        print(f"  [saved] data/outputs/{fname} & web/public/data/{fname}")

    print(f"=== Exported {len(predicted_games)} upcoming predictions & {len(rankings_rows)} team power rankings ===")
