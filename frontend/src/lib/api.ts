import axios from "axios";

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? "/api", timeout: 15_000 });

export interface Summary {
  total_battles: number;
  period_start: string;
  period_end: string;
  total_cards: number;
  total_arenas: number;
  avg_elixir_winner: number;
  avg_elixir_loser: number;
  trophy_ranges: Record<string, number>;
  levels_available?: boolean;
}

export interface CardStat {
  card_id: string;
  card_name: string;
  games_played: number;
  wins: number;
  win_rate: number;
  usage_rate: number;
  wilson_ci_low?: number;
  wilson_ci_high?: number;
  rarity: string;
  elixir: number;
  icon_url: string;
  quadrant?: string;
}

export interface CardLevelStat {
  card_id: string;
  card_name: string;
  card_level: number;
  games_played: number;
  wins: number;
  win_rate: number;
  wilson_ci_low: number;
  wilson_ci_high: number;
  rarity?: string;
  icon_url?: string;
}

export interface DeckLevelStat {
  deck_avg_level: number;
  games: number;
  wins: number;
  win_rate: number;
  wilson_ci_low: number;
  wilson_ci_high: number;
}

export interface CompareResult {
  player_a: PlayerProfile;
  player_b: PlayerProfile;
  radar_a: Record<string, number>;
  radar_b: Record<string, number>;
  dimensions: { key: string; label: string }[];
}

export interface Arena {
  arena_id: number;
  arena_name: string;
  battle_count: number;
}

export interface CrownDist {
  crowns: number;
  count: number;
  pct: number;
}

export interface ElixirEff {
  elixir_bin: string;
  elixir_mid: number;
  games: number;
  win_rate: number;
}

export interface TopDeck {
  deck_key: string;
  deck_names: string[];
  deck_cards: { id: string; name: string; elixir: number; rarity: string; icon_url: string }[];
  games: number;
  wins: number;
  win_rate: number;
  avg_elixir: number;
}

export interface Synergy {
  card_a_id: string; card_a_name: string; card_a_icon: string;
  card_b_id: string; card_b_name: string; card_b_icon: string;
  games: number; win_rate: number; lift: number;
}

export interface PlayerCard {
  id: string; name: string; elixir: number; rarity: string;
  icon_url: string; level: number; max_level: number;
  star_level: number; count: number;
}

export interface PlayerBadge {
  name: string; level: number | null; max_level: number | null;
  progress: number | null; target: number | null; icon_url: string;
}

export interface PlayerProfile {
  tag: string; name: string; level: number;
  exp_points: number; star_points: number;
  profile_icon_url: string;
  trophies: number; best_trophies: number; legendary_trophies: number;
  arena: { id: number; name: string };
  wins: number; losses: number; win_rate: number;
  battle_count: number; three_crown_wins: number; three_crown_rate: number;
  challenge_cards_won: number; challenge_max_wins: number;
  tournament_cards_won: number; tournament_battle_count: number;
  donations: number; donations_received: number; total_donations: number;
  avg_card_level: number; cards_maxed: number; cards_owned: number;
  clan: { name: string; tag: string; badge_id: number; role: string } | null;
  current_deck: PlayerCard[];
  favourite_card: PlayerCard | null;
  card_collection: PlayerCard[];
  badges: PlayerBadge[];
  league_stats: {
    current_season:  { trophies?: number; best_trophies?: number; rank?: number } | null;
    previous_season: { trophies?: number; best_trophies?: number; rank?: number } | null;
    best_season:     { trophies?: number; best_trophies?: number; rank?: number } | null;
  } | null;
  recent_battles: Battle[];
  ladder_summary: { total: number; wins: number; losses: number; win_rate: number };
  top_cards_used: { id: string; name: string; uses: number; global_wr: number; icon_url: string }[];
}

export interface Battle {
  battle_time: string; game_mode: string; arena: string;
  result: "win" | "loss"; crowns: number; opponent_crowns: number;
  starting_trophies: number; trophy_change: number;
  my_deck: CardRef[]; opp_deck: CardRef[]; my_elixir_avg: number;
}

export interface CardRef {
  id: string; name: string; elixir: number; rarity: string; icon_url: string;
}


