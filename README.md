Brainrot Parkour – Mini (HTML5)
===============================
Doel: lijken op “Italian Brainrot: Survive Parkour” -> obby/parkour met dubbeljump, bewegende platforms, hazards, checkpoints en finish. 
Milestones: bij checkpoint 1 en 2, en bij finish speelt een YouTube-video (met Skip). Optional 2P (shared keyboard).

Bediening
- Player 1: A/D + Space (of pijltjes + spatie) – dubbeljump toegestaan
- Player 2 (toggle 2P): J/L + I
- Mobiel: pijlen + Jump knop (onderin)

Snel starten
1) Open `index.html` via `python -m http.server` of host op Vercel/Cloudflare Pages.
2) Klik **Start**. Haal checkpoints en finish voor de milestone-video’s.

Upgrade: Skins + Timer + Leaderboard
------------------------------------
- Kies een skin in de balk (Tralalero/Ballerina/Bombardiro/Brr Brr). Wordt rond je speler getekend.
- Timer start bij Start; bij Finish wordt je **best time** opgeslagen in localStorage en getoond in HUD.
- Leaderboard:
  - **Lokaal**: klik Post → score wordt opgeslagen in localStorage (top 10).
  - **Remote (optioneel, gratis)**: Cloudflare Worker (server/cloudflare). 
    1) `npm i -g wrangler` → `wrangler login`
    2) `wrangler kv:namespace create LB_KV` → plak ID in `wrangler.toml`
    3) `wrangler deploy`
    4) Zet de Worker URL in `parkour.js` bij `LB_API`

