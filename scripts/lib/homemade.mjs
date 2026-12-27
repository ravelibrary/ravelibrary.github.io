// Mixes made at home, and shows on the radio, that only borrow the name of a night: "NEW MONKEY TUNES MIX", "Rezerection style mix pt 3",
// "Afterdark Mix Part 7 - Vinyl Only", "Jungle Fever warm up show". They are somebody's own mix in the style of the night, or a show about it, so
// they aren't listed under it. A night of old records that was really held ("Strictly Jungle Classics - 21.03.26", "Telepathy Classics Vol 1", the
// Metalheadz History Sessions) is a night like any other, and so is a set that says where it was played.

// Said straight after the name of the night, with a few plain words between at most.
const BETWEEN = '(?:(?:\\d{1,2}|(?:19|20)\\d\\d|[\'’]?s|and|n|vs?|i{1,3}|the|old|new|ne|uk|oldsk?c?h?ool|old ?sk?c?h?ool|happy|hardcore|makina|italian|italo|fast|vocal|vocals|cheesy|bouncy|bounced|hard|house|jungle|rave|long|full|2 hour|power ?hour|halloween|xmas|christmas|summer|winter|vinyl|retro|upfront|dark|rollers?|only|crew|chillout room)[\\s&\'’*-]*){0,4}';
// Words that always mean a mix of somebody's own, whenever it was made.
const ALWAYS = new RegExp(`^[\\s"'”’)\\]:|~*!.,–—(-]*${BETWEEN}(?:styled?\\b|tunes?\\b|bangers?\\b|dedication\\b|mess about\\b|tracks from\\b|hyper-?vocals\\b|(?:style )?re-?mixes\\b|vii?be[sz]? vol|remember set|melod(?:y|ie)s\\b|re-?make\\b)`, 'i');
// Words that mean it for a mix that is dated, or was put up, after the night had gone, or that its own DJ put up.
const LATER = new RegExp(`^[\\s"'”’)\\]:|~*!.,–—(-]*${BETWEEN}(?:mix(?:es)?\\b(?! ?tapes?\\b)|mega ?-?mix|mash ?up\\b|mixsession\\b|(?:classics|classic (?:mix|set))\\b(?! vol(?:ume)? ?\\d| (?:terminal|floor|stage|arena|room|night|party|event|weekender|tour|boat|special|collection)|[ ,(-]*(?:\\d{1,2}(?:st|nd|rd|th)? (?:[a-z]{3,9}|\\d\\d)|\\d{1,2}[./-]\\d{1,2}[./-]))|classics? vol(?:ume)? ?\\d+ by\\b|anthems?\\b|promo\\b|re-?mix\\b|warm[ -]?up\\b(?! (?:to the sun|set at|session at))|vocals?\\b|session #|sessions #)`, 'i');
const BEFORE = /(?:\b(?:style of|inspired by|recreat\w+|re-?make of|dedicated to|one for the|favs? (?:from|of)|that['’]?s what i call|looking back on)\W*(?:the )?|\bpre-)$/i;
// It was played out somewhere, in front of people.
const OUT = /@(?! ?(?:home|\d))|\bopera house\b|\blive (?:at|in|from)\b|\brecorded (?:at|live)\b|\b(?:birthday|b-?day|reunion|anniversary|weekender|festival|all-?nighter|all-?dayer|afterparty|after ?party|boat party|kick ?-?off|closing|opening|warehouse|arena|academy|tape ?pack|cd ?pack|pack|room \d|main room|b2b|cd ?-?\d|reuni\w*|years of|trilogy|sunderland|newcastle|gateshead|stockton|middlesbrough|hartlepool|d[eé]j[aà][- ]?vu|nye|new year'?s eve|boxing day|bank holiday|lock ?down (?:edition|sessions?))\b|\bvs\.? (?!makina|ne\b|new makina)|\bv's\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day \d|\bvol(?:ume)?\.? ?\d+ ?(?:-|cd|side|$)|\bside ?[ab12]\b|\bmcs?\b/i;
// People whose own mixes these are.
const HOME = /^(?:dj smithy c\b.*|jacqueline jimenez|dj nicksy|n1cksy|kidandas|dj-?millen|the makina man|1gen makina|project 88|dj fx|alexpomphrett2|djinvasion|dj_pressure22|dj_freddy_b|spenoir|dj_rollin|kamycore|djstuzy|davidlyddon|djhardcoreheaven|kosmoz|lovehandlesessions|baphomet gaming|ollythumpa|stephen-butt|jackgreetham|da-bass-ruler|garage tribe|djfash|djjkey|accelerated-culture-mixes|n?ik_curvedspacelabs|ján-bartko|tunenami|jezzer|blacktune|dj-zee|phil9174)$/i;
// MC Bouncin and DJ Ammo-T post old tapes and sets of their own side by side.
const BOTH = /\bmc ?bouncin|^mcbouncin|\bammo[ -]?t\b/i, OWN_SET = /\b(?:ammo|bak ?trak|bouncin|steal|spreaker|facebook)\b.*\b(?:set|mix|session|fix|classics)\b|\b(?:set|mix|session)\b.*\b(?:ammo|bak ?trak|spreaker|facebook)\b/i;
// Shows on the radio about a night, and warm-ups for it.
const SHOW = /\bwarm[ -]?up show\b|\b(?:rough tempo|pyro ?radio|unity radio|horizon ?fm|noisevandals|undergroundbass|originuk|darksyde fm|ten4seven|serius fm|fnoob|gremlin radio|kool ?london|energy ?1058|lazer ?fm\w*)\b.*\bshow\b|\bshow\b.*\b(?:rough tempo|pyro ?radio|unity radio|horizon ?fm|noisevandals|undergroundbass|originuk|darksyde fm|kool ?london|shotta ?tv)\b|\btakeover show\b|\bon beat 106\b/i;
const ON_AIR = /^(?:flyhighradio|mcrlive|entropyfm|dublabes|kane ?fm|onlyoldskoolradio|threads ?_?radio|methodradio|pyroradio|the_garage_house_rad.*|toxic ?sickness ?radio|ten4seven|swufm|n10as|citywall|r[áa]dioarmaz[ée]m|opensourceradio|horizonfm|urgentfm|resonanceextra|worldwidefm|hardboiled.*|rsaltire|triplex_dnb|tennerstentun|uberdub.*)$/i;

// "Flight Memories of Aldershot (Rhythm Station 94 Style)", "Old Skool Piano House Classics - Life @ Bowlers Style"; not "Paul'O - 3-Style" or "MC Vibe & Style".
const STYLED = /(?<!\b(?:3|re|b|bad ?boy|hard|free|life|old ?skool|old ?school)[ -]?|[&,+] ?|\bmcs? )\bstyle[)\]"'!.]*\s*$/i;

// name: finds the night in the title. over: the last year the night was held, where we know it. Before 2007 hardly anybody could put a mix of his own up.
const PLACED = /@(?! ?(?:home|\d))|\blive (?:at|in)\b/i;
export function borrows(title, by, { year, up, over, streamed, name }) {
  const t = String(title || '').normalize('NFKC'), who = String(by || '').trim(), late = year ? year > 2006 : String(up || '') >= '2007', at = name.exec(t);
  if (!late && year) return ALWAYS_OLD(t, at);
  if (ON_AIR.test(who) || SHOW.test(t)) return true;
  if (STYLED.test(t) && !/\blive\b/i.test(t)) return true;
  if (!at) return (HOME.test(who) && !OUT.test(t)) || (BOTH.test(who) && OWN_SET.test(t) && !OUT.test(t));
  const after = t.slice(at.index + at[0].length), before = t.slice(0, at.index), out = OUT.test(t.slice(0, at.index) + (at[0].includes('@') ? '@ x' : ' | ') + after);
  const theirs = letters(who).includes(letters(at[0])) && letters(at[0]).length > 5; // the night's own account, putting up the warm-up set of one of its nights
  if (streamed && !out) return true; // straight from somebody's own decks to the site
  if (HOME.test(who)) return !PLACED.test(t) && !/\bmc['’]?s\b/i.test(t);
  if (BOTH.test(who) && OWN_SET.test(t) && !PLACED.test(t)) return true;
  if (BEFORE.test(before)) return true;
  if (ALWAYS.test(after) && !PLACED.test(t)) return true;
  if (over && year > over && !out) return true; // the night was long gone, and nothing says it was a reunion
  const own = who.length > 3 && letters(t).includes(letters(who.replace(/\b(?:dj|mc|uk|official|music)\b/gi, ''))) && letters(who).length > 3;
  const day = /^\W*(?:\d{1,2}[ ./-]\d{1,2}[ ./-](?:19|20)?\d\d|\d{1,2}(?:st|nd|rd|th)? [a-z]{3,9} (?:19|20)?\d\d)\b/i.test(after); // "Hellraiser 31 10 2015 Warm Up Set" was played there
  return LATER.test(after) && !out && !theirs && !day && (Boolean(year) || own);
}
const letters = (t) => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
// From the years of the night itself only "in the style of" is plain enough.
const ALWAYS_OLD = (t, at) => Boolean(at) && /^[\s"'”’)\]:|~*!.,–—(-]*styled?\b/i.test(t.slice(at.index + at[0].length)) && !/@|\blive (?:at|in)\b/i.test(t);
