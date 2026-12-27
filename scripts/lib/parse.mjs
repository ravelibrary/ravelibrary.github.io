// Turns an upload title into structured set details.
// Nothing here invents information: every field comes from the title, tags or uploader.

import { parseDate } from './dates.mjs';

export { parseDate };

const STOP = new Set(('liveset livesets livemix liveact gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre fuoriorario apertura chiusura voice voce vocalist set sets for live mix mixed side part tape cd special recorded from the in on full hour hours mins min vol volume ' +
  'classics birthday nye pt promo studio unknown various guest guests arena room main rip ripped master recording tapepack pack ' +
  'show radio session sessions way old skool oldskool hardcore rave night nite presents present intro outro free download dl mp3 wav ' +
  'best of all stars allstars reunion back to with and vs b2b at by debut dabuet bday anthems tribute weekender festival stage tent ' +
  'unknown??? ??? tbc n/a na last first final opening closing warm up warmup after party afterparty featuring va ii iii iv vi vii viii ix').split(' '));

// Fine as part of a name ("Summer Slammer") but never the whole of one.
const PLAYED_AT = /(?:@|(?<![\p{L}\p{N}])(?:at|from|in|live|for|inside|closing|opening|presents)(?![\p{L}\p{N}]))[^\p{L}\p{N}]*(?:(?:the|club|discoteca|disco|sala|le|la|old|original|legendary)\s+)*['"‘“(]*$/iu, NIGHT_OUT = /^['"’”)]*[^\p{L}\p{N}]*(?:@|(?:festival|weekender|(?:\d{1,2}(?:st|nd|rd|th) )?(?:birthday|anniversary|reunion|b-?day)|closing|opening|nye|new years?)(?![\p{L}\p{N}]))/iu;
const DAY_OR_LAND = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day['’]?s$|\w (?:belgium|germany|spain|italy)$|\bendshow\b/i; // "Spin Thursdays", "Lier Belgium", "Saturday Endshow"
const LONE = new Set(('sat sun mon tue tues wed thu thur thurs fri saturday sunday monday tuesday wednesday thursday friday drum ministry club uk ' +
  'essential summer winter spring autumn video wmv tracklist usa history masters sanctuary no friday\'s the a dj mc live part ' +
  'showcase contest awards anthology megamix mixtape mixtapes mixes records recordings collection broadcast bonus magazine members crew friends team sides residents residentes resident ' +
  'mainstage lounge stage tour years year battle this is takes take you into re inc feat stream streaming festival edition weekender fiesta technodrome national sounds series projects ' +
  'limited remastered remaster livestream afterhour afterhours vol events doortape kant bbc checkin rcff snmp snmph kufm tfom tra ssl ifss ' +
  'i\'m im reopening re-opening redone re-done mixmag sesh venue unedited memorial tape-rip taperip cassette cassettes ' +
  'vhs dvd movie hard fast dedicated respect tunes competition random chillout italian eurodance new year pa makina-set').split(' '));

// Words for the music, the place or the time. "DJ Bass" and "DJ Face" are people, but only straight after the word DJ.
const TOPIC = new Set(('trancefloor dancefloor techno trance house bounce makina jungle bass music vinyl classic principal park zone area work early open forever return rewind future one out per ' +
  'past bash special drumatics global sound life experience project cd disc face void event january february march april may june july august september october november december feb mar apr jun jul aug sep sept oct nov dec').split(' '));

// Left over once the night, the place and the people we know are out of the title, and not somebody's name. One of the single words
// can still be a name straight after "DJ" or "MC" (DJ Food, DJ Obsession).
const NOT_NAMES = new Set(('livepa|liveset|live set|moving|jam|spezial|special|finale|read nfo|disco ennenci|compilation|more|time|summertime|boxed|clubnight|sunshine|angels|obsession|mr|little|north|squad|hardstyle|foam|oldschool|exclusive|cream|underground|' +
  'production|outdoor|remixer|floor|network|meditation|garage|playing|end|only|fight|soul|beyond|bunker|system|innercity|elevation|therapy|progress|bouncy|late|weekend|nu|high|type|me|my|man|' +
  'warehouse|remember|maximes|bagleys|fusion|day|food|sunset|her|unkown|bassline|pre|vip|con|deejays|rock|left|darkside|sunrise|jazz|playground|euphoria|response|remix|remixes|actually|' +
  'innovation|feel|utopia|visualisations|invites|breathe|asylum|reloaded|etc|air|meets|unites|then|rebuilt|takeover|cricketers|wickerman|waldhaus|melkweg|barraca|metropolis|abbey|' +
  'love groove dance|love groove dance party|under house organisation|underground rotterdam house|new school|new school fusion|one step beyond|family club|club it amsterdam|disco metropolis|fantasy island|' +
  'bpm remixxx weekend|matchams park stadium|spanish underground|steppaz convention|vibe dancefloor|galaxy music|ravers nature|deep soul|trick or treat|united colours|united nations|usb camp|big love|' +
  'twice as nice|morning glory|pure trance|spook factory|a decade|camping village|no date|los angeles|hbs showcase|hypnotized area|robotics area|dominated area|experimental area|basic house|italia network|' +
  'cricketer reunions|xx xx|pure energy|red race|good times|tall trees|vice versa|essential platinum|palm beach|mint warehouse|wigan tonight|limite local|hr-xxl nightgroove|boat city|' +
  'retro celebration|logical progression|dance factory|scouse house|sanctary|i love mondays|hook torrevieja|echoes club|daylight robbery productions|mond und sterne|wired records|der letzte tag|kick off|' +
  'never ending story|front room|uc|mag hq|midnight|sa|sb|sc|sd|td|liveact|live act|yacht|drive|beachcomber|princesa|borken|viva house tv|ostgut ton|ultra music|tomorrowland|viva swiss|quarta puntata|quinta puntata|double druid|sonne|sic|sic n mix|snmp|le|tapes|original|better|front|revival|peppermill|chromapark|wnur|event bath hall|real good stuff|vhs|style|lier|destelbergen|affligem|' +
  'footage|sky lab one|skylab one|cultural vibes|donington park|castle donington|stereo remastered|un-edited|eden doncaster|independance day|independence day|circa early|circa|location|neck chicken|re record|connexion|sky blue connexion|classical|baby crasher|possibly|' +
  'is outta control|bouncy makina|bouncy techno|ne makina|ravetapes uk|danger shu records|abschlusskundgebung|q-dance|brabanthallen|white label|very rare|rare|hardhouse|rave tapes|full set|part one|part two').split('|'));

const WEAK = new Set(('space dream rush fade finn ace storm styles scott marcus ell joker marley junior smiley madness reality haze rage fats ' +
  'impact direct matrix destroy infinity banks trace hype producer supreme demand pilgrim vibes recon breeze lyric beatz impulse nitro ' +
  'nemesis elliot spinner expression irwin welly bowa fallout goldie sasha fergie zinc pooch devotion dair moose foxy terrorist flux det ' +
  'ruff odyssey conrad kaos obie hectic dynamite navigator lenni trigga fearless paulo simz noya sy ss dna fabio brisk druid seduction ' +
  'scorpio warlock phantasy junior hooley holty kashi hazard friction fluid excel tango mongoose bailey alchemist darwin energy ufo profile probe optical frisky escape swift digital static massive freestyle shocker presha jet steal felon rhymes tempo phantom biggie octane mayhem blacka funsta rudd sugars supa pascal wildchild marky heist baron twista moonie stylus sappo luna slam surgeon digweed tiesto gemini judge sparks creed neat viper wiley tempa kurt melvin dolphin cally choony sides illusion attack crossfade destiny scotty rapture flame frenzy karma fever eclipse compulsion adrenalin connie stamina nosferatu').split(' '));

// DJ Unknown is a real DJ, the other half of Sy & Unknown, who played these nights from 1996 on. Everywhere else the word means that
// nobody knows who, where or when it was.
const WITH_SY = /\bsy\b['’]?\s*(?:&|and|n|\+|\/|,|-|b2b|vs?\.?)?\s*(?:dj )?unknown\b|\bunknown\b\s*(?:&|and|n|\+|\/|b2b|vs?\.?)\s*(?:dj )?sy\b/i;
const NOT_HIM = /\b(?:date|year|month|event|venue|location|party|artist|actually|possibly|great|mc'?s?|&|and|feat\.?|w\/)[ :]*unknown (?=mc)|\b(?:date|year|month|event|venue|location|party|artist|actually|possibly|great|mc'?s?)[ :]*unknown\b|\bunknown\b[ -]*(?:djs?|mcs?|artists?|dates?|year|month|events?|venue|location|party|place|float|set|mix|tape|pack|side|part|track|title|name|error|cover|source|rave|club|recording|station|\?)|\(unknown\)|\bunknown\?/ig;
const HIS_NIGHTS = new Set(('dizstruxshon uprising dekadance tfi retrospekt northern-upraw revolution bangin resolution tli doncaster-warehouse phuture-beatz hardvibez fantasy-island ' +
  'hardcore-heaven slammin-vinyl westfest htid dreamscape helter-skelter vibealite uproar hysteria pleasuredome united-dance raver-baby hullabaloo adrenalin best-of-british future-dance ' +
  'ravers-reunited dance-paradise pandemonium club-kinetic').split(' '));
const isUnknown = (title, ids, year, no) => WITH_SY.test(title) || (/\bunknown\b/i.test(title.replace(NOT_HIM, ' ')) && (year ? year >= 1996 && year <= 2016 : true)
  && ids.some((id) => HIS_NIGHTS.has(id) && (year || id !== 'dreamscape' || no >= 22)));

// Names that are also first names or surnames. "Paul" is DJ Paul only when he stands on his own: "Paul Holden" and "Kid Paul"
// are other people.
const GIVEN = new Set(('paul ron kid daz scott dylan marko elliot kurt melvin karim marcus junior pascal isaac titch palmer creed sparks conrad ' +
  'banks bailey marley prince darwin finn fergus connie casper jakes keyes styles').split(' '));
// And names that are everyday words, which stand alone too unless "DJ" or "MC" is straight in front.
const ALONE = new Set(('hell die fresh storm juice hooligan dream rush vibes nipper tango trend ace fats digger lyric dolphin pilgrim demand supreme ' +
  'direct destroy devotion fade trace matrix nemesis impulse attack biggie smiley haze hype seduction producer swift static ' +
  'digital optical sigma ham voltage surgeon calibre signum tyke rescue taxman stamina raw krafty').split(' '));
// These need somebody else we know beside them, or a DJ or MC label: Space is an MC and a club in Ibiza, the Technodrome was a
// room at Helter Skelter, and "Electro" is mostly the music.
const WORDS = new Set(('vibe space turbo odyssey madness electro reality mental freestyle synergy kaos rage hectic strawberry stafford massive energy technodrome ' +
  'species frisky fun dt nrg impact escape mystery dna frantic transitions eruption fallout infinity friction fluid logistics gemini aphrodite euphony ' +
  'crossfade viper jet joker rocking terrorist lively demonic sugars obie live easy pendulum heist vortex ' +
  'trance retro energize tdk power tempo wizard hyper future lunatic hurricane rhyme peaches quest force demo face dance 007 unity cougar').split(' '));
const FIRST_NAMES = 'aaron|adam|adrian|alan|alex|allan|andre|andrew|andy|anthony|antony|barry|ben|bob|brian|bruce|carl|chris|christian|claudio|colin|craig|dan|daniel|danny|darren|dave|david|dean|dominic|doug|ed|eddie|eric|frank|gareth|gary|gavin|geoff|george|glen|glenn|graeme|graham|greg|harry|ian|jack|jackie|jake|james|jamie|jason|jeff|jeremy|jim|jimmy|joe|joel|joey|john|johnny|jon|jonathan|jordan|josh|julian|justin|karl|keith|ken|kenny|kev|kevin|kyle|laurent|lee|leon|lewis|liam|louis|luke|marc|marco|mark|martin|martyn|matt|matthew|michael|mick|mike|mikey|nathan|neil|nick|nigel|oliver|ollie|paul|pete|peter|phil|philip|ray|rich|richard|rick|rob|robert|robin|roger|ron|ross|roy|ryan|sam|sean|sergio|shane|shaun|simon|stefan|stephen|steve|steven|stuart|terry|thomas|tim|todd|tom|tommy|tony|trevor|tyler|victor|vincent|wayne|will|william';

const PLACES = new Set(('sunderland newcastle doncaster leeds sheffield scarborough hull howden york manchester liverpool coventry stoke ' +
  'northampton london birmingham wakefield bradford morley mansfield skegness blackburn middlesbrough gateshead durham glasgow edinburgh ' +
  'ayr ibiza bristol nottingham derby leicester barnsley rotherham huddersfield halifax bridlington whitby goole selby grimsby lincoln ' +
  'carlisle hartlepool stockton darlington washington blyth ashington pontefract castleford batley dewsbury harrogate ripon thirsk ' +
  'northallerton malton pickering filey driffield beverley scunthorpe worksop chesterfield milton-keynes wolverhampton stevenage ' +
  'hastings southampton portsmouth plymouth cardiff swansea belfast dublin aberdeen dundee inverness cheshire daresbury bournemouth blackpool brixton ' +
  'berlin hamburg munich münchen cologne köln frankfurt düsseldorf dortmund essen stuttgart leipzig dresden kassel mannheim zurich zürich basel bern geneva lausanne vienna wien ' +
  'amsterdam rotterdam utrecht eindhoven nijmegen groningen haarlem tilburg antwerp antwerpen brussels bruxelles brussel gent ghent leuven lokeren tongeren paris lyon marseille lille ' +
  'toulouse madrid barcelona valencia sevilla benidorm torrijos humanes alcala-de-henares torrejon-de-ardoz paseo-de-extremadura lisbon lisboa porto milan milano riccione rimini torino ' +
  'bologna napoli prague praha brno warsaw budapest moscow copenhagen stockholm oslo helsinki tokyo osaka sydney melbourne toronto montreal detroit chicago miami buenos-aires ' +
  'san-francisco sao-paulo são-paulo germany belgium holland netherlands spain italy france switzerland austria poland portugal scotland england wales ireland canada australia japan ' +
  'brasil brazil united-states st-truiden sint-truiden saint-trond siegessäule wuppertal würzburg nürnberg hannover bremen mainz saarbrücken lodz krakow wroclaw bratislava ljubljana zagreb belgrade bucharest athens istanbul moskau kiev riga tallinn vilnius lloret-de-mar pas-de-la-casa ' +
  'mexborough henry\'s-mexborough henrys-mexborough donington donnington castle-donington castle-donnington oval-space tobacco-dock camden-palace brixton-academy bagleys-warehouse stratford-rex').split(' '));

const ROMAN = { I: 1, V: 5, X: 10 };
const fromRoman = (t) => { let n = 0, top = 0; for (const c of [...t].reverse()) { const v = ROMAN[c]; n += v < top ? -v : v; top = Math.max(top, v); } return n; };
const edCase = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bB2b\b/g, 'B2B').replace(/\bNye\b/g, 'NYE').replace(/(\d)(St|Nd|Rd|Th)\b/g, (m, d, o) => d + o.toLowerCase()).replace(/(['’])S\b/g, '$1s');

// These have a DJ's name in them but aren't people: "Old Skool Till I Die", "Heaven & Hell", "In Full Effect", "Sides A+B".
const NOT_PEOPLE = /\btrack ?list(?:ing)?s? (?:below|inside|included|in (?:the )?(?:comments|description))\b|\blive (?:&|and|'?n'?|\+) direct\b|\b(?:www\.[\w.-]+|[\w-]{3,}\.(?:com|net|org|co\.uk|ninja|eu)\b)|\bdj[ -]kicks\b|\bdj'?s take control\b|\bdj mag(?:azine)?\b|\b(?:mixmag )?dj lab\b|\brel (?=19\d\d\b)|\bvalentine'?s ball\b|\bid ?(?:&|and|'?n'?) ?t\b|\b(?:(?:till?|'til|until) (?:i|we|they)|never) die\b|\bheaven (?:&|and|n) hell\b|\bin full effect\b|\bs[aã]o paulo\b|\bfade out\b|\bsides?\s*\(?\s*a\s*(?:\+|&|and|\/)\s*b\b\s*\)?|\b(?:resident )?djs? team\b|\bglobal dj broadcast\b|\blive[ -](?:sat|cable|dab|web|line)\b|\bnemesis (?:uk )?productions\b|\bone in the jungle\b|\bamsterdam dance event\b|\br\.? ?i\.? ?p\b\.?|(?<!\bdj )\besp(?: promotions?)?\b|\(?made with spreaker\)?|\boperation hardcore\b|\bnorth ?-?east(?:ern)? makina\b|\(?\bthanks? to [^()]{3,60}\)?|\(cheers [^()]{3,80}\)|\ba?\s?mid-?summers? night'?s?(?: dream)?\b/ig;

// And these, with an everyday word in them that is somebody's name elsewhere: MC Space, DJ Dance, DJ Storm.
const JUST_WORDS = new RegExp([
  '(?<!\\bdj )\\bdance[- ](?:terminal|hall|anthems?|energy|evolution|fusion|festival|floor|music|department|party|classics|attack|unity|with the)\\b', '\\bdance (?:&|and) (?:love|trance)\\b', '\\b(?:dream|inter|fuck up and) ?-?dance\\b', '(?<!\\bb2b )\\bunity ?dance\\b(?! (?:planet|paradise))', '\\binter?-?er-?dance\\b',
  '\\bspace\\W{1,6}(?:ibiza|of (?:sound|urgency)|madrid|side)\\b', '\\bcosmic space\\b', '\\bnavidad, space\\b',
  '\\bto the future\\b', '\\bfuture (?:frantic|fusion|\\(fr(?:ü|ue|u)hjahr)', '\\bpresent ?(?:&|and|\'n\'|,)? ?future\\b',
  '\\benergy (?:flux|flashback)\\b', '\\b(?:kinetic|fusion) energy\\b', '\\beclipse energy\\b', '\\benergy @ the eclipse\\b',
  '\\bdream (?:quest|trance|night|sound team|on stage|uk|trip)\\b', '\\bof a dream\\b', '(?<=\\bobsession\\W)dream\\b',
  '\\bpresents? the storm\\b', '\\b(?:project|rave|desert) storm\\b', '\\b(?:of the|up a) storm\\b', '\\bstorm (?:fm|v bionic)\\b',
  '(?<=\\|\\s*|\\bdefqon\\.1 20\\d\\d\\s+)(?:red|blue|black|white|magenta|yellow|gold|silver|uv|purple|brown|indigo|green|orange|pink)(?= (?:mix )?by\\b| \\((?:fri|sat|sun))', '\\b(?:white|silver|green|yellow|indigo|gold) mix\\b', '\\bblack ?& ?white\\b',
  '\\blife (?:&|and) death\\b', '\\b(?:blood|fuel) (?:&|and) fire\\b', '\\bfire (?:&|and) ice\\b', '\\bsun (?:&|and) moon\\b', '\\blove (?:&|and) magic\\b', '\\bmystery (?:guest|dj)\\b', '\\bking (?:of pop|beatz)\\b', '\\bvision (?:of house|on tour)\\b', '\\brhythm (?:of \\w+|syndicate|& sound)\\b',
  '\\bbeat (?:festival|to beat)\\b', '\\bmix the vibe\\b', '\\bdirect force\\b', '\\bfreestyle session\\b', '\\bdemo (?:set|creamfields)\\b', '\\bsyrous demo\\b', '\\bunity in the sun\\b', '\\bnuclear hi-?power\\b', '\\belectro (?:fusion|hard bass|shockers)\\b', '^\\W*electro!+', '\\br[eé]tro cherry ?moon\\b', '\\bevolution (?:of defqon|planet)\\b', '\\bgenesis at the den\\b',
].join('|'), 'ig');

const TAG_GENRES = [
  [/makina/, 'Makina'], [/jungle/, 'Jungle'], [/drum ?(?:and|&|n) ?bass|\bdnb\b|\bd&b\b/, 'Drum & bass'],
  [/happy hardcore/, 'Happy hardcore'], [/bouncy techno/, 'Bouncy techno'], [/gabber|gabba/, 'Gabber'],
  [/old ?sk(?:oo|u)l|breakbeat hardcore/, 'Old skool'], [/acid house/, 'Acid house'], [/hard house/, 'Hard house'],
  [/hard trance|^trance$|uplifting trance/, 'Trance'], [/uk garage|speed garage|^garage$/, 'Garage'],
];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A night that stopped years ago and came back for one more.
const BACK = /\bre-?un\w*|\breturns?\b|\breturned\b|\banniversary\b|\bbirthday\b|\bre-?visited\b|\brewind\b|\brebirth\b|\bresurrection\b|\b[1-4][05] ?(?:th)? ?(?:years?|yrs?)\b|\bhomecoming\b|\bback (?:to|2|in)\b|\bone (?:more|last)\b|\bclassics? (?:night|party)\b/i;
// Where there have been other nights of any name since.
const BIG_TOWN = /^(?:london|manchester|birmingham|glasgow|liverpool|leeds|sheffield|newcastle|nottingham|bristol|edinburgh|dublin|belfast|berlin|amsterdam|rotterdam|frankfurt|hamburg|cologne|munich|toronto|new york|chicago|detroit|barcelona|madrid|ibiza|budapest|prague|sydney|melbourne)$/i;
// One pattern for thousands of names, letter by letter, so names that start alike are only read once.
function oneOf(list) {
  const root = new Map();
  for (const w of list) { let n = root; for (const c of w) { if (!n.has(c)) n.set(c, new Map()); n = n.get(c); } n.set('', true); }
  const out = (n) => {
    const next = [...n].filter(([c]) => c).map(([c, x]) => esc(c) + out(x));
    if (!next.length) return '';
    return n.has('') ? `(?:${next.join('|')})?` : next.length > 1 ? `(?:${next.join('|')})` : next[0];
  };
  return out(root);
}
// Little pictures between names ("MC TAZO 🎤 MC STOMPIN") only keep them apart, so they are read as commas. Files that were
// once saved to a computer have look-alikes for the signs it won't allow in a name.
const tidied = (s) => s.replace(/(?:\p{Extended_Pictographic}[\u200D\uFE0F]*|[°•★☆♫♪►●])+/gu, ' , ').replace(/''|＂/g, '"').replace(/：/g, ':').replace(/[⧸／∕⁄]/g, '/').replace(/｜/g, '|').replace(/？/g, '?').replace(/＊/g, '*')
  .replace(/https?:\/\/\S+/gi, ' ').replace(/^(?=\S*\p{Ll}\p{Lu}\S*\p{Ll}\p{Lu})\S{12,}(?=$| @ )/u, (m) => m.replace(/(?<=\p{Ll})(?=[\p{Lu}\d])|(?<=\d)(?=\p{Lu}\p{Ll})/gu, ' ')).replace(/(?<=(?<!\p{L})\p{L}{6,20}(?<![Dd][Ee][Aa][Dd][Mm][Aa][Uu]|[Ss]ilver|[Ss]ampler))(?=\d{1,4}(?!\d))/gu, ' ').replace(/^(?:best of )?(?!djs?\b|.*\s[-–—]\s.* d\.?j\.? live\b)([^@|"()[\]:]{3,40}?) d\.?j\.? live\b(?= ?@| (?:on|at|in|from|\p{L}))/iu, 'DJ $1 Live').replace(/^[^-–—@|]{3,30}['’]s tapes? [-–—] /i, '').replace(/^(\p{L}[\p{L} ]{1,20}?) (\d[\d-]{3,9})\s*([^(@]*)(\([^)]*\))?\s*@ ?Rip by .*$/iu, '$3 @ $1 $2 $4').replace(/@\s*rip(?:ped)? by\b.*$/i, '').replace(/(?:@\s*)?\b(Tomorrowland)\s*-?\s*@ ?Boom\b,?(?:\s*Belgium)?/i, '@ $1 ').replace(/^1N(?=:? ?(?:VAL|HEAT|NYE|WD|C?\d{2}|'?S'))/, 'One Nation ').replace(/@ ESP Promotions\s*["“]\s*Dreamscape\s+(\d{1,2}|[IVXL]+)\b\s*/i, '@ Dreamscape $1 "').replace(/\b(?:Joost v\. ?Bellen|Paul v\. ?Dyk|St(?:ephan|\.)? v\. ?Wolffersdorff)\b/gi, (x) => ({ j: 'Joost van Bellen', p: 'Paul van Dyk', s: 'Stephan von Wolffersdorff' })[x[0].toLowerCase()]).replace(/&amp;| amp /ig, ' & ').replace(/\bammo\s*-\s*t\b/ig, 'Ammo-T').replace(/\btechno\s*-\s*t\b/ig, 'Techno T').replace(/\bpaul ?(?:&|\*|- | -|-0| 0) ?o?\b(?=\s*(?:@|$|[-,&(]|mc|b2b|\d|uprising))/ig, 'Paul O').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').replace(/\bmike\s+['"(]*ruff\s?cutt?['")]*(?:\s+lloyd)?/ig, 'Mike Ruff Cut Lloyd').replace(/[\u2018\u2019\u0060\u00B4]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/_/g, ' ').replace(/\s+/g, ' ')
  // "Sauro Cosimetti d.j. Peter Pan (Riccione) 06 08 2004": an Italian way to say where somebody played. Otherwise "D.J. Hype" is DJ Hype.
  .replace(/^(?:\d\s*,?\s*h\s+)?(\p{L}[^()@"]{2,60}?)\s+d\.j\.\s+(?=\p{L}.*\d\d \d{2,4}\b)/u, '$1 @ ').replace(/(?<![\p{L}\p{N}.])(?:d\. ?j|m\. ?c)\.?(?=\s|'?s\s)/giu, (m) => m.replace(/[. ]/g, '')).replace(/(?<![\p{L}\p{N}])D[Jj](?=\p{Lu}\p{Ll}{2})/gu, 'DJ ').replace(/\bx[- ]mas\b/ig, 'xmas').replace(/\bnu: ?tone\b/ig, 'NuTone').replace(/\b(?:2|two|too) ?many ?dj['’]?s\b/ig, '2ManyDJs').replace(/\bspace ?92\b/ig, 'Space Ninetytwo').replace(/\bnrg ?2000\b/ig, 'NRG Twothousand').replace(/\benergy ?2000\b(?=.*\b(?:19|20)\d\d\b)/i, 'Energy').replace(/\bT\.?W\.?A\.? *\(?Trannies With Attitude\)?|\bTrannies With Attitude\b/ig, 'TWA')
  // DJ Promo, whose name means something else nearly everywhere: "Promo @ Thunderdome", "Base Alert & Promo @ Defqon 1". The names list knows him by his own as well.
  .replace(/(?<=^\s*|[&+,/|]\s*|\b(?:vs?\.?|b2b|ft\.?|feat\.?)\s+)(?:dj )?promo(?=\s*(?:@|&|\+|b2b\b|vs\b|- ?live\b|live (?:@|at)|and\b|\())/ig, 'Sebastian Hoff').replace(/(?<!\bno )(?<![\p{L}\p{N}])m\.?c\.?[ -]m\.?c\b\.?(?!['’]?s\b)/giu, 'MCMC') // the one who goes by MC MC
  // "06 Braam Alberts Live @ ...", "1.- DJ Txapu @ ...": the number of the file.
  .replace(/^(?:0\d[ .)_-]+|\d{1,2}(?:\.-|\)|\. -| - )\s*)(?=\p{L}[^@]{1,70}(?:@|\blive\b))/iu, '')
  // "Let it Roll Festival - 04 - Rido (Metalheadz) @ Military Area Benešov (02.08.2013)": the night first, then the running order.
  .replace(/^([^@]{3,70}?) - \d\d - ([^@]+?) @ ([^@]+\(\d\d\.\d\d(?:\.\d{2,4})?\))$/, '$2 @ $1 - $3')
  // "Sasha.Shelleys.Laserdome.15.2.91" has dots for spaces.
  .replace(/^\S+$/, (w) => ((w.match(/\+/g) || []).length >= 2 && !/\+[^+]*[&,]/.test(w) ? w.replace(/\+/g, ' ') : (w.match(/\.(?=[a-z])/gi) || []).length >= 2 ? w.replace(/(?<=[\p{L}\d])\.([&+@-])\.(?=[\p{L}\d])/gu, ' $1 ').replace(/(?<=[a-z])\.(?=\S)|(?<=\d)\.(?=[a-z])/gi, ' ') : w))
  // So have "Dave.Angel.Live.Obsession.1993_2" and "gayle.san.at.awakenings.festival.03-07-2004.rel.by.ls4u.org 2003", where a word or two comes after it.
  .replace(/(?<!\S)(?!www\.)\S{12,}(?!\S)/gi, (w) => { const part = w.split(/\.+/); return part.length > 2 && part.filter((x) => /\p{L}{3}/u.test(x)).length > 1 && !(part.length < 5 && /\.(?:com|net|org|co|uk|de|hu|to|es|fm|tv|info|it|nl|be|fr|pl|ro|ru|pt)(?:\/\S*)?$/i.test(w)) ? w.replace(/(?<=[\p{L}\d])\.([&+@-])\.(?=[\p{L}\d])/gu, ' $1 ').replace(/(?<=[\p{L})\]])\.(?=\S)|(?<=\d)\.(?=\p{L})/gu, ' ') : w; })
  .replace(/\b(Mr|Dr)\.(?=\s?[A-Z])/g, '$1') // "Mr. Traumatik"
  // "D J Adrian Street", "M C Natz" and "N Y E".
  .replace(/(?<![\p{L}\p{N}.'&-])([dm]) ([jc])(?='?s? [\p{L}\p{N}]{2})/giu, (m, a, b) => (/^(?:dj|mc)$/i.test(a + b) ? a + b : m)).replace(/\bn(?: y e|\.y\.e)\b\.?/ig, 'NYE')
  // The site a tape came from, tacked on the end: "... 1989 - Side A @ www.oldskoolanthemz.com", "...@TAPE to Digital.mp3".
  .replace(/\s*@\s*(?:www\.[\w.-]+|tape to digital(?:\.mp3)?)\s*$/i, '').replace(/\.ia(?=\s|$)/g, '')
  // Names with an "at" or a "with" in them: Mark With A K, Man At Arms.
  .replace(/\bmark with an? ?['"]?k\b['"]?/ig, 'Mark Withak').replace(/\bman at arms\b/ig, 'Man-at-Arms')
  // "V.I.N.C.E", "Mark N.R.G." and "L.T.J Bukem", as most people write them.
  .replace(/(?<![\p{L}\p{N}.])(?:V\.I\.N\.C\.E|L\.T\.J|N\.R\.G|O\.B\.I|J\.D\.A|I\.C\.O\.N|A\.M\.C|H\.O\.S\.H|D\.O\.D|S\.K\.T|M\.O\.S|A\.I\.P|M\.I\.K|U\.D\.O|D\.N\.A|A\.N\.I|H\.M\.S|S\.H\.O\.K\.K|A\.D\.H\.S|M\.A\.W)(?!\.?[\p{L}\p{N}])\.?/giu, (m) => m.replace(/\./g, ''))
  // "SP:MC", "Randall w' MC Marley", "Dougal wae MC Magika".
  .replace(/\bSP ?: ?MC\b/ig, 'MC SP').replace(/(?<=[\p{L}\p{N})] )w['’.]?(?= \p{Lu})/gu, 'w/').replace(/(?<=\s)wae(?=\s+(?:mc|dj|mcmc)\b)/ig, 'w/').replace(/\bdouble\s*-\s*d\b/ig, 'Double D').replace(/\bre\s*[-&]\s*style\b/ig, 'Re-Style').replace(/\bv\.h\.s\b\.?/ig, 'VHS')
  // "Fuse, B-Brussels", "La Rocca, B-Lier": the B is for Belgium. "Sasha (better rip)".
  .replace(/(?<=, )B-(?=\p{Lu}\p{Ll}{2})/gu, '').replace(/\((?:better|new|good) rip\)/ig, '').replace(/\btheeclipse\b/ig, 'the eclipse').replace(/\bleedswarehouse\b/ig, 'Leeds Warehouse')
  // Internet Archive collections are no night either: "... @ UK Rave tapes 1988-1993 + flyers (front & back)".
  .replace(/\s@\s(?:uk rave (?:mix)?tapes\b|a tape collection\b|rave tapes \().*$/i, '')
  // A stage is no night: "Hardwell @ Mainstage, Tomorrowland". Toru S. lists the producers of the tunes he played, not other DJs.
  .replace(/(?<=@\s*)(?:the )?main ?stage\s*,\s*/ig, '').replace(/^(\W*toru s\b.*?)\s+ft\b.*$/i, '$1').replace(/\bv@n\b/ig, 'van')
  // Files named the way radio rips were shared: "01-kasper papol-live at fuse brussel-dab-02-24-2007-hsalive".
  .replace(/^\d\d-(?=\D)(.+?)(?:\s?-\s?(?:sat|cable|dab|dvb-?[cs]|stream|fm|line|sbd|web|ix|net|cabl))?\s?-\s?(\d\d-\d\d-\d{4})-[a-z0-9]+(?:\.mp3)?$/i, (m, body, d) => `${body.replace(/\s?-\s?(?=live (?:at|in|from)\b)/i, ' - ')} (${d})`).trim();

const GIVEN_NAME = /^(?:ali|ben|bob|dan|ed|ian|jan|jay|jim|jo|joe|jon|ken|kev|kim|lee|leo|liz|luc|max|ned|pat|pam|ray|rob|rod|ron|roy|sam|sid|stu|sue|ted|tim|tom|zoe)$/i;
function titleCase(s) {
  return s.split(' ').map((w, n, all) => {
    if (!w) return w;
    if (/^(?:\p{L}\.){1,4}\p{L}?\.?$/u.test(w)) return w.toUpperCase().replace(/\.$/, ''); // A.P.B
    if (/^\p{L}\.\p{L}{2,}$/u.test(w)) return w.slice(0, 2).toUpperCase() + titleCase(w.slice(2)); // F.Zappala
    if (/^[A-Z0-9&'-]{2,3}$/.test(w) && !/^(?:AND|THE|VS|VAN|VON|DER|DEN)$/.test(w) && !(all.length > 1 && /^(?:DEL|DE|DI|DA|LA|LE|EL|LOS|LAS|TEN|TER|VOM|OF)$/.test(w)) && !GIVEN_NAME.test(w)) return w;
    return w.split('-').map((p) => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p)).join('-').replace(/^([DLO]['’])(\p{Ll})(?=\p{L}{2})/u, (m, d, c) => d + c.toUpperCase()); // D'Andrea
  }).join(' ');
}

// "(?<=... .*)\\benergy\\b" looks back over the title from every letter in it, which is slow. The rest of the pattern alone rules most titles out.
function quick(src) {
  let at = 0;
  while (/^\(\?<[=!]/.test(src.slice(at))) { let deep = 0, i = at; do { if (src[i] === '\\') i++; else if (src[i] === '(') deep++; else if (src[i] === ')') deep--; i++; } while (deep); at = i; }
  return at ? new RegExp(src.slice(at), 'i') : null;
}

export function makeParser(eventsDoc, artistsDoc, trustedList = []) {
  // "%IT%" in a pattern stands for a list in `words`, used by more than one night.
  if (eventsDoc.words) for (const e of eventsDoc.events) for (const k of ['match', 'not', 'else', 'also', 'sure']) if (e[k]) e[k] = e[k].map((src) => src.replace(/%([A-Z]+)%/g, (m, w) => eventsDoc.words[w] ?? m));
  // Slips of the keys that can only be one night ("Distruxhon", "Uprisng", "Vibalite"), put right before anything else is read.
  const slips = new Map(Object.entries(eventsDoc.slips || {}).flatMap(([right, wrong]) => wrong.map((w) => [w, right])));
  const slip = slips.size ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${oneOf([...slips.keys()])})(?![\\p{L}])`, 'giu') : null;
  const cased = (right, was) => (was === was.toUpperCase() ? right.toUpperCase() : /^\p{Lu}/u.test(was) ? right.replace(/(?<!\p{L})\p{L}/gu, (c) => c.toUpperCase()) : right);
  // "Darren+Jay", and "Force   Styles" where the "&" got lost.
  const paired = (t) => t.replace(/(?<!\p{L})(\p{L}{2,})\+(\p{L}{2,})(?!\p{L})/gu, (m, a, b) => (dict.has(`${a} ${b}`.toLowerCase()) ? `${a} ${b}` : m)).replace(/(?<!\p{L})(\p{L}{2,}) {2,3}(\p{L}{2,})(?!\p{L})/gu, (m, a, b) => (dict.has(`${a} & ${b}`.toLowerCase()) ? `${a} & ${b}` : m))
    .replace(/(?<=\b(?:various|mixed|different|many|all|several|other|trance|techno|house|music|musical|dance|hardcore|genre) style)s\b/gi, ''); // no Darren Styles in "various trance styles"
  const glued = (t) => t.replace(/(?<![\p{L}\p{N}])MC(?=[A-Z0-9])([\p{L}\p{N}-]{2,})/gu, (m, x) => (x !== 'MC' && dict.get(x.toLowerCase())?.mc ? 'MC ' + x : m)); // "MCGQ"
  const soul = (t) => (/\bmind\b.{0,5}\bbody\b/i.test(t) && /199[12]|\b9[12]\b|sept|universe/i.test(t) ? t.replace(/(?:\b(?:the )?universe['’]?s?\b[ :,"'(-]*)?\bmind[ ,.&]+body[ ,.&]+(?:(?:and|n) )?soul\b['")]*(?: (?:&|and) the universe\b)?/i, 'Universe "Mind Body & Soul"') : t);
  const clean = (title) => { const t = soul(paired(glued(tidied(title)))); return clubFirst(slip ? t.replace(slip, (m) => cased(slips.get(m.toLowerCase()), m)) : t); };
  // Spanish collectors put the club first: "RADICAL @ Dj Napo, ''Fiesta del Agua'', Torrijos, 17-07-2010", "ACTV @ Marzo 1989".
  const CLUBS = /^(chocolate|actv|barraca|spook(?: factory)?|puzzle|n\.?o\.?d\.?|espiral|heaven|arsenal|central(?: rock)?|radical|new world|over ?drive|pantheon|attica|laberinto|cyberian|epsilon|bachatta|plastic|infinity|expreso|specka|kea|omen|family club|ku ibiza|amnesia ibiza|space of sound|level|consulado|bali hai|coliseum|pont aeri|scorpia|xque|chasis|psicodromo)\s*@\s*(?=(?:\d{1,2} ?º|a(?:ñ|n)o\b|aniversario|enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep(?:t|tiembre)?\b|octubre|noviembre|diciembre|verano|invierno|primavera|oto(?:ñ|n)o|nochevieja|navidad|semana santa|cierre|apertura|fiesta|remember|\d{1,2}[-./ ]\d))/iu;
  function clubFirst(t) {
    const m = /^([^@]{2,35}?)\s*@\s*(dj\.? +[^,@]{2,80}?)\s*(?:,\s*([^@]*))?$/iu.exec(t);
    if (m && !/(?<!\p{L})(?:djs?|mcs?|live|b2b|vs|sets?|mix|ft|feat)(?!\p{L})/iu.test(m[1]) && !hasPerson(m[1])) return `${m[2]} @ ${m[1]}${m[3] ? ', ' + m[3] : ''}`;
    return t.replace(CLUBS, '@ $1 ');
  }
  const trusted = new Set(trustedList.map((u) => u.toLowerCase()));
  const events = eventsDoc.events.map((e) => ({
    ...e,
    res: e.match.map((src) => Object.assign(new RegExp(src, 'ig'), { first: quick(src) })),
    nots: (e.not || []).map((src) => Object.assign(new RegExp(src, 'i'), { general: /^(?:radio|podcast|mix|music|house)$/.test(src) })),
    elses: (e.else || []).map((src) => new RegExp(src, 'i')), // somebody else's night by the same name
    home: e.city ? new RegExp(`(?<!\\p{L})(?:${esc(e.city)}|${esc(e.city.normalize('NFD').replace(/\p{M}/gu, ''))})(?!\\p{L})`, 'iu') : null, homeUntil: BIG_TOWN.test(e.city || '') ? 2003 : 2012,
    sures: (e.sure || []).map((src) => new RegExp(src, 'i')), // what leaves no doubt: "North 30", "North Radical"
    alsos: (e.also || []).map((src) => new RegExp(src, 'i')), // what can follow the name and still be the same night: "Sensation Innerspace"
    backs: (e.back || []).map((src) => new RegExp(src, 'i')), // what says a set from after the night stopped is still theirs
  }));

  // Name dictionary: lower-case variant -> { dj: name, mc: name }. DJ Storm and MC Storm are two different people.
  const dict = new Map();
  const add = (variant, name, role) => {
    const k = variant.toLowerCase();
    const cur = dict.get(k) || { dj: null, mc: null };
    cur[role] ??= name; dict.set(k, cur);
  };
  for (const n of artistsDoc.djs) { add(n, n, 'dj'); if (/^dj /i.test(n)) add(n.slice(3), n, 'dj'); if (/ & /.test(n)) add(n.replace(/ & /g, ' and '), n, 'dj'); }
  for (const n of artistsDoc.mcs) { add(n, n, 'mc'); if (/^mc /i.test(n)) add(n.slice(3), n, 'mc'); }
  for (const [variant, name] of Object.entries(artistsDoc.aliases || {})) {
    const base = dict.get(name.toLowerCase()), v = variant.toLowerCase();
    if (!base) continue;
    const cur = dict.get(v), mc = !base.mc && base.dj && cur?.mc; // "Styles" is Darren Styles, and there is an MC Styles too
    dict.set(v, mc ? { dj: base.dj, mc } : base);
    if (/^dj /.test(v) && !dict.has(v.slice(3))) dict.set(v.slice(3), base);
  }
  // "Digweed" and "Bukem" by themselves are John and LTJ. With another first name in front they are somebody else: Carlos Rios is not Toni Rios.
  const surnames = new Set();
  for (const [v, name] of Object.entries(artistsDoc.surnames || {})) { const base = dict.get(name.toLowerCase()); if (base && !dict.has(v)) { dict.set(v, base); surnames.add(v); } }
  for (const [v, name] of Object.entries(artistsDoc.afterMc || {})) for (const l of ['mc ', "mc's ", 'mcs ', ...(/^\d/.test(v) ? ['mc'] : [])]) dict.set(l + v, { dj: null, mc: name }); // only somebody straight after "MC": MC B, MC Intro
  for (const v of ['unknown', 'dj unknown', 'dj-unknown', 'promo']) dict.delete(v); // see isUnknown; and DJ Promo needs his DJ
  const alsoPlaces = new Set((artistsDoc.alsoPlaces || []).map((n) => n.toLowerCase())); // acts with a club or a hall of the same name
  const bare = (t) => t.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '').replace(/^dj/, '');
  // Acts whose names have a number in them or start with "The", and others that read like a description: them when nothing else stands with it between two separators ("DVS1 @ Tresor", "Yves Deruyter & The Fly").
  const tidy = (n) => n.toLowerCase().replace(/["*!?.…~#<>«»:'’-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/ (?:live(?: ?set| pa| act)?|dj ?set|p a)$/, ''), whole = new Map((artistsDoc.whole || []).map((n) => [tidy(n), n]).concat([['w and w', 'W&W'], ['the k l f', 'The KLF'], ['mach1', 'Mach 1']]));
  const nobody = new Set((artistsDoc.nobody || []).map((n) => n.toLowerCase())); // left over from titles, and never a person unless "DJ" or "MC" is straight in front
  // "Kenny Sharp" is also written "Kenny-Sharp" and "Kennysharp".
  for (const [v, base] of [...dict]) if (/[ -]/.test(v)) for (const gap of [' ', '-', '']) {
    const w = v.replace(/ - |[ -]/g, gap);
    if ((gap || w.length >= 7) && !dict.has(w)) dict.set(w, base);
  }
  const variants = [...dict.keys()].sort((a, b) => b.length - a.length);
  const careful = (v) => GIVEN.has(v) || ALONE.has(v) || WORDS.has(v) || surnames.has(v);
  const strongVariants = variants.filter((v) => v.includes(' ') || v.includes('-') || (v.length >= 6 && !WEAK.has(v) && !careful(v)));
  const nameRe = (list) => new RegExp(`(?<![\\w']|(?<![\\w'])[e-z]-)(?:${oneOf(list)})(?![\\w'])`, 'ig'); // "X-TRA" is not MC T.R.A
  const anyName = nameRe(variants);
  const carefulName = nameRe(variants.filter(careful));
  const somebody = nameRe(variants.filter((v) => !WORDS.has(v))); // the ones that point to a person by themselves
  const strongName = nameRe(strongVariants);
  const word = oneOf(variants.filter((v) => WORDS.has(v)));
  const opens = new RegExp(`^\\W*(?:${oneOf(variants.filter((v) => WORDS.has(v) && dict.get(v).dj))})\\s*(?:$|[-–—,&+/|:;@~(]|(?:b2b|w\\/|live|at|with|feat|ft|mc)\\b)|(?<![\\w'])(?:djs?|mcs?)['’]?s?[ .]+(?:${word})(?![\\w'])`, 'i');
  const hasPerson = (t) => { somebody.lastIndex = 0; return somebody.test(t) || opens.test(t); };
  // What may stand either side of a name that has to be on its own: nothing, a separator, or a word that is no part of a name.
  const JOIN = '(?:b2b|vs?\\.?|and|with|w\\/|n|x|aka|ft\\.?|feat\\.?|featuring|plus)';
  const EDGE = '[-–—,&+/|:;.~"*!?…#<>«»()\\[\\]]';
  const before = new RegExp(`(?:^|${EDGE}|(?<![\\w'])(?:${JOIN}|the))\\s*$`, 'i');
  const after = new RegExp(`^\\s*(?:$|${EDGE}|${JOIN}(?![\\w']))`, 'i');
  const noName = (w) => { const k = w.toLowerCase().replace(/^['"]+|['"!?.]+$/g, ''); return STOP.has(k) || LONE.has(k) || TOPIC.has(k) || PLACES.has(k); };
  const beside = (w) => noName(w) || (careful(w.toLowerCase()) && !surnames.has(w.toLowerCase()) && dict.has(w.toLowerCase())); // "Daz Attack": two of them, not one
  const FOUND = '\u0002'; // where somebody has just been taken out
  // "Producer Mix" and "Vibes Vol 4" are descriptions.
  const DESCRIBED = /^\s*(?:vol(?:ume)?|sessions?|anthems?|classics?|mix(?:es)?|tour|records?|recordings|arena|room|fm|radio|podcast|show|party|magazine)\b/i;
  const standsAlone = (text, s, e, strict, list) => {
    let pre = text.slice(0, s), post = text.slice(e);
    if (strict && !list) return before.test(pre) && after.test(post);
    pre = pre.replaceAll(FOUND, ','); post = post.replaceAll(FOUND, ',');
    if (strict) { // a run of MCs: "Mcs Stompin Jet Massive"
      const l = /([^\s,&+/|]+)\s*$/.exec(pre), r = /^\s*([^\s,&+/|]+)/.exec(post), ours = (w) => w && careful(w[1].toLowerCase()) && dict.has(w[1].toLowerCase()) && !(surnames.has(text.slice(s, e).toLowerCase()) && (GIVEN.has(w[1].toLowerCase()) || /^(?:ben|bob|dan|ed|jim|jo|joe|jon|ken|kev|lee|max|ray|rob|ron|roy|sam|stu|ted|tim|tom)$/i.test(w[1])));
      return (before.test(pre) || ours(l)) && (after.test(post) || ours(r));
    }
    if (DESCRIBED.test(post)) return false;
    if (!before.test(pre) && !/\d\s*$/.test(pre)) { const w = /([^\s,&+/|]+)\s*$/.exec(pre); if (!w || !beside(w[1])) return false; }
    if (!after.test(post) && !/^\s*\d/.test(post)) { const w = /^\s*([^\s,&+/|]+)/.exec(post); if (!w || !beside(w[1])) return false; }
    return true;
  };
  const firstName = new RegExp(`(?<![\\w'])(?:${FIRST_NAMES}|jean)(?:\\s|-)$`, 'i');

  // "Billy 'Daniel' Bunter", "Norris (Da Boss) Windross": the nickname in the middle is no night and nobody else.
  const NICK = /(?<![\p{L}\p{N}])(\p{L}[\p{L}.-]+)\s*["'`´‘’“”(*]{1,2}\s*(\p{L}[\p{L} .&-]{1,18}?)\s*["'`´‘’“”)*]{1,2}\s*(\p{L}[\p{L}-]*)/gu;
  const unquote = (t) => t.replace(NICK, (m, a, n, b) => [`${a} ${n} ${b}`, `${a} ${b}`].find((k) => dict.has(k.toLowerCase())) || m);

  // "Kanji Kinetic", "Marko De La Rocca", "Cold Fusion": names with a night's name inside them.
  const inside = [...dict.keys()].filter((k) => k.includes(' ') && events.some((e) => e.res.some((r) => { r.lastIndex = 0; const m = r.exec(k); return m && m[0].length < k.length; })));
  const insideName = new RegExp(`(?<![\\p{L}\\p{N}])(?:${oneOf(inside)})(?![\\p{L}\\p{N}])`, 'giu');

  // "Rido (Metalheadz, Disturbed) @ Military Area", "Dj Scott (Hanger 13) @ TFI Friday": a label or a residency in brackets, with the real place after the @.
  const inBrackets = (title, s, t) => {
    const a = Math.max(title.lastIndexOf('(', s), title.lastIndexOf('[', s)); if (a < 1 || /[)\]]/.test(title.slice(a, s)) || !/\p{L}/u.test(title.slice(0, a))) return false;
    const z = title.slice(t).search(/[)\]]/); return z >= 0 && /^[)\]][^@()]{0,30}@/.test(title.slice(t + z)) && !/\d|birthday|anniversary|gashouder|festival|reunion|party|\sx\s/i.test(title.slice(a + 1, s) + ' ' + title.slice(t, t + z)); // "(Dreamscape 20)" is the night after all
  };

  function matchEvents(title, uploader, year = 0) {
    const hits = []; let elsewhere = false, left = false; const people = [], labels = [], played = /@|\blive (?:at|from|in)\b/i.test(title); // "Ran-D @ Qlimax 2019" posted by a radio station
    if (inside.length) title.replace(insideName, (m, at) => { people.push([at, at + m.length]); return m; });
    for (const e of events) {
      if (e.elses.length && e.elses.some((r) => r.test(title)) && !e.nots.some((r) => r.test(title)) && e.res.some((r) => { r.lastIndex = 0; return r.test(title); })) { elsewhere = true; continue; }
      if (e.nots.some((r) => r.test(title) || (uploader !== 'ravetapepodcast' && !(played && r.general) && r.test(uploader || '')))) continue;
      for (const r of e.res) {
        if (r.first && !r.first.test(title)) continue;
        r.lastIndex = 0; let m;
        while ((m = r.exec(title))) {
          // "(Bionic Arena) @ Westfest": a name followed by Arena is a room, not the event.
          // "DJ Quest" is a person, not the event Quest.
          // "Eclipse 100.4 FM" and "Obsession FM" were pirate stations.
          if (!/^\s+(?:arena|room|stage|tent)\b/i.test(title.slice(m.index + m[0].length)) && !(e.group !== 'radio' && /^["'’)\]]?[\s,-]{0,3}(?:\d{2,3}(?:[.,]\d{1,3})? ?)?(?:f\.?m\b|mhz\b)/i.test(title.slice(m.index + m[0].length))) && !(e.ambiguous && /(?:^|[^a-z])(?:dj|mc)\s+$/i.test(title.slice(0, m.index))) && !(inBrackets(title, m.index, m.index + m[0].length) && labels.push([title.lastIndexOf('(', m.index) + 1 || title.lastIndexOf('[', m.index) + 1, m.index + m[0].length + title.slice(m.index + m[0].length).search(/[)\]]/)])) && !people.some(([a, b]) => m.index >= a && m.index + m[0].length <= b && m[0].length < b - a)) hits.push({ e, s: m.index + (/^(?:@|at\b)\s*/i.exec(m[0])?.[0].length || 0), t: m.index + m[0].length }); // the "@" is no part of the name
          if (m[0].length === 0) r.lastIndex++;
        }
      }
    }
    // The Eclipse in Coventry shut in 1992, so "Eclipse U18s 31.3.2009" is another place by that name, unless it says it was a reunion.
    if (year && !BACK.test(title)) for (const h of [...hits]) if (h.e.gone && year > h.e.gone && !h.e.backs.some((r) => r.test(title)) && !h.e.home?.test(title)) { hits.splice(hits.indexOf(h), 1); left = true; }
    hits.sort((a, b) => (b.t - b.s) - (a.t - a.s) || a.s - b.s);
    const kept = [];
    for (const h of hits) if (!kept.some((k) => h.s < k.t && k.s < h.t)) kept.push(h);
    kept.sort((a, b) => a.s - b.s);
    kept.elsewhere = elsewhere || (labels.length > 0 && !NOT_LIVE.test(title) && !/\b(?:exclusive|guest|mini) (?:\w+ )?mix\b|\bbunker #|\b1 ?xtra\b|\bsirius\b/i.test(title)); // somebody of theirs, playing at another place
    kept.labels = labels; kept.left = left;
    return kept;
  }

  // A night we have no entry for is still worth having when the title reads like a recording of one:
  // a DJ or MC we know, at a place, with a date from the rave years. Shows, podcasts and studio mixes are not.
  const NOT_LIVE = /\b(?:\w*radio\w*|\w*fm|key ?103|kiss ?100|kool london|bbc|breezeblock|peel sessions?|\w+ feed|full album|unmixed|mixed by|podcasts?|studio|essential mix|guest mix|exclusive mix|promo|episodes?|ep\.? ?\d+|mini ?mix|mega ?mix|mix ?tapes?|in the mix|classics mix|tribute|interviews?|documentary|trailer|tutorial|album|official|remix(?:es)?|playlist|hot 97|hip ?hop|r ?(?:&|n) ?b|live ?stream(?:ed)?|twitch|lockdown|quarantine|isolation|compilation|sessions? \d+|shows?|tracklist only)\b/i;
  // People digitising their own tapes often write no more than "DJ NOYA 9-12-1994 SIDE A".
  const LABELLED = new RegExp(`(?<![\\w'])(?:djs?|mcs?)\\.?\\s+(?:${oneOf(variants)})(?![\\w'])`, 'i');
  const ANY_LABEL = /(?<![\w'])(?:djs?|mcs?)\.?\s+[\w'][\w'.-]+/i;
  const SIDE = /\bside\s*(?:[ab12]|one|two)\b|\b[ab] side\b|\btape ?(?:pack|\d+)\b|\bc ?(?:60|90)\b/i;
  function liveSet(title, uploader) {
    const t = clean(title);
    if (NOT_LIVE.test(t) || /\b(?:radio|podcast)\b|fm$/i.test(uploader || '')) return false;
    const d = parseDate(t);
    const fullDate = Boolean(d.date && d.date.length === 10);
    const at = /@|\blive (?:at|from|in)\b| at (?=[A-Z])|\blive on (?=\d{2,3}\.\d)/i.test(t) && (/@|\blive /i.test(t) || / at (?=[A-Z])/.test(t));
    const withMc = /\bmc'?s?\b|\bw\/|\bm\.c\b/i.test(t);
    strongName.lastIndex = 0;
    const known = strongName.test(t);
    if (known && d.year && d.year <= 2012 && (at || withMc || fullDate)) return true;
    if (known && at && fullDate) return true;
    if (at && d.year && d.year <= 2005) return true;
    if (/\btape ?packs?\b/i.test(t) && d.year && d.year <= 2010) return true; // "Amazon, Original Junglists (1995) 8 tape pack"
    if (/\bmix\b/i.test(t)) return false;
    const side = SIDE.test(t);
    if ((known || LABELLED.test(t)) && ((d.year && d.year <= 2007 && (fullDate || side || at || withMc)) || (!d.year && side))) return true;
    if (ANY_LABEL.test(t) && d.year && d.year <= 2005 && (fullDate || side)) return true;
    let dj = false, mc = false;
    t.replace(somebody, (m) => { const x = dict.get(m.toLowerCase()); if (x.mc) mc = true; else dj = true; return m; });
    return known && dj && mc && withMc;
  }

  // A gentler test, only for accounts whose uploads are plainly a collection of old rave tapes.
  function tape(title) {
    const t = clean(title);
    if (NOT_LIVE.test(t)) return false;
    const d = parseDate(t);
    const who = hasPerson(t) || ANY_LABEL.test(t);
    const side = SIDE.test(t);
    if (/\bdjs?\b.*\bmc'?s?\b/i.test(t)) return true; // "DJ Rob ~ MC Banks"
    if (d.year && d.year <= 2010) return who || side || /@|\blive\b/i.test(t) || Boolean(d.date && d.date.length === 10);
    if (d.date?.length === 10 && /@\s*\p{L}|\blive (?:at|from|in)\b/iu.test(t)) return true; // a collector's newer tapes: "Signum Live @ Luminosity 25-06-2017"
    return !d.year && who && side;
  }

  // Quick test used by the harvester to decide whether an upload is worth keeping at all.
  function mightMatch(title, uploader) { return matchEvents(clean(title), uploader).length > 0 || liveSet(title, uploader); }
  const names = (title) => matchEvents(clean(title), '').length > 0;

  function splitNames(text, role, out, opts = {}) {
    if (!text) return;
    let known = 0;
    const seen = { dj: 0, mc: 0 }, either = []; // names we hold as a DJ and as an MC go with the company they keep
    const add = (r, name, m) => { out[r].add(name); if (!out.said.has(name)) out.said.set(name, m); };
    if (role !== 'mc' && whole.has(tidy(text))) { const act = whole.get(tidy(text)); if (opts.collect) opts.collect.push(act); add('dj', act, text.trim()); return 1; } // "AKA AKA at Nature One", "X-Press 2", "W and W"
    const take = (d, first, m) => {
      known++;
      // DJ Attack and MC Attack are two people, so if one of those words is straight in front it has the last say.
      if (first && opts.label) { const r = role === 'mc' ? 'mc' : 'dj'; add(r, d[r] || d.dj || d.mc, m); return; }
      if (d.dj && d.mc) either.push([d, m, first && opts.lead]); else { const r = d.mc ? 'mc' : 'dj'; seen[r]++; add(r, d[r], m); }
    };
    let rest = text.replace(anyName, (m, at) => {
      const k = m.toLowerCase(), first = !text.slice(0, at).trim();
      if (careful(k) && !(first && opts.label && (!GIVEN.has(k) || !text.slice(m.length + at).trim()))) return m; // looked at once the others are out
      if (!/[ -]/.test(m) && firstName.test(text.slice(0, at))) return m; // "James Hype" is not DJ Hype, and Jean-Paul is not DJ Paul
      take(dict.get(k), first, m);
      return ' ' + FOUND + ' ';
    });
    // Everybody in this stretch is somebody we know: "Fallout & Energy", "Force &".
    const people = (role === 'dj' || opts.lead) && !rest.replace(carefulName, ' ').replace(/(?<![\w'])(?:b2b|vs?\.?|and|with|n|x|the)(?![\w'])|[\s,&+/|.\u0002-]/ig, '');
    const company = known > 0 || /\bb2b\b/i.test(text);
    rest = rest.replace(carefulName, (m, at, whole) => {
      const k = m.toLowerCase(), d = dict.get(k), first = !text.slice(0, text.toLowerCase().indexOf(k)).trim(), word = WORDS.has(k);
      if (!standsAlone(whole, at, at + m.length, word || surnames.has(k), role === 'mc' || opts.many || surnames.has(k))) return m;
      if (word && !(role === 'mc' || company || people)) return m;
      take(d, first, m);
      return ' ' + FOUND + ' ';
    });
    for (const [d, m, opener] of either) { const r = role === 'mc' || (seen.mc && !seen.dj && !opener) ? 'mc' : 'dj'; add(r, d[r], m); } // "Sharkey & Ribbs @ ...": the first is on the decks
    if (opts.knownOnly) return;
    let next = Boolean(opts.label); // the name straight after "DJ" or "MC"
    const parts = rest.split(/\s*(?:,|\u0002|&|\+|\/|(?<![\p{L}\p{N}'.])(?:b2b|vs?\.?|and|und|(?<=\p{L}{3} )y(?= \p{L}{3})|n|(?<!-)x|a\.?k\.?a\.?|ft\.?|feat\.?|featuring)(?![\p{L}\p{N}']|\.\p{L})|(?<=\p{L}{3})\.(?=\s+\p{L}{3}))\s*/iu);
    const several = known > 0 || parts.filter((x) => /\p{L}{2}/u.test(x)).length > 1;
    for (let part of parts) {
      const dotted = /^[^\p{L}]*(?:\p{L}\.){1,4}\p{L}?(?![\p{L}\p{N}])/u.test(part); // "A.B", "J.J.F. Live"
      part = part.replace(/["*!?.…~#<>«»]+/g, ' ').replace(/(?:^|\s)(?:live\s+)?p ?a\s*$/i, '').replace(/^['\s–—-]+|['\s–—-]+$/g, '').replace(/\s+/g, ' ').trim();
      if (known && !dotted) part = part.replace(/^(?:[yY]|et|und|ET|UND)\s+|(?<=\p{L}{3})\s+(?:[yY]|e|et|und|ET|UND)$/u, ''); // "Ricardo y Javi Aznar", "Mario Più e Franchino"
      const act = role !== 'mc' && (whole.get(tidy(part)) || whole.get(tidy(part.replace(/^(?:0?\d{1,2})(?:[.)]? |(?=\p{Lu}\p{Ll}{3}))/u, ''))));
      if (act) { next = false; if (opts.collect) opts.collect.push(act); else out.dj.add(act); if (!out.said.has(act)) out.said.set(act, part); continue; }
      if (!/\p{L}/u.test(part) || /\d/.test(part) || /www|\bcom\b|promotions?$|records$|radio$|\bfm$/i.test(part)) continue;
      const words = part.split(' '), told = next; next = false;
      const cut = words.findIndex((w) => STOP.has(w.toLowerCase().replace(/[^a-z?/]/g, '')));
      if (cut !== -1 && known) continue; // "Space debut set for ..." is a description, not another name
      const kept = (cut === -1 ? words : words.slice(0, cut)).filter((w) => !/^(?:dj|mc|djs|mcs)$/i.test(w));
      if (kept.length > 1 && !dotted && kept.every((w) => w.length === 1)) continue; // "Kirki Dee U C"
      if (!kept.length || kept.length > 5 || kept.filter((w) => !/^(?:de|la|le|los|las|van|der|den|von|del|di|da|du|el|ten|ter|y)$/i.test(w)).length > 3 || kept.every((w) => LONE.has(w.toLowerCase()) || (!told && TOPIC.has(w.toLowerCase())))) continue;
      if (!told && kept.some((w) => /^(?:xmas+|christmas|nye|bash|birthday\p{L}*|b-?day|reunion\S*|anniversary|launch|pre-?party|carnival)$/iu.test(w))) continue; // "Zone Merry Xmass", "Bassman VIP Bash"
      const place = kept.join('-').toLowerCase();
      if (PLACES.has(place) || kept.every((w) => PLACES.has(w.toLowerCase())) || (kept.length === 2 && PLACES.has(kept[0].toLowerCase()) && /^(?:uk|usa|us|nl|be|de|ger|germany|fr|france|it|italy|es|spain|ie|ireland|scotland|england|wales|holland|belgium|austria|switzerland|ch)$/i.test(kept[1]))) { if (!out.city) out.city = titleCase(kept.join(' ')); continue; }
      // "Space Ibiza", "Club Space", "Turbo Session": a club or a description, unless it is somebody who DJs under that name.
      if (!told && kept.some((w) => WORDS.has(w.toLowerCase())) && kept.every((w) => WORDS.has(w.toLowerCase()) || noName(w)) && !(kept.length === 1 && role !== 'mc' && (opts.lead || ((role === 'cand' || several) && dict.get(place)?.dj)))) continue;
      if (NOT_NAMES.has(kept.join(' ').toLowerCase()) && !(told && kept.length === 1)) continue;
      if (!told && nobody.has(kept.join(' ').toLowerCase())) { (out.struck ||= []).push(kept.join(' ').toLowerCase()); continue; }
      let name = dotted && kept.length > 1 && kept.every((w) => w.length === 1) ? dict.get(kept.join('.').toLowerCase())?.[role === 'mc' ? 'mc' : 'dj'] || kept.join('.').toUpperCase() : titleCase(kept.join(' '));
      if (kept.length === 1 && /^dj[a-z]{2}/i.test(place) && dict.get(place.slice(2))?.dj) name = dict.get(place.slice(2)).dj; // "DJSS", "DJRob"
      if (name.length === 1 && known) continue; // "DJ Ratty B" is side B
      if (name.length === 1 && told && role === 'dj') name = 'DJ ' + name; // DJ Q
      if (kept.length === 1) name = dict.get(place)?.[role === 'mc' ? 'mc' : 'dj'] || name;
      if (name.length < 2 || name.length > 28) continue;
      if (!out.said.has(name)) out.said.set(name, kept.join(dotted && kept.every((w) => w.length === 1) ? '.' : ' '));
      if (opts.collect) opts.collect.push(name); else out[role === 'mc' ? 'mc' : 'dj'].add(name);
    }
    return known;
  }

  // Whoever comes straight after "DJ" or "MC", when the words round the name threw the reading above: "MC Master Rhyme MC Attack", "Dj Vibe
  // Classico 8", "DJ NH3". And with nobody named at all, "Gorgon City DJ set @ ..." and the Italian "dj Stefano Bratti voice Franchino".
  const LABEL = /(?<![\p{L}\p{N}])(dj|mc)(?:['’]?s)?(?:[ .:]+|-(?=\p{L}))(?=[\p{L}\p{N}])/giu;
  const NAME_ENDS = /\s{2,}|\s[-–—]+(?:\s|$)|[-–—]+(?:\s|$)|[,&+/|()[\]{}:;~"“”<>@!*•=#?\u0002《》【】]|\s['‘](?=\p{L})|\.{2,}|(?<=\p{L}{3})\.(?=\s|$)|\.(?:mp[34]|wav|flac|m4a|wm[av]|avi|flv|mpe?g|aac|ogg|mov)\b|(?<![\p{L}\p{N}])(?:b\d?b|vs?\.?|versus|and|und|with|w\/|(?<=\p{L}{3} )(?:y|e|et)(?= \p{L}{3})|www|feat\.?|ft\.?|featuring|live|at|in|on|from|for|by|side|parts?|pt|cd ?\d*|tape ?\d*|disc|vol(?:ume)?|mix\p{L}*|sets?|sessions?|djs?|mcs?|pres|presents?|voice|voce|vox|vocalist|aka|hosted|recorded|anniversary|birthday|b-?day|bash|xmas|christmas|nye|new year\S*|full|special|tribute|megamix|unknown|track(?:list)?|demo|studio|radio|\d{1,2}(?:st|nd|rd|th))(?![\p{L}\p{N}])/iu;
  const NOBODY = /^(?:s|sets?|mix\p{L}*|teams?|contests?|competitions?|battles?|conventions?|crews?|lines?|line-?up|party|nights?|unknown|residentes|residents?|friendly|only|cuts?|tools?|school|academy|live|mag(?:azine)?|awards?|sessions?|station|box|top|championships?|dmc|packs?|lounge|shop|booth|cam|view|history|vinyl|playing|performance|collection|sample|producer|free|none|no|tba|tbc|id|various|support|legends|of|the|a|an|or|vs|for|feat|recording|recorded|version|edit|style|track|tracks|mode|mc|dj|in|on|at|set-?list|works?|kicks|lab|life|lets?|let['’]s|gets?|is|was|his|her|my|best|last|first|old|day|back|return|playlist|megamix|tape|tapes|cd|series|challenges?|remakes?|remix\p{L}*|remaster\p{L}*|bootleg|rework|section|b4|take|main|stage|debut|artists?|phase|heat|finals?|round|guest|classic|[\d.-]+(?:st|nd|rd|th|am|pm|h|x)?)$/iu;
  const flat = (t) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '');
  function sweep(text, out) {
    const have = () => [...out.dj, ...out.mc, ...[...out.dj, ...out.mc].map((n) => out.said.get(n) || '')].map(flat).filter(Boolean);
    const put = (role, name, said) => { const f = flat(name), g = flat(said); if (!f || have().some((h) => h === f || h === g || (g.length > 2 && h.includes(g)) || (h.length > 2 && g.includes(h)))) return; out[role].add(name); if (!out.said.has(name)) out.said.set(name, said); };
    const read = (role, tail, many) => {
      const cut = tail.search(NAME_ENDS); if (cut > 0 && out.dj.size && /^(?:birthday|b-?day|bash)/i.test(tail.slice(cut))) return; // "CJ Bolland at DJ Ghost Birthday Party"
      const words = (cut < 0 ? tail : tail.slice(0, cut)).trim().split(/\s+/).slice(0, 4); if (!words[0]) return;
      for (let n = words.length; n; n--) {
        const said = words.slice(0, n).join(' ').replace(/[.'’-]+$/, ''), k = said.toLowerCase(), d = dict.get(`${role} ${k}`) || dict.get(k);
        if (d && !(said.length === 1 && words[n])) return put(role, d[role] || d.dj || d.mc, said); // "DJ B 52"
      }
      const low = (w) => w.toLowerCase().replace(/^['’]+|['’.!-]+$/g, ''), first = low(words[0]);
      if (role === 'mc' && /^\d+[a-z]?$/.test(first)) return; // "cd 7 - mc 46a": cassettes
      if (NOBODY.test(first) && !(first === 'the' && words[1] && !NOBODY.test(low(words[1])))) return;
      if (many && first.length === 1) return; // "3 DJs x 6 decks"
      if (nobody.has(first) || (STOP.has(first) && first.length < 4 && first !== 'the')) return;
      const big = /^\p{Lu}/u.test(words[0]) && /\p{Ll}/u.test(tail), kept = [words[0]], all = words.length === 3 && words.every((w) => /^\p{Lu}/u.test(w));
      if (!/['’]s$/i.test(words[0])) for (const w of words.slice(1)) {
        const l = low(w); if (!l || STOP.has(l) || TOPIC.has(l) || LONE.has(l) || PLACES.has(l) || NOBODY.test(l) || (big && !/^[\p{Lu}\p{N}]/u.test(w))) break;
        if (/^\d+(?:\.\d+)?$/.test(l) && (kept[0].length > 1 || kept.length > 1)) break; // "DJ B 52"
        if (kept.length > 1 && kept.at(-1).length === 1 && kept[0].length > 1) break; // "Joe D Sean E"
        if (first !== 'the' && somebody.test((somebody.lastIndex = 0, w)) && !GIVEN.has(l) && l.length > 3) break; // a run of names with nothing between them
        kept.push(w); if (!all && kept.length === (first === 'the' ? 3 : 2) && kept.join('').length > 5) break;
      }
      let said = kept.join(' ').replace(/['’.]+$/, '');
      if (/['’]s$/i.test(said)) { if (/^\W*(?:\d+(?:st|nd|rd|th)\s+)?(?:(?:big|surprise|retirement|farewell)\s+)?(?:birthday|b-?day|bash|party|leaving|stag|wedding|last)\b/i.test(tail.slice(said.length))) return; said = said.slice(0, -2); } // "DJ Trev's National Anthems"
      const whole = said.toLowerCase(); if (nobody.has(whole) || (whole.length > 2 && PLACES.has(whole.replace(/ /g, '-'))) || /^\d+$/.test(whole) || said.length > 28) return;
      put(role, said.length === 1 ? role.toUpperCase() + ' ' + said.toUpperCase() : titleCase(said), said);
    };
    for (const m of text.matchAll(LABEL)) {
      const front = /([\p{L}\p{N}][\p{L}\p{N}'-]*)\s+$/u.exec(text.slice(0, m.index)), who = front && dict.get(front[1].toLowerCase());
      if (/^mc$/i.test(m[1]) && who?.mc && !/^\s*(?:dj|mc)\b/i.test(text.slice(m.index + m[0].length)) && !/(?<![\p{L}\p{N}])mc'?s?\s+$/iu.test(text.slice(0, front.index))) continue; // "Dynamite MC Main Stage"
      read(m[1].toLowerCase(), text.slice(m.index + m[0].length), /s[ .:-]*$/i.test(m[0]) && m[0].length > 3);
    }
    if (/(?<![\p{L}\p{N}])dj(?![\p{L}\p{N}])/iu.test(text) || out.dj.size) for (const m of text.matchAll(/(?<![\p{L}\p{N}])(?:voice|voce|vocalist)[ .:]+(?=\p{L})(?!of\b|by\b)/giu)) read('mc', text.slice(m.index + m[0].length));
    if (out.dj.size || out.mc.size) return;
    const m = /^[^\p{L}\p{N}]*([\p{L}\p{N}][^|@()[\]":,<>»«]{1,40}?)[\s([<>»-]*(?:live\s+)?(?<![\p{L}\p{N}])d\.?j\.?(?:[ -]?sets?(?![\p{L}\p{N}]|\s*:)|(?=\s*(?:live(?![\p{L}])|[|@(]|[-–—]\s|$)))/iu.exec(text.replace(/[\u200b-\u200f\u202a-\u202e]/g, '')); if (!m) return;
    m[1] = m[1].split(/\s[-–—]\s/).at(/@/.test(m[0]) ? -1 : 0).trim(); if (/^\p{Ll}/u.test(m[1]) && /\p{Lu}/u.test(text)) return; // "Marcelo Vitorino - EBM DJ Set", and not "After Dark comes Sunrise"
    const words = m[1].split(/\s+/); if (words.length > 4 || words.some((w) => { const l = w.toLowerCase(); return STOP.has(l) || TOPIC.has(l) || LONE.has(l) || PLACES.has(l) || NOBODY.test(l) && !/^\d{1,3}$/.test(l); }) || nobody.has(m[1].trim().toLowerCase())) return;
    const d = dict.get(m[1].trim().toLowerCase()); put('dj', d ? d.dj || d.mc : titleCase(m[1].trim()), m[1].trim());
  }

  // "DJ w/ MC @ Event "Edition" 3rd June 1995 Venue" or "DJ - Event 'Edition' - Venue - 3.6.95".
  // Words that describe a recording and are no night's name.
  const PLAIN = /\b(?:(?:mini|mega|demo|promo|studio|guest|vinyl|pool)?mix(?:es|ed|tape)?|sessions?|dj ?sets?|sets?|demo|promo|show|radio|fm|parts?|pt|vol(?:ume)?|tapes?|live|unknown|studio|broadcast|countdown|top ?\d+|hits|podcast|episode|classics|cd ?\d*|side|interview|album|remix(?:es)?|ep|anthems?|tunes?|tracks?|years?|month|special|bash|guest|collection|kits|ktu|warm ?up)\b|\d{3}/i;
  function guessEvent(title, date) {
    let s = -1;
    const at = title.lastIndexOf('@');
    // "Miss Djax at "Rimbu" at Kompass (Gent - Belgium) - 5 May 2018": the place is what stands before the town.
    const place = at === -1 && /^.{2,}\s+at\s+(?=[^\s"'(][^()"@]{1,38}\s\((?![^()]*\d\d)[^()]*\p{L}{3}[^()]*\))/iu.exec(title);
    // "Kenny Ken & MC Fearless LIVE! at The Seminar July 5, 2000", "Mark EG Live at WEMF 1998 - Side B".
    const live = at === -1 && !place && /\b[Ll](?:ive|IVE)!?\s+(?:[Aa]t|AT|[Ff]rom|FROM)\s+(?=["'(]*[\p{Lu}\d])/u.exec(title);
    if (at !== -1) s = at + 1;
    else if (place) s = place[0].length;
    else if (live) s = live.index + live[0].length;
    else {
      const inside = (i) => (title.slice(0, i).match(/\(/g) || []).length > (title.slice(0, i).match(/\)/g) || []).length; // "(Gent - Belgium)"
      const dashes = [...title.matchAll(/\s[-–—]\s/g)].filter((m) => !inside(m.index)); if (dashes.length >= 2) s = dashes[0].index + dashes[0][0].length;
      else if (dashes.length === 1 && date.span) {
        // "Dean Savonne - Empire Tonic 22.08.1992", "Craig Richards - Live at Fuse (13.03.1999)": one dash, the night, the date.
        const from = dashes[0].index + dashes[0][0].length, raw = title.slice(from, date.span[0]), named = raw.replace(/^(?:recorded )?live (?:at|from|in) (?:the )?/i, '');
        if (date.span[0] > from && /\p{L}{3}/u.test(named) && !hasPerson(named) && !PLAIN.test(named) && !/\p{L}{4}/u.test(title.slice(date.span[1]).replace(/\b(?:part|side|tape|disc|with|tracklist)\b/ig, ''))) s = from + raw.length - named.length;
      }
    }
    if (s === -1) return null;
    while (title[s] === ' ') s++;
    let stop = title.length;
    for (const re of [/"/g, /\s'(?=\S)/g, /\s[-–—]\s/g, /\(/g, /\s~/g, /,\s/g]) {
      re.lastIndex = s; const m = re.exec(title);
      if (m && m.index < stop) stop = m.index;
    }
    if (date.span && date.span[0] >= s && date.span[0] < stop) stop = date.span[0];
    const name = title.slice(s, stop).replace(/\s+(?:nye|new year'?s? eve|\d{1,3}|(?:19|20)\d\d|part \d+|pt\.? ?\d+|vol(?:ume)?\.? ?\d+|sides? ?(?:[ab12]|one|two))\s*$/i, '').replace(/[\s,.:;!-]+$/, '');
    if (live && (hasPerson(name) || PLAIN.test(name))) return null;
    if (name.length < 3 || name.length > 40 || !/[a-z]{3}/i.test(name) || /^(?:the )?(?:best of|unknown|various|live|studio)\b/i.test(name) || /\b(?:djs?|mcs?)\b/i.test(name)) return null;
    const key = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!key) return null;
    return { name, key, s, t: s + name.length };
  }

  // "Nina Kraviz (Trip Recordings, Galaxiid, Rekids) @ ...": which labels somebody is on, and not three more people.
  const noLabels = (t, uploader) => t.replace(/^((?:.{0,60}? - \d\d - )?[^()@]{2,60}?)\s*\(([^()]*,[^()]*)\)(?=[^@]{0,40}@)/, (m, who, list) => (!/[&+]|(?<![\p{L}\p{N}])(?:djs?|mcs?|b2b|vs?|ft|feat|with|and|w)(?![\p{L}\p{N}])/iu.test(list) && (uploader === 'evil_concussion' || /\b(?:records?|recordings?|rec\.|label)(?!\p{L})/iu.test(list)) ? who : m));

  function parse(item) {
    const uploader = item.uploader || '', whole = clean(item.title || ''), title = unquote(noLabels(whole, uploader));
    const isTrusted = trusted.has(uploader.toLowerCase());
    let date = parseDate(title);
    let hits = item.near ? [] : matchEvents(title, uploader, date.year);
    const byLabel = whole.includes('(') && !item.near && !hits.length ? matchEvents(whole, uploader, date.year) : []; // "Goldie (Metalheadz, Rhino) @ Recycle": one of theirs, playing at another place
    // After a night has stopped, its name alone says nothing ("Reggae Revolution 7-3-18"): there has to be a place, or somebody playing.
    const played = () => !NOT_LIVE.test(title) && (/@|\blive (?:at|in|from)\b/i.test(title) || liveSet(whole, uploader) || (date.date?.length === 10 && /\bmcs?\b/i.test(title) && hasPerson(title)));
    const elsewhere = !hits.length && Boolean(hits.elsewhere || byLabel.length || byLabel.elsewhere || (hits.left && played())), labels = hits.labels || [];
    // "Hangar 13 august 2002", "Dreamscape 2, Feb 1992": the number is the night's own, unless it makes a Friday or a Saturday of it.
    const own = /\b(?:(hang[ae]r)|dreamscape|hysteria)[ -]?(\d{1,2})(?=[\s,]+(?:of )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)/i.exec(title), ownAt = own ? own.index + own[0].length - own[2].length : -1;
    if (own && date.date?.length === 10 && date.span?.[0] === ownAt && (own[1] ? own[2] === '13' : ![5, 6].includes(new Date(date.date + 'T12:00Z').getUTCDay()))) date = parseDate(title.slice(0, ownAt) + ' '.repeat(own[2].length) + title.slice(ownAt + own[2].length));
    let guessed = null;
    if (!hits.length) {
      // Archive accounts we keep in full: read the event name from the title's layout instead.
      if (!item.keepAll && !elsewhere && !liveSet(whole, uploader) && !(item.collector && tape(title))) return null;
      guessed = guessEvent(title, date);
      const near = guessed && item.near?.find((e) => e.res.some((r) => { r.lastIndex = 0; return r.test(guessed.name); }));
      hits = [near ? { e: near, s: guessed.s, t: guessed.t, sure: true } : guessed
        ? { e: { id: 'a-' + guessed.key, name: guessed.name, auto: true, genres: [] }, s: guessed.s, t: guessed.t }
        : { e: { id: 'other', name: 'Other nights', genres: [] }, s: title.length, t: title.length }];
    }
    const hasMarker = /\b(?:djs?|mc'?s?|m\.c|b2b|hardcore|rave|jungle|makina|old ?sk(?:oo|u)l|tape ?pack|bouncy|techno)\b|\bw\//i.test(title);
    strongName.lastIndex = 0;
    const hasArtist = strongName.test(title);
    const firm = hits.filter((h) => !h.e.ambiguous);
    const accepted = [];
    const masked = hits.reduce((t, h) => t.slice(0, h.s) + ' '.repeat(h.t - h.s) + t.slice(h.t), title);
    const anyArtist = hasPerson(masked);
    // "DJ Freak - Nosebleed (05.07.97)": nothing but the night between the dash and the date.
    const onItsOwn = (h) => Boolean(date.year && date.year <= 2012 && date.span && date.span[0] >= h.t && /[-–—]\s*$/.test(title.slice(0, h.s)) && !/[\p{L}\p{N}]/u.test(title.slice(h.t, date.span[0]) + title.slice(date.span[1])));
    // "Omen, Frankfurt", "Coventry Eclipse", "The Haçienda, Manchester": the night's own town beside its name.
    const atHome = (h) => Boolean(h.e.home) && !(date.year > h.e.homeUntil) && h.e.home.test(title.slice(Math.max(0, h.s - 24), h.s) + ' | ' + title.slice(h.t, h.t + 30));
    const mcAndDj = (t) => { let mc = false, dj = false; t.replace(somebody, (m) => { const d = dict.get(m.toLowerCase()); if (d.mc && !d.dj) mc = true; else if (d.dj && !d.mc) dj = true; return m; }); return mc && dj; };
    for (const h of hits) {
      if (!h.e.ambiguous || h.sure) { accepted.push(h); continue; }
      if (h.e.sures.some((r) => r.test(title))) { accepted.push({ ...h, plain: true }); continue; }
      if (atHome(h)) { accepted.push({ ...h, plain: true }); continue; }
      // "Energy, The Eclipse", "Sunrise / Back To The Future": two nights side by side go together.
      { const l = accepted.at(-1); if (l && !l.weak && l.t <= h.s && /^[\s,&+/@"'-]*(?:(?:and|at|the|vs?)[\s"']+)*$/i.test(title.slice(l.t, h.s))) { accepted.push(h); continue; } }
      // After Dark closed in 2003: a later "After Dark" with nobody we know on it is most likely somebody's radio show.
      if (h.e.until && date.year > h.e.until && !anyArtist && !isTrusted) { accepted.push({ ...h, weak: true }); continue; }
      // "Renaissance - June 2012" is somebody's monthly show. Once anybody could post a mix, a name that is an everyday word has to be where it was played.
      if (h.e.loose && date.year >= h.e.loose && !anyArtist && !isTrusted && !PLAYED_AT.test(title.slice(0, h.s)) && !NIGHT_OUT.test(title.slice(h.t))) { accepted.push({ ...h, weak: true }); continue; }
      // Where the name sits is evidence too: "Fabio @ Quest 9th May 1992" or a title that opens with the event.
      const before = title.slice(0, h.s);
      const numbered = /^ \d{1,3}(?!\d)/.test(title.slice(h.t));
      const cue = h.s <= 1 || (date.year && date.year <= 2005 && /^the /i.test(h.e.name) && /^\W*the\s+$/i.test(before)) || /(?:^|\s)(?:at|-|–|—|\|)\s*$|@\s*$/i.test(before) || (anyArtist && /[a-z0-9]-$/i.test(before));
      // "Vibes Uprising 25th April 1996", "Hixxy Pleasuredome Lost In Paradise 02-03-1996": somebody we know, then the night, then a
      // date. And for somebody whose uploads are nearly all rave sets, less will do.
      const undated = date.span && date.span[1] <= h.s ? before.slice(0, date.span[0]) + before.slice(date.span[1]) : before;
      const billing = undated.trim() && !undated.replace(anyName, ' ').replace(/(?<![\w'])(?:djs?|mcs?|b2b|vs?|and|with|w\/|live|the|n|x|ft|feat)(?![\w'])|\d{1,2}(?=\s*$)|[\s,&+/|.~:()-]/ig, '') && hasPerson(before);
      // "Bad Company with MC Fearless at Innovation", "Steve Gurley @ Innovation 2000", "cd1 Maximes Allnighter Aug 05".
      const at = /(?:@|\bat)\s*["'(]*(?:the\s+(?:sound of\s+)?|club\s+)?$/i.test(before), disc = /^\W*(?:cd|tape|disc) ?\d+\W*$/i.test(before);
      if ((at && (hasArtist || date.date?.length === 10 || (date.year && date.year <= 2012))) || (disc && date.year)) { accepted.push(h); continue; }
      // "Ramos Pandemonium Andromeda 9": no date, but which one it was.
      if ((billing && /^[^\p{L}\p{N}]*(?:\p{L}+ )?\d{1,3}(?!\d)/u.test(title.slice(h.t))) || (date.year && (billing || (hasArtist && !h.e.strict))) || (item.keen && (anyArtist || date.year || cue || billing || SIDE.test(title)))) { accepted.push(h); continue; }
      if (h.e.strict) {
        if (isTrusted || firm.length || (hasMarker && (hasArtist || anyArtist) && date.year) || (cue && anyArtist && date.year) || (h.e.group === 'yorkshire' && mcAndDj(masked)) || onItsOwn(h)) accepted.push(h);
      } else if (isTrusted || firm.length || hasArtist || (hasMarker && date.year) || (cue && (date.year || anyArtist || numbered))) accepted.push(h);
      else if (hasMarker || cue) accepted.push({ ...h, weak: true });
    }
    // "The Leisurebowl" and "Venue 44" are halls: they stand for the night only when no night is named.
    if (accepted.some((h) => h.e.alone) && accepted.some((h) => !h.e.alone && !h.weak)) accepted.splice(0, accepted.length, ...accepted.filter((h) => !h.e.alone));
    // The night's name may be too ordinary to go on, and the title still read like a recording of a night.
    if (!accepted.length) return item.near || !(item.keepAll || liveSet(whole, uploader) || (item.collector && tape(title))) ? null : parse({ ...item, near: hits.map((h) => h.e) });

    // Blank out the event names and the date so what is left is people, edition and venue.
    const chars = title.split('');
    const blank = (s, t) => { for (let i = s; i < t; i++) chars[i] = '\u0001'; };
    for (const h of hits) blank(h.s, h.t);
    if (date.span) blank(date.span[0], date.span[1]);
    if (date.also) blank(date.also[0], date.also[1]);
    for (const [a, b] of labels) if (!hasPerson(title.slice(a, b))) blank(a, b);
    let work = chars.join('').replace(/\u0001+/g, ' | ');
    const left = work.replace(/_+/g, ' ').replace(NOT_PEOPLE, ' | ');
    // The sound is not a person: "Drum & Bass", "Happy Hardcore", "Power Hour".
    work = work.replace(/\bdrum\s*(?:'?n'?|and|&|\+)\s*bass\b|(?<![\p{L}\p{N}-])d\s?(?:&|n)\s?b(?![\p{L}\p{N}-])|\b(?:happy|uplifting|hard|speed|acid|uk) (?:hardcore|trance|house|techno|garage)\b|\bpower hour\b/igu, ' ');

    // "Youri at Cherry Moon (Lokeren - Belgium)": a town and a country, not two more people.
    let town = null;
    // "Winston Hazel. Saturday 7th March 2026": the day of the week goes with the date, which has been taken out by now.
    work = work.replace(/[\s.,]*(?<![\p{L}\p{N}])(?:mon|tues|wednes|thurs|fri|satur|sun)(?:day)?(?![\p{L}\p{N}])[\s.,]*(?=\|)/igu, ' ');
    // "Docklands & Acid Wars pres. Boys Noize @ ...": whoever presents is putting the night on, not playing at it, unless it is somebody we know.
    work = work.replace(/^([^|@"]{2,60}?)\s+(?:pres\.?|presents:?|präsentier(?:t|en):?|presenteert:?)\s+(?=([^|@]{2,60}))/iu, (m, x, y) => (/\s[-–—]\s|\b(?:live|at|djs?|mcs?)\b/i.test(x) || hasPerson(x) ? m : hasPerson(y) ? ' | ' : x + ' & '));
    work = work.replace(/\(\s*([\p{L}][\p{L}' .-]{1,38}?)\s*[-,/]\s*(?:belgium|holland|nl|the netherlands|netherlands|germany|france|spain|uk|england|scotland|wales|ireland|usa|italy|switzerland|austria|poland|portugal|brasil|brazil|japan|canada|hungary|czech republic|slovakia|slovenia|croatia|serbia|greece|sweden|norway|denmark|finland|russia|ukraine|romania|bulgaria|turkey|israel|australia|argentina|mexico|be|de|fr|ch)\s*\)/iu, (m, p) => { town = p.trim(); return ' | '; });

    let part = null;
    work = work.replace(/\(?\b(side\s*(?:a|b|one|two|[12])|part\s*\d+|pt\.?\s*\d+|cd\s*\d+|tape\s*\d+(?:\s*[ab]\b)?|disc\s*\d+)\b\)?/i, (m, p) => { part = titleCase(p.replace(/\s+/g, ' ')); return ' | '; });

    let arena = null;
    work = work.replace(/\b([a-z][\w']*(?: [a-z][\w']*)?)\s+(arena|room)\b/i, (m, a, kind) => {
      if (STOP.has(a.toLowerCase())) return m;
      arena = titleCase(a) + ' ' + titleCase(kind); return ' | ';
    });
    // "[Infected Area] Endymion @ In Qontrol", "[House] Tedd Patterson": where or what, not one more name.
    work = work.replace(/^\s*\[([^\]|]{2,40})\]\s*(?=[^\s|])/, (m, x) => { if (hasPerson(x) || /\b(?:djs?|mcs?|b2b)\b/i.test(x)) return m; if (/\b(?:area|stage|floor|hall?|foyer|room|arena|tent)\b/i.test(x)) arena ??= x.trim(); return ' | '; });

    let edition = null;
    work = work.replace(/(?:^|[\s(])(['"])([^'"]{3,40})\1(?=$|[\s),.-])/, (m, q, inner) => { if ((/(?<![\p{L}\p{N}])(?:dj|mc)s? \p{L}/iu.test(inner) && /[&,+]|\b(?:and|b2b|mc)\b/i.test(inner) && !/birthday|b-?day|bash/i.test(inner)) || /\p{L}{2}.*\bb2b\b.*\p{L}{2}/iu.test(inner)) return ` | ${inner} | `; edition = inner.trim(); return ' | '; });
    // "Turbo-D's Birthday Bash" is the party, not one more person.
    work = work.replace(/(?<![\p{L}\p{N}'])((?:(?:dj|mc)\s+)?[\p{L}\p{N}][\p{L}\p{N}.-]*(?:\s[\p{L}\p{N}][\p{L}\p{N}.-]*)?(?:'s|s')\s+(?:\d+(?:st|nd|rd|th)\s+)?(?:birthday|b[ -]?day|retirement|farewell|leaving|last)(?:\s+(?:bash|party|special|set|do|night|dance))?)(?![\p{L}\p{N}])/iu,
      (m, x) => { edition ??= x === x.toUpperCase() || x === x.toLowerCase() ? edCase(x).replace(/'S\b/g, "'s") : x; return ' | '; });
    work = work.replace(/(?<![\p{L}\p{N}'])((?:back with a vengeance|(?:valentine'?s?|boxing|new year'?s?|st\.? patrick'?s?|labou?r|may|independence|australia) ?-?day(?: (?:special|bash|party|massacre|bonanza|cd))?|bank holiday(?: (?:monday|sunday|special|bash|party))*|easter(?: (?:sunday|monday|special|party|weekend))?|de[jg]a[- ]?vu|(?:golden |diamond )?jubilee(?: (?:special|party|jam))?|(?!djs?\b|mcs?\b|this\b|xmas\b|christmas\b)[\p{L}][\p{L}\p{N}-]*(?: b ?-?day|s (?:party|special|b ?-?day))(?: (?:bash|party|special|do))?))(?![\p{L}\p{N}])/giu,
      (m, x) => { edition ??= x === x.toUpperCase() || x === x.toLowerCase() ? edCase(x).replace(/'S\b/g, "'s") : x; return ' | '; });
    if (!edition) {
      const m = /\b(\d{1,2}(?:st|nd|rd|th) (?:birthday|anniversary)(?: (?:bash|party|special))?|birthday (?:bash|party|special)|new year'?s? eve|bank holiday(?: special)?|(?<!frankie )valentine'?s?(?: special)?|mayday|may day|boxing (?:day|night)|halloween(?: (?:special|ball|allnighter))?|allnighter|(?:xmas|christmas)(?: (?:eve|special|party|cracker))?|easter(?: (?:sunday|monday|special))?|b2b special|\d way b2b|millenn?ium)\b/i.exec(work);
      if (m) { edition = edCase(m[1]); work = work.slice(0, m.index) + ' | ' + work.slice(m.index + m[0].length); }
    }
    if (edition && edition === edition.toUpperCase() || edition && /birthday|special|holiday|b2b/i.test(edition)) edition = edCase(edition);
    // "Hysteria 12", "Dreamscape 23": a number straight after the event name.
    const lastHit = hits[hits.length - 1];
    const after = title.slice(lastHit.t);
    let editionNo = null;
    const num = /^ (\d{1,3})(?=$|[ ,'"(-]|\.{2}|…)(?![ ]?[./,-][ ]?\d)/.exec(after);
    if (num && +num[1] > 0 && +num[1] < 200 && !(date.span && lastHit.t + 1 >= date.span[0] && lastHit.t + 1 < date.span[1]) && !/^ (?:\d{1,2} \d{1,2} \d{2}|4 life\b)/i.test(after)) {
      editionNo = num[1]; work = work.replace(new RegExp(`\\| *${num[1]}\\b`), ' | ');
    }
    // "DJ X at Helter Skelter Anthology (1997)": a short name straight after the event, when the people come first.
    if (!edition && lastHit.s > 0 && accepted.length === 1) {
      const m = /^[,:]?\s+([A-Za-z][\w' ]{2,30}?)\s*(?=-\s|\(|$)/.exec(after.slice(num ? num[0].length : 0));
      if (m && !/\b(?:djs?|mcs?|b2b|side|part|live|mix|set|special|vs?)\b/i.test(m[1]) && !parseDate(m[1]).span && !(somebody.lastIndex = 0, somebody.test(m[1])) && !PLACES.has(m[1].toLowerCase())) {
        const yr = /^(.*?\S)\s+'?(?:8[89]|9\d)$/.exec(m[1]);
        edition = m[1].trim(); work = work.replace(yr ? yr[1] : edition, ' | ');
      }
    }
    // "Dekadance VI", "Dreamscape XIV": a series numbered in Roman numerals, written here as 6 and 14 like everybody else's.
    const romanHit = hits.find((h) => h.e.roman);
    if (romanHit && !editionNo) {
      const r = /^ ((?=[IVX])X{0,3}(?:IX|IV|V?I{0,4}))(?=[ .,:;~"'()-]|$)/.exec(title.slice(romanHit.t).toUpperCase());
      if (r && r[1] && !(r[1] === 'V' && hits.length > 1)) { // "Dreamscape v Helter Skelter"
        editionNo = String(fromRoman(r[1])); work = work.replace(new RegExp(`\\| *${r[1]}\\b`, 'i'), ' | ');
        if (edition && edition.toUpperCase().replace(/[^A-Z]/g, '') === r[1]) edition = null;
      }
    }
    if (editionNo) edition = edition ? `${editionNo}: ${edition}` : editionNo;
    if (!edition && date.keep) edition = date.keep;
    work = work.replace(/\bnye\b/ig, ' | ');

    // Clean "A - Event - Venue - date" layouts give a venue we can trust.
    let venue = null;
    const segs = title.split(/\s+-\s+/);
    if (segs.length >= 4 && date.span && isTrusted && /['"]/.test(title)) {
      const evSeg = segs.findIndex((s) => matchEvents(s, uploader).length);
      const dateSeg = segs.findIndex((s) => parseDate(s).span && parseDate(s).date);
      if (evSeg >= 1 && dateSeg === evSeg + 2) {
        const v = segs[evSeg + 1].trim();
        if (v.length >= 3 && v.length <= 45 && !/\b(?:djs?|mcs?)\b/i.test(v)) { venue = v; work = work.replace(v, ' | '); }
      }
    }

    work = work.replace(NOT_PEOPLE, ' | ');
    if (hits.some((h) => h.e.id === 'obsession')) work = work.replace(/\b(?:the dream|(?:the )?(?:third|3rd) dimension|hyperspace|world systems|the quickening|(?:the )?strings of life|summertime mayhem)\b/ig, (m) => { edition ??= edCase(m); return ' | '; });
    // At Helter Skelter, Energy was a night and the Technodrome a room, unless it says DJ.
    if (hits.some((h) => h.e.id === 'helter-skelter')) work = work.replace(/(?<!\b(?:dj'?s?|kevin|kev|nu) )\b(energy|te(?:ch|c|k)nodrome|de[ck]ad[ae]nce)\b(?: (?:tour|arena|room|classics))?/ig, (m, w) => { if (/^e/i.test(w)) edition ??= 'Energy'; else if (/^d/i.test(w)) edition ??= 'Decadance'; else arena ??= 'Technodrome'; return ' | '; });

    // People.
    const out = { dj: new Set(), mc: new Set(), city: null, said: new Map() }; // said: how the title puts each name
    const marker = /(?<![\w'])(w\/|(?:d\.?j\.?(?:['"*]?s)?|m\.?c\.?(?:['"*]?s)?|with|hosted by|featuring|feat\.?|ft\.?)(?![\w']))/ig;
    const hasDjLabel = /(?<![\w'])d\.?j\.?(?:['"*]?s)?(?![\w'])/i.test(work);
    // "Doc Scott feat. Hifi, Bassman & Long John": at a hardcore or jungle night that is who was on the mic, known to us or not.
    const mic = accepted.some((h) => ['yorkshire', 'northeast', 'hardcore'].includes(h.e.group));
    const mcsOnly = (text) => { let mc = 0, dj = 0; text.replace(anyName, (m) => { const d = dict.get(m.toLowerCase()); if (d.mc && !d.dj) mc++; else if (d.dj && !d.mc) dj++; return m; }); return mc > 0 && !dj; };
    // Zones are stretches of the title between event names, dates and "@"; a DJ/MC label only carries on inside its own zone.
    const pending = []; // unlabelled, unrecognised names, decided once the whole title has been read
    const zones = work.split(/\s*\|\s*|\s*@\s*|\s+(?:live at|at|presents|pres\.?)\s+/i);
    zones.forEach((zone, zi) => {
      let role = null;
      let lastExplicit = null, waiting = false; // waiting: "MCs: Ribbz, Marcus", the label at the very end of a stretch
      const segments = zone.split(/\s+[-–—]\s+|\s*[()[\]:;]+\s*|-(?=dj\b)/i).map((x) => x.trim()).filter(Boolean);
      segments.forEach((seg, si) => {
        if (zi > 0 && si === 0 && /^(?:v|vs|versus|meets)\.?\s/i.test(seg)) return; // "Event v Other Event"
        const pieces = seg.split(marker);
        if (pieces.length === 1) {
          const lead = zi === 0 && si === 0;
          // "Scott Brown, MC Jet - Oasis - 6.7.02": a new stretch with nobody we know in it is the place or the night, not one more MC.
          if (lastExplicit) splitNames(seg, lastExplicit, out, { knownOnly: !waiting && !hasPerson(seg) && !/[,&+/]|(?<![\p{L}\p{N}])(?:b2b|vs?|and)(?![\p{L}\p{N}])/iu.test(seg) });
          else if (hasDjLabel || (hits[0].e.id === 'other' && !(lead && /@|\blive (?:at|from|in)\b/i.test(title)))) splitNames(seg, 'cand', out, { knownOnly: true, lead });
          else { const names = []; const known = splitNames(seg, 'cand', out, { collect: names, lead }); if (names.length) pending.push({ names, zi, known }); }
          waiting = false; return;
        }
        const due = waiting; waiting = !pieces.at(-1).trim();
        for (let i = 0; i < pieces.length; i++) {
          const piece = pieces[i];
          if (i % 2 === 1) {
            const p = piece.toLowerCase().replace(/[^a-z/]/g, '');
            if (/^(?:feat|featuring|ft)$/.test(p)) role = lastExplicit || (mic || mcsOnly(pieces[i + 1] || '') ? 'mc' : 'dj'); else role = p.startsWith('d') ? 'dj' : 'mc';
            lastExplicit = role;
            continue;
          }
          if (!piece.trim()) continue;
          if (i === 0 && due && lastExplicit) splitNames(piece, lastExplicit, out, { label: true }); // "DJ: Somebody MC: Somebody"
          else if (i === 0) {
            const next = pieces[1].toLowerCase().replace(/[^a-z/]/g, '');
            splitNames(piece, 'dj', out, { knownOnly: next.startsWith('d') || hasDjLabel, lead: zi === 0 && si === 0 });
          } else splitNames(piece, role, out, { label: /^(?:d\.?j|m\.?c)/i.test(pieces[i - 1]), many: /^(?:d\.?j|m\.?c).*s$/i.test(pieces[i - 1]) });
        }
      });
    });
    const hadDjs = out.dj.size > 0;
    for (const g of pending) {
      // "Omen Memorial Day @ Junghofstrasse": nobody is named in front of the @, and what follows it is the place.
      const at = title.lastIndexOf('@'), where = (n) => title.toLowerCase().indexOf((out.said.get(n) || n).toLowerCase());
      if (!hadDjs && at > 0 && where(g.names[0]) > at && (out.struck || []).some((x) => { const i = title.toLowerCase().indexOf(x); return i >= 0 && i < at; })) continue;
      if ((!hadDjs && g === pending[0]) || (hadDjs && (g.known || g.zi === 0))) g.names.forEach((n) => out.dj.add(n));
      else if (g.zi > 0 && g.names.length === 1) {
        // After the date in a "DJ @ Event date Venue" title it is the venue; otherwise an edition name ("Northern Upraw Summer Slammer 3.8.13 ...").
        if (g.zi === zones.length - 1 && date.span && title.includes('@') && !venue) venue = g.names[0];
        else if (!edition) edition = g.names[0];
      }
    }
    // "Nick Warren (Hope Recordings) @ Cream", "DJ Toky (Rumenige)": what stands in brackets behind somebody is a label, a crew or another name of theirs.
    if (out.dj.size > 1) for (const n of [...out.dj]) {
      const said = (out.said.get(n) || n).toLowerCase(), i = dict.has(n.toLowerCase()) ? -1 : title.toLowerCase().indexOf(said); if (i < 1) continue;
      const open = Math.max(title.lastIndexOf('(', i), title.lastIndexOf('[', i)), shut = open < 1 ? -1 : title.slice(open).search(/[)\]]/); if (shut < 0 || open + shut < i + said.length) continue;
      if (!/(?<![\p{L}\p{N}])(?:djs?|mcs?|b2b|vs?|ft|feat|featuring|with|and|n|x)(?![\p{L}\p{N}])|w\/|[&+,/]/iu.test(title.slice(open + 1, open + shut))) out.dj.delete(n);
    }
    // Any well-known name still sitting in the title.
    title.replace(NOT_PEOPLE, ' ').replace(/(?<![\w'])(?:dj|mc)(?:'?s)?[ .:]+(?=[\p{L}\p{N}"'*])/giu, ', ').replace(strongName, (m, at, all) => {
      const d = dict.get(m.toLowerCase());
      if (!/[ -]/.test(m) && firstName.test(all.slice(0, at))) return m;
      if (![d.dj, d.mc].some((n) => n && (out.dj.has(n) || out.mc.has(n)))) { out[d.mc && !d.dj ? 'mc' : 'dj'].add(d.dj || d.mc); out.said.set(d.dj || d.mc, m); }
      return m;
    });
    sweep(left, out);
    if (/\bunknown\b/i.test(title) && isUnknown(title, accepted.map((h) => h.e.id), date.year, +editionNo || 0)) { out.dj.add('DJ Unknown'); if (!/dj unknown/i.test(title)) out.said.set('DJ Unknown', 'Unknown'); }
    if (/\bjam mc'?s\b/i.test(title)) out.dj.add('Jam MCs'); // a pair of DJs, for all their name says
    for (const n of out.dj) if (out.mc.has(n)) { const d = dict.get(n.toLowerCase()); if (d && d.mc && !d.dj) out.dj.delete(n); else out.mc.delete(n); }

    // "Kaos @ Helter Skelter": a name that opens the title, isn't called an MC and has no DJ beside it is the DJ, even when we know an MC
    // of that name. In the north east the MCs top the bill, so there it stays an MC.
    if (!out.dj.size && out.mc.size && !accepted.some((h) => h.e.group === 'northeast')) {
      const first = /^\W*(?:\d{4}[-.]\d\d[-.]\d\d\W+)?([^@~|()[\]"“,&+]{2,24}?)\s*(?:[@~|("“]|-|\bat\b|\blive\b|\bw\/)/i.exec(title)?.[1]?.trim().toLowerCase();
      const n = first && !/\bmcs?\b/.test(first) && [...out.mc].find((m) => (out.said.get(m) || m).toLowerCase() === first);
      if (n) { out.mc.delete(n); out.dj.add(n); }
    }

    const low = title.toLowerCase(), inWord = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
    const place = (n) => { // where in the title a name is
      const w = (out.said.get(n) || n).toLowerCase(); let i = low.indexOf(w);
      while (i !== -1 && (inWord(low[i - 1]) || inWord(low[i + w.length]))) i = low.indexOf(w, i + 1);
      return i < 0 ? 1e4 : i;
    };
    // "Peter Pan" in Riccione is the club, and not MC Petapan: a name that stands nowhere but inside the night's own is no person.
    for (const names of [out.dj, out.mc]) for (const n of [...names]) {
      const i = place(n), z = i + (out.said.get(n) || n).length; if (i > 999 || !accepted.some((h) => !h.e.auto && i >= h.s && z <= h.t)) continue;
      const w = (out.said.get(n) || n).toLowerCase(); let j = low.indexOf(w, z); while (j !== -1 && (inWord(low[j - 1]) || inWord(low[j + w.length]))) j = low.indexOf(w, j + 1);
      if (j === -1) names.delete(n);
    }
    // "Krust @ Nicky Blackmarket's Birthday Bash", "Alecto @ Club D-Tox", "Live at Stompy": a name straight after the "@" says whose night or
    // which club it was, when somebody else is named in front of it. "RADICAL @ Dj Napo, Torrijos" is the other way about.
    for (const n of [...out.dj]) {
      const i = place(n), said = out.said.get(n) || n; if (i > 999) continue;
      const lead = /(?:@|(?<![\p{L}\p{N}])at)\s*(?:(?:the|club|klub|altes|disco)\s+)*(dj[ .]*)?$/iu.exec(title.slice(0, i)), after = title.slice(i + said.length);
      if (lead && !/^\s*@/.test(after)) {
        const before = title.slice(0, lead.index), front = [...out.dj, ...out.mc].filter((x) => x !== n && place(x) < lead.index);
        if (lead[1]) {
          if (/\b(?:djs?|mcs?|live|b2b|vs|sets?|mix)\b/i.test(before) || front.some((x) => dict.has(x.toLowerCase()) && x.replace(/^dj /i, '').includes(' ')) || !before.trim()) continue;
          front.forEach((x) => out.dj.delete(x)); // the club, its address and the name of the party
          const comma = after.indexOf(',');
          if (comma >= 0) for (const x of [...out.dj]) if (x !== n && !dict.has(x.toLowerCase()) && place(x) > i + said.length + comma) out.dj.delete(x);
        } else if ((front.length && (alsoPlaces.has(n.toLowerCase()) || front.some((x) => dict.has(x.toLowerCase())) || /\b(?:djs?|mcs?|live|b2b|vs|sets?)\b|w\//i.test(before) || front.some((x) => bare(x) && bare(item.uploader || '').includes(bare(x)))))
          || /\b(?:live|set|mix|recorded)\s*$/i.test(before) || /\b(?:club|klub)\b/i.test(lead[0]) || /^\s*(?:club|klub|disco\w*|festival|after ?hours?|bar|caf[eé])(?![\p{L}\p{N}])/iu.test(after)) {
          out.dj.delete(n);
          for (const x of [...out.dj]) { const j = place(x); if (j > i && j < 999 && /^\s*(?:&|and|\+)\s*$/i.test(title.slice(i + said.length, j)) && /^.{0,24}\b(?:birthday|b-?day|bash|friends|presents?|party|night|reunion|anniversary)\b/i.test(title.slice(j))) out.dj.delete(x); }
        }
      } else if (alsoPlaces.has(n.toLowerCase()) && /\p{L}/u.test(title.slice(0, i).replace(/\b(?:live|dj)\b/gi, ''))) {
        const listed = /(?:[,&+/]|\b(?:b2b|vs?\.?|and|feat\.?|ft\.?|with|dj)|w\/)\s*$/i.test(title.slice(0, i)) || /^\s*(?:&|\+|b2b\b|vs\b)/i.test(after);
        if (!listed && (out.dj.size > 1 || /\b(?:altes|im|in)\s*$/i.test(title.slice(0, i)) || /^[\s,(-]*(?:borken|berlin|rostock|m(?:ü|u|ue)nchen|dresden|verona|vr|szczecin|budapest|tampa)\b/i.test(after))) out.dj.delete(n);
      }
    }

    // "MC's Rockeye, Banks & Genno D": whoever stands in a list of MCs is on the mic, even when the only one we know by that name is a DJ.
    if (out.dj.size && out.mc.size) for (const n of [...out.dj]) {
      const said = out.said.get(n) || n, i = place(n); if (i > 999) continue;
      const list = /(?<![\p{L}\p{N}])(?<!\bjam )mc ?['’´`]?s[ :.-]+([^|@()[\]"“”~]+)$/iu.exec(title.slice(0, i))?.[1]; if (!list || !/(?:[,&/]|(?<!\p{L})(?:and|b2b))\s*$|\p{L}\s+$/iu.test(list)) continue;
      if (/(?<![\p{L}\p{N}])(?:djs?|live|with|at|feat|ft|records?|presents?|pres)(?![\p{L}\p{N}])|\d{2,}|\s[-–—]\s|[+.]\s/iu.test(list) || /^\s*(?:mcs?\b|ep\b|records?\b|beatz\b|radio\b|&? ?(?:[\w-]+ )?mcs?\b)/i.test(title.slice(i + said.length))) continue;
      const from = i - list.length; if (![...out.mc].some((x) => place(x) >= from && place(x) < i)) continue;
      const again = new RegExp(`(?<![\\p{L}\\p{N}])${esc(said)}(?![\\p{L}\\p{N}])`, 'giu'); if ((title.match(again) || []).length > 1) continue;
      out.dj.delete(n); out.mc.add(dict.get(said.toLowerCase())?.mc || n.replace(/^dj /i, '')); out.said.set(dict.get(said.toLowerCase())?.mc || n.replace(/^dj /i, ''), said);
    }

    for (const [names, role] of [[out.dj, 'dj'], [out.mc, 'mc']]) for (const n of names) if ((nobody.has(n.toLowerCase()) || nobody.has(`${n.toLowerCase()}/${role}`) || (DAY_OR_LAND.test(n) && !dict.has(n.toLowerCase()))) && !new RegExp(`(?<![\\p{L}\\p{N}])(?:djs?|mcs?)[ .]+${esc(out.said.get(n) || n)}`, 'iu').test(title)) names.delete(n);

    // "Cirao Dance Hall", "Stammheim Presents The Storm": an everyday word that stands nowhere but in a phrase like these is nobody.
    if (title.search(JUST_WORDS) >= 0) { const rest = title.replace(JUST_WORDS, ' | '), stays = (w) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?![\\p{L}\\p{N}])`, 'iu').test(rest);
      for (const [names, role] of [[out.dj, 'dj'], [out.mc, 'mc']]) for (const n of [...names]) if (place(n) < 1e4 && !stays(out.said.get(n) || n)) {
        names.delete(n); const w = (out.said.get(n) || n).split(' '); // "DJ Morpheus Freestyle Session" is still DJ Morpheus
        while (w.length > 1) { w.pop(); const who = w.join(' '), at = title.toLowerCase().indexOf(who.toLowerCase()); if (stays(who) && !/records$/i.test(who) && !nobody.has(who.toLowerCase()) && (dict.has(who.toLowerCase()) || /\b(?:dj|mc)'?s? $/i.test(title.slice(0, at)))) { const x = dict.get(who.toLowerCase())?.[role] || titleCase(who); names.add(x); out.said.set(x, who); break; } }
      }
    }

    // Some names mean somebody else at certain nights: "Paulo" on an Uprising tape is Paul O.
    // MC Trance and MC Retro are regulars in the north east. Anywhere else it is the music, unless "MC" or "DJ" is straight in front.
    for (const n of ['Trance', 'Retro', 'Techno']) if ((out.dj.has(n) || out.mc.has(n)) && !accepted.some((h) => ['northeast', 'yorkshire'].includes(h.e.group)) && !new RegExp(`(?<![\\p{L}\\p{N}])(?:dj|mc)['’]?s?[ .:-]*(?:\\p{L}[\\p{L}-]*(?:[ ,&+/]+|$)){0,1}${n}(?![\\p{L}\\p{N}])`, 'iu').test(title)) { out.dj.delete(n); out.mc.delete(n); }
    for (const [n, x] of Object.entries(artistsDoc.atEvents || {})) if (out.dj.has(n) && !(date.year > 2014) && accepted.some((h) => x.events.includes(h.e.id))) { out.dj.delete(n); out.dj.add(x.name); }

    // Genres from tags we can rely on, otherwise the event's usual sound.
    const genres = [];
    for (const tag of item.tags || []) for (const [re, g] of TAG_GENRES) if (re.test(String(tag).toLowerCase()) && !genres.includes(g)) genres.push(g);
    const primary = (accepted.find((h) => h.e.partOf) || accepted[0]).e;
    const useGenres = genres.length ? genres.slice(0, 2) : (primary.genres || []).slice(0, 2);

    let score = (isTrusted ? 2 : 0) + (item.keen ? 1 : 0) + (accepted.some((h) => !h.e.ambiguous || h.plain) ? 2 : accepted.some((h) => !h.weak) ? 1 : 0)
      + (date.date && date.date.length === 10 ? 1 : date.year ? 0.5 : 0) + (out.dj.size || out.mc.size ? 1 : 0)
      + (SIDE.test(title) && accepted.some((h) => !h.e.ambiguous) ? 0.5 : 0); // "Side A" says it is off a tape
    // With no date to go on: somebody we know at a rave night ("Clarkee at Dreamscape 11", "Mickey Finn @ One Nation"), or a numbered tape.
    const weHold = [...out.dj, ...out.mc].some((n) => dict.has(n.toLowerCase()) || n === 'DJ Unknown'), rave = !['house', 'festival', 'europe'].includes(primary.group);
    if (!date.year && accepted.some((h) => !h.weak) && ((weHold && (rave || /@|\blive\b|\bat\b/i.test(title))) || (editionNo && !primary.ambiguous))) score += 0.5;
    if (date.year && accepted.some((h) => !h.weak) && !out.dj.size && !out.mc.size && /\b(?:cd|tape|disc|side) ?(?:\d|[ab]\b)/i.test(title)) score += 1; // "Maximes Nov 2003 Tape 1"
    // "Somebody @ Quest 1994", or a title that opens with the event and gives the night, is clear enough even if the event's name is an everyday word.
    // "Monroes Nightclub, July 2002", "Fever @ Sequins Oct 94 Part 1": the night, the month, and which bit of it.
    const nothingElse = () => /@|\b(?:part|pt|side|tape|cd|disc)\b/i.test(title) || !masked.replace(/(?<![\p{L}\p{N}])(?:night ?club|club|live|rave|night|all ?nighter|vol|set|the|at|mp3|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)(?![\p{L}\p{N}])/giu, '').replace(/[^\p{L}]/gu, '');
    const plain = accepted.some((h) => !h.weak && ((date.year && /(?:@|\bat)\s*$/i.test(title.slice(0, h.s))) || (h.s <= 1 && (date.date?.length === 10 || (date.date && nothingElse()))))) ? 1 : 0;
    let confidence = score >= 4 && out.dj.size && date.year ? 2 : score + plain >= 2.5 ? 1 : 0;
    if (accepted.every((h) => h.weak)) confidence = 0;
    if (hits[0].e.id === 'other') confidence = Math.min(confidence, 1);

    // In the order the title gives them.
    const billed = (names) => (names.size < 2 ? [...names] : [...names].map((n) => [place(n), n]).sort((x, y) => x[0] - y[0]).map((x) => x[1]));

    if (edition && primary.city && flat(edition) === flat(primary.city)) edition = null; // "Oblivion, Great Yarmouth"
    return {
      events: [...new Set([...accepted].sort((x, y) => (y.e.partOf ? 1 : 0) - (x.e.partOf ? 1 : 0)).map((h) => h.e.id))],
      edition: edition?.replace(/\s*\|\s*/g, ' ').replace(/^(\d{1,3}: ?)?\(([^()]+)\)$/, '$1$2').trim() || null, date: date.date, year: date.year, part, arena, venue,
      city: town || out.city || primary.city || null, cityFrom: !town && !out.city && primary.city ? primary.id : '', // the night's own town, not one the title gives
      djs: billed(out.dj), mcs: billed(out.mc), genres: useGenres, confidence, weak: accepted.every((h) => h.weak), fallback: Boolean(item.near), trusted: isTrusted, elsewhere, autoName: guessed ? guessed.name : null,
      dateHow: date.how, dateOther: date.others, dateAt: date.span?.[0],
    };
  }

  return { parse, mightMatch, names, liveSet, tape, events };
}
