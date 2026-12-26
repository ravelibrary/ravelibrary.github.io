#!/usr/bin/env bash
# Searches one source in rounds. What each round finds is saved and published before the next one starts,
# so nothing is lost if a long search is cut short, and the library keeps growing while it runs.
#   LANE     which source (mixcloud, archive, youtube, hearthis, odysee, podcasts, mixesdb, manual)
#   MINUTES  how long to keep going altogether
#   ROUND    how long each round lasts, in minutes
#   MORE     how many times to start again afterwards, as long as there is more to look at
set -u
MINUTES="${MINUTES:-320}"; ROUND="${ROUND:-60}"; BUDGET="${BUDGET:-20000}"; CHECKS="${CHECKS:-900}"
git config user.name "rave-library-bot"
git config user.email "actions@users.noreply.github.com"

save() {
  # The finished list is made fresh each time the app is published, so it isn't kept in the history.
  # These have to leave the folder too, or git won't bring in what the other searches have saved.
  if [ -d data/raw/mixcloud ]; then
    git rm -q -f --ignore-unmatch data/sets.json data/version.json data/summary.json
    rm -f data/sets.json data/version.json data/summary.json
    # The old shared notes can go once every source has notes of its own.
    if [ -f data/state/mixcloud.json ] && [ -f data/state/youtube.json ]; then git rm -q -f --ignore-unmatch data/state.json; rm -f data/state.json; fi
  fi
  git add -A data/raw data/state
  for f in flyers suggested wanted inbox tracks; do if [ -f "data/$f.json" ]; then git add "data/$f.json"; fi; done
  if git diff --cached --quiet; then echo "Nothing new to save."; return 0; fi
  git commit -qm "$LANE: what the search found, $(date -u '+%d %b %H:%M')"
  for try in 1 2 3 4 5 6 7 8; do
    # Each source only writes its own files, so if two versions ever clash the one just found is the right one.
    if git pull -q --rebase -X theirs origin main && git push -q origin HEAD:main; then
      gh workflow run deploy.yml --ref main || echo "Saved, but publishing has to wait for the next change."
      return 0
    fi
    git rebase --abort 2>/dev/null
    sleep $(( RANDOM % ${RETRY:-20} + ${RETRY:-20} / 4 ))
  done
  echo "Could not save this round."; return 1
}

end=$(( $(date +%s) + MINUTES * 60 ))
first=1
while :; do
  left=$(( (end - $(date +%s)) / 60 ))
  [ "$left" -lt 3 ] && break
  [ "$left" -lt "$ROUND" ] && ROUND="$left"
  node scripts/harvest.mjs --lane "$LANE" --minutes "$ROUND" --budget "$BUDGET"
  code=$?
  if [ "$first" = 1 ]; then
    case "$LANE" in mixcloud|archive) node scripts/check-links.mjs --only "$LANE" --count "$CHECKS" || true;; esac
    first=0
  fi
  if [ "$LANE" = mixcloud ]; then
    due="$(node scripts/due.mjs)"
    if [ -n "$due" ]; then gh workflow run harvest.yml --ref main -f only="$due" -f more=1 && echo "Started: $due"; fi
  fi
  save || exit 1
  [ "$code" = 10 ] || break   # 10 means it ran out of time with more to look at
done
if [ "${code:-0}" = 10 ] && [ "${MORE:-0}" -gt 0 ]; then
  gh workflow run harvest.yml --ref main -f only="$LANE" -f minutes="$MINUTES" -f more="$(( MORE - 1 ))" && echo "More to look at, so carrying on in a new run."
fi
echo "Finished."
