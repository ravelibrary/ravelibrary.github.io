# Rave Library

A library of live DJ sets recorded at raves and clubs, free to stream. Built for Will and his mates.

Every set plays from where it was shared: Mixcloud, YouTube, SoundCloud, HearThis, the Internet Archive or a tape collector's own site. Nothing is downloaded or re-hosted here: this repo only holds a list of links and what each upload's title says about it.

## How it fits together

| Part | Where | What it does |
| --- | --- | --- |
| The app | `index.html`, `css/`, `js/` | Search, filters, player, favourites. No build step. |
| The events | `data/events.json` | Every event the finder looks for, and how to recognise it in a title. |
| The finder | `scripts/harvest.mjs` | Reads public listings and saves matching uploads to `data/raw/`. |
| The builder | `scripts/build.mjs` | Reads the raw listings and writes `data/sets.json` for the app. |
| One source at a time | `scripts/lane.sh` | Runs the finder for one source in rounds, saving and publishing after each. |
| Link checker | `scripts/check-links.mjs` | Re-checks a batch of saved links and drops dead ones. |
| Where to look | `data/sources.json` | Accounts, collections, search words and limits for each source. |
| Hand-added links | `data/manual.json` | Links added by hand, with the details Will knows. |
| Sent in from the app | `data/suggested.json`, `data/wanted.json`, `data/inbox.json` | Links, requests and corrections pinned to the noticeboard. |
| Fixes | `data/overrides.json` | Corrections to single sets, or `{"hide": true}` to remove one. |

The finder runs three times a day from the Actions tab (**Find new sets**). Each source is searched on its own, all at the same time, and publishes what it finds as it goes. Notes sent in from the app are read every few hours. It can also be run by hand from there.

`data/sets.json` is made fresh each time the app is published, so it isn't kept here. Run `node scripts/build.mjs` to make one.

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
