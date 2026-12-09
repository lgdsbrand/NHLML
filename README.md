# NHLML — Walk-Forward NHL Win Probability Model & Analytics Dashboard

An end-to-end NHL machine learning prediction pipeline and Next.js analytics dashboard featuring **2-Season Individual Starting Goalies (Current Pre-Game YTD + Last Season Only)**, B2B-aware starter projections, 5-year strict walk-forward validation, and 32-team power rankings.

## Architecture

```
NHLML/
├── pipeline/
│   ├── fetch_data.py          # MoneyPuck team/goalie CSVs + NHL API per-game logs, standings & schedule
│   ├── goalie_features.py     # Strictly 2-season starting goalie GSAx/60 & Save% + B2B starter projection
│   ├── features.py            # 56 strictly pre-game matchup features across 9 hockey analytics categories
│   ├── backtest_and_select.py # 5-year walk-forward backtest, stat rankings, category ablation & selection
│   ├── predict_today.py       # Production ensemble training, live predictions & 32-team power rankings
│   └── run_all.py             # End-to-end orchestrator
├── data/outputs/              # Generated model JSON outputs
└── web/                       # Next.js App Router dashboard (Vercel Root Directory: `web`)
```

## Key Modeling Principles

- **Strictly Leak-Free Walk-Forward Validation:** Each evaluation season (`2021–22` through `2025–26`) is trained strictly on prior seasons, while `2026–27` YTD is held out as an untouched out-of-sample test set.
- **2-Season Individual Starting Goalies:**
  - Matches 100% of historical starting goalies via official NHL per-game goalie logs (`gamesStarted == 1`) with deterministic pagination.
  - Attributes per-game `xGoalsAgainst` from MoneyPuck team data strictly prior to puck drop, blended only with **last season's** MoneyPuck goalie summary (`0.65×` weight) via Empirical Bayes shrinkage.
  - Projects live starters from NHL API `gamecenter/{id}/landing` goalie tandems and automatically switches to the backup when a team's `#1` starter played the previous night (B2B) or hit a heavy rest rotation.
- **Calibrated Multi-Model Ensemble:** Combines Forward-Selected Regularized Logistic Regression, All-56 L2 Logistic Regression, and Regularized LightGBM with weights learned strictly on out-of-fold `2021–25` probabilities.

## Running Locally

### 1. Run the ML Pipeline

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -u pipeline/run_all.py
```

This fetches fresh MoneyPuck & NHL API data, executes the 5-year walk-forward backtest, and writes updated JSON payloads into `data/outputs/` and `web/public/data/`.

### 2. Run the Next.js Dashboard

```bash
cd web
npm install
npm run dev
```

## Deploying to Vercel

1. Import `lgdsbrand/NHLML` in Vercel.
2. Set **Root Directory** to `web`.
3. Keep the default Next.js build settings (`npm run build`).
4. Deploy!
