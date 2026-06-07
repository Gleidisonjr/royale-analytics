# ─────────────────────────────────────────────────────────────────────────────
# Royale Analytics — Meta Analysis in R (ggplot2)
# Dataset: 601k+ Clash Royale ladder battles
#
# Requires:
#   install.packages(c("RPostgres", "dplyr", "ggplot2", "tidyr",
#                      "scales", "ggrepel", "patchwork", "viridis"))
#
# Set env var: DATABASE_URL=postgresql://royale:royale@localhost:5432/royale
# ─────────────────────────────────────────────────────────────────────────────

library(DBI)
library(RPostgres)
library(dplyr)
library(ggplot2)
library(tidyr)
library(scales)
library(ggrepel)
library(patchwork)
library(viridis)

# ── Connection ────────────────────────────────────────────────────────────────
db_url <- Sys.getenv("DATABASE_URL",
           "postgresql://royale:royale@localhost:5432/royale")

con <- dbConnect(
  RPostgres::Postgres(),
  dbname   = sub(".*/(\\w+)$", "\\1", db_url),
  host     = "localhost",
  port     = 5432,
  user     = "royale",
  password = "royale"
)

# ── Theme ─────────────────────────────────────────────────────────────────────
PURPLE <- "#7c3aed"
GREEN  <- "#10b981"
AMBER  <- "#f59e0b"
RED    <- "#ef4444"
GRAY   <- "#6b7280"

theme_royale <- function() {
  theme_minimal(base_size = 12) +
  theme(
    plot.background    = element_rect(fill = "#fafafa", colour = NA),
    panel.background   = element_rect(fill = "#ffffff", colour = NA),
    panel.grid.major   = element_line(colour = "#e5e7eb", linewidth = 0.4),
    panel.grid.minor   = element_blank(),
    plot.title         = element_text(size = 14, face = "bold", colour = "#111827", margin = margin(b = 4)),
    plot.subtitle      = element_text(size = 11, colour = "#6b7280", margin = margin(b = 12)),
    axis.text          = element_text(colour = "#374151", size = 10),
    axis.title         = element_text(colour = "#374151", size = 11),
    legend.position    = "bottom",
    legend.text        = element_text(size = 10),
    strip.text         = element_text(face = "bold", colour = "#374151"),
    plot.margin        = margin(16, 16, 16, 16)
  )
}

output_dir <- "../output"
dir.create(output_dir, showWarnings = FALSE)

cat("Conexão OK. Carregando dados...\n")

# ═════════════════════════════════════════════════════════════════════════════
# PLOT 1 — Win Rate × Elixir (box plot por bins)
# ═════════════════════════════════════════════════════════════════════════════

