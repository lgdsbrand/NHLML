export interface GoalieSnapshot {
  playerId: number;
  name: string;
  headshot: string;
  isBackup: boolean;
  projectionNote: string;
  record: string;
  startsThisSeason: number;
  savePct2Yr: number;
  savePctThisYr?: number;
  gsax60ThisYr: number;
  gsax602Yr: number;
  gsax60PrevYr: number;
  hdGsax602Yr?: number;
}

export interface KeyFactor {
  feature: string;
  label: string;
  category: string;
  favors: string;
  impact: number;
  signedHomeImpact: number;
}

export interface GameContext {
  homeElo: number;
  awayElo: number;
  homeRestDays: number;
  awayRestDays: number;
  homeB2B: boolean;
  awayB2B: boolean;
  homeXgPct: number;
  awayXgPct: number;
  homeCorsiPct: number;
  awayCorsiPct: number;
  homeL10: string;
  awayL10: string;
}

export interface PredictedGame {
  gameId: number;
  date: string;
  startTimeUTC: string;
  gameState: string;
  venue: string;
  awayTeam: string;
  awayTeamName: string;
  awayLogo: string;
  awayRecord: string;
  homeTeam: string;
  homeTeamName: string;
  homeLogo: string;
  homeRecord: string;
  homeWinProb: number;
  awayWinProb: number;
  homeFairOdds: string;
  awayFairOdds: string;
  predictedWinner: string;
  confidence: number;
  confidenceTier: string;
  subModels: {
    logregSelected: number;
    logregAll56: number;
    lgbm: number;
  };
  homeGoalie: GoalieSnapshot;
  awayGoalie: GoalieSnapshot;
  context: GameContext;
  keyFactors: KeyFactor[];
}

export interface PredictionsPayload {
  generatedAt: string;
  season: string;
  slateDate: string;
  totalHistoricalGames: number;
  historicalTeamGamesMatched: number;
  games: PredictedGame[];
}

export interface ModelMetricRow {
  id: string;
  name: string;
  logLoss5yr: number;
  brier5yr: number;
  accuracy5yr: number;
  auc5yr: number;
  games5yr: number;
  logLoss2026: number;
  brier2026: number;
  accuracy2026: number;
  auc2026: number;
  games2026: number;
}

export interface SeasonBreakdownRow {
  season: string;
  seasonYear: number;
  isCurrentYTD: boolean;
  games: number;
  homeWinRate: number;
  ensembleLogLoss: number;
  ensembleAccuracy: number;
  ensembleAuc: number;
  ensembleBrier: number;
  selectedLogLoss: number;
  all56LogLoss: number;
  eloLogLoss: number;
  baselineLogLoss: number;
  gainVsBaselineMn: number;
}

export interface CalibrationBin {
  binLabel: string;
  predictedMean: number;
  actualRate: number;
  count: number;
}

export interface ConfidenceTierRow {
  tier: string;
  games: number;
  avgPredicted: number;
  actualWinRate: number;
}

export interface BacktestPayload {
  generatedAt: string;
  evalSeasons5yr: string[];
  currentSeason: string;
  models: ModelMetricRow[];
  seasonBreakdown: SeasonBreakdownRow[];
  calibrationBins: CalibrationBin[];
  confidenceTiers: ConfidenceTierRow[];
  ensembleWeights: {
    logregSelected: number;
    logregAll56: number;
    lgbmSelected: number;
  };
}

export interface FeatureRankingRow {
  feature: string;
  label: string;
  category: string;
  description: string;
  logLossGain5yr: number;
  logLossGain2026: number;
  auc5yr: number;
  auc2026: number;
  acc5yr: number;
  seasonsPositive: number;
  totalSeasons: number;
  selected: boolean;
  selectionOrder: number | null;
}

export interface CategoryAblationRow {
  category: string;
  featureCount: number;
  standaloneGain5yr: number;
  standaloneGain2026: number;
  standaloneAuc5yr: number;
  standaloneAuc2026: number;
  uniqueGain5yr: number;
  uniqueGain2026: number;
}

export interface SelectionCurvePoint {
  step: number;
  feature: string;
  label: string;
  category: string;
  logLoss5yr: number;
  deltaMilliNats: number;
}

export interface SelectedWeightRow {
  feature: string;
  label: string;
  category: string;
  weight: number;
}

export interface FeatureAnalysisPayload {
  generatedAt: string;
  totalFeatures: number;
  selectedCount: number;
  featureRankings: FeatureRankingRow[];
  categoryAblation: CategoryAblationRow[];
  selectionCurve: SelectionCurvePoint[];
  selectedWeights: SelectedWeightRow[];
}

export interface PowerRankingTeam {
  rank: number;
  team: string;
  teamName: string;
  teamLogo: string;
  conference: string;
  division: string;
  record: string;
  points: number;
  pointPctg: number;
  goalDiff: number;
  l10: string;
  streak: string;
  elo: number;
  powerScore: number;
  xgPct5v5: number;
  corsiPct5v5: number;
  hdXgPct: number;
  ppPct: number;
  pkPct: number;
  teamGsax60: number;
  primaryGoalie: {
    playerId: number;
    name: string;
    headshot: string;
    starts: number;
    savePct2Yr: number;
    gsax602Yr: number;
    gsax60ThisYr: number;
  };
}

export interface RecentGameLogRow {
  gameId: number;
  date: string;
  awayTeam: string;
  homeTeam: string;
  awayGoals: number;
  homeGoals: number;
  awayGoalie: string;
  homeGoalie: string;
  awayGoalieBackup: boolean;
  homeGoalieBackup: boolean;
  homeWinProb: number;
  predictedWinner: string;
  actualWinner: string;
  confidence: number;
  correct: boolean;
}

export interface PowerRankingsPayload {
  generatedAt: string;
  season: string;
  teams: PowerRankingTeam[];
  recentGamesLog: RecentGameLogRow[];
}