export interface CardCollectionLevel {
  card_id:    string;
  card_level: number;
  count:      number;
  pct:        number;
  card_name:  string;
  icon_url:   string;
  rarity:     string;
  elixir:     number;
}
export const metaApi = {
  summary:      () => api.get<Summary>("/meta/summary").then(r => r.data),
  cards:        (p?: { min_games?: number; sort_by?: string; limit?: number }) =>
                  api.get<CardStat[]>("/meta/cards", { params: p }).then(r => r.data),
  scatter:      (min_games = 200) =>
                  api.get<CardStat[]>("/meta/scatter", { params: { min_games } }).then(r => r.data),
  cardsByArena: (arena_name?: string) =>
                  api.get<CardStat[]>("/meta/cards/by-arena", { params: { arena_name, min_games: 50 } }).then(r => r.data),
  cardsByTrophy:(trophy_range?: string) =>
                  api.get<CardStat[]>("/meta/cards/by-trophy", { params: { trophy_range, min_games: 50 } }).then(r => r.data),
  arenas:       () => api.get<Arena[]>("/meta/arenas").then(r => r.data),
  crowns:       () => api.get<CrownDist[]>("/meta/crowns").then(r => r.data),
  elixir:       () => api.get<ElixirEff[]>("/meta/elixir").then(r => r.data),
  levelsStatus: () => api.get<{ available: boolean; rows: number }>("/meta/levels/status").then(r => r.data),
  levelsCards:  (p?: { card_id?: string; min_games?: number; limit?: number }) =>
                  api.get<{ available: boolean; data: CardLevelStat[] }>("/meta/levels/cards", { params: p }).then(r => r.data),
  levelsDeck:   () => api.get<{ available: boolean; data: DeckLevelStat[] }>("/meta/levels/deck").then(r => r.data),
  collectionDist: (card_id?: string) =>
                  api.get<{ available: boolean; data: CardCollectionLevel[] }>("/meta/levels/collection", { params: card_id ? { card_id } : {} }).then(r => r.data),
};

export const decksApi = {
  top:       (p?: { min_games?: number; limit?: number }) =>
               api.get<TopDeck[]>("/decks/top", { params: p }).then(r => r.data),
  synergies: (p?: { min_games?: number; limit?: number }) =>
               api.get<Synergy[]>("/decks/synergies", { params: p }).then(r => r.data),
};


export interface ProgressionSnapshot {
  collected_at: string;
  trophies:     number;
  best_trophies: number | null;
}

export interface PlayerProgression {
  available: boolean;
  snapshots: ProgressionSnapshot[];
}
export interface PlayerArchetype {
  tag:        string;
  archetype:  string;
  color:      string;
  avg_elixir: number | null;
  win_rate:   number | null;
  battles:    number;
}

export const playerApi = {
  get: (tag: string) =>
    api.get<PlayerProfile>(`/player/${encodeURIComponent(tag.replace("#", ""))}`).then(r => r.data),
  progression: (tag: string) =>
    api.get<PlayerProgression>(`/player/${encodeURIComponent(tag.replace("#", ""))}/progression`).then(r => r.data),
  archetype: (tag: string) =>
    api.get<PlayerArchetype>(`/player/${encodeURIComponent(tag.replace("#", ""))}/archetype`).then(r => r.data),
};

export const compareApi = {
  get: (tagA: string, tagB: string) =>
    api.get<CompareResult>("/compare", {
      params: {
        tag_a: tagA.replace("#", ""),
        tag_b: tagB.replace("#", ""),
      },
    }).then(r => r.data),
};

export interface MatchupCard {
  id: string;
  name: string;
  icon_url: string;
  elixir: number;
  rarity: string;
  max_level?: number;
  is_evolution?: boolean;
  is_heroic?: boolean;
  base_id?: string;
}

export interface MatchupMatrix {
  ready: boolean;
  cards: MatchupCard[];
  matrix: (number | null)[][];
  encounters: number[][];
}

export interface CardCounters {
  card_id: string;
  card_name: string;
  beaten_by: { id: string; name: string; icon_url: string; win_rate: number; encounters: number }[];
  beats:     { id: string; name: string; icon_url: string; win_rate: number; encounters: number }[];
}

export interface MatchupPair {
  my_card: string;
  opp_card: string;
  win_rate: number | null;
  encounters: number;
}

export interface DeckCompareResult {
  pairs: MatchupPair[];
  expected_wr: number | null;
  total_encounters: number;
  filter: { trophy_range: string | null; arena_id: number | null };
}

