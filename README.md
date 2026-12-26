# Rave Library

A library of live DJ sets recorded at raves and clubs, free to stream. Made for a group of mates and anyone else who was there.

Every set plays from where it was shared: Mixcloud, YouTube, SoundCloud, HearThis, Odysee, the Internet Archive or a tape collector's own site. Nothing is downloaded or re-hosted here: this repo only holds a list of links and what each upload's title says about it.

## How it fits together

| Part | Where | What it does |
| --- | --- | --- |
| The app | `index.html`, `css/`, `js/` | Search, filters, player, favourites. No build step. |
| The events | `data/events.json` | Every event the finder looks for, and how to recognise it in a title. |
| The finder | `scripts/harvest.mjs` | Reads public listings and saves matching uploads to `data/raw/`. |
| The builder | `scripts/build.mjs`, `scripts/lib/pack.mjs` | Reads the raw listings and writes the files the app reads. |
| The names | `data/artists.json` | DJs and MCs, their other spellings, and names searched for but too ordinary to trust in a title. |
| One source at a time | `scripts/lane.sh` | Runs the finder for one source in rounds, saving and publishing after each. |
| Link checker | `scripts/check-links.mjs` | Re-checks a batch of saved links and drops dead ones. |
| Where to look | `data/sources.json` | Accounts, collections, search words and limits for each source. |
| Hand-added links | `data/manual.json` | Links added by hand, with whatever is known about them. |
| Sent in from the app | `data/suggested.json`, `data/wanted.json`, `data/inbox.json` | Links, requests and corrections pinned to the noticeboard. |
| Fixes | `data/overrides.json` | Corrections to single sets, or `{"hide": true}` to remove one. |

On Mixcloud the finder also follows people: who the tape collectors follow, who saved a set from "Your scene", and what else those people have saved or put in a playlist.

The finder runs three times a day from the Actions tab (**Find new sets**). Each source is searched on its own, all at the same time, and publishes what it finds as it goes. Notes sent in from the app are read every few hours. It can also be run by hand from there.

The app's own files are made fresh each time it is published, so they aren't kept here. Run `node scripts/build.mjs` to make them:

- `data/home.json`: the front page's numbers. Tiny, so the app opens at once.
- `data/lib.json`: "Your scene" and the biggest rave names, about 50,000 sets, laid out in columns so they download and open quickly (`js/tapes.js` reads them).
- `data/rest.json`: all the other sets, which follow on behind. Phones keep a copy of both.
- `data/x/`: covers, spare copies and tracklist links, 512 sets to a file, fetched as they come on screen. `moved-N.json` in there says where a set went when a better copy of it took over, so old links and favourites still work.

Where the same set turns up on more than one site, the copy most likely to carry on with a phone locked is the one that plays, and the others are listed as spares.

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

## Playing with the phone locked

`#/locked` checks the phone it is opened on and says what to change. It is the page to send somebody whose music stops. YouTube always stops when a phone locks, so there is a switch that hides it.

## Flyers, posters and logos

These belong to the promoters and artists who made them. The app shows the cover image that comes with each upload and links out to flyer archives. It does not copy flyers or logos into this repo.
