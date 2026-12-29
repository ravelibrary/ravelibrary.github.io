#!/usr/bin/env node
// Turns the raw listings in data/raw/ into the files the app reads (see scripts/lib/pack.mjs).

import crypto from 'node:crypto';
import { readJson, writeJson, readRaw, log } from './lib/io.mjs';
import { makeParser } from './lib/parse.mjs';
import { linkInfo } from './lib/links.mjs';
import { layOut } from './lib/mixesdb.mjs';
import { notShow, wasOut } from './lib/podcasts.mjs';
import { songs } from './lib/songs.mjs';
import { cleanTracks } from './lib/tracks.mjs';
import { notASet } from './lib/notsets.mjs';
import { airs } from './lib/airs.mjs';
import { borrows } from './lib/homemade.mjs';
import { addressBook } from './lib/address.mjs';
import { away } from './lib/away.mjs';
import { oneName } from './lib/parties.mjs';
import { believing, vouch } from './lib/vouch.mjs';
import { otherMusic, streetMusic } from './lib/tags.mjs';
import { settle } from './lib/dates.mjs';
import { leftovers } from './lib/leftovers.mjs';
import { nobodies } from './lib/nobodies.mjs';
import { letters, mend } from './lib/letters.mjs';
import { namesakes, placeIn, saysElse } from './lib/namesakes.mjs';
import { sameDay } from './lib/sameday.mjs';
import { sceneDays } from './lib/scenedays.mjs';
import { pack, playsHere } from './lib/pack.mjs';
import { keepBack } from './lib/keptback.mjs';
import { apart, copies, pieceOf, pieceName, samePiece } from './lib/piece.mjs';
import fs from 'node:fs';

const eventsDoc = readJson('data/events.json');
const artists = readJson('data/artists.json');
const sources = readJson('data/sources.json');
const overrides = readJson('data/overrides.json', {});
const manualList = [...readJson('data/manual.json', []), ...readJson('data/suggested.json', []).map((s) => ({ ...s, sentIn: true }))];
// Only the hand-picked archive accounts count as trusted; uploaders the finder discovers itself do not.
const trustedUploaders = sources.mixcloud.uploaders;
const parser = makeParser(eventsDoc, artists, trustedUploaders);

const shortId = (platform, key) => platform[0] + crypto.createHash('sha1').update(platform + ':' + key).digest('base64url').slice(0, 7);
const keepAll = new Set((sources.mixcloud.keepAll || []).map((u) => u.toLowerCase()));
const archivePacks = new Set(sources.archive?.items || []); // rave collections, trusted as a whole
const believed = believing(sources.believed);
const sets = [];
const stats = { raw: 0, dead: 0, noMatch: 0, hidden: 0, merged: 0 };