df_elixir <- dbGetQuery(con, "
  SELECT winner_elixir_avg AS elixir, 1 AS won
  FROM battles WHERE winner_elixir_avg BETWEEN 2.0 AND 6.5
  UNION ALL
  SELECT loser_elixir_avg, 0
  FROM battles WHERE loser_elixir_avg BETWEEN 2.0 AND 6.5
  LIMIT 400000
") %>%
  mutate(elixir_bin = round(elixir * 2) / 2) %>%
  group_by(elixir_bin) %>%
  filter(n() >= 500) %>%
  summarise(
    n        = n(),
    win_rate = mean(won),
    se       = sqrt(win_rate * (1 - win_rate) / n),
    ci_low   = win_rate - 1.96 * se,
    ci_high  = win_rate + 1.96 * se,
    .groups  = "drop"
  )

p1 <- ggplot(df_elixir, aes(x = elixir_bin, y = win_rate)) +
  geom_hline(yintercept = 0.5, linetype = "dashed", colour = GRAY, linewidth = 0.8) +
  geom_ribbon(aes(ymin = ci_low, ymax = ci_high), fill = PURPLE, alpha = 0.15) +
  geom_line(colour = PURPLE, linewidth = 1.2) +
  geom_point(aes(size = n), colour = PURPLE, fill = "white", shape = 21, stroke = 1.5) +
  geom_text(aes(label = scales::percent(win_rate, accuracy = 0.1)),
            vjust = -1.2, size = 3.2, colour = "#374151") +
  scale_y_continuous(labels = percent_format(accuracy = 0.1), limits = c(0.44, 0.57)) +
  scale_x_continuous(breaks = seq(2, 6.5, 0.5)) +
  scale_size_continuous(range = c(2, 7), guide = "none") +
  labs(
    title    = "Elixir Médio do Deck vs Win Rate",
    subtitle = "Ribbon = IC 95% · Tamanho do ponto ∝ volume de batalhas",
    x        = "Elixir médio do deck",
    y        = "Win Rate"
  ) +
  theme_royale()

ggsave(file.path(output_dir, "r_elixir_winrate.png"), p1,
       width = 10, height = 6, dpi = 150)
cat("Plot 1 salvo: r_elixir_winrate.png\n")

# ═════════════════════════════════════════════════════════════════════════════
# PLOT 2 — Top Cartas por Win Rate (lollipop chart)
# ═════════════════════════════════════════════════════════════════════════════

df_cards <- dbGetQuery(con, "
  WITH all_cards AS (
    SELECT json_array_elements_text(winner_deck) AS card_id,
           json_array_elements_text(winner_deck_names) AS card_name,
           1 AS is_win
    FROM battles
    UNION ALL
    SELECT json_array_elements_text(loser_deck),
           json_array_elements_text(loser_deck_names),
           0
    FROM battles
  )
  SELECT card_name,
         COUNT(*)           AS n,
         AVG(is_win)        AS win_rate,
         STDDEV(is_win)     AS wr_std
  FROM all_cards
  GROUP BY card_id, card_name
  HAVING COUNT(*) >= 5000
  ORDER BY win_rate DESC
  LIMIT 25
")

df_cards <- df_cards %>%
  mutate(
    card_name = factor(card_name, levels = card_name[order(win_rate)]),
    color     = case_when(
      win_rate > 0.535 ~ "Forte",
      win_rate < 0.465 ~ "Fraca",
      TRUE             ~ "Neutro"
    )
  )

p2 <- ggplot(df_cards, aes(x = win_rate, y = card_name, colour = color)) +
  geom_vline(xintercept = 0.5, linetype = "dashed", colour = GRAY, linewidth = 0.8) +
  geom_segment(aes(x = 0.45, xend = win_rate, yend = card_name),
               colour = "#e5e7eb", linewidth = 0.8) +
  geom_point(aes(size = n), alpha = 0.9) +
  geom_text(aes(label = scales::percent(win_rate, accuracy = 0.1)),
            hjust = -0.3, size = 3.2, colour = "#374151") +
  scale_x_continuous(labels = percent_format(accuracy = 0.1),
                     limits = c(0.44, 0.58)) +
  scale_colour_manual(
    values = c("Forte" = GREEN, "Fraca" = RED, "Neutro" = AMBER),
    name   = "Classificação"
  ) +
  scale_size_continuous(range = c(3, 9), guide = "none") +
  labs(
    title    = "Top 25 Cartas por Win Rate (todas as batalhas)",
    subtitle = "Tamanho ∝ uso total · mínimo 5.000 aparições",
    x        = "Win Rate",
    y        = NULL
  ) +
  theme_royale() +
  theme(legend.position = "right")

ggsave(file.path(output_dir, "r_top_cards_lollipop.png"), p2,
       width = 11, height = 9, dpi = 150)
cat("Plot 2 salvo: r_top_cards_lollipop.png\n")

# ═════════════════════════════════════════════════════════════════════════════
# PLOT 3 — Evolução Temporal (facet por carta)
# ═════════════════════════════════════════════════════════════════════════════

top_cards_names <- head(df_cards$card_name, 8)
top_cards_list  <- paste0("'", paste(top_cards_names, collapse = "','"), "'")

df_evo <- dbGetQuery(con, sprintf("
  WITH weekly AS (
    SELECT date_trunc('week', battle_time) AS week,
           json_array_elements_text(winner_deck_names) AS card_name,
           1 AS is_win
    FROM battles
    UNION ALL
    SELECT date_trunc('week', battle_time),
           json_array_elements_text(loser_deck_names),
           0
    FROM battles
  )
  SELECT week, card_name,
         COUNT(*) AS n, AVG(is_win) AS win_rate
  FROM weekly
  WHERE card_name IN (%s)
  GROUP BY week, card_name
  HAVING COUNT(*) >= 100
  ORDER BY week, card_name
", top_cards_list)) %>%
  mutate(week = as.Date(week))

p3 <- ggplot(df_evo, aes(x = week, y = win_rate, colour = card_name)) +
  geom_hline(yintercept = 0.5, linetype = "dashed", colour = GRAY, linewidth = 0.5) +
  geom_line(linewidth = 1, alpha = 0.9) +
  geom_point(aes(size = n), alpha = 0.7) +
  facet_wrap(~ card_name, ncol = 4, scales = "free_y") +
  scale_y_continuous(labels = percent_format(accuracy = 1)) +
  scale_x_date(date_labels = "%b %d", date_breaks = "3 weeks") +
  scale_size_continuous(range = c(1, 4), guide = "none") +
  scale_colour_viridis_d(guide = "none") +
  labs(
    title    = "Evolução Semanal do Win Rate — Top 8 Cartas",
    subtitle = "Cada painel mostra uma carta; linha tracejada = 50%",
    x        = NULL, y = "Win Rate"
  ) +
  theme_royale() +
  theme(axis.text.x = element_text(angle = 30, hjust = 1, size = 8))

ggsave(file.path(output_dir, "r_evolution_facet.png"), p3,
       width = 14, height = 8, dpi = 150)
cat("Plot 3 salvo: r_evolution_facet.png\n")

# ═════════════════════════════════════════════════════════════════════════════
# PLOT 4 — Scatter: Uso vs Win Rate com quadrantes
# ═════════════════════════════════════════════════════════════════════════════

df_scatter <- dbGetQuery(con, "
  WITH all_cards AS (
    SELECT json_array_elements_text(winner_deck) AS card_id,
           json_array_elements_text(winner_deck_names) AS card_name,
           1 AS is_win
    FROM battles
    UNION ALL
    SELECT json_array_elements_text(loser_deck),
           json_array_elements_text(loser_deck_names),
           0
    FROM battles
  ),
  totals AS (SELECT COUNT(DISTINCT id) AS total FROM battles)
  SELECT card_name,
         COUNT(*)  AS appearances,
         AVG(is_win) AS win_rate,
         COUNT(*)::float / (SELECT total FROM totals) / 8.0 AS usage_rate
  FROM all_cards
  GROUP BY card_id, card_name
  HAVING COUNT(*) >= 2000
")

df_scatter <- df_scatter %>%
  mutate(
    quadrant = case_when(
      win_rate > 0.5  & usage_rate > median(usage_rate) ~ "Dominante",
      win_rate > 0.5  & usage_rate <= median(usage_rate) ~ "Nicho",
      win_rate <= 0.5 & usage_rate > median(usage_rate) ~ "Popular/Fraca",
      TRUE ~ "Negligenciada"
    )
  )

quad_colors <- c(
  "Dominante"    = GREEN,
  "Nicho"        = PURPLE,
  "Popular/Fraca"= RED,
  "Negligenciada"= GRAY
)

p4 <- ggplot(df_scatter, aes(x = usage_rate, y = win_rate, colour = quadrant)) +
  geom_hline(yintercept = 0.5, linetype = "dashed", colour = GRAY, linewidth = 0.8) +
  geom_vline(xintercept = median(df_scatter$usage_rate), linetype = "dashed",
             colour = GRAY, linewidth = 0.8) +
  geom_point(aes(size = appearances), alpha = 0.75) +
  geom_text_repel(
    data = filter(df_scatter, win_rate > 0.53 | usage_rate > quantile(usage_rate, 0.85)),
    aes(label = card_name),
    size = 3, max.overlaps = 12, segment.colour = GRAY, segment.size = 0.3
  ) +
  scale_colour_manual(values = quad_colors, name = "Quadrante") +
  scale_size_continuous(range = c(2, 10), guide = "none") +
  scale_x_continuous(labels = percent_format(accuracy = 0.1)) +
  scale_y_continuous(labels = percent_format(accuracy = 0.1)) +
  labs(
    title    = "Mapa do Meta — Uso vs Win Rate",
    subtitle = "Cada ponto = 1 carta · Tamanho ∝ aparições totais",
    x        = "Taxa de uso",
    y        = "Win Rate"
  ) +
  annotate("text", x = Inf, y = Inf, label = "DOMINANTE",
           hjust = 1.1, vjust = 1.3, size = 3.5, colour = GREEN, fontface = "bold", alpha = 0.4) +
  annotate("text", x = -Inf, y = Inf, label = "NICHO",
           hjust = -0.1, vjust = 1.3, size = 3.5, colour = PURPLE, fontface = "bold", alpha = 0.4) +
  annotate("text", x = Inf, y = -Inf, label = "POPULAR/FRACA",
           hjust = 1.1, vjust = -0.3, size = 3.5, colour = RED, fontface = "bold", alpha = 0.4) +
  annotate("text", x = -Inf, y = -Inf, label = "NEGLIGENCIADA",
           hjust = -0.1, vjust = -0.3, size = 3.5, colour = GRAY, fontface = "bold", alpha = 0.4) +
  theme_royale() +
  theme(legend.position = "right")

ggsave(file.path(output_dir, "r_meta_scatter.png"), p4,
       width = 12, height = 8, dpi = 150)
cat("Plot 4 salvo: r_meta_scatter.png\n")

dbDisconnect(con)
cat("\nTodos os plots R salvos em", output_dir, "\n")
