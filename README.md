# Rave Library

A library of live DJ sets recorded at raves and clubs, free to stream. Built for Will and his mates.

Every set plays from its original upload on Mixcloud, YouTube, SoundCloud or the Internet Archive. Nothing is downloaded or re-hosted here: this repo only holds a list of links and what each upload's title says about it.

## How it fits together

| Part | Where | What it does |
| --- | --- | --- |
| The app | `index.html`, `css/`, `js/` | Search, filters, player, favourites. No build step. |
| The events | `data/events.json` | Every event the finder looks for, and how to recognise it in a title. |
| The finder | `scripts/harvest.mjs` | Reads public listings and saves matching uploads to `data/raw/`. |
| The builder | `scripts/build.mjs` | Reads the raw listings and writes `data/sets.json` for the app. |
| Link checker | `scripts/check-links.mjs` | Re-checks a batch of saved links and drops dead ones. |
| Hand-added links | `data/manual.json` | Links added by hand, with the details Will knows. |
| Fixes | `data/overrides.json` | Corrections to single sets, or `{"hide": true}` to remove one. |

The finder runs every Monday from the Actions tab (**Find new sets**), then publishes the app. It can also be run by hand from there.

## Adding a set by hand

Add an entry to `data/manual.json`:

```json
[
  { "url": "https://www.mixcloud.com/someone/some-set/", "event": "dizstruxshon", "djs": ["Sy"], "mcs": ["Natz"], "date": "1999-05-01" }
]
```

Only `url` is needed. Anything else you give wins over what the upload title says.

## YouTube

YouTube needs a free API key. Add it under Settings, Secrets and variables, Actions, as `YT_API_KEY`. Without it the finder skips YouTube.

## Flyers, posters and logos

These belong to the promoters and artists who made them. The app shows the cover image that comes with each upload and links out to flyer archives. It does not copy flyers or logos into this repo.
