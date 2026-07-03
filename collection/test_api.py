"""Teste de conexão e mapeamento dos dados disponíveis na API."""
import asyncio
import sys

sys.stdout.reconfigure(encoding="utf-8")
from api_client import RoyaleClient


async def main():
    async with RoyaleClient() as client:

        # ── 1. Cartas ──────────────────────────────────────────────────────
        print("=" * 60)
        print("1. CARTAS")
        cards = await client.get_all_cards()
        print(f"   Total de cartas: {len(cards)}")
        sample = cards[0]
        print(f"   Exemplo: {sample['name']} | id={sample['id']} | elixir={sample['elixirCost']} | rarity={sample['rarity']}")

        # ── 2. Seed via clãs (substitui rankings inacessíveis) ────────────
        print("\n" + "=" * 60)
        print("2. SEED — Clãs brasileiros com alto requisito")
        clans = await client.search_clans(location_id=57000038, min_trophies=8000, limit=5)
        print(f"   Clãs encontrados: {len(clans)}")
        for cl in clans:
            print(f"   {cl['name']:<25} | score={cl['clanScore']:>7} | req={cl['requiredTrophies']:>5} | {cl['tag']}")

        # ── 3. Membros do clã ─────────────────────────────────────────────
        print("\n" + "=" * 60)
        print("3. MEMBROS DO CLÃ")
        first_clan_tag = clans[0]["tag"]
        members = await client.get_clan_members(first_clan_tag)
        print(f"   {len(members)} membros em '{clans[0]['name']}':")
        for m in members[:5]:
            print(f"   {m['name']:<20} | trofeus={m['trophies']:>6} | {m['tag']}")
        seed_tags = [m["tag"] for m in members]
        print(f"   → {len(seed_tags)} tags disponíveis como seed para o crawler")

        # ── 4. Battle log e estrutura ─────────────────────────────────────
        print("\n" + "=" * 60)
        print("4. BATTLE LOG")
        tag = seed_tags[0]
        battles = await client.get_battle_log(tag)
        ladder = [b for b in battles if b.get("gameMode", {}).get("name") == "Ladder"]
        print(f"   {len(battles)} batalhas totais | {len(ladder)} Ladder para {members[0]['name']}")

        if ladder:
            b = ladder[0]
            team = b["team"][0]
            opp  = b["opponent"][0]
            won  = team["crowns"] > opp["crowns"]
            elixir = sum(c["elixirCost"] for c in team["cards"]) / 8

            print(f"\n   Arena: {b['arena']['name']} | Modo: {b['gameMode']['name']}")
            print(f"   Resultado: {'VITÓRIA' if won else 'DERROTA'} ({team['crowns']}x{opp['crowns']} coroas)")
            print(f"   Trofeus: {team.get('startingTrophies', 'N/A')} (mudança: {team.get('trophyChange', 'N/A'):+})")
            print(f"   Elixir médio: {elixir:.2f}")
            print(f"   Deck próprio:    {[c['name'] for c in team['cards']]}")
            print(f"   Deck adversário: {[c['name'] for c in opp['cards']]}")
            print(f"   Tag do oponente: {opp['tag']}  ← extraímos isso para o BFS")

        # ── 5. Perfil ─────────────────────────────────────────────────────
        print("\n" + "=" * 60)
        print("5. PERFIL DO JOGADOR")
        profile = await client.get_player(tag)
        print(f"   {profile['name']} | nível {profile['expLevel']} | {profile['trophies']} trofeus (best: {profile['bestTrophies']})")
        print(f"   W/L: {profile['wins']}/{profile['losses']} ({profile['wins']/(profile['wins']+profile['losses'])*100:.1f}% win rate)")
        print(f"   Clã: {profile.get('clan', {}).get('name', 'Sem clã')}")

    print("\n" + "=" * 60)
    print("TODOS OS ENDPOINTS FUNCIONANDO")
    print("Estratégia de seed: clan search → members → BFS por oponentes")


asyncio.run(main())