export const matchupApi = {
  status:   () => api.get<{ ready: boolean }>("/matchup/status").then(r => r.data),
  matrix:   (top_n = 15) => api.get<MatchupMatrix>("/matchup/matrix", { params: { top_n } }).then(r => r.data),
  counters: (card_id: string) => api.get<CardCounters>(`/matchup/counters/${card_id}`).then(r => r.data),
  cards:    () => api.get<{ cards: MatchupCard[] }>("/matchup/cards").then(r => r.data),
  compare:  (
    myCards: string[],
    oppCards: string[],
    params?: { trophy_range?: string; arena_id?: number },
  ) => api.get<DeckCompareResult>("/matchup/compare", {
    params: { my_cards: myCards.join(","), opp_cards: oppCards.join(","), ...params },
  }).then(r => r.data),
};

export interface LiveStats {
  total_snapshots: number;
  hours_window: number;
  avg_trophies: number;
  max_trophies: number;
  avg_elixir: number;
  pol_league_distribution: Record<string, number>;
}

export interface LiveTopDeck {
  deck_ids: string[];
  deck_names: string[];
  deck_cards: { id: string; name: string; icon_url: string; elixir: number; rarity: string }[];
  deck_elixir: number | null;
  usage_count: number;
  usage_pct: number;
  avg_trophies: number;
  avg_pol_league: number;
  avg_pol_league_name: string;
}

export interface LiveTopCard {
  card_id: string;
  card_name: string;
  usage_count: number;
  usage_pct: number;
  rarity: string;
  elixir: number;
  icon_url: string;
}

export const liveApi = {
  stats: (p?: { hours?: number; min_trophies?: number }) =>
    api.get<LiveStats>("/live/stats", { params: p }).then(r => r.data),
  topDecks: (p?: { hours?: number; min_trophies?: number; pol_league?: number; limit?: number }) =>
    api.get<LiveTopDeck[]>("/live/top-decks", { params: p }).then(r => r.data),
  topCards: (p?: { hours?: number; min_trophies?: number; pol_league?: number; limit?: number }) =>
    api.get<LiveTopCard[]>("/live/top-cards", { params: p }).then(r => r.data),
};

export interface TrendCard {
  card_id:     string;
  card_name:   string;
  icon_url:    string;
  elixir:      number;
  rarity:      string;
  appearances: number;
  wins:        number;
  win_rate:    number;
  usage_rate:  number;
}

export interface TrendCardHighlight extends Pick<TrendCard, "card_id" | "card_name" | "icon_url" | "elixir"> {
  appearances?: number;
  win_rate?:    number;
}

export interface TrendsSummary {
  window:            string;
  total_battles:     number;
  avg_winner_elixir: number;
  avg_crowns:        number;
  three_crown_rate:  number;
  from_date:         string | null;
  to_date:           string | null;
  most_used_card:    TrendCardHighlight & { appearances: number } | null;
  best_winrate_card: TrendCardHighlight & { win_rate: number; appearances: number } | null;
}

export interface TrendSeriesPoint {
  bucket:   string;
  win_rate: number | null;
}

export interface TrendSeries {
  card_id:   string;
  card_name: string;
  icon_url:  string;
  elixir:    number;
  points:    TrendSeriesPoint[];
}

export interface TrendEvolution {
  buckets: string[];
  series:  TrendSeries[];
}

export interface ElixirWinRate {
  elixir_bin: number;
  n:          number;
  win_rate:   number;
}

export interface ThreeCrownProfile {
  crowns:        number;
  n:             number;
  avg_elixir:    number;
  median_elixir: number;
  avg_trophies:  number;
}

export interface CardVolatility {
  card_id:       string;
  card_name:     string;
  icon_url:      string;
  weeks_present: number;
  wr_std:        number;
  wr_range:      number;
  avg_wr:        number;
}