// The Internet Archive is full of podcasts, albums and talks that share an event's name, and its
// listings carry no length to tell them apart. An item from there is kept only when its title also
// names a DJ or MC we know, or carries the kind of date and wording a rave recording has.
const knownNames = new Set([...artists.djs, ...artists.mcs].map((n) => n.toLowerCase()));
const ambiguousIds = new Set(parser.events.filter((e) => e.ambiguous).map((e) => e.id));
const ARCHIVE_JUNK = /\b(?:podcast|episode|ep\.?\s?\d+|s\d+e\d+|digest|season|chapter|sermon|review|interview|album|lp|take \d+|uncut|edition|news|records\]|fm|radio|show|speedrun|vol(?:ume)?\.? ?\d+)\b/i;
// John Kelly is a DJ and also a US general, and Bad Company is a video game too.
const NOT_MUSIC = /\b(?:c-?span\d?|testif\w+|hearings?|senate|senator|congress(?:man|ional)?|city council|nominee|battlefield|gameplay|walkthrough|xbox|playstation|ps[2-5]|minecraft|warcraft|sermon|church service|holy mass|lecture|keynote|seminar|webinar|newscast|tv news|mental health|bible|baseball|basketball|football|wrestling|ww[ef]|cartoon|trailer)\b/i;
// The Internet Archive's biggest live music collection is American jam bands, taped and dated just as carefully as raves were.
const OTHER_SCENES = /\b(?:jerry garcia|grateful dead|ratdog|furthur|phish|trey anastasio|mike gordon|medeski|widespread panic|string cheese|the disco biscuits|umphrey'?s|dave matthews|gov'?t mule|strawberry jam|leftover salmon|yonder mountain|keller williams|sound tribe|blues traveler|warren haynes|allman|bela fleck|big head todd|derek trucks|tedeschi|railroad earth|greensky|les claypool|dizzy gillespie|stevie ray vaughan|nick riley band|counting crows|springsteen|hornsby|scofield|metheny|knopfler|playboy after dark)\b/i;
// They come with titles in a set form, "The Slip Live at Fox Theatre on 2001-03-10", and files named after the disc and track.
const BAND_NIGHT = /\blive at .{2,90}?(?:19|20)\d\d-\d\d-\d\d\b|\d\d-\d\d\S*?(?:d|s|set) ?\d ?t ?\d\d|\d\d-\d\d ?t\d\d\b|\b(?:quartet|quintet|trio|orchestra|symphony|unscoped|jewish)\b|,\s?(?:AL|AR|DC|DE|HI|IA|ID|IN|KS|KY|LA|ME|MO|MS|MT|ND|NE|NH|NM|NV|OK|OR|RI|SC|SD|TN|UT|VT|WV|WY)\b/i;
const BAND_FILES = /(?:^|[._-])(?:flac(?:16|24)?f?|shnf?|sbd|aud|m300|schoeps\w*|mk4\w*|akg\w*)(?:[._-]|$)/i;
// "1991 Hornets @ Bulls" has an @ and a year as well. So do wrestling, graduations and old television.
const TEAMS = "bulls|lakers|celtics|hornets|suns|clippers|heat|hawks|cavaliers|knicks|sonics|sixers|76ers|bucks|milwaukee|pistons|rockets|spurs|nets|warriors|kings|nuggets|blazers|mavericks|pacers|raptors|bullets|timberwolves|yankees|angels|orioles|red sox|dodgers|giants|cubs|mets|braves|cardinals|phillies|astros|rangers|mariners|royals|tigers|indians|white sox|blue jays|padres|rockies|marlins|expos|pirates|reds|brewers";
const GAME = new RegExp(`\\b(?:${TEAMS})\\b.*(?:@|\\bat\\b|\\bvs\\b).*\\b(?:${TEAMS})\\b`, 'i');
const NOT_RAVES = /\bfull game\b|\b(?:nba|nfl|mlb|nhl|njpw|ajpw|wwf|wwe|wcw|wsba)\b|-(?:SWS|WAR|FMW|UWF)-|\bcommencement\b|nick ?@ ?nite|cartoon ?network|iron chef|miss universe|hawaii five|\bvhs tape\b|\bfamily channel\b|\bcnn\b|\bklas-tv\b|news coverage|murphy brown|\bbalto\b|siggraph|digibarn|model competition|virtual worlds|crap from the past|john lennon|hurricane benefit|jazz in the city|\b9\/11\b|bands playing|rhyme time songs|\bSAC@LAL\b/i;
const BANDS = /\b(?:depeche mode|velvet underground|oasis - |guano apes|fugazi|reverend horton heat|set fire to flames|the ?blivets|ingrates|kazumi watanabe|nerorgasmo|hungry jack|iration ?vibration|garbage - live|madonna live|bowie live|sonny corleone|klaus schulze|industree|the rapture)\b/i;
// "Philip @ Carat 2001-07-22" and "Prunk @ Awakenings "Festival 2016"": straight after the @ comes a night we list, and then its date.
const spots = new Map(parser.events.map((e) => [e.id, e]));
const OWN = new Map(parser.events.flatMap((e) => (e.own || []).map((u) => [u.toLowerCase(), e.id]))); // accounts that only put up their own nights
const atNight = (r, title) => { const at = title.split(/\s@\s+(?:the )?["'(]*/i).pop(); return title.includes(' @ ') && r.date?.length === 10 && r.events.some((id) => spots.get(id)?.res.some((re) => { re.lastIndex = 0; const m = re.exec(at) || (re.lastIndex = 0, re.exec('@ ' + at)); return m && m.index <= 2; })); };
// "1993-05-07 - Ratty feat. Connie @ BPM Management - Club Kinetic (1st Birthday Special)": how one careful collector names his files.
const BY_THE_BOOK = /^(?:\[master\] )?(?:19[89]\d|20[012]\d)-\d\d-\d\d - [^@]{2,}(?: feat\. [^@]+)? @ (?!club fg)/i;
function archiveOk(r, title, key, by = '') {
  if (!r || NOT_MUSIC.test(title) || OTHER_SCENES.test(title) || NOT_RAVES.test(title) || GAME.test(title) || /^mm-live-at-/.test(key)) return false;
  if ([...r.djs, ...r.mcs].some((n) => knownNames.has(n.toLowerCase()))) return true;
  if (BANDS.test(title)) return false;
  if ((BY_THE_BOOK.test(title) || (/\b(?:live|retro) ?sets\b/i.test(by) && r.date?.length === 10) || atNight(r, title)) && !/\blive at\b|\bon \d{4}-|\bbar on\b|\bhall\b.*\b(?:NY|MA|NH|VT)\b/i.test(title)) return true;
  if (ARCHIVE_JUNK.test(title)) return false;
  if (/\blive at .{2,90}? on (?:19|20)\d\d-\d\d-\d\d\b/i.test(title)) return false;
  if (r.events.every((id) => id === 'other' || id.startsWith('a-')) && (BAND_NIGHT.test(title) || BAND_FILES.test(key.split('/')[0]) || (r.year && r.year < 1985))) return false;
  if (/(?:,|\s)\s?(?:NY|NYC|NJ|CA|PA|OH|TX|FL|MA|IL|MI|WA|CT|MD|VA|NC|GA|CO|MN|WI|AZ)\b/.test(title)) return false; // American bands, not British raves
  const fullDate = Boolean(r.date && r.date.length === 10);
  const firm = r.events.some((id) => !ambiguousIds.has(id));
  if (firm) return fullDate || Boolean(r.year && r.djs.length && /@|\blive\b/i.test(title));
  // "Live" and a date are enough at a night we list; anywhere else the title has to say what kind of music it is.
  const listed = r.events.some((id) => id !== 'other' && !id.startsWith('a-'));
  return fullDate && r.year >= 1988 && r.year <= 2012 && (/\b(?:djs?|mcs?|raves?|hardcore|jungle|techno|house|trance|gabber|makina|acid|garage|drum|dnb|d&b|hardstyle)\b/i.test(title) || (listed && /\b(?:live|set|side ?[ab12]?|tape|part|mix)\b/i.test(title)));
}

// Mixes made at home, competition entries, albums and radio shows often carry an event's name.
// They are left out unless a DJ or MC we know is named, and the plainest cases are left out either way.
const NOT_A_NIGHT = /\b(?:comp(?:etition)?(?: entry)?|contest|entry|warm ?up mix|(?:gold|colou?r|special|anthem|promo|tribute|classics?|festival|summer|winter|easter|halloween|birthday|year|studio|home|vinyl|dj|mini|guest|exclusive) ?mix|mix 20\d\d|megamix|mix ?tape|podcast|homage|memories|in memory|respect to|inspired|history of|best of|experience mix|take ?over|weekend warmup|harder faster|show \d+|(?:stream|streaming) show|park sess?ions?|promo|playlist|music video|throwback|days\.{2,}|soundtrack|preview|teaser|radio|\w+radio|\w*fm)\b|\bmix\)?$|^mix\b/i;
const NEVER = /^(?!.*\blive\b).*\brel (?:19|20)\d\d\b|special for @|\b(?:quarantine (?:sessions?|sets?|mix(?:es)?)|full album|un-?mixed|official (?:music )?(?:video|audio)|after ?movie|trailer|mixed by|audiobook|sound ?track|karaoke|dj comp(?:etition)?|contest entry|mix (?:comp|contest)|essential selection(?!.*\blive (?:at|@|from))|at home 202\d|virtual festival|club classics vol(?:ume)? ?\d|(?:only|art) after dark|dj takeover (?:deep dish|fatboy|paul|carl|tiesto))\b|@ ?year ?mix\b|(?<!\bopen up )@ ?(?:my |his )?home\b(?! ?(?:,|@|\(dec|33\b|(?:night|club|bar|the venue|festival|satellite|cookin|manchester|london|sydney|budapest)\b))(?!.*\b(?:manchester|sydney|london|budapest|australia|nightclub)\b)/i; // Home was a club in Manchester, London, Sydney and Budapest, and anywhere else it is somebody's home
// The music from a film or a game. The Ost in "Aufschwung Ost" is a club in Kassel.
const SCORE = (t) => /\bOST\b/.test(t) && !/aufschwung|klangschule|mauer|open ?air|club ost|\bpro ost\b|@/i.test(t);
// Somebody at a place on a day, whatever else the title says: "Dj CP live @ Balmoral - History Of Trance - on 28.03.2014".
const ON_A_NIGHT = (t, day) => day && /@\s*\p{L}|\blive (?:at|from|in)\b/iu.test(t) && !/\b(?:\w*radio\w*|\w*fm|stream\w*|shows?|episodes?|podcasts?|comp|competition|contest|(?:promo|warm ?up|guest|gold|vinyl) ?mix|mix ?tape|mixed by|at home|virtual|promo|memories|session \d+)\b/i.test(t);
// Weekly radio shows and podcasts, dated like a night out.
const RADIO = /^on air:|\bfrantic search\b|\bkinetic south\b|\bfonar\W+atmosphere|\bon party ?931|\bon ktu\b|good times at home|\bgiant 45 -|\brinse ?fm\b|\bteilekind\b|drive (?:@|at) (?:five|5)\b|chronique one nation|galaxy music for an|originally aired|mastermixers|pounding power hour|\blaptop dj\b|\bphase \d+ ?-+ ?(?:dj )?melvin|\bfire it up \d|^the next chapter|- the next chapter 20|christopher lawrence - rush hour|field trip\W+\d|berlin home office|dance department radio|adult music \(|top 50 -|dubstep feed|x-?fade dj-?night|\bbeachgrooves\b|bassdrive\.com|\bmfbas\b|\baz ?sessions\b|nocnytrans\b|\betc2?, wnur|programa\b.*tendance|tendance\b.*programa/i;
// Others now and then carry a set from a real night, "1Xtra Bass Week @ Fez Club", and that one stays.
const ON_AIR = "(?:bbc )?(?:radio )?1 ?xtra|bassdrive|club fg|sirius ?xm|dark light sessions|intabeats|jjj mix ?up|global dj broadcast|karotte'?s kitchen|it is what it is|profound sounds|full on fluoro|trance around the world|tatw|white noise|elektronic force|a state of sundays|perfecto on tour|planet perfecto|corsten'?s countdown|transitions with john digweed|(?:global|identity|subculture|nocturnal|resident|club life|transitions|sound garden|group therapy|future sound of egypt|fsoe|drumcode) ?#?\\d{3}|(?:a state of trance|asot) ?#?(?!\\d[05]0\\b)\\d{3}";
const onAir = new RegExp(`\\b(?:${ON_AIR})\\b`, 'i'), onThatShow = new RegExp(`(?:@|\\b(?:at|on|from|in))\\s*(?:the )?(?:${ON_AIR})\\b`, 'ig');
// Shows go out on tour, and then the title says where: "FSOE 400, City National Civic", "White Noise 500 - The Academy Dublin".
const SOMEWHERE = /\b(?:arena|dome|civic|auditorium|(?:town|city|festival|exhibition|concert|music|great|market) hall|halle|night ?club|academy|ballroom|warehouse|theat(?:re|er)|stadium|expo|cent(?:re|er)|lounge|aquarium|gallery|terrace|beach|park|pier|festival|locomotive|zouk|ushua[iï]a|amnesia|privilege|pacha|space,? ibiza|dc-?10|marquee|avalon|ruby skye|webster hall|cielo|yost|guvernment|ministry of sound|gatecrasher|creamfields|dance valley|mysteryland|tomorrowland|ultra music|(?:birthday|xmas|christmas) party|twisted pepper|twilo|tresor|fabric|\(club (?!fg|life)|club (?!fg|life|mix|set|show|session)[a-z]{3,})\b|, ?(?:u\.?s\.?a|e\.u\.a|uk|england|scotland|ireland|germany|holland|netherlands|belgium|spain|italy|poland|czech republic|australia|canada|mexico|argentina|brazil)\b/i;
const onlyOnAir = (t) => { const rest = onAir.test(t) ? t.replace(onThatShow, ' ') : ''; return !!rest && !/@|\blive (?:at|from|in)\b|\brecorded\b/i.test(rest) && !SOMEWHERE.test(rest); };
const COMPILED = /\bministry of sound\b.{0,6}\bthe annual\b|^(?!.*@).*\btrance nation\b|global underground(?:\b.*\bcd ?\d| 0\d\d\b)|\bclubland\b.*\bcd ?\d|\bravebase phase\b|\bhappy rave \(cd|\bhardcore \((?:19|20)\d\d\).*\bcd ?\d|\buk makina vol|\bthe uk hardcore files\b|\bhardstyle vol \d+ by\b|\bthe darkside vol \d/i;
// Albums from the shops: "Gatecrasher: Wet - CD2 - (1999)", "Various – I Love Techno 5 (Full Compilation) 1998". The library is for sets that
// were played to a crowd. Clubs and raves that sold their own nights on CD (Maximes, Vibealite, Slammin' Vinyl) are another matter.
const ALBUM = new RegExp([
  '\\u200e\\s*[–—-]', // the way a record is written up in a shop's list
  '(?<!\\bspecial )\\bcompilation\\b(?! of\\b| box|.{0,14}\\bpack\\b)', '\\((?:cd|cassette)s?,? ?(?:mixed|album)(?: \\d)?\\)', '\\bcd ?\\d? ?mixed\\b', '\\bfull eps?\\b', '\\(\\d ?cds?\\b', '^(?:\\d+\\W+)?va\\b', '^various\\b', '^\\d{4}\\s+va\\b',
  '(?<=\\S )(?<!\\bvs )\\b[el]\\.?p\\b(?! giobbi)[^@]{0,60}(?:19|20)\\d\\d\\)?\\s*(?:$|- vinyl)', '\\balbum (?:mix|tracks?)\\b', '\\bthe album\\b(?! (?:launch|tour|party|showcase))', // "Umek – Consumer Recreation EP/The X EP (2001)"
  // More of the same, sorted out by hand: the CDs that magazines, clubs and labels put in the shops from 1995 on.
  '\\bthe annual (?:i{1,3}v?|vi?|millenn?ium|20\\d\\d)\\b', '\\bclubber[\'’]?s?[\'’]? guide\\b', '(?<!after ?dark )\\bchill ?-?out sessions?\\b', '\\bpure garage\\b', '\\bbest of bonkers\\b', '\\bbonkers\\b.*\\bcd ?\\d', '\\bfsuk ?\\d?\\b', '\\bdj[- ]?kicks\\b', '\\bintrospective of house\\b',
  '\\bhavin[\'’]? it (?:in ibiza|dancefloor)', '\\bnukleuz hard house anthems\\b', '\\btrance (?:atlantic|america)\\b', '\\binfinite euphoria\\b', '\\bunited dee ?jays\\b', '\\bjungle massive disc\\b', '\\bdj luck (?:&|and) mc neat presents\\b', '\\bresident,? \\(200\\d\\)', '\\bthe singles collection\\b',
  '[([][^()\\[\\]]*\\b(?:records|recordings|telstar|virgin|sony|emi|react|moonshine|warner[^()\\[\\]]*|deconstruction|universal|polygram|bmg|incentive|k7|harmless)\\b,? (?:19|20)\\d\\d[)\\]]', '\\bgatecrasher\\W+(?:wet|digital|disco-?tech|global sound|red|black|the summer)\\b', '\\brenaissance people\\b', '\\bextreme clubbing\\b',
  '\\bcream ibiza departures\\b', '\\bslinky (?:-|inter-?continental)', '\\bjudgement sundays \\(2000\\)', '\\bflux trax\\b', '\\btwice as nice presents\\W+essential\\b', '\\bviva haçienda\\b', '\\bhardcore heaven versus slinky\\b',
  '\\bmix collection\\b', '\\bmasters? series\\b', '\\bsven v(?:ä|a|ae)th in the mix\\b', '\\bglobal underground\\b', '\\bhouse collection\\b', '\\bministry\\b.{0,16}\\b(?:presents|sessions?(?! live)|fitness)\\b', '\\brunning trax\\b', '\\bmixed on digital\\b',
  '\\bsounds? of (?:the )?detonator\\b', '\\b(?:moondance|world dance|pure silk|creamfields)\\b.{0,24}\\balbum\\b(?! launch)', '\\bunited dance (?:presents|pres|vol(?:ume)?\\.?\\s?\\d)', '\\bslammin\\W* vinyl\\b.{0,20}\\bpresents?\\b.{0,12}\\b(?:absolute|hardcore anthems)\\b', '\\bhardcore heaven\\b.{0,30}\\bcd ?(?:\\d|one|two|three)\\b',
  '\\bhelter[ _]skelter(?![a-z]).{0,30}(?:hardcore[ _]classics|united[ _]in[ _]hardcore|hardcore[ _]2007|sound[ _]of[ _]hardcore|rave[ _]nation)', '\\bhelter skelter v raindance cd ?\\d', '\\bhardcore 2007: helter', // the raves' own albums of 2005 to 2009, mixed in a studio
  '\\bdreamscape vol(?:ume)?\\.?\\s?\\d\\b.*\\bcd ?\\d', '\\bhardcore til+ i die\\b.*\\b(?:cd|disc) ?(?:\\d|one|two|three)\\b', '\\bfantazia\\b.*\\b(?:british|summer|club) anthems\\b', '\\bhardcore nation \\d', '\\bbonkers \\d{1,2}(?!\\d)(?!.*\\b(?:pack|tour|night|live)\\b)', '\\bthunderdome\\b.*\\bfull cd\\b', '\\bpure trance anthems\\b',
  '\\b(?:gatecrasher|gods ?kitchen|cream(?:fields)?|renaissance|slinky|ministry of sound|thunderdome|nature one|love ?parade|street ?parade|sensation|pacha|hed ?kandi|euphoria|clubland|perfecto|bedrock|global gathering|tresor|time warp|scorpia|chasis|xque|cherry ?moon|bonzai|la rocca|i love techno|i love trance|qlimax|defqon\\.?1?|q-?base|decibel|dominator|masters of hardcore)\\b.*\\b(?:cd|disc|disk) ?(?:0?\\d|one|two|three)\\b',
  '\\b(?:pete tong|boy george|tall paul|judge jules)\\b.{0,16}\\bdance nation \\d\\b', '\\bdance nation \\d\\b.{0,4}\\b(?:pete tong|boy george|tall paul)\\b', '\\bministry of sound\\W+dance nation\\b', '\\bclubbers guide\\b', '\\bibiza annual\\b', '\\bcream (?:anthems|separates|live (?:two|2|volume 1))\\b', '^cream live\\b.*\\b(?:pete tong|oakenfold|morales)\\b',
  '\\bnorthern exposure\\b(?!.*\\btour\\b)', '\\bjourneys by dj\\b', '\\bfabric ?live ?[.#]?\\d{1,3}\\b(?!.*\\b(?:launch|party)\\b)', '^fabric \\d{2,3}\\b(?=[: ]|$)(?! [a-z]{3,9} \\d{4})', '\\bbalance 0\\d\\d\\b', '\\bdj-?kicks\\b', '\\bin search of sunrise \\d', '\\btelstar\\b', '\\[relentless, 2001\\]',
  '\\b(?:cd|disc|disk) ?(?:\\d|one|two|three)\\b.*\\b(?:gatecrasher|gods ?kitchen|creamfields|renaissance|ministry of sound|thunderdome|love ?parade|street ?parade|sensation)\\b', '^[^()]{2,50} - \\((?:19|20)\\d\\d\\) .*\\bcd ?\\d\\b',
].join('|'), 'i');
const BOUGHT = new Set(['old_skool_trance', 'trancevault99', 'musicasdiscotecaanos90', 'mda90s - parte 1', 'mda90s - parte 2', 'mda90s - parte 3', 'thunderdome_compilations', 'house&trance', 'terminalvelocitymusic', 'jpereyra', 'happy hardcore united', 'rhybooze']);
// Festivals and club nights among the shop CDs that rhybooze collects.
const HEARD = /\b(?:planet love|homelands|creamfields|love parade|street parade|gatecrasher sheffield|wemf|fantasy island|australian tour)\b/i;
// Demo tapes sent to promoters, and mixes put out to get people to a night. The old ones that went round on tape have become collectors' pieces
// and stay; Demo himself was a DJ at Helter Skelter.
const demoed = (t, r) => { const demo = /\bdemo(?:mix|tape)?\b/i.test(t), promo = /\bpromo ?-?_?mix/i.test(t) || (/\bpromo ?-?_?tape/i.test(t) && r.year > 1997 && r.events.every((id) => id === 'other')); if ((!demo && !promo) || r.djs.some((d) => /\bdemo\b/i.test(d)) || /\bdj demo\b|\bclub demo\b|\blive (?:at|@|demo)|\bsidewinder\b|\bweatherall\b|\bkryal\b|\bunited tribes\b/i.test(t)) return false; return promo || !(r.year && r.year < 1998); };
// Mixes made at home for a night that is coming up or gone, promo mixes, weekly shows and podcasts, from the years when anybody could post one.
const HOME_MADE = /\b(?:warm ?-?up mix|pre-?mix|(?:tribute|promo|studio|bedroom|guest|exclusive|cover|podcast|birthday|classics|anniversary|bank holiday|party|gym|workout|running|summer|winter|spring|autumn|new year'?s?|xmas|christmas|halloween|easter|monthly|weekly|vinyl|retro) mix(?:es|tape)?|mega ?-?mix(?:es)?|mini ?-?mix(?:es)?|radio ?show|radioposhow|podcasts?|label (?:spotlight|mix)|episode ?#?\d+|ep\.? ?#?\d{1,3}|s\d\de\d\d|tribute (?:to|series|set)|(?:my|a|special|live session) tribute|vibes #\d+|at home sessions?|home sessions?|dj mix \d|mix of the week|fabric ?live x .{2,30}mix|(?:on air|le7els|identity|clublife|club life) ?#?\d{3})\b|^just .{3,45}#\d+/i;
// But "Q-dance episode 77" and "Innovation Podcast 30" are sets off the night itself.
const OUT_THERE = /@|\blive (?:at|from|in|@|on stage|sets?|pa|recording|stream|podcast)\b|\brecorded\b|\bliveset|\btape ?(?:pack|\d)|\bside ?[ab12]\b|\bq-?dance (?:presents:? )?episode|\binnovation podcast|\bmusic is revolution\b|\bat home\b|\bset (?:from|at)\b|\bfrom the vault\b|\bretro mixes vol|\bboat party\b/i;
// Reggae sound clashes, taped live and dated like a rave, from people who collect nothing else.
const OTHER_TAPES = new Set(['mikeyglamouraudio', 'ras_smack', 'owendonalds', 'baronturbo']);
// The uploader's own tags say it is somebody talking, a band on stage, or a soul or rock night that only shares a name with one of ours
// ("Fusion", "The Edge", "Back to the Future"). These nights did have other kinds of music on.
const PLAYS_ALL = new Set('boomtown mysteryland creamfields nature-one bang-face ministry-of-sound fabric sankeys twice-as-nice clockwork-orange hr3-clubnight innercity jungle-mania'.split(' '));
function notOurs(r, it) {
  const music = otherMusic(it.t), ours = r.events.filter((id) => id !== 'other' && !id.startsWith('a-')), known = [...r.djs, ...r.mcs].filter((n) => knownNames.has(n.toLowerCase()));
  if (!music) return false;
  if (music === 'talk') return !/\b(?:set|mix)\b/i.test(it.n);
  if (ours.length) return r.confidence < 2 && !ours.some((id) => PLAYS_ALL.has(id)) && !/\bfusion festival\b/i.test(it.n) && !(music === 'other' && known.some((n) => / /.test(n) && !/^dj /i.test(n)));
  return music === 'band' && !known.length && !/\b(?:dj|deejay)\b/i.test(it.n);
}
const refused = []; // uploads whose title didn't say enough, looked at again once we know who uploads what
const NAMED = new Map(eventsDoc.events.filter((e) => e.group !== 'radio').map((e) => [e.id, { name: new RegExp(e.match.join('|'), 'i'), over: e.ended }]));
const OPEN = new Set(['mixcloud', 'youtube', 'hearthis']);
const fuller = addressBook([...artists.djs, ...artists.mcs]), ours = (r) => Boolean(r?.events.some((id) => id !== 'other' && !id.startsWith('a-')));
const STREAMED = /-20[12]\d[01]\d[0-3]\d-\d{4}(?:\d\d)?\/?$/; // the address Mixcloud gives to what somebody streams straight to it
function addFrom(platform, key, it, extra = {}, keen = false, last = false) {
  stats.raw++;
  if (it.dead) { stats.dead++; return; }
  if (OTHER_TAPES.has((it.u || '').toLowerCase())) { stats.noMatch++; return; }
  it = { ...it, n: letters(mend(it.n)), u: mend(it.u || '') };
  let r = parser.parse({ title: it.n, uploader: it.u, tags: it.t || [], keen, collector: keen || Boolean(it.k), keepAll: (platform === 'archive' && Boolean(it.ka)) || (platform === 'mixcloud' && keepAll.has((it.u || '').toLowerCase())) });
  // "Replaced 12" is still at /dj-die-innovation-8th-birthday-2003/: a title that was cut down gets back what the page's address says.
  if ((platform === 'mixcloud' || platform === 'hearthis') && !extra.confidence && !extra.events && !(ours(r) && r.year)) {
    const n = fuller(it.n, key), y = n && parser.parse({ title: n, uploader: it.u, tags: it.t || [], keen });
    if (y && y.confidence > 0 && ours(y) && (!ours(r) || (!r.year && y.year))) { r = y; it.n = n; stats.fuller = (stats.fuller || 0) + 1; }
  }
  if (/^\W*replaced?\W*\d{0,3}\W*$/i.test(it.n)) { stats.notSets = (stats.notSets || 0) + 1; return; }
  if (!extra.confidence && platform !== 'archive' && (RADIO.test(it.n) || COMPILED.test(it.n) || (onlyOnAir(it.n) && !r?.events.some((id) => id !== 'other' && !id.startsWith('a-'))))) { stats.radio = (stats.radio || 0) + 1; return; }
  if (!extra.confidence && !extra.events && r?.events.every((id) => id === 'other') && !r.autoName && airs(it.n, r.year)) { stats.radio = (stats.radio || 0) + 1; return; }
  if (!last && OPEN.has(platform) && !Object.keys(extra).length && (!r || r.fallback)) { refused.push([platform, key, it, Boolean(r)]); if (!r) stats.noMatch++; return; }
  if (!r && !extra.events) { if (!last) stats.noMatch++; return; }
  if (notASet(platform, it.n, it.u)) { stats.notSets = (stats.notSets || 0) + 1; return; }
  if (platform === 'mixcloud' && r && !extra.confidence && notOurs(r, it)) { stats.otherMusic = (stats.otherMusic || 0) + 1; return; }
  if (r && !extra.confidence && !extra.events && r.events.every((id) => id === 'other') && streetMusic(it.t) && ![...r.djs, ...r.mcs].some((n) => / /.test(n) && knownNames.has(n.toLowerCase()))) { stats.otherMusic = (stats.otherMusic || 0) + 1; return; }
  // Mixes made at home that only borrow a night's name don't go under it: "NEW MONKEY TUNES MIX", "Defqon.1 2018 Warm-up".
  if (r && !extra.confidence && !extra.events) {
    const kept = r.events.filter((id) => !(NAMED.has(id) && borrows(it.n, it.u, { year: r.year, up: it.c, streamed: platform === 'mixcloud' && STREAMED.test(key), ...NAMED.get(id) })));
    if (kept.length < r.events.length) { if (!kept.some((id) => id !== 'other')) { stats.borrowed = (stats.borrowed || 0) + 1; return; } r.events = kept; }
  }
  if (!extra.confidence && r) {
    const day = r.date?.length === 10, live = OUT_THERE.test(it.n);
    if (!live && !day && (ALBUM.test(it.n) || (BOUGHT.has(it.u.toLowerCase()) && !HEARD.test(it.n)) || (it.u === 'martin-green3' && /\(cd ?\d\)/i.test(it.n) && !/\bb2b\b/i.test(it.n)) || (it.u === 'erikthredd' && /^[^(]+ - \((?:19|20)\d\d\) /.test(it.n) && !/edge factor|at the works/i.test(it.n)))) { stats.albums = (stats.albums || 0) + 1; return; }
    if (demoed(it.n, r)) { stats.homeMade = (stats.homeMade || 0) + 1; return; }
    if (!live && !(r.year && r.year < 2004) && HOME_MADE.test(it.n)) { stats.homeMade = (stats.homeMade || 0) + 1; return; }
  }
  if (!extra.confidence && r && !r.trusted) {
    const named = [...r.djs, ...r.mcs].some((n) => knownNames.has(n.toLowerCase()));
    const era = r.year && r.year <= 2012;
    if (NEVER.test(it.n) || SCORE(it.n) || (!named && !era && NOT_A_NIGHT.test(it.n) && !ON_A_NIGHT(it.n, r.date?.length === 10))) { stats.notLive = (stats.notLive || 0) + 1; return; }
  }
  if (platform === 'archive' && !archivePacks.has(key.split('/')[0]) && !extra.events && (!archiveOk(r, it.n, key, it.u) || r.confidence === 0)) { stats.noMatch++; return; }
  // An account that belongs to one night doesn't put its name in the title: "Dj Red Mc Stompin" on The New Monkey's own page.
  const base = r || { ...parser.parse({ title: it.n, uploader: it.u, tags: [], keepAll: true, near: [] }), events: [], genres: [], confidence: 1, trusted: false };
  const s = {
    id: shortId(platform, key), platform, key, title: it.n.trim(), uploader: it.u || '', duration: it.l || 0,
    picture: it.p || '', plays: it.pc || 0, added: it.f || '', embed: it.id || it.fn || it.z || '', tags: it.t || [], up: it.c || '', byHand: Boolean(it.pin) || (platform === 'archive' && archivePacks.has(key.split('/')[0])), ...base, ...extra,
  };
  if (s.date && !s.year) s.year = +s.date.slice(0, 4);
  const o = overrides[s.id]; if (extra.city || o?.city) s.cityFrom = '';
  if (o) { if (o.hide) { stats.hidden++; return; } Object.assign(s, o); }
  const home = !extra.events && OWN.get(s.uploader.toLowerCase()); // "15th March 2003 DJ's Jason Bushby & Chrissy G" on the New Monkey Tapes account
  if (home && !s.elsewhere && (s.autoName || !s.events.length || s.events[0] === 'other')) { if (s.autoName) s.edition ||= s.autoName; s.events = [home]; s.autoName = null; s.confidence ||= 1; }
  if ((extra.date || extra.year) && !extra.dateHabit || o?.date || o?.year) s.dateSaid = true; // from the page it came off, or put right by hand
  sets.push(s);
}

for (const [key, it] of Object.entries(readRaw('mixcloud'))) addFrom('mixcloud', key, it);
for (const [key, it] of Object.entries(readRaw('hearthis'))) addFrom('hearthis', key, it);
// Odysee's rave channels post records and albums as well, "Title (1996 React Music)", so a set there has to say it was live or give its night.
const RELEASE = /\b(?:e\.?p\.?|l\.?p\.?|albums?|singles?|remix(?:es)?|vinyl rip|bootleg|compilation|box ?set|records|recordings|discography|\d{4},? [\w' ]*(?:music|records|recordings|label))\b/i;
// Anybody can post anything there too (a prison, a fishing game and a political party all share names with raves), so either the upload
// names somebody we know, or most of what that channel posts does.
const KEEN_THERE = new Set((sources.odysee?.fine || []).map((c) => c.toLowerCase())), names = (r) => [...r.djs, ...r.mcs].some((n) => knownNames.has(n.toLowerCase())), named = new Map();
for (const [key, it] of Object.entries(readRaw('odysee'))) { const r = parser.parse({ title: it.n, uploader: '', tags: [] }); if (!r) continue; const c = key.split('/')[0].split(':')[0].toLowerCase(), t = named.get(c) || named.set(c, [0, 0]).get(c); t[0]++; if (names(r)) t[1]++; }
const keenThere = (key) => { const c = key.split('/')[0].split(':')[0].toLowerCase(), [all, some] = named.get(c) || [0, 0]; return KEEN_THERE.has(c) || (some >= 3 && some > all / 2); };
for (const [key, it] of Object.entries(readRaw('odysee'))) {
  if (NOT_MUSIC.test(it.n) || /\b(?:marley|full concert|documentary|interview)\b/i.test(it.n)) continue;
  const live = /@|\blive\b|\brecorded (?:at|live)\b|\bset\b|\btape\b|\bside ?[ab12]\b/i.test(it.n), r = parser.parse({ title: it.n, uploader: '', tags: [] });
  if (r && !keenThere(key) && !names(r)) { stats.noMatch++; continue; }
  if (r && (live || r.date?.length === 10) && (/@|\blive (?:at|@|from|in|set|pa|mix)\b/i.test(it.n) || !RELEASE.test(it.n))) addFrom('odysee', key, { ...it, u: it.u });
}
// An Internet Archive item that holds many sets is listed set by set, so the item itself is left out.
// One we have not opened yet waits too: without a recording to play directly it would only open a web page.
// Collections that were misread stay out until they have been read again.
const archiveNotes = readJson('data/state/archive.json', {});
const misread = new Set(Object.entries(sources.archive?.again || {}).filter(([id, v]) => archiveNotes.again?.[id] !== v).map(([id]) => id));
const sceneDay = sceneDays(Object.keys(readRaw('archive'))), RAVES = eventsDoc.events.filter((e) => e.ambiguous && ['hardcore', 'early', 'northeast', 'yorkshire'].includes(e.group)).map((e) => new RegExp(e.match.join('|'), 'i'));
const NOT_OUT = new RegExp((sources.archive?.not || ['(?!)']).map((r) => `(?:${r})`).join('|'), 'i');
for (const [key, it] of Object.entries(readRaw('archive'))) if (!it.multi && (it.fn || key.includes('/')) && !misread.has(key.split('/')[0]) && !NOT_OUT.test(`${key} ${it.n} ${it.u || ''}`)) {
  // Some collectors number their files and sign them: "602-Jumping Jack Frost w/ MC-Helter Skelter (...)-KMA".
  const named = it.n.replace(/^\d{2,4}-(?=[A-Z])/, '').replace(/-(?:\d+kbps-)?KMA(?=\s|$)/i, '').replace(/[ _]\d{2,3}[ _]\d{6,10}(?:[ _](?:joint )?(?:stereo|single channel|dual channel|mono)\b.*)?$/i, ''), { title, ...when } = sceneDay(key, named) || { title: named };
  // "602 Playa innovation & best of british carnival 2001" in a collection of that very name, with somebody on it we know: Innovation is where it was.
  // The collection has to look like one off a rave as well, with its year or a tape pack in the name ("Hype the Time Quest" is a cartoon).
  const same = it.u && /\b(?:19(?:8[89]|9\d)|20(?:0\d|1[0-2]))\b|\b\d+ ?x? ?(?:tapes?|cds?)\b|\bpack\b/i.test(it.u + ' ' + key.split('/')[0].replace(/[-_.]+/g, ' ')) && RAVES.some((r) => r.test(it.u) && r.test(title)) && parser.parse({ title, uploader: it.u, tags: it.t || [], keen: true, collector: true });
  addFrom('archive', key, { ...it, n: title }, { ...(it.v ? { venue: it.v } : {}), ...when }, Boolean(same) && [...same.djs, ...same.mcs].some((n) => knownNames.has(n.toLowerCase())));
}
// Podcasts are mostly talk and radio shows, so a title has to read like a set recorded out somewhere.
for (const it of Object.values(readRaw('podcasts'))) if (!it.dead) {
  const u = notShow(it.u), n = it.n.replace(/_/g, ' '), r = parser.parse({ title: n, uploader: u, tags: [] });
  if (!r?.confidence || NOT_MUSIC.test(n) || OTHER_SCENES.test(n) || !wasOut(n, it.u, r, knownNames)) { stats.raw++; stats.noMatch++; continue; }
  addFrom('podcast', it.a, { ...it, n, u }, { uploader: it.u });
}
// A video from a playlist picked by hand always goes in, even when its title doesn't say which night it was.
for (const [key, it] of Object.entries(readRaw('youtube'))) addFrom('youtube', key, it, it.pin ? { confidence: 1, ...(parser.parse({ title: it.n, uploader: it.u, tags: [] }) ? {} : { events: ['other'] }) } : {});

// Some people only ever upload rave sets, so a title of theirs that says little ("cd1 Maximes Allnighter Aug 05") is believed.
{
  const by = new Map(), who = (p, u) => p + '|' + (u || '').toLowerCase();
  const tally = (k, f) => { if (!by.has(k)) by.set(k, { good: 0, fair: 0, no: 0 }); by.get(k)[f]++; };
  for (const s of sets) tally(who(s.platform, s.uploader), s.confidence === 2 ? 'good' : s.confidence ? 'fair' : 'no');
  for (const [p, , it, fair] of refused) tally(who(p, it.u), fair ? 'fair' : 'no');
  for (const [p, key, it, fair] of refused.splice(0)) {
    const u = by.get(who(p, it.u)), keen = Boolean(it.u) && (u.good >= 25 || u.good + u.fair >= 200) && u.good + u.fair >= (u.good + u.fair + u.no) * 0.75;
    const told = believed(p, it.u, it.n); // looked through by hand
    if (!keen && !fair && !told) continue;
    const n = sets.length; addFrom(p, key, it, {}, keen || told, true); if (sets.length > n && !fair) stats.believed = (stats.believed || 0) + 1;
  }
}

// Recordings found through MixesDB. Most are on SoundCloud and YouTube, which we can't search in full ourselves.
// Where we had the set all along, it gains a link to its MixesDB page, which often has the tracklist.
const pagesFor = [];
{
  const have = new Map(sets.map((s) => [s.platform + ':' + s.key, s]));
  for (const [id, it] of Object.entries(readRaw('mixesdb'))) {
    const cut = id.indexOf(':'), platform = id.slice(0, cut), key = id.slice(cut + 1);
    const nice = layOut(it.n);
    if (platform === 'page') { pagesFor.push([key, nice.title]); continue; }
    if (have.has(id)) { have.get(id).page = it.pg; continue; }
    if (platform === 'archive') continue; // the Internet Archive is read directly
    const user = platform === 'mixcloud' ? key.split('/')[1] : platform === 'soundcloud' ? key.split('/')[0] : '';
    addFrom(platform, key, { n: nice.title, u: user, f: it.f, dead: it.dead }, { page: it.pg, ...(nice.venue ? { venue: nice.venue } : {}), ...(nice.city ? { city: nice.city } : {}) });
  }
}

// Hobby sites play from their own pages. Where we hold that DJ at that night already, the site is a spare link;
// only what we lack is listed as a set.
{
  const byNight = new Map();
  for (const s of sets) if (!s.autoName && s.events[0] !== 'other') for (const d of s.djs) { const k = s.events[0] + '|' + d.toLowerCase(); if (!byNight.has(k)) byNight.set(k, []); byNight.get(k).push(s); }
  const number = (e) => /^(\d{1,3})(?=:|$)/.exec(e || '')?.[1] || '';
  for (const [key, it] of Object.entries(readRaw('sites'))) {
    const r = parser.parse({ title: it.n, uploader: '', tags: [] });
    if (!r) continue;
    const held = r.djs.flatMap((d) => byNight.get(r.events[0] + '|' + d.toLowerCase()) || []).find((s) => (!r.year || !s.year || s.year === r.year) && (!number(r.edition) || !number(s.edition) || number(r.edition) === number(s.edition)));
    if (held) { if (!(held.alt || []).some((a) => a[0] === 'w')) held.alt = [...(held.alt || []), ['w', key]]; stats.spare = (stats.spare || 0) + 1; } else addFrom('web', key, it);
  }
}

// Links added by hand: what Will typed wins over what the title says.
const manualRaw = readRaw('manual');
for (const entry of manualList) {
  const info = linkInfo(entry.url || '');
  if (!info) continue;
  const it = manualRaw[`${info.platform}:${info.key}`];
  if (!it) continue;
  const extra = {};
  if (entry.sentIn) {
    // A link sent in from the app goes in by itself only when its own title reads like a rave set.
    // What the sender typed fills the gaps and never replaces what the title says.
    const r = parser.parse({ title: it.n, uploader: it.u, tags: [] });
    if (!r || sets.some((s) => s.platform === info.platform && s.key === info.key)) continue;
    if (entry.event && (r.events[0] === 'other' || r.autoName)) { extra.events = [entry.event]; extra.autoName = null; }
    if (entry.djs && !r.djs.length) extra.djs = entry.djs;
    if (entry.mcs && !r.mcs.length) extra.mcs = entry.mcs;
    if (entry.date && !r.date) extra.date = entry.date;
  } else {
    extra.confidence = 2; extra.byHand = true;
    if (entry.event) extra.events = [].concat(entry.event);
    for (const f of ['djs', 'mcs', 'date', 'edition', 'venue', 'city', 'genres', 'part']) if (entry[f]) extra[f] = entry[f];
    if (entry.mins) it.l = entry.mins * 60;
    if (entry.title) it.n = entry.title;
  }
  if (extra.date) { extra.year = +String(extra.date).slice(0, 4); if (String(extra.date).length === 4) extra.date = null; } // only the year is known
  const existing = sets.findIndex((s) => s.platform === info.platform && s.key === info.key);
  if (existing !== -1) sets.splice(existing, 1);
  // Whoever put it up has said it isn't to be played on other sites ("away"), so it opens on its own page. Old links to it still work.
  if (entry.away && info.platform === 'soundcloud') addFrom('web', 'soundcloud.com/' + info.key, it, { ...extra, was: [info.platform[0], info.key] });
  else addFrom(info.platform, info.key, it, extra);
}

// Events read from titles: the ones with enough sets become events of their own, the rest are filed as "Other nights".
const PALETTE = [['#FF4D97', '#FFD84A'], ['#3FE0D0', '#7A5CFF'], ['#FF7A3D', '#FF4D97'], ['#FFD84A', '#FF7A3D'], ['#7A5CFF', '#FF4D97'], ['#3FE0D0', '#FFD84A'], ['#3F8CFF', '#3FE0D0'], ['#FF4D97', '#3F8CFF'], ['#FFD84A', '#3FE0D0'], ['#FF7A3D', '#7A5CFF']];
// Tidy the guessed names first. A name that is really a DJ, a station or the uploader goes to
// "Other nights", and a name that is a longer form of another one ("Warning 4th Birthday") joins
// the plain event ("Warning") with the rest kept as the night's name.
const EDITION = /^[("'\s]*(?:\d|[ivx]+\b|(?:birthday|b-?day|anniversary|special|festival|party|opening|closing|reunion|nye|new year|xmas|christmas|halloween|easter|summer|winter|spring|autumn|presents?|pres|vs?|part|vol(?:ume)?|weekender|on tour|tour|arena|allnighter|all nighter)\b)/i;
const autoKey = (n) => n.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const NOT_EVENTS = new Set(['hardcore', 'arena', 'bangkok', 'dizzyuk', 'uncle dugs', 'melvin', 'hcore', 'reload', 'north radical', 'jungle', 'old skool', 'oldskool', 'live', 'rave', 'techno', 'house', 'drum & bass']);
const isNotEvent = (n) => NOT_EVENTS.has(n.toLowerCase()) || knownNames.has(n.toLowerCase()) || /\b(?:fm|radio|b2b)\b/i.test(n) || /^(?:uk rave (?:mix)?tapes|rave library online|rave ?downloads|rave preservation|rave archive|175bpm|golden era|media timeline|t saturday night)\b/i.test(n) || /^(?:warehouse|bagleys?|the leisurebowl|sanctuary|planet|retro|code|void)$/i.test(n) || /^(?:dj|mc)\b/i.test(n) || /\s&\s(?:steal|def)\b/i.test(n);
// Other ways of writing a night, words that are no night, and radio shows (data/nights.json).
const written = readJson('data/nights.json', { not: [], shows: [], same: {} });
const lower = (list) => new Set(list.map((n) => n.toLowerCase()));
const noNight = lower(written.not), shows = lower(written.shows), onRadio = lower(written.radio || []), shared = lower(written.shared || []);
const LANDS = new Set('usa us uk england scotland wales ireland northern britain germany deutschland france spain espana italy italia belgium holland netherlands poland polska japan canada australia austria switzerland brazil brasil argentina mexico portugal greece hungary romania bulgaria serbia croatia slovenia slovakia czech republic russia ukraine sweden norway denmark finland turkey israel lebanon united states kingdom europe nyc la'.split(' '));
const letterwords = (c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const townOf = new Map(Object.entries(written.towns || {}).flatMap(([to, list]) => [to, ...list].map((n) => [n.toLowerCase(), to])));
const townWords = new Set([...Object.entries(written.towns || {}).flatMap(([to, list]) => [to, ...list.filter((n) => !/ /.test(n))]), ...(written.othertowns || [])].flatMap(letterwords).filter((w) => w.length > 2));
{
  const often = new Map(), known = new Map(), key = (c) => letterwords(c).join(' '), land = (c) => letterwords(c).every((w) => LANDS.has(w));
  for (const s of sets) if (s.city && !/\d/.test(s.city)) often.set(s.city, (often.get(s.city) || 0) + 1);
  for (const [c, n] of often) if (n >= 25 && letterwords(c).length < 3) for (const w of letterwords(c)) if (w.length > 3) townWords.add(w);
  // "Dj Rush @ Amnesia,Ibiza 2001" says which town after all.
  for (const c of written.othertowns || []) known.set(key(c), c);
  for (const [c, n] of often) if (n >= 10) known.set(key(c), c);
  for (const [n, to] of townOf) if (to) known.set(key(n), to);
  let n = 0;
  for (const s of sets) if (!s.city) {
    const after = /(?:@|\b(?:live|recorded) (?:at|in|from)\b|\bat\b)(.*)$/i.exec(s.title)?.[1]; if (!after) continue;
    for (const bit of after.split(/[,()[\]|/]|\s[-–—]\s/).slice(1)) { const c = known.get(key(bit.replace(/^\s*(?:in|near)\s+/i, '').replace(/\s*\b\d.*$/, ''))); if (c && !land(c)) { s.city = c; n++; break; } }
  }
  log(`  ${n} titles give the town after the name of the club`);
}
const sameNight = new Map(Object.entries(written.same).flatMap(([to, list]) => [to, ...list].map((n) => [n.toLowerCase(), to])));
const tidyNight = (n) => {
  n = n.replace(/[~\s([/]+$/, '').replace(/\.mp3$/i, '').replace(/^['"‘“]+|['"’”]+$/g, '').replace(/\s+(?:on|at|in|with|and|by)$/i, '').trim();
  if (/[)\]]$/.test(n) && !/[([]/.test(n)) n = n.slice(0, -1).trim(); // "... Belgium)"
  n = (/^([^,]{3,}),(?=\S)/.exec(n) || [n, n])[1].trim(); // "Twilo,NYC"
  n = n.replace(/(?:\s+part\s*\d+)?\s+(?:side[ -]?[ab]|[ab][ -]?side)$/i, '').trim() || n; // "Stomp The Club Bside", "Neue Heimat Prag Part 2 Aside"
  const day = /^(.*\S)\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day$/i.exec(n); // "Live at the Royalty Saturday 19th January 1980"
  return day && !/^(?:ruby|blue|black|tfi|t\.?f\.?i\.?|good|fat|super|happy|love|funky|easter|bloody|manic|disco|techno|taboo|casual|every|first|last|the|club|.*\d(?:st|nd|rd|th)|.*it'?s)$/i.test(day[1]) ? day[1] : n;
};
const billed = new Map(); // somebody on other people's bills is a person, not a night
for (const s of sets) if (!s.autoName && s.confidence) for (const d of s.djs) billed.set(d.toLowerCase(), (billed.get(d.toLowerCase()) || 0) + 1);
const asNight = new Map(); // unless far more titles have it as the night: "Chocolate" and "Lush" are clubs
for (const s of sets) if (s.autoName) { const k = tidyNight(s.autoName).toLowerCase(); asNight.set(k, (asNight.get(k) || 0) + 1); }
const somebody = (low) => billed.get(low) >= 4 && billed.get(low) >= (asNight.get(low) || 0) / 4;
const listed = new Map(parser.events.map((e) => [e.id, e])), says = (list, s) => (list || []).some((re) => re.test(s.title));
const notThat = (id, s) => { const e = listed.get(id); return Boolean(e) && (says(e.nots, s) || says(e.elses, s)); }; // the title says it is not that night
for (const s of sets) if (s.elsewhere) { s.given = placeIn(s.title) || s.autoName || null; s.edition ||= s.given; s.events = ['other']; s.autoName = null; }
for (const s of sets) if (s.autoName) {
  s.autoName = tidyNight(s.autoName);
  // "Utopia" in Toronto isn't "Utopia" in Bradford.
  if (shared.has(s.autoName.toLowerCase()) && s.city) { const c = townOf.get(s.city.toLowerCase()) ?? s.city; if (c && !/\d/.test(c) && !letterwords(c).every((w) => LANDS.has(w))) s.autoName += ', ' + c; }
  const low = s.autoName.toLowerCase(), to = sameNight.get(low);
  if (shows.has(low) && !SOMEWHERE.test(s.title)) s.gone = true;
  else if (to?.startsWith('=')) { if (notThat(to.slice(1), s)) s.autoDrop = true; else { s.events[0] = to.slice(1); s.autoName = null; } }
  else if (!s.autoName || noNight.has(low) || (somebody(low) && !sameNight.has(low))) { s.autoName = ' '; s.autoDrop = true; }
  else { if (to) s.autoName = to; if (!onRadio.has(s.autoName.toLowerCase()) && isNotEvent(s.autoName)) s.autoDrop = true; }
}
// Towns turn up in several languages, with the country tacked on, or as the name of a club.
{
  const plain = (c) => c.normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/ø/g, 'o').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const known = new Map(Object.entries(written.towns || {}).flatMap(([to, list]) => [to, ...list].map((n) => [plain(n), to])));
  const COUNTRY = /(?<=\p{L}{3})[\s,-]+(?:belgium|germany|netherlands|holland|spain|italy|france|austria|switzerland|poland|ireland|scotland|england|uk|usa|canada|australia|japan)$/iu;
  const CLUB = /academy|palace|\brex\b|warehouse|\bdock\b|\bspace\b|gashouder$|westfalen|pydna|amnesia|pacha|ushuaia/i;
  const spelt = new Map();
  for (const s of sets) if (s.city) {
    const was = s.city, c = /\d{4}/.test(was) ? '' : /^northern /i.test(was) ? was : was.replace(COUNTRY, ''), k = plain(c), to = known.get(k);
    if (to !== undefined && CLUB.test(c)) s.venue ||= c;
    s.city = to ?? c;
    if (to === undefined && k) { const m = spelt.get(k) || spelt.set(k, new Map()).get(k); m.set(c, (m.get(c) || 0) + 1); }
  }
  for (const [k, m] of spelt) { const best = [...m].sort((x, y) => y[1] - x[1])[0][0]; spelt.set(k, best.length > 3 && best === best.toUpperCase() ? best[0] + best.slice(1).toLowerCase() : best); }
  for (const s of sets) if (s.city) s.city = spelt.get(plain(s.city)) || s.city;
}
{ let at = 0; for (const s of sets) if (!s.gone) sets[at++] = s; stats.radio = (stats.radio || 0) + sets.length - at; sets.length = at; }
{
  const tally = new Map();
  for (const s of sets) if (s.autoName && !s.autoDrop) { const k = s.autoName.toLowerCase(); tally.set(k, (tally.get(k) || 0) + 1); }
  const curated = parser.events.filter((e) => !e.auto && !e.exact && e.id !== 'other').map((e) => ({ id: e.id, name: e.name.toLowerCase(), alsos: e.alsos || [] }));
  const bases = [...tally.entries()].filter(([k, n]) => n >= 8 && k.length >= 4).map(([k]) => k).sort((x, y) => x.length - y.length);
  for (const s of sets) if (s.autoName && !s.autoDrop) {
    const low = s.autoName.toLowerCase();
    const cur = curated.find((c) => c.name.length >= 5 && low.startsWith(c.name + ' ') && (c.name.includes(' ') || EDITION.test(low.slice(c.name.length + 1)) || c.alsos.some((re) => re.test(low.slice(c.name.length + 1)))) && !notThat(c.id, s)); // "Sunrise 1989", never "Sunrise Festival"
    // A one-word name only takes in "Tunnel 5th Birthday", never "Tunnel Vision", and nothing that is a regular night itself.
    // "Herbal Tea Party Manchester" is Herbal Tea Party with its town tacked on, however often it is written so.
    const inTown = cur ? null : bases.find((b) => b !== low && b.includes(' ') && !/^(?:the|club) \S+$/.test(b) && !shared.has(b) && low.startsWith(b + ' ') && ((w) => w.length && w.every((x) => townWords.has(x) || LANDS.has(x)))(letterwords(low.slice(b.length + 1)).filter((x) => !/^(?:in|at|the|of|festival)$/.test(x))));
    const base = inTown || cur || tally.get(low) >= 8 ? inTown || null : bases.find((b) => b !== low && low.startsWith(b + ' ') && (b.includes(' ') || EDITION.test(low.slice(b.length + 1))));
    if (!cur && !base) { s.events[0] = 'a-' + autoKey(s.autoName); continue; }
    const cut = (cur ? cur.name : base).length;
    const rest = s.autoName.slice(cut).replace(/^[\s:/&-]+/, '').trim();
    if (rest && !s.edition && !inTown) s.edition = rest;
    if (cur) { s.events[0] = cur.id; s.autoName = null; }
    else { s.autoName = s.autoName.slice(0, cut); s.events[0] = 'a-' + autoKey(s.autoName); }
  }
}
const autoCount = new Map();
for (const s of sets) if (s.autoName && !s.autoDrop) {
  const id = s.events[0];
  if (!autoCount.has(id)) autoCount.set(id, new Map());
  const names = autoCount.get(id); names.set(s.autoName, (names.get(s.autoName) || 0) + 1);
}
const autoEvents = [];
const tidy = (n) => (n === n.toUpperCase() && n.length > 4 ? n.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : n);
for (const [id, names] of autoCount) {
  const total = [...names.values()].reduce((a, b) => a + b, 0);
  if (total < 8) continue;
  const name = tidy([...names.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  const h = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  autoEvents.push({ id, name, colors: PALETTE[h % PALETTE.length], n: total, ...(onRadio.has(name.toLowerCase()) ? { group: 'radio' } : {}) });
}
const kept = new Set(autoEvents.map((e) => e.id));
for (const s of sets) if (s.autoName && (s.autoDrop || !kept.has(s.events[0]))) {
  s.events = ['other'];
  if (s.autoName.trim()) s.edition = s.edition ? `${tidy(s.autoName)}: ${s.edition}` : tidy(s.autoName);
}
// "Somebody @ Kindergarten" that a rave's own rules turned away can still be from a night we know by that name.
for (const s of sets) if (s.elsewhere && s.given && s.events[0] === 'other') {
  let n = tidyNight(s.given); const c = s.city && shared.has(n.toLowerCase()) ? townOf.get(s.city.toLowerCase()) ?? s.city : ''; if (c) n += ', ' + c;
  const to = sameNight.get(n.toLowerCase()), id = 'a-' + autoKey(to || n); if (to?.startsWith('=') || !kept.has(id) || noNight.has(n.toLowerCase())) continue;
  s.events = [id]; if (s.edition === s.given) s.edition = null; stats.placedElsewhere = (stats.placedElsewhere || 0) + 1;
}
// A regular night whose name is two words or more counts wherever it stands in a title, not only after an "@": "Oscar Mulero - Live - Space of Sound 1998".
{
  const plain = (t) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), loose = lower(written.loose || []), named = new Map();
  for (const e of autoEvents) { const p = plain(e.name); if (p.length >= 10 && p.split(' ').filter((w) => w.length > 1).length >= 2 && !/^the \S+$/.test(p) && !loose.has(e.name.toLowerCase())) named.set(p, e); }
  const any = new RegExp(`(?:^| )(${[...named.keys()].sort((a, b) => b.length - a.length).join('|')})(?= |$)`); let n = 0;
  if (named.size) for (const s of sets) if (s.events[0] === 'other' && !s.elsewhere && (s.djs.length || s.mcs.length)) {
    const m = any.exec(plain(s.title)); if (!m) continue;
    const e = named.get(m[1]); s.events = [e.id]; e.n++; n++;
    if (s.edition) s.edition = s.edition.split(/:\s+/).filter((x) => { const p = plain(x); return !(p.startsWith(m[1]) || (p.length > 4 && plain(e.name).startsWith(p))); }).join(': ') || null; // "Definition of Techno: Tor 3"
    s.djs = s.djs.filter((d) => plain(d) !== m[1]);
  }
  log(`  ${n} more sets name one of the regular nights`);
}
autoEvents.sort((a, b) => b.n - a.n);
autoEvents.push({ id: 'other', name: 'Other nights', colors: ['#7A5CFF', '#3F8CFF'] });

// Dates that can be read two ways, and dates that can't be right.
{
  const { turned, mended, sold, undated } = settle(sets);
  for (const s of sets) { if (s.notYet) s.confidence = 0; for (const k of ['notYet', 'dateHow', 'dateOther', 'dateAt', 'dateSure', 'dateSaid', 'dateHabit']) delete s[k]; }
  log(`  turned round ${turned} dates and mended ${mended}. ${sold} went up before the night they name, and ${undated} more have a date that can't be right`);
}

// Clubs, radio shows and games that only share a name with one of our raves.
{
  const { moved, unsure } = namesakes(sets, parser.events);
  log(`  ${moved + unsure} only shared a name with a rave (${moved} are now under the name they give, ${unsure} are marked unsure)`);
}

// A tape that only says who played and when ("DJ 007 10-11-1995 SIDE A") takes its night from another copy of the same tape, or
// from the one night we have on that date with the same people on it.
{
  const bare = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const nightsOn = new Map(), copies = new Map();
  for (const s of sets) if (s.events[0] !== 'other' && !s.events[0].startsWith('a-') && s.confidence > 0 && s.djs.length) {
    const by = bare(s.uploader); if (!copies.has(by)) copies.set(by, []); copies.get(by).push([bare(s.title), s]);
    if (s.date?.length !== 10) continue;
    if (!nightsOn.has(s.date)) nightsOn.set(s.date, new Map());
    const on = nightsOn.get(s.date), id = s.events[0]; if (!on.has(id)) on.set(id, { djs: new Set(), mcs: new Set(), tapes: [] });
    const n = on.get(id); s.djs.forEach((d) => n.djs.add(d)); s.mcs.forEach((m) => n.mcs.add(m)); n.tapes.push(s);
  }
  const nameOf = new Map(parser.events.map((e) => [e.id, e.name]));
  stats.named = 0;
  for (const s of sets) if (s.events[0] === 'other' && s.djs.length) {
    const t = bare(s.title), near = (o, by) => s.duration && o.duration && Math.abs(s.duration - o.duration) <= by;
    // The same person's other account, with the night on the front: "DIZSTRUXSHON - DJ 007 10-11-1995 SIDE A".
    let from = t.length >= 14 && copies.get(bare(s.uploader))?.find(([x, o]) => x.length > t.length && x.endsWith(t) && (near(o, 90) || !s.duration || !o.duration))?.[1];
    const on = !from && s.date?.length === 10 && nightsOn.get(s.date);
    if (on) {
      const has = (n) => s.djs.filter((d) => n.djs.has(d)).length, micOn = (n) => s.mcs.filter((m) => n.mcs.has(m)).length;
      const fits = [...on.values()].filter((n) => has(n) && (!s.mcs.length || !n.mcs.size || micOn(n)));
      from = fits.flatMap((n) => n.tapes).find((o) => near(o, 4) && o.djs.some((d) => s.djs.includes(d)));
      // With no twin it has to be the only night that fits, the title must not name somewhere else, and on New Year's Eve, when
      // everybody plays three places, two of the names have to be right.
      const busy = /-(?:12-(?:2[4-7]|31)|01-01)$/.test(s.date);
      if (!from && !s.edition && !s.venue && fits.length === 1 && (!busy || has(fits[0]) + micOn(fits[0]) >= 2) && !saysElse(s, fits[0], nameOf.get(fits[0].tapes[0].events[0]))) from = fits[0].tapes.find((o) => o.djs.some((d) => s.djs.includes(d))) || fits[0].tapes[0];
    }
    if (!from) continue;
    s.events = [...from.events]; s.edition ||= from.edition; s.city ||= from.city; s.venue ||= from.venue; if (!s.genres.length) s.genres = from.genres;
    s.confidence = Math.max(s.confidence, 1); stats.named++;
  }
  log(`  gave ${stats.named} tapes the night they came from`);
}

// The same person on the same day with more than that in common is the same night, whatever each uploader calls it.
{
  const names = new Map([...parser.events, ...autoEvents].map((e) => [e.id, e.name]));
  const weak = new Set([...townWords].filter((w) => w.length > 3)), moved = sameDay(sets, (id) => names.get(id), weak, notThat);
  const left = new Map(); for (const s of sets) left.set(s.events[0], (left.get(s.events[0]) || 0) + 1);
  for (let i = autoEvents.length - 1; i >= 0; i--) if (autoEvents[i].id !== 'other' && !left.get(autoEvents[i].id)) autoEvents.splice(i, 1);
  log(`  ${moved.length} more were the same person on the same day at a night we have`);
}

// Nights that go by a number or a name of their own. Where the people who date "Dreamscape 8" or "Helter Skelter, Human Nature" all give
// the same day, the tapes without a date get it too. A name used every year ("Easter Special") gives a different day each time, so it doesn't count.
{
  const plain = (t) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
  const nightOf = (s) => { const n = /^(\d{1,3})(?=:|$)/.exec(s.edition || '')?.[1], k = n ? '#' + +n : plain(s.edition || ''); return s.events[0] !== 'other' && (n || k.length >= 4) ? s.events[0] + '|' + k : ''; };
  // The days we have looked up ourselves (data/events.json, "days"): a number has one day, or two when that number was two nights in two
  // towns. "slips" are wrong days that somebody typed: "Dreamscape 23, 03.11.96" was the 30th.
  const lookedUp = new Map(eventsDoc.events.filter((e) => e.days || e.slips).map((e) => { const by = new Map(); for (const [n, d] of Object.entries(e.days || {})) for (const x of [].concat(d)) by.set(x, by.has(x) ? '' : n); return [e.id, { days: e.days || {}, slips: e.slips || {}, by }]; }));
  const numberOf = (s) => /^(\d{1,3})(?=:|$)/.exec(s.edition || '')?.[1] || '', renumber = (s, n) => { s.edition = [n, (s.edition || '').replace(/^(?:event\s+)?\d{1,3}(?::\s*|$)/i, '')].filter(Boolean).join(': ') || null; }, onDay = (s, day) => { s.date = day || null; s.year = +day.slice(0, 4) || null; stats.lookedUp = (stats.lookedUp || 0) + 1; }; // "" is a day that was only the day of the upload
  // "Dj Hixxy @ HTID Event 8", "Darren Styles @ HTiD 23.": the number stands straight after the night.
  const COUNT = /^\s*\(?(?:(?:event|no\.?|number|edition)\s*)?#?(\d{1,2})\b(?!\s*(?:[./:-]\s*\d|(?:st|nd|rd|th)\b|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|years?|hours?|min|bpm|am\b|pm\b|cd|part|k\b)))/i;
  const counted = (s) => { for (const r of spots.get(s.events[0])?.res || []) { r.lastIndex = 0; const m = r.exec(s.title); if (m) return COUNT.exec(s.title.slice(m.index + m[0].length))?.[1] || ''; } return ''; };
  const people = new Map(), sheet = (s, day) => people.get(s.events[0] + day) || people.set(s.events[0] + day, new Set()).get(s.events[0] + day), names = (s) => [...s.djs, ...s.mcs].map((n) => plain(n).replace(/ /g, ''));
  for (const s of sets) {
    const e = lookedUp.get(s.events[0]); if (!e || s.date?.length !== 10) continue;
    if (e.slips[s.date] !== undefined) onDay(s, e.slips[s.date]); if (!s.date) continue;
    const n = numberOf(s), days = [].concat(e.days[+n] || []), right = e.by.get(s.date);
    if (right) { if (right !== n) renumber(s, right); } else if (days.length && !days.includes(s.date)) {
      const [y, m, d] = s.date.split('-'), near = days.find((x) => { const [Y, M, D] = x.split('-'); return (y === Y) + (m === M) + (d === D) === 2; }); if (near) onDay(s, near); else renumber(s, '');
    }
    for (const who of names(s)) sheet(s, s.date).add(who);
  }
  for (const s of sets) {
    const e = lookedUp.get(s.events[0]); if (!e || s.date?.length === 10) continue;
    const no = numberOf(s) || counted(s), days = [].concat(e.days[+no] || []); if (!days.length || (s.year && Math.abs(s.year - +days[0].slice(0, 4)) > 1)) continue;
    const on = days.length < 2 ? days : days.filter((x) => names(s).some((who) => sheet(s, x).has(who) && days.every((o) => o === x || !sheet(s, o).has(who)))); if (on.length === 1) { onDay(s, on[0]); if (!numberOf(s)) renumber(s, String(+no)); }
  }
  const told = new Map();
  for (const s of sets) if (s.date?.length === 10 && s.edition) {
    const k = nightOf(s); if (!k) continue;
    const t = told.get(k) || told.set(k, { all: 0, days: new Map() }).get(k), d = t.days.get(s.date) || t.days.set(s.date, { n: 0, by: new Set() }).get(s.date);
    t.all++; d.n++; d.by.add(s.uploader.toLowerCase());
  }
  stats.dated = 0;
  for (const s of sets) if (s.date?.length !== 10 && s.edition) {
    const t = told.get(nightOf(s)); if (!t || t.all < 4) continue;
    const [day, d] = [...t.days].sort((x, y) => y[1].n - x[1].n)[0];
    if (d.n < t.all * 0.9 || !day.startsWith(s.date || (s.year ? String(s.year) : ''))) continue;
    if (d.by.size < 2 && (t.days.size > 1 || +numberOf(s) === +day.slice(2, 4) || !(/-(?:12-31|01-01)$/.test(day) || [0, 5, 6].includes(new Date(day + 'T12:00Z').getUTCDay())))) continue; // one uploader's word is enough for a weekend
    s.date = day; s.year = +day.slice(0, 4); stats.dated++;
  }
  log(`  gave ${stats.dated} tapes the date of their night, and ${stats.lookedUp || 0} the one we looked up`);
}

// A town that only came with the night goes again when the set turns out to be from somewhere else: "Techno The Eclipse (De Mol Lier)" isn't Coventry.
const homes = new Map(parser.events.map((e) => [e.id, e.city || null]));
const leaveTown = () => { for (const s of sets) if (s.cityFrom && !s.events.includes(s.cityFrom)) { s.city = homes.get(s.events[0]) || null; s.cityFrom = s.city ? s.events[0] : ''; } };
leaveTown();

// Titles mention the hall in passing, in all sorts of ways, if at all. The halls we know are written one way (data/nights.json), and
// one tape that says where a night was tells us about all the others.
{
  const halls = [...Object.entries(written.venues || {}).map(([name, says]) => ({ name, says, north: true })), ...Object.entries(written.halls || {}).map(([name, x]) => ({ name, ...x }))]
    .map((h) => ({ ...h, place: h.name.split(/, (?=[^,]*$)/), says: new RegExp(h.says || '^$', 'i'), near: h.near && new RegExp(h.near, 'i'), at: new Set((h.at || []).flatMap((x) => written[x] || [x])) }));
  const north = new Set(parser.events.filter((e) => e.group === 'yorkshire' || e.group === 'northeast').map((e) => e.id)), notHall = new RegExp(written.nothalls || '^$', 'i');
  const night = (s) => (s.date?.length === 10 && s.events[0] !== 'other' ? s.events[0] + s.date : '');
  // Towns, so "Lakota Bristol", "The Rocket, London" and plain "Luton" can be told apart from the hall itself.
  const plain = (c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const towns = new Map([...Object.entries(written.towns || {}), ...(written.othertowns || []).map((t) => [t, []])].flatMap(([to, list]) => (to ? [to, ...list.filter((n) => !/ /.test(n))].map((n) => [plain(n), to]) : []))), often = new Map(), wrote = new Map();
  for (const s of sets) { if (s.city) often.set(s.city, (often.get(s.city) || 0) + 1); if (s.venue) wrote.set(s.venue, (wrote.get(s.venue) || 0) + 1); }
  const land = (t) => plain(t).split(' ').every((w) => LANDS.has(w));
  for (const [c, n] of often) if (n >= 10 && !towns.has(plain(c)) && !land(c)) towns.set(plain(c), c);
  // "Cream Amnesia Ibiza" wasn't in Liverpool: the night's own town only stands when the title gives no other.
  const elsewhere = away({ towns, home: homes, match: parser.events, stays: written.stays, lands: land, countries: written.lands }); stats.away = 0;
  for (const s of sets) if (s.cityFrom) { const to = elsewhere(s), abroad = to ? '' : elsewhere.abroad(s); if (to || abroad) { s.city = to || abroad; s.cityFrom = ''; s.abroad = Boolean(abroad); stats.away++; } }
  // One title says "Desire - MS Connexion, Mannheim - 18.8.01", and the rest of the tapes from that night only "Desire 18.8.01".
  {
    const gave = new Map(), key = (s) => s.events[0] + '|' + s.date;
    for (const s of sets) if (s.date?.length === 10 && homes.get(s.events[0])) { const g = gave.get(key(s)) || gave.set(key(s), { all: 0, home: 0, to: new Map() }).get(key(s)), own = homes.get(s.events[0]); g.all++; if (plain(s.title).includes(plain(own))) g.home++; else if (!s.cityFrom && s.city && s.city !== own && (s.abroad || !land(s.city))) g.to.set(s.city, (g.to.get(s.city) || 0) + 1); }
    for (const s of sets) if (s.cityFrom && s.date?.length === 10) { const g = gave.get(key(s)); if (!g || g.home || g.to.size !== 1) continue; const [[to, n]] = g.to; if (n < 2 && n / g.all < 0.3) continue; s.city = to; s.cityFrom = ''; stats.away++; }
  }
  log(`  put ${stats.away} nights on tour in the town they were in`);
  // "England v Scotland" and "United States of Hardcore" say nothing about where it was, and a country is no town.
  for (const s of sets) if (!s.abroad && (/^(?:England|UK|United Kingdom|Great Britain)$/.test(s.city || '') || (s.city === 'United States' && /united states of/i.test(s.title)) || (/^(?:Scotland|Wales|Ireland)$/.test(s.city || '') && homes.get(s.events[0])))) { s.city = homes.get(s.events[0]) || null; s.cityFrom = s.city ? s.events[0] : ''; }
  const LOOSE = /^(?:the|an?|at|in|near|from|live|live (?:in|at|from)|club|city|north|south|east|west|new|old|greater|central|festival|party|rave|carnival|university|summer|winter)$/i;
  const COLOUR = /^(?:(?:friday|saturday|sunday) )?(blue|black|red|white|magenta|yellow|gold|silver|uv|purple|brown|indigo|green|orange|pink)$/i;
  const at = new Map();
  for (const s of sets) {
    const said = [s.title, s.venue, s.city].join(' | '), up = north.has(s.events[0]); let m, to;
    if (s.venue) {
      let v = s.venue.trim();
      if ((m = /^(.{4,}?)\s+-\s+(.{2,60}?)(?:\s+set)?$/i.exec(v)) && (/ set$/i.test(v) || wrote.get(m[1]) >= 3)) { v = m[1]; s.arena ||= m[2]; } // "Sanctuary Music Arena, Milton Keynes - Technodrome Set"
      if (s.events[0] === 'defqon-1' && (m = COLOUR.exec(v))) { s.arena ||= m[1] + ' stage'; v = ''; }
      if (notHall.test(v)) v = '';
      if ((m = /^(.{3,}?),\s*([^,]+)$/.exec(v)) && land(m[2])) v = m[1]; // "Newport, Wales"
      if ((to = towns.get(plain(v)))) { s.city = to; v = ''; }
      else if ((m = /^(.{3,}?),\s*([^,]+?)(?:,\s*[^,]+)?$/.exec(v)) && (to = towns.get(plain(m[2])))) { s.city = to; v = m[1]; }
      else if ((m = /^(.*\S)\s+(\S+)$/.exec(v)) && !LOOSE.test(m[1]) && /^\p{Lu}/u.test(m[2]) && (to = towns.get(plain(m[2])))) { s.city = to; v = m[1]; }
      s.venue = v || null;
    }
    // twin: there was a hall of that name in another town as well. until: the last year there was anything on.
    const hall = halls.find((h) => (!h.north || up) && (!h.until || !s.year || s.year <= h.until) && (h.says.test(said) ? !(h.twin && elsewhere.clash(s, h.place[1])) : h.near && h.at.has(s.events[0]) && h.near.test(said) && !elsewhere.clash(s, h.place[1])));
    if (hall) { [s.venue, s.city] = hall.place; s.hall = 1; }
    const n = night(s); if (!n || !s.venue) continue;
    const list = at.get(n) || at.set(n, new Map()).get(n), k = s.venue + '|' + (s.city || ''), x = list.get(k) || list.set(k, { n: 0, by: new Set(), hall: s.hall }).get(k);
    x.n++; x.by.add(s.uploader.toLowerCase());
  }
  stats.placed = 0;
  for (const s of sets) if (!s.venue && at.has(night(s))) { // the title comes first: "Progress 2nd Birthday @ The Wherehouse, Derby" is in Derby, though others have it in Mansfield
    // The place most people give, with more weight to a hall we know. With only one person's word for a hall we don't, he has to have said it twice.
    const worth = (x) => (x.hall ? x.n * 3 + 1 : x.n);
    const [best, x] = [...at.get(night(s))].sort((p, q) => worth(q[1]) - worth(p[1]))[0];
    if (!(x.hall || x.by.size > 1 || x.n > 1)) continue;
    const [venue, city] = best.split('|'); if (elsewhere.clash(s, city)) continue;
    s.venue = venue; s.city = city || s.city; stats.placed++;
  }
  log(`  gave ${stats.placed} tapes the hall their night was in`);
  stats.towned = 0;
  for (const s of sets) if (!s.city) { const from = /@|\b(?:live|recorded|set) (?:at|in|from)\b|\bat\b|\bin\b(?! the\b)/i.exec(s.title), to = from && elsewhere.town(s, from.index + from[0].length); if (to) { s.city = to; stats.towned++; } }
  // "Chris Liebing @ Distillery 7.7.2001" at the Distillery Leipzig: a club that carries its town in its name is there for all its tapes.
  const named = new Map(); for (const e of autoEvents) { const w = plain(e.name).split(' '); for (const k of [3, 2, 1]) { const to = w.length > k && towns.get(w.slice(-k).join(' ')); if (to && !land(to)) { named.set(e.id, { to, n: 0, of: 0 }); break; } } }
  for (const s of sets) { const x = s.city && named.get(s.events[0]); if (x) { x.of++; if (s.city === x.to) x.n++; } }
  for (const s of sets) { const x = !s.city && named.get(s.events[0]); if (x && x.n >= 4 && x.n >= x.of * 0.9) { s.city = x.to; stats.towned++; } }
  log(`  and ${stats.towned} the town their title gives`);
}

// A radio show or podcast that shares an event's name ("Helter Skelter - A Good Laugh", "After Dark
// with ...") arrives as dozens of uploads from one account. For events whose name is an everyday
// phrase, an account we don't already trust is dropped for that event when almost none of its
// uploads name a DJ or MC we know or carry a year from the rave years.
{
  const guarded = new Set(parser.events.filter((e) => (e.ambiguous || e.common) && !['house', 'festival'].includes(e.group)).map((e) => e.id));
  const groups = new Map();
  for (const s of sets) {
    if (s.platform !== 'mixcloud' || s.trusted || s.events.length !== 1 || !guarded.has(s.events[0]) || keepAll.has(s.uploader.toLowerCase())) continue;
    const k = s.uploader.toLowerCase() + '|' + s.events[0];
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  const shows = new Set();
  for (const group of groups.values()) {
    if (group.length < 15) continue;
    const named = group.filter((s) => [...s.djs, ...s.mcs].some((n) => knownNames.has(n.toLowerCase()))).length / group.length;
    const era = group.filter((s) => s.year >= 1988 && s.year <= 2012).length / group.length;
    // "PCP @ Balmoral 13-07-2012": a resident nobody has on a list yet, and still a night out.
    const out = group.filter((s) => s.date?.length === 10 && /@|\blive (?:at|from|in)\b|\bp\d\b/i.test(s.title)).length / group.length;
    if (named < 0.1 && era < 0.1 && out < 0.5) { for (const s of group) shows.add(s); log(`  left out ${group.length} uploads by ${group[0].uploader} (reads as a show, not ${group[0].events[0]})`); }
  }
  if (shows.size) { for (let i = sets.length - 1; i >= 0; i--) if (shows.has(sets[i])) sets.splice(i, 1); stats.shows = shows.size; }
}

// "Wigan Pier Dream Splash Vol 4 Side A" says neither when it was nor who played. From somebody whose uploads are nearly all
// good rave sets that is still a fair bet, so it is shown.
{
  const by = new Map();
  const who = (s) => s.platform + '|' + s.uploader.toLowerCase();
  for (const s of sets) { const u = by.get(who(s)) || by.set(who(s), { good: 0, fair: 0, all: 0 }).get(who(s)); u.all++; if (s.confidence === 2) u.good++; if (s.confidence) u.fair++; }
  for (const s of sets) if (s.confidence === 0 && !s.weak && s.uploader) { const u = by.get(who(s)); if (u.good >= 20 && u.fair >= u.all * 0.7) { s.confidence = 1; stats.vouched = (stats.vouched || 0) + 1; } }
  // The same goes for a tape that names a night the same person has already put others up from ("NEW MONKEY HALLOWEEN 06 PART 1 OF 4"), for one from
  // a northern night with somebody on it who played there all the time, and for one whose day we have from other people. Mixes made at home don't count.
  const OWN_MIX = /\b(?:classics?(?! (?:night|party))|tunes?|bangers?|anthems?|(?:re-?)?mix(?:es)?|style|tribute|lock ?down|live ?stream(?:ed|s)?|quarantine|warm ?-?up|facebook|tik ?tok|podcast|radio|show|sessions?|promo\w*|jam|sampler|random|imagined|years of|vinyl set|cheese|rewind|mess|now that'?s what|what i call|records?|recordings?|ep|e\.p\.?|dvd \d|master ?mix|unboxing|playthrough|soundtrack|melodica|crossovers|era|page|group|the first taste|made in heaven|world techno tribe)\b/i;
  const group = new Map(eventsDoc.events.map((e) => [e.id, e.group])), core = new Set(eventsDoc.events.filter((e) => e.core || e.group === 'northeast' || e.group === 'yorkshire').map((e) => e.id)), rave = (id) => ['hardcore', 'early', 'northeast', 'yorkshire'].includes(group.get(id));
  const theirs = new Map(), dated = new Map(), regulars = new Map(), days = new Map(), more = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const s of sets) if (s.confidence > 0) for (const id of s.events) if (rave(id)) {
    more(theirs, who(s) + '|' + id); if (s.date?.length === 10) { more(days, id + '|' + s.date); if (s.year <= 2012) more(dated, who(s)); }
    if (core.has(id)) for (const n of [...s.djs, ...s.mcs]) more(regulars, id + '|' + n.toLowerCase());
  }
  for (const s of sets) if (s.confidence === 0 && !OWN_MIX.test(s.title) && !(s.year && s.duration && s.duration < 600)) {
    const u = by.get(who(s)), ids = s.events.filter(rave); if (!ids.length) continue;
    const collects = s.uploader && dated.get(who(s)) >= 20 && u.fair >= u.all * 0.7 && ids.some((id) => theirs.get(who(s) + '|' + id) >= (s.weak ? 5 : 1));
    const played = ids.some((id) => core.has(id) && [...s.djs, ...s.mcs].some((n) => regulars.get(id + '|' + n.toLowerCase()) >= 5));
    const known = !s.weak && s.date?.length === 10 && ids.some((id) => core.has(id) && days.get(id + '|' + s.date) >= 2);
    if (collects || played || known) { s.confidence = 1; stats.vouched2 = (stats.vouched2 || 0) + 1; }
  }
  stats.vouched3 = vouch(sets, { events: parser.events, known: knownNames, ownMix: OWN_MIX, believed });
  log(`  let ${stats.vouched3} more tapes out of hiding: a regular of that night, a day we know, or somebody who only posts such tapes`);
}

// "Carat 12-02-1995 DJ Philip A" beside "Carat 12-02-1995 DJ Philip B" is two sides of one tape, not two people.
{
  const ends = (s) => { const m = /^(.*\S)[\s_-]+([ab])$/i.exec(s.title.trim()); return m && [s.platform + '|' + s.uploader + '|' + m[1].toLowerCase(), m[2].toUpperCase(), m[1].toLowerCase()]; };
  const tapes = new Map();
  for (const s of sets) { const e = ends(s); if (e) { if (!tapes.has(e[0])) tapes.set(e[0], new Set()); tapes.get(e[0]).add(e[1]); } }
  for (const s of sets) {
    const e = ends(s); if (!e || tapes.get(e[0]).size < 2) continue;
    const side = (n) => n.length > 4 && n.toUpperCase().endsWith(' ' + e[1]) && e[2].endsWith(n.slice(0, -2).toLowerCase()); // but not the B of Eric B
    for (const role of ['djs', 'mcs']) s[role] = [...new Set(s[role].map((n) => (side(n) ? n.slice(0, -2) : n)))];
    if (!s.part) s.part = 'Side ' + e[1]; stats.sides = (stats.sides || 0) + 1;
  }
  // The same in the middle of a title: "NEXUS A @ Mashed" and "NEXUS B @ Mashed", "Ramsey & Fen C" and "Ramsey & Fen D".
  const said = (s, t) => s.platform + '|' + s.uploader + '|' + t, all = new Set(sets.map((s) => said(s, s.title.toLowerCase())));
  for (const s of sets) for (const role of ['djs', 'mcs']) if (s[role].some((n) => /^.{3,} [A-H]$/.test(n))) {
    const t = s.title.toLowerCase(), now = s[role].map((n) => {
      const at = /^.{3,} [A-H]$/.test(n) ? t.indexOf(n.toLowerCase()) : -1; if (at < 0) return n;
      const end = at + n.length - 1; return !/[\p{L}\p{N}]/u.test(t[end + 1] || '') && [...'abcdefgh'].some((l) => l !== t[end] && all.has(said(s, t.slice(0, end) + l + t.slice(end + 1)))) ? n.slice(0, -2) : n;
    });
    if (now.join('|') !== s[role].join('|')) { s[role] = [...new Set(now)]; stats.sides = (stats.sides || 0) + 1; }
  }
}

// Names that brought the next word of the title with them ("Maetrik-Live"), or that are no name at all ("Melodic Techno").
{
  const names = new Map([...parser.events, ...autoEvents].map((e) => [e.id, e.name])), off = leftovers(sets, (id) => names.get(id) || '', [...artists.djs, ...artists.mcs]);
  log(`  put ${off.length} names right that had words of the title in them`);
  const places = new Set([...Object.entries(written.towns || {}).flat(2), ...(written.othertowns || [])].map((n) => letterwords(n).join(' ')).concat([...LANDS])), none = nobodies(sets, (id) => names.get(id) || '', [...artists.djs, ...artists.mcs], places);
  log(`  took ${none.length} "names" off that were only the next words of the title`);
}

// One person, one spelling: "Smig-E", "Smig E" and "Smige" are the same man. The names list says how he is written, and for
// anybody not on it the spelling used most often does.
{
  const letters = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^(?:dj|mc) (?=\S{3})/, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]/gu, '');
  const apart = new Set((artists.apart || []).map((n) => n.toLowerCase()));
  const meant = new Map(Object.entries(artists.spellings || {})); // slips of the keys looked at one by one: "Chis Liebing", "Galye San"
  for (const s of sets) for (const role of ['djs', 'mcs']) if (s[role].some((n) => meant.has(n.toLowerCase()))) { s[role] = [...new Set(s[role].map((n) => meant.get(n.toLowerCase()) || n))]; stats.meant = (stats.meant || 0) + 1; }
  // How many letters have to change to turn one name into the other, or 9 once it is more than "most".
  const slips = (a, b, most) => {
    if (Math.abs(a.length - b.length) > most) return 9;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) { next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); if (next[j] < low) low = next[j]; }
      if (low > most) return 9;
      row = next;
    }
    return row[b.length] > most ? 9 : row[b.length];
  };
  // A name hardly anybody uses, a letter or two away from somebody well known who plays the same nights, is a slip of the keys:
  // "Grooverder", "Jermey Healy", "Marvelous Cain".
  for (const role of ['djs', 'mcs']) {
    const seen = new Map(), listed = new Set(artists[role].map(letters));
    for (const s of sets) for (const n of s[role]) { const x = seen.get(n) || { count: 0, at: new Set() }; x.count++; for (const e of s.events) x.at.add(e); seen.set(n, x); }
    const stars = [...seen].filter(([n, x]) => x.count >= 40 && listed.has(letters(n))).map(([n, x]) => ({ n, k: letters(n), ...x }));
    const right = new Map();
    for (const [n, x] of seen) {
      const k = letters(n), most = k.length >= 9 ? 2 : 1; let best = null, near = 9;
      if (x.count > 9 || k.length < 6 || listed.has(k) || apart.has(n.toLowerCase())) continue;
      for (const star of stars) {
        if (star.count < x.count * 12 || Math.abs(star.k.length - k.length) > most) continue;
        const d = slips(k, star.k, most); if (d > most || d > near || (d === near && star.count < best.count)) continue;
        if ([...x.at].some((e) => e !== 'other' && star.at.has(e))) { best = star; near = d; }
      }
      if (best) right.set(n, best.n);
    }
    for (const s of sets) if (s[role].some((n) => right.has(n))) { s[role] = [...new Set(s[role].map((n) => right.get(n) || n))]; stats.slips = (stats.slips || 0) + 1; }
  }
  for (const role of ['djs', 'mcs']) {
    const held = new Map([...artists[role === 'djs' ? 'mcs' : 'djs'], ...artists[role]].filter((n) => !apart.has(n.toLowerCase())).map((n) => [letters(n), n])); // this role's own list has the last say
    const spelt = new Map();
    for (const s of sets) for (const n of s[role]) if (!apart.has(n.toLowerCase())) { const k = letters(n); if (!spelt.has(k)) spelt.set(k, new Map()); const m = spelt.get(k); m.set(n, (m.get(n) || 0) + (s.confidence ? 1 : 0.01)); }
    const name = new Map();
    // When two spellings are as common, "Goncalo M" beats "Goncalom", "Paradizer" beats "Para Dizer" and "He She They" beats "HE SHE They".
    const odd = (n) => (n.match(/\b\p{Lu}{2,}\b/gu) || []).length * 2 + (/[ -]\p{L}$/u.test(n) ? -1 : (n.match(/[ '-]/g) || []).length);
    const weight = ([n, count]) => count * (/[\u00c0-\u024f]/.test(n) ? 3 : 1); // most uploads leave the accents off
    for (const [k, m] of spelt) if (k.length > 1 && (m.size > 1 || held.has(k))) name.set(k, held.get(k) || [...m].sort((a, b) => weight(b) - weight(a) || odd(a[0]) - odd(b[0]))[0][0]);
    for (const s of sets) if (s[role].length) {
      const now = [...new Set(s[role].map((n) => (apart.has(n.toLowerCase()) ? n : name.get(letters(n)) || n)))];
      if (now.join('|') !== s[role].join('|')) { s[role] = now; stats.spelt = (stats.spelt || 0) + 1; }
    }
  }
}

// "New Monkey classics by Project 88" isn't from 1988. A night can't have a tape from years before it began.
{
  const since = new Map(eventsDoc.events.filter((e) => e.since).map((e) => [e.id, e.since]));
  for (const s of sets) {
    const could = s.events.filter((id) => !(s.year < since.get(id))); if (could.length === s.events.length || !s.year) continue;
    if (could.length) s.events = could; else { s.year = null; s.date = null; } // a bonus CD "recorded at Helter Skelter 1994" is from there
    stats.tooEarly = (stats.tooEarly || 0) + 1;
  }
  leaveTown();
}

// The same tape uploaded twice: keep the best copy and list the others as spare links.
// Short clips of a set people are still hunting for stay apart, so they never hide the full one when it turns up.
const clips = new Set(readJson('data/wanted.json', []).flatMap((x) => x.clips || []));
const groups = new Map();
for (const s of sets) {
  if (!s.date || s.date.length < 10 || !s.djs.length || clips.has(s.key)) continue;
  const sig = [s.events[0], s.date, [...s.djs].sort().join('+')].join('|').toLowerCase();
  if (!groups.has(sig)) groups.set(sig, []);
  groups.get(sig).push(s);
}
const drop = new Set();
// Between copies of the same tape, one that keeps playing with the phone locked comes before a video.
const video = (x) => ({ web: 4, odysee: 3, youtube: 2, archive: 1 }[x.platform] || 0);
function keepBest(lead, same) {
  // The app plays Internet Archive recordings itself, which is the surest way for them to carry on with the phone locked, so
  // one of those takes the lead if it is known to be as long as the rest.
  const best = (!playsHere(lead) && lead.duration && same.find((r) => playsHere(r) && r.duration)) || lead;
  const others = [lead, ...same].filter((r) => r !== best);
  best.alt = [...(best.alt || []), ...others.map((r) => [r.platform[0], r.key]), ...others.flatMap((r) => r.alt || [])];
  for (const r of others) {
    drop.add(r);
    for (const k of ['djs', 'mcs', 'genres']) if (!best[k].length && r[k].length) best[k] = r[k];
    if (r.date && (r.date.length > (best.date || '').length) && r.date.startsWith(best.date || best.year || '')) { best.date = r.date; best.year = r.year; } else if (r.year && !best.year) best.year = r.year;
    if (best.events[0] === 'other' && r.events[0] !== 'other') { best.events = r.events; best.edition = r.edition; }
    for (const k of ['page', 'venue', 'city', 'arena', 'edition', 'picture']) if (!best[k] && r[k]) best[k] = r[k];
    for (const k of ['plays', 'confidence']) best[k] = Math.max(best[k], r[k]);
    if (r.added && r.added < best.added) best.added = r.added;
  }
  stats.merged += others.length;
}
for (const group of groups.values()) {
  if (group.length < 2) continue;
  group.sort((a, b) => (video(a) - video(b)) || (b.trusted - a.trusted) || (b.confidence - a.confidence) || (b.duration - a.duration) || (b.plays - a.plays));
  let left = group, tapes = 0;
  while (left.length) {
    // Copies are about the same length and don't say they are different sides or parts of the tape. The closest go first, as one
    // that says nothing can't be a copy of both side A and side B.
    const [lead, ...rest] = left, same = [];
    for (const r of rest.filter((x) => copies(lead, x)).sort((a, b) => apart(lead, a) - apart(lead, b))) if (same.every((x) => samePiece(x.piece, r.piece))) same.push(r);
    if (same.length) keepBest(lead, same);
    left = rest.filter((r) => !same.includes(r)); tapes++;
  }
  if (tapes > 1) for (const s of group) if (!drop.has(s)) { const name = pieceName(s.piece || pieceOf(s.title, s.platform)); if (name.length > (s.part || '').length) s.part = name; }
}
// The same recording again under other words, or from somebody who didn't know the date. Two uploads with the same title are one when they
// are as long as each other, and so are two of the same person at the same night, to the second, as long as nothing they say disagrees.
{
  const flat = (t) => t.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/\.mp3$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const nameOf = new Map([...parser.events, ...autoEvents].map((e) => [e.id, e.name]));
  const NOTHING = /^(?:djs?|mcs?|live|sets?|liveset|mix|mixed|mixes|tapes?|pack|side|sides|part|parte|disc|disk|vol|volume|with|and|the|feat|featuring|b2b|rare|old|skool|school|oldskool|hardcore|happy|jungle|techno|house|trance|rave|raves|drum|bass|dnb|full|hours?|hrs|mins?|mp3|wav|remastered|recorded|recording|classics?|unknown|incomplete|from|club|night|party|arena|room|music|dance|audio|quality|sound|download|free|tracklist|summer|winter|spring|autumn|jan\w*|feb\w*|mar(?:ch)?|apr\w*|june?|july?|aug\w*|sept?\w*|oct\w*|nov\w*|dec\w*|mon\w*|tue\w*|wed\w*|thu\w*|fri\w*|sat\w*|sun\w*|germany|deutschland|holland|netherlands|belgium|france|italy|italia|spain|switzerland|london|manchester|birmingham|liverpool|leeds|berlin|amsterdam|gent|rotterdam|brussels|frankfurt)$/;
  const about = (s) => s.about ||= (() => {
    const own = new Set(flat([...s.djs, ...s.mcs, ...s.events.map((id) => (id === 'other' ? '' : nameOf.get(id) || '')), s.venue || '', s.city || ''].join(' ')).split(' ')), t = flat(s.title), dateless = s.title.replace(/\b(?:19|20)\d\d\b|\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{1,2}(?:st|nd|rd|th)\b|['’]\d\d\b/gi, ' ');
    return { all: [...new Set(t.split(' '))].sort().join(' '), words: new Set(t.split(' ').filter((w) => w.length > 3 && !/^\d/.test(w) && !own.has(w) && !NOTHING.test(w)).map((w) => w.slice(0, 5))),
      no: /^(\d{1,3})(?=:|$)/.exec(s.edition || '')?.[1] || /\bvol(?:ume)?[. ]*(\d{1,3})\b/i.exec(s.title)?.[1] || '', nos: new Set((dateless.match(/(?<![\d.:])\d{1,3}(?![\d:])/g) || []).map(Number)) };
  })();
  const agree = (a, b) => {
    if (a.date && b.date && !a.date.startsWith(b.date) && !b.date.startsWith(a.date)) return false;
    if (a.year && b.year && a.year !== b.year) return false;
    if (!samePiece(a.piece ||= pieceOf(a.title, a.platform), b.piece ||= pieceOf(b.title, b.platform))) return false;
    const p = about(a), q = about(b);
    if (!(a.date?.length === 10 && a.date === b.date)) {
      if (a.mcs.length && b.mcs.length && !a.mcs.some((x) => b.mcs.some((y) => x.toLowerCase().includes(y.toLowerCase()) || y.toLowerCase().includes(x.toLowerCase())))) return false;
    }
    return !(p.no && q.no && +p.no !== +q.no);
  };
  const night = (s) => (s.djs.length && s.duration >= 600 ? [s.events[0], ...[...s.djs].sort()].join('|').toLowerCase() : '');
  // Two tapes of somebody at the same night can be as long as each other by luck, and the more there are the likelier it is: with nothing else
  // in common it is luck 5 times in 100 when there are a dozen of them, and 40 times when there are over 120 (from how many are 3 to 12 seconds
  // out, against how many match). So what they say has to make up for it: a word hardly any of the others have, the one night there was that
  // year, or the same year, number or MC.
  const crowds = new Map(), yearDays = new Map();
  for (const s of sets) {
    const k = night(s); if (k) { const c = crowds.get(k) || crowds.set(k, { n: 0, words: new Map() }).get(k); c.n++; for (const w of about(s).words) c.words.set(w, (c.words.get(w) || 0) + 1); }
    if (s.confidence && s.date?.length === 10) { const y = s.events[0] + s.year; (yearDays.get(y) || yearDays.set(y, new Set()).get(y)).add(Date.parse(s.date)); }
  }
  const once = (s) => { const d = s.events[0] === 'other' ? [] : [...(yearDays.get(s.events[0] + s.year) || [])]; return d.length > 0 && d.length < 4 && Math.max(...d) - Math.min(...d) < 5 * 864e5; };
  const likely = (a, b, pile) => {
    const p = about(a), q = about(b), gap = Math.abs(a.duration - b.duration); if (p.all === q.all || (a.date?.length === 10 && a.date === b.date)) return true;
    if (gap && a.uploader === b.uploader) return false; // nobody puts the same tape up twice, a second longer
    const { n, words } = crowds.get(night(a)) || { n: pile.length, words: new Map() }, both = (x, y) => [...x].filter((v) => y.has(v)), common = both(p.words, q.words), rare = common.filter((w) => words.get(w) <= Math.max(3, n / 12)).length, number = both(p.nos, q.nos).length, year = Boolean(a.year && a.year === b.year);
    if (rare && (!gap || year || rare > 1 || n <= 60)) return true;
    if ((p.words.size && q.words.size && !common.length) || (p.nos.size && q.nos.size && !number)) return !gap && a.events[0] !== 'other' && n <= 30;
    if (year && once(a)) return true;
    // One without a day that is as long as two of different days could be either.
    const [dated, bare] = a.date?.length === 10 ? [a, b] : [b, a];
    if (dated.date?.length === 10 && bare.date?.length !== 10 && pile.some((x) => x.date?.length === 10 && x.date !== dated.date && Math.abs(x.duration - bare.duration) <= gap && agree(x, bare))) return false;
    const more = common.length + number + a.mcs.some((x) => b.mcs.includes(x));
    if (a.events[0] === 'other') return (more > 0 || year) && n <= (gap ? 60 : 120);
    return year ? more > 0 || !gap || n <= 120 : more ? !gap || n <= 60 : n <= (gap ? 15 : 60);
  };
  const gather = (keyOf, gap, fits, sure = () => true) => {
    const piles = new Map(), had = drop.size;
    for (const s of sets) if (!drop.has(s) && s.duration >= 300 && !clips.has(s.key)) { const k = keyOf(s); if (k) (piles.get(k) || piles.set(k, []).get(k)).push(s); }
    for (const pile of piles.values()) {
      if (pile.length < 2) continue;
      pile.sort((a, b) => (video(a) - video(b)) || (b.trusted - a.trusted) || (b.confidence - a.confidence) || ((b.date || '').length - (a.date || '').length) || (b.plays - a.plays));
      for (const lead of pile) {
        if (drop.has(lead)) continue;
        const same = [];
        for (const r of pile) if (r !== lead && !drop.has(r) && Math.abs(r.duration - lead.duration) <= gap && fits(lead, r) && same.every((x) => fits(x, r)) && [lead, ...same].some((x) => sure(x, r, pile))) same.push(r);
        if (same.length) keepBest(lead, same);
      }
    }
    return drop.size - had;
  };
  const alike = gather((s) => { const t = flat(s.title).replace(/ /g, ''); return t.length >= 8 ? t : ''; }, 2, () => true);
  const exact = gather(night, 0, agree, likely), near = gather(night, 1, agree, likely);
  log(`  ${alike} more copies had the same title and length, ${exact} the same night and people to the second, and ${near} were a second out`);
}
const finalSets = sets.filter((s) => !drop.has(s));
for (const s of finalSets) if (s.alt?.length > 12) { s.copies = s.alt; s.alt = s.alt.slice(0, 12); } // plenty to fall back on, and old links to the rest still lead here

if (pagesFor.length) {
  const byNight = new Map();
  for (const s of finalSets) if (s.date?.length === 10) for (const d of s.djs) { const k = s.date + '|' + d.toLowerCase(); if (!byNight.has(k)) byNight.set(k, []); byNight.get(k).push(s); }
  for (const [page, title] of pagesFor) {
    const r = parser.parse({ title, uploader: '', tags: [] });
    if (r?.date?.length !== 10) continue;
    for (const d of r.djs) for (const s of byNight.get(r.date + '|' + d.toLowerCase()) || []) if (!s.page && s.events.some((e) => r.events.includes(e))) s.page = page;
  }
}

// Nothing was recorded after it was put up: a day like that was typed wrong, or belongs to a later night of the same name.
for (const s of finalSets) if (s.up && s.date?.length === 10 ? (Date.parse(s.date) - Date.parse(s.up.slice(0, 10))) / 864e5 > 3 && !/\bpromo/i.test(s.title) : s.up && s.year > +s.up.slice(0, 4)) { s.date = null; if (s.year > +s.up.slice(0, 4) || !s.title.includes(s.year)) s.year = null; }

// One night, one name: "28" is "28: A Decade in Dance" when that's what most tapes of that day say. At the raves a tape that only gives the
// day gets the name as well.
{
  const group = new Map(eventsDoc.events.map((e) => [e.id, e.group])), rave = new Set(['hardcore', 'early', 'northeast', 'yorkshire']);
  const plain = (t) => (t || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
  const places = new Set([...[...Object.keys(written.halls || {}), ...Object.keys(written.venues || {})].flatMap((h) => { const [a, b] = h.split(/, (?=[^,]*$)/); return [a, b, `${a} ${b}`]; }), ...Object.entries(written.towns || {}).flat(2), ...(written.othertowns || [])].map(plain).filter(Boolean));
  const isPlace = (name, list) => { const p = plain(name), w = new Set(list.flatMap((s) => [...plain(s.venue).split(' '), ...plain(s.city).split(' ')]).filter(Boolean)); return places.has(p) || p.split(' ').every((x) => w.has(x) || places.has(x) || /^(?:arena|halls?|park|club|city|venue|centre|center|holiday|village|stadium|uni|university)$/.test(x)); };
  // A place that was taken for the party's name goes where places go: "Brighton" is the town, "Opera House" the venue. "Sankeys NYC" wasn't in
  // Manchester, where Sankeys is.
  const towns = new Map([...Object.entries(written.towns || {}).flatMap(([to, list]) => [to, ...list].map((n) => [plain(n), to])), ...(written.othertowns || []).map((n) => [plain(n), n])]);
  { const n = new Map(); for (const s of finalSets) if (s.city) n.set(s.city, (n.get(s.city) || 0) + 1); for (const [c, x] of n) if (x > 2 && !towns.has(plain(c)) && !letterwords(c).every((w) => LANDS.has(w))) towns.set(plain(c), c); }
  const home = new Map(eventsDoc.events.map((e) => [e.id, e.city || ''])), isLand = (t) => t.length > 3 && letterwords(t).every((w) => LANDS.has(w));
  const moved = (s, name) => {
    const here = new Set(plain(s.city).split(' ').filter(Boolean)), isTown = (t) => towns.has(plain(t)) || letterwords(t).every((x) => LANDS.has(x) || here.has(x) || x === 'the');
    const words = name.replace(/[()[\]"]/g, ' ').trim().split(/[\s,]+/); if (words.length > 1 && /^(?:RN|BS|VE|VR|TO|NL|BE|DE|UK|US|USA)$/i.test(words.at(-1))) words.pop();
    const n = words.join(' '); if (isTown(n)) { const c = towns.get(plain(n)); if (c ? !s.city || isLand(s.city) || (s.city === home.get(s.events[0]) && s.city !== c) : !s.city && isLand(n)) s.city = c || n; return; }
    while (words.length > 1 && isTown(words.at(-1))) words.pop();
    const v = words.join(' '); if (s.venue || v.length < 4 || /^(?:the )?(?:club|night|arena|halls?|park|warehouse|stadium|cent(?:re|er)|uni(?:versity)?|village|city|dome|venue)$/i.test(v)) return;
    s.venue = v === v.toUpperCase() || v === v.toLowerCase() ? v.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()) : v;
  };
  log(`  wrote ${oneName(finalSets, { skip: (id) => group.get(id) === 'radio', spread: (id) => rave.has(group.get(id)), isPlace, moved, isTown: (t) => Boolean(towns.get(plain(t))) || isLand(t), called: written.called || {}, named: new Map([...eventsDoc.events, ...autoEvents].map((e) => [e.id, e.name])) })} party names the way the rest of the night does`);
}

// SoundCloud doesn't always say what a set is called, so all there is to go on is its link: "mark eg dizstruxshon 1997". Those get a
// proper title made from what the link says.
{
  const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], named = new Map([...eventsDoc.events, ...autoEvents].map((e) => [e.id, e.name]));
  const day = (s) => (s.date?.length === 10 ? `${+s.date.slice(8)} ${MONTH[+s.date.slice(5, 7) - 1]} ${s.date.slice(0, 4)}` : s.year || '');
  for (const s of finalSets) if (s.platform === 'soundcloud' && !/[A-Z@.,()]/.test(s.title)) {
    const night = [...new Set(s.events.map((id) => named.get(id)).filter(Boolean))].join(' vs ');
    s.title = s.djs.length && s.events[0] !== 'other' ? `${s.djs.join(' & ')}${s.mcs.length ? ` w/ MC ${s.mcs.join(' & ')}` : ''} @ ${[night, s.edition, day(s)].filter(Boolean).join(' ')}` : s.title.replace(/(^|[\s-])(\p{L})/gu, (m, a, c) => a + c.toUpperCase());
  }
}

// What was played, where somebody has written it down. A copy's list will do if the set has none of its own, but not its times, as
// two copies hardly ever start at the same moment. What people have said under a video comes in when there is no list with it, or
// when they give the times and the list doesn't.
{
  const from = { y: readRaw('tracks-youtube'), a: readRaw('tracks-archive'), h: readRaw('tracks-hearthis'), o: readRaw('tracks-odysee'), p: {} }, byHand = readJson('data/tracks.json', {});
  const told = readRaw('tracks-podcasts'); for (const [k, it] of Object.entries(readRaw('podcasts'))) if (told[k]) from.p[it.a] = told[k];
  const isDj = (t) => knownNames.has(t.toLowerCase()) || knownNames.has(t.toLowerCase().replace(/^(?:dj|mc) /, ''));
  const isNight = (t) => parser.events.some((e) => !e.common && e.res.some((r) => { r.lastIndex = 0; return r.test(t); }));
  const talk = readRaw('tracks-yttalk'), clean = (list) => cleanTracks(list, { isDj, isNight }), timed = (list) => list.some((x) => x[0] >= 0);
  const listOf = (p, key) => {
    const told = byHand[p + ':' + key] || clean(from[p]?.[key]), said = p === 'y' && !talk[key]?.p ? clean(talk[key]?.t) : null;
    return told && said ? (timed(said) && !timed(told) && said.length >= told.length * 0.7 ? said : told) : told || said;
  };
  const someOf = (p, key) => (p === 'y' && talk[key]?.p ? talk[key].t : null); // only a tune or two
  stats.lists = 0; stats.someTunes = 0;
  for (const s of finalSets) {
    const copies = (f) => { const best = (s.alt || []).map(([p, key]) => f(p, key)).filter(Boolean).sort((x, y) => y.length - x.length)[0]; return best && best.map(([, by, name]) => [-1, by, name]); };
    s.tracks = listOf(s.platform[0], s.key) || copies(listOf);
    if (!s.tracks) { s.tracks = someOf(s.platform[0], s.key) || copies(someOf); if (s.tracks) stats.someTunes++; }
    if (!s.tracks) continue;
    stats.lists++;
    if (s.duration && s.tracks.some((x) => x[0] > s.duration + 90)) s.tracks = s.tracks.map(([, by, name]) => [-1, by, name]); // the times go with some longer recording
  }
}

// "Florida 135, Fraga: 135" says nothing twice over.
{
  const named = new Map([...eventsDoc.events, ...autoEvents].map((e) => [e.id, e.name])), bits = (t) => (t || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) || [];
  for (const s of finalSets) if (s.edition && s.events[0] !== 'other') { const said = bits(s.edition), had = new Set([...s.events.flatMap((id) => bits(named.get(id))), ...bits(s.city), ...bits(s.venue)]); if (said.length && said.every((w) => had.has(w))) s.edition = null; }
}

// Sets from the same night sit together, which packs best and means their covers can be fetched in one go.
finalSets.sort((a, b) => (a.events[0] || '').localeCompare(b.events[0] || '') || String(a.date || a.year || '').localeCompare(String(b.date || b.year || '')) || a.title.localeCompare(b.title));
// Nights whose recordings are sold by the people who ran them are not played here. They are left out of everything the app is given.
const back = keepBack(finalSets, readJson('data/keptback.json', null), readJson('data/shop.json', null)), shownSets = back.shown;
const generated = new Date().toISOString();
const events = [...eventsDoc.events, ...autoEvents.map(({ id, name, colors, group }) => ({ id, name, colors, group: group || 'archive', auto: true }))];
const phone = pack(shownSets, { generated, events, groups: autoEvents.length ? [...eventsDoc.groups, { id: 'archive', name: 'More from the archives' }] : eventsDoc.groups, sold: back.sold });
const out = (f) => new URL('../data/' + f, import.meta.url);
fs.rmSync(out('x'), { recursive: true, force: true });
fs.mkdirSync(out('x'), { recursive: true });
const tunes = songs(phone.order, phone.v);
fs.rmSync(out('t'), { recursive: true, force: true });
fs.mkdirSync(out('t'), { recursive: true });
for (const [name, text] of tunes.files) fs.writeFileSync(out(`t/${name}.json`), text);
log(`  ${tunes.about.sets} sets have a track list, with ${tunes.about.tunes} different tunes between them (${tunes.turned} lists were the wrong way round)`);
fs.writeFileSync(out('home.json'), JSON.stringify({ ...JSON.parse(phone.home), songs: { ...tunes.about, of: phone.v } }));
fs.writeFileSync(out('lib.json'), phone.lib);
fs.writeFileSync(out('rest.json'), phone.rest || 'null');
phone.shelves.forEach((text, i) => fs.writeFileSync(out(`x/${i}.json`), text));
phone.moved.forEach((text, i) => fs.writeFileSync(out(`x/moved-${i}.json`), text));
// Who played on the nights the shop sells, for the page that sends people there.
if (back.nights) writeJson('data/shopnights.json', { of: phone.v, ...back.nights }, false); else fs.rmSync(out('shopnights.json'), { force: true });

const byEvent = {}; const byConf = [0, 0, 0];
for (const s of shownSets) { byConf[s.confidence]++; for (const e of s.events) byEvent[e] = (byEvent[e] || 0) + 1; }
writeJson('data/version.json', { v: phone.v, sets: shownSets.length });
writeJson('data/summary.json', { autoEvents: autoEvents.length - 1, generated, sets: shownSets.length, keptBack: back.kept.length, confirmed: byConf[2], likely: byConf[1], unsure: byConf[0], byEvent, ...stats });
log(`Built ${shownSets.length} sets (${byConf[2]} confirmed, ${byConf[1]} likely, ${byConf[0]} unsure). Merged ${stats.merged} duplicates, skipped ${stats.dead} dead links${back.kept.length ? `, kept back ${back.kept.length} that are sold, not played` : ''}.`);
log(Object.entries(byEvent).sort((a, b) => b[1] - a[1]).map(([e, n]) => `  ${e}: ${n}`).join('\n'));
