# Sum up 6 December's world news in one image

[![make.fun](https://make.fun/badge/news-image-20261206.svg)](https://make.fun/bounty/news-image-20261206)
[![rank](https://make.fun/badge/news-image-20261206/toirant/news-image-20261206/rank.svg)](https://make.fun/bounty/news-image-20261206/leaderboard)
[![reward](https://make.fun/badge/news-image-20261206/toirant/news-image-20261206/reward.svg)](https://make.fun/bounty/news-image-20261206)

Entry for the [make.fun bounty "Sum up 6 December's world news in one image"](https://make.fun/bounty/news-image-20261206) ($100, top 50 share).

## What it does

`main.ts` (Node 22, standard library only, no network) draws a newspaper
front page — **THE WORLD TODAY, Sunday 6 December 2026** — and writes it to
`/output/entry.png` (1024×1024 PNG, deterministic: two runs produce identical
bytes).

The page sums up the real world news reported on Sunday 6 December 2026:

1. **United States — U.S. military executes Fort Hood gunman by firing squad.**
   First U.S. military execution in 65 years, and the first by firing squad
   since World War II. Nidal Hasan, 56, was pronounced dead at Fort Hood,
   Texas, 17 years after he killed 13 people there in 2009.
2. **Middle East — Fires aboard five tankers in the Strait of Hormuz.**
   Explosions and fires hit five oil tankers; a U.S. F-16 also went down.
3. **China — 26 killed in an expressway tunnel fire** in eastern China.
4. **Ukraine war — Ukraine hits a Russian chemical plant** (Redkino, Tver
   region) with missiles and drones overnight; Kyiv says it makes cruise
   missile fuel.
5. **Gaza — a new storm threatens Gaza's tent camps**, after earlier storms
   hit 220,000 people and damaged 103,000 tents.

The bottom ticker adds: Bitcoin below $42,000, a reported Chinese
satellite missile-intercept test, and Trump's speech at the Reagan Library.

Everything is drawn in code — a small raster canvas, a hand-built 5×7 bitmap
font, simple drawn illustrations and a hand-rolled PNG encoder. No photos,
no copyrighted material.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/entry.png`.