export const trendsApi = {
  summary:        (window = "7d") =>
    api.get<TrendsSummary>("/trends/summary", { params: { window } }).then(r => r.data),
  cards:          (p?: { window?: string; limit?: number; sort_by?: string; min_games?: number }) =>
    api.get<TrendCard[]>("/trends/cards", { params: p }).then(r => r.data),
  evolution:      (p?: { window?: string; top_n?: number }) =>
    api.get<TrendEvolution>("/trends/evolution", { params: p }).then(r => r.data),
  elixirWinRate:  () =>
    api.get<ElixirWinRate[]>("/trends/elixir-winrate").then(r => r.data),
  metaByTrophy:   () =>
    api.get<Record<string, { card_name: string; appearances: number; win_rate: number }[]>>("/trends/meta-by-trophy").then(r => r.data),
  threeCrown:     () =>
    api.get<ThreeCrownProfile[]>("/trends/three-crown-profile").then(r => r.data),
  volatility:     (top_n = 15) =>
    api.get<CardVolatility[]>("/trends/volatility", { params: { top_n } }).then(r => r.data),
  archetypes:     (window = "30d") =>
    api.get<ArchetypesData>("/trends/archetypes", { params: { window } }).then(r => r.data),
  activityHeatmap: () =>
    api.get<HeatmapCell[]>("/trends/activity-heatmap").then(r => r.data),
  levelAdvantage: (window = "30d") =>
    api.get<LevelAdvantage>("/trends/level-advantage", { params: { window } }).then(r => r.data),
  metaDiversity: (window = "7d") =>
    api.get<MetaDiversity>("/trends/meta-diversity", { params: { window } }).then(r => r.data),
  crownsByTrophy: () =>
    api.get<CrownsByTrophyRow[]>("/trends/crowns-by-trophy").then(r => r.data),
  activity:       () =>
    api.get<ActivityData>("/trends/activity").then(r => r.data),
  legendaryWinRate: (window = "30d") =>
    api.get<LegendaryWinRate>("/trends/legendary-winrate", { params: { window } }).then(r => r.data),
  cardTrending: () =>
    api.get<CardTrending>("/trends/card-trending").then(r => r.data),
  elixirEfficiency: () =>
    api.get<ElixirEfficiency>("/trends/elixir-efficiency").then(r => r.data),
  fastCycle: () =>
    api.get<FastCycle>("/trends/fast-cycle").then(r => r.data),
  metaSnapshot: () =>
    api.get<MetaSnapshot>("/trends/meta-snapshot").then(r => r.data),
  archetypeCompare: (window = "30d") =>
    api.get<ArchetypeCompare>("/trends/archetype-compare", { params: { window } }).then(r => r.data),
  elixirByTier: (window = "30d") =>
    api.get<ElixirByTier>("/trends/elixir-by-tier", { params: { window } }).then(r => r.data),
  elixirAdvantage: (window = "30d") =>
    api.get<ElixirAdvantage>("/trends/elixir-advantage", { params: { window } }).then(r => r.data),
};

// â”€â”€ Path of Legends (PoL) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export interface PolLeagueStat {
  league:              number;
  league_name:         string;
  tier:                string;
  total_players:       number;
  pct:                 number;
  avg_trophies:        number | null;
  avg_season_trophies: number | null;
  avg_season_best:     number | null;
  max_season_best:     number | null;
  avg_win_rate:        number | null;
}

export interface PolSummary {
  available:     boolean;
  total_ranked:  number;
  leagues:       PolLeagueStat[];
}

export interface PolCardRef {
  id:       string;
  name:     string;
  icon_url: string;
  elixir:   number;
  rarity:   string;
}

export interface PolPlayer {
  rank:                number;
  tag:                 string;
  name:                string;
  trophies:            number;
  exp_level:           number;
  wins:                number;
  losses:              number;
  battle_count:        number;
  win_rate:            number;
  arena_name:          string;
  clan_tag:            string | null;
  clan_name:           string | null;
  best_trophies:       number;
  three_crown_wins:    number;
  pol_last_league:     number;
  pol_last_league_name:string;
  pol_tier:            string;
  pol_best_league:     number | null;
  pol_best_league_name:string;
  pol_best_trophies:   number | null;
  season_trophies:     number | null;
  season_best:         number | null;
  cards_total:         number | null;
  cards_maxed:         number | null;
  favourite_card_id:   string | null;
  favourite_card_name: string | null;
  favourite_card_icon: string;
  deck_cards:          PolCardRef[];
  deck_elixir:         number | null;
}

export interface PolLeaderboard {
  available: boolean;
  total:     number;
  players:   PolPlayer[];
}

export interface PolTopCard {
  card_id:     string;
  card_name:   string;
  icon_url:    string;
  elixir:      number;
  rarity:      string;
  usage_count: number;
  usage_pct:   number;
}

export interface PolTopDeck {
  deck_key:    string;
  deck_ids:    string[];
  deck_names:  string[];
  deck_cards:  PolCardRef[];
  usage_count: number;
  usage_pct:   number;
  avg_trophies:number;
  avg_elixir:  number;
}

export interface LegendaryWinRate {
  with_legendary:    { games: number; win_rate: number } | null;
  without_legendary: { games: number; win_rate: number } | null;
  top_legendaries:   { card_id: string; card_name: string; icon_url: string; elixir: number; appearances: number; win_rate: number }[];
}

export interface ElixirByTierBucket {
  elixir_bin: number;
  n:          number;
  win_rate:   number;
}

export type ElixirByTier = Record<string, ElixirByTierBucket[]>;

