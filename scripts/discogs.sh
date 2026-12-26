#!/usr/bin/env bash
# Fetches the latest Discogs release list (about 11 GB packed, 90 GB opened), reads it through once and keeps what is ours.
set -uo pipefail
DIR="${DIR:-/mnt/discogs}"
WHO='rave-library/1.0 +https://ravelibrary.github.io'   # Discogs asks programs to say who they are
sudo mkdir -p "$DIR" && sudo chown "$(id -u)" "$DIR"
df -h "$DIR" | tail -1

url=''
for back in 0 1 2; do
  day=$(date -u -d "$(date -u +%Y-%m-01) -$back month" +%Y%m01)
  try="https://data.discogs.com/?download=data%2F${day:0:4}%2Fdiscogs_${day}_releases.xml.gz"
  if curl -fsSL -A "$WHO" -r 0-99 -o /dev/null "$try"; then url="$try"; echo "Reading the list for $day"; break; fi
done
[ -n "$url" ] || { echo "No list to read."; exit 1; }
for go in 1 2 3 4 5 6; do curl -fsSL -A "$WHO" -C - --retry 5 --retry-all-errors -o "$DIR/releases.xml.gz" "$url" && break; echo "Carrying on from where it stopped"; sleep 20; done
ls -la "$DIR"
gunzip -c "$DIR/releases.xml.gz" | perl scripts/discogs-sift.pl | node scripts/discogs.mjs || exit 1

git config user.name "rave-library-bot"
git config user.email "actions@users.noreply.github.com"
git add data/raw/discogs* data/packs.json
git diff --cached --quiet && { echo "Nothing new to save."; exit 0; }
git commit -qm "discogs: what the list held, $(date -u '+%d %b %H:%M')"
for try in 1 2 3 4 5 6 7 8; do
  if git pull -q --rebase -X theirs origin main && git push -q origin HEAD:main; then gh workflow run deploy.yml --ref main || true; echo "Saved."; exit 0; fi
  git rebase --abort 2>/dev/null; sleep $(( RANDOM % 20 + 5 ))
done
echo "Could not save."; exit 1
