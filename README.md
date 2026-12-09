# NHLML — Walk-Forward NHL Win Probability Model, Vegas Odds & Analytics Dashboard

An end-to-end NHL machine learning prediction pipeline and Next.js analytics dashboard featuring **2-Season Individual Starting Goalies (Current Pre-Game YTD + Last Season Only)**, live **ESPN / DraftKings** odds comparison, an **Over/Under Total Goals** model, **Snapshot** W-L/Units performance tracking, customizable **Suggested Plays** with a live **Unit Size ($)** calculator, and 32-team power rankings.

## Architecture

```
NHLML/
├── pipeline/
│   ├── fetch_data.py          # MoneyPuck team/goalie CSVs + NHL API per-game logs, standings & schedule
│   ├── espn_odds.py           # Live & historical 2026-27 DraftKings ML, Puck Line, and O/U lines via ESPN API
│   ├── goalie_features.py     # Strictly 2-season starting goalie GSAx/60 & Save% + B2B starter projection
│   ├── features.py            # 56 ML matchup features + 15 combined pace/goalie O/U features
│   ├── backtest_and_select.py # 5-year walk-forward backtest (ML + Totals), stat rankings & ablation
│   ├── predict_today.py       # Production ensemble, Snapshot grading, Last-10/H2H/ATS+OU splits & 4-day slate
│   └── run_all.py             # End-to-end orchestrator
├── data/outputs/              # Generated model JSON outputs
└── web/                       # Next.js App Router dashboard (Vercel Root Directory: `web`)
```

## Key Features

- **Vegas Odds vs Model Edge:** Pulls live & closing DraftKings Moneylines, Puck Lines (`-1.5/+1.5`), and Over/Under Totals via the ESPN API, displaying devigged market probabilities, Model Edge (%), and Recommended Stake sizing.
- **Suggested Plays & Unit Calculator:** Set your Unit Size (`$`) at the top to calculate exact recommended unit & dollar stakes (`0.5u`–`2.5u`) and estimated payout. Filter Suggested Plays live by Confidence Rating (`0–100` / Letter Grade), Minimum Edge (%), Odds Range, and Market (ML / O/U).
- **Snapshot Tab:** Full `2026–27` YTD out-of-sample grading against real DraftKings closing lines — Moneyline W-L/Units, Over/Under W-L-P/Units, Suggested Plays W-L-P/Units, Cumulative Profit Curve, and graded Suggested Plays ledger.
- **4-Day Schedule:** View Yesterday's completed games with pre-game model picks and actual `HIT`/`MISS` outcomes alongside Today, Tomorrow, and 2 Days Ahead.
- **Expandable Matchup Details:** Click **Details & Splits** on any game card to view each team's Overall, Home/Road, and Last-10 records, ATS & O/U betting splits, Last 10 games overall, and Last 10 Head-to-Head meetings.
- **2-Season Individual Starting Goalies:** 100% historical starter coverage (`18,010/18,010` team-games) using strictly current pre-game YTD + prior-season MoneyPuck GSAx/60 & Save% with B2B-aware live starter projection.

## Running Locally

```bash
# 1. Run the ML pipeline
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -u pipeline/run_all.py

# 2. Run the Next.js dashboard
cd web && npm install && npm run dev
```

## Deploying to Vercel

1. Import `lgdsbrand/NHLML` in Vercel.
2. Set **Root Directory** to `web`.
3. Deploy with the default Next.js build settings (`npm run build`).