export interface ElixirAdvantage {
  scenarios: { label: string; n: number; pct: number }[];
  diff_distribution: { diff: number; n: number; win_rate: number }[];
}

export interface HeatmapCell {
  weekday: number;
  hour: number;
  battles: number;
  intensity: number;
}

export interface LevelAdvantage {
  scenarios: { scenario: string; n: number; pct: number }[];
  distribution: { diff: number; n: number; pct: number }[];
}

export interface CardTrendingItem {
  card_id:      string;
  card_name:    string;
  wr_today:     number | null;
  wr_yesterday: number | null;
  wr_delta:     number;
  games_today:  number;
}

export interface CardTrending {
  risers:      CardTrendingItem[];
  fallers:     CardTrendingItem[];
  total_cards: number;
}

export interface ElixirEfficiencyRange {
  trophy_range:      string;
  avg_winner_elixir: number | null;
  avg_loser_elixir:  number | null;
  avg_diff:          number | null;
  battles:           number;
}

export interface ElixirEfficiency {
  overall: {
    avg_winner_elixir: number | null;
    avg_loser_elixir:  number | null;
    avg_diff:          number | null;
    battles:           number;
  };
  by_trophy_range: ElixirEfficiencyRange[];
}

export interface FastCycleBucket {
  elixir_bucket: string;
  wins:          number;
  win_rate:      number;
  avg_elixir:    number | null;
}

export interface FastCycle {
  total_battles: number;
  buckets:       FastCycleBucket[];
  insight:       string;
}

export interface MetaSnapshotCard {
  card_id:   string;
  card_name: string;
  win_rate:  number | null;
  games:     number;
  rank:      number;
}

export interface MetaSnapshotDay {
  date:      string;
  top_cards: MetaSnapshotCard[];
}

export interface MetaSnapshot {
  days:       MetaSnapshotDay[];
  total_days: number;
}

export interface ArchetypeRangeEntry {
  archetype: string;
  games:     number;
  wins:      number;
  win_rate:  number;
}

export interface ArchetypeCompareRange {
  range:      string;
  archetypes: ArchetypeRangeEntry[];
}

export interface ArchetypeCompare {
  window: string;
  ranges: ArchetypeCompareRange[];
}

export interface MetaDiversity {
  window: string;
  total_battles: number;
  unique_decks: number;
  top5_pct: number;
  top10_pct: number;
  entropy_bits: number;
  top_decks: { rank: number; deck: string; n: number; pct: number }[];
}

export interface CrownsByTrophyRow {
  trophy_tier: string;
  crowns: number;
  count: number;
  pct: number;
}

export interface ActivityHour {
  hour: number;
  battles: number;
  three_crown_pct: number;
}

export interface ActivityWeekday {
  weekday: number;
  weekday_name: string;
  battles: number;
  three_crown_pct: number;
}

export interface ActivityData {
  by_hour: ActivityHour[];
  by_weekday: ActivityWeekday[];
}

export interface ArchetypeDistItem {
  archetype: string;
  games: number;
  wins: number;
  win_rate: number;
  pct: number;
}

export interface ArchetypeMatchup {
  attacker: string;
  defender: string;
  wins: number;
  n: number;
  win_rate: number | null;
}

export interface ArchetypesData {
  window: string;
  total_battles: number;
  thresholds: { ciclo_max: number; controle_max: number };
  distribution: ArchetypeDistItem[];
  matchups: ArchetypeMatchup[];
}

export const adminApi = {
  rankedDebug:  () => api.get<any>("/admin/ranked-debug").then(r => r.data),
  dbUsage:      () => api.get<any>("/admin/db-usage").then(r => r.data),
  archiveNow:   () => api.post<any>("/admin/archive-now").then(r => r.data),
  triggerCrawl: () => api.post<any>("/admin/trigger-crawl").then(r => r.data),
  refreshPol:   () => api.post<any>("/admin/refresh-pol").then(r => r.data),
};

export const polApi = {
  summary:   () =>
    api.get<PolSummary>("/pol/summary").then(r => r.data),
  leaderboard: (p?: { tier?: string; limit?: number; offset?: number }) =>
    api.get<PolLeaderboard>("/pol/leaderboard", { params: p }).then(r => r.data),
  topCards:  (p?: { tier?: string; limit?: number }) =>
    api.get<{ available: boolean; cards: PolTopCard[] }>("/pol/top-cards", { params: p }).then(r => r.data),
  topDecks:  (p?: { tier?: string; limit?: number }) =>
    api.get<{ available: boolean; decks: PolTopDeck[] }>("/pol/top-decks", { params: p }).then(r => r.data),
};



