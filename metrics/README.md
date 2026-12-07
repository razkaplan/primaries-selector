# Metrics ledger

Append-only log of agent runs, external API calls and spend for this repo
(`ledger.jsonl`, one JSON object per line). The live coalition feed collector
also keeps its own run log in Vercel Blob (`live/state.json`, last 72 runs).
