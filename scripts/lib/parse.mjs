// Turns an upload title into structured set details.
// Nothing here invents information: every field comes from the title, tags or uploader.

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const THIS_YEAR = new Date().getFullYear();

const STOP = new Set(('set sets for live mix mixed side part tape cd special recorded from the in on full hour hours mins min vol volume ' +
  'classics birthday nye pt promo studio unknown various guest guests arena room main rip ripped master recording tapepack pack ' +
  'show radio session sessions way old skool oldskool hardcore rave night nite presents present intro outro free download dl mp3 wav ' +
  'best of all stars allstars reunion back to with and vs b2b at by debut dabuet bday anthems tribute weekender festival stage tent ' +
  'unknown??? ??? tbc n/a na last first final opening closing warm up warmup after party afterparty featuring va ii iii iv vi vii viii ix').split(' '));

// Fine as part of a name ("Summer Slammer") but never the whole of one.
const LONE = new Set(('sat sun mon tue tues wed thu thur thurs fri saturday sunday monday tuesday wednesday thursday friday drum ministry club uk ' +
  'essential summer winter spring autumn video wmv tracklist usa history masters sanctuary no friday\'s the a dj mc live part ' +
  'showcase contest awards anthology megamix mixtape mixtapes mixes records recordings collection broadcast bonus magazine members crew friends team sides residents residentes resident ' +
  'mainstage lounge stage tour years year battle this is takes take you into re inc feat stream streaming festival edition weekender fiesta technodrome national sounds series projects ' +
  'limited remastered remaster livestream afterhour afterhours vol events doortape kant bbc checkin rcff snmp snmph kufm tfom tra ssl ifss ' +
  'i\'m im reopening re-opening redone re-done mixmag sesh venue unedited memorial tape-rip taperip cassette cassettes ' +
  'vhs dvd movie hard fast dedicated respect tunes competition random chillout italian eurodance new year pa makina-set').split(' '));

// Words for the music, the place or the time. "DJ Bass" and "DJ Face" are people, but only straight after the word DJ.
const TOPIC = new Set(('techno trance house bounce makina jungle bass music vinyl classic principal park zone area work early open forever return rewind future one out per ' +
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
const WORDS = new Set(('space turbo odyssey madness electro reality mental freestyle synergy kaos rage hectic strawberry stafford massive energy technodrome ' +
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
const NOT_PEOPLE = /\b(?:(?:till?|'til|until) (?:i|we|they)|never) die\b|\bheaven (?:&|and|n) hell\b|\bin full effect\b|\bs[aã]o paulo\b|\bfade out\b|\bsides?\s*\(?\s*a\s*(?:\+|&|and|\/)\s*b\b\s*\)?|\b(?:resident )?djs? team\b|\bglobal dj broadcast\b|\blive[ -](?:sat|cable|dab|web|line)\b|\bnemesis (?:uk )?productions\b|\bone in the jungle\b|\bamsterdam dance event\b|\br\.? ?i\.? ?p\b\.?|(?<!\bdj )\besp(?: promotions?)?\b|\(?made with spreaker\)?|\boperation hardcore\b|\bnorth ?-?east(?:ern)? makina\b|\(?\bthanks? to [^()]{3,60}\)?|\(cheers [^()]{3,80}\)|\ba?\s?mid-?summers? night'?s?(?: dream)?\b/ig;

const TAG_GENRES = [
  [/makina/, 'Makina'], [/jungle/, 'Jungle'], [/drum ?(?:and|&|n) ?bass|\bdnb\b|\bd&b\b/, 'Drum & bass'],
  [/happy hardcore/, 'Happy hardcore'], [/bouncy techno/, 'Bouncy techno'], [/gabber|gabba/, 'Gabber'],
  [/old ?sk(?:oo|u)l|breakbeat hardcore/, 'Old skool'], [/acid house/, 'Acid house'], [/hard house/, 'Hard house'],
  [/hard trance|^trance$|uplifting trance/, 'Trance'], [/uk garage|speed garage|^garage$/, 'Garage'],
];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
const clean = (s) => s.replace(/(?:\p{Extended_Pictographic}[\u200D\uFE0F]*|[°•★☆♫♪►●])+/gu, ' , ').replace(/''|＂/g, '"').replace(/：/g, ':').replace(/[⧸／∕⁄]/g, '/').replace(/｜/g, '|').replace(/？/g, '?').replace(/＊/g, '*')
  .replace(/&amp;| amp /ig, ' & ').replace(/\bammo\s*-\s*t\b/ig, 'Ammo-T').replace(/\btechno\s*-\s*t\b/ig, 'Techno T').replace(/\bpaul ?(?:&|\*|- | -|-0| 0) ?o?\b(?=\s*(?:@|$|[-,&(]|mc|b2b|\d|uprising))/ig, 'Paul O').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').replace(/\bmike\s+['"(]*ruff\s?cut['")]*(?:\s+lloyd)?/ig, 'Mike Ruff Cut Lloyd').replace(/[\u2018\u2019\u0060\u00B4]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/_/g, ' ').replace(/\s+/g, ' ')
  // "Sasha.Shelleys.Laserdome.15.2.91" has dots for spaces.
  .replace(/^\S+$/, (w) => ((w.match(/\.(?=[a-z])/gi) || []).length >= 2 ? w.replace(/(?<=[a-z])\.(?=\S)|(?<=\d)\.(?=[a-z])/gi, ' ') : w))
  .replace(/\b(Mr|Dr)\.(?=\s?[A-Z])/g, '$1') // "Mr. Traumatik"
  // "D J Adrian Street", "M C Natz" and "N Y E".
  .replace(/(?<![\p{L}\p{N}.'&-])([dm]) ([jc])(?='?s? [\p{L}\p{N}]{2})/giu, (m, a, b) => (/^(?:dj|mc)$/i.test(a + b) ? a + b : m)).replace(/\bn y e\b/ig, 'NYE')
  // The site a tape came from, tacked on the end: "... 1989 - Side A @ www.oldskoolanthemz.com", "...@TAPE to Digital.mp3".
  .replace(/\s*@\s*(?:www\.[\w.-]+|tape to digital(?:\.mp3)?)\s*$/i, '').replace(/\.ia(?=\s|$)/g, '')
  // "SP:MC", "Randall w' MC Marley", "Dougal wae MC Magika".
  .replace(/\bSP ?: ?MC\b/ig, 'MC SP').replace(/(?<=[\p{L}\p{N})] )w['’.]?(?= \p{Lu})/gu, 'w/').replace(/(?<=\s)wae(?=\s+(?:mc|dj)\b)/ig, 'w/').replace(/\bdouble\s*-\s*d\b/ig, 'Double D').replace(/\bre\s*[-&]\s*style\b/ig, 'Re-Style').replace(/\bv\.h\.s\b\.?/ig, 'VHS')
  // "Fuse, B-Brussels", "La Rocca, B-Lier": the B is for Belgium. "Sasha (better rip)".
  .replace(/(?<=, )B-(?=\p{Lu}\p{Ll}{2})/gu, '').replace(/\((?:better|new|good) rip\)/ig, '').replace(/\btheeclipse\b/ig, 'the eclipse').replace(/\bleedswarehouse\b/ig, 'Leeds Warehouse')
  // Internet Archive collections are no night either: "... @ UK Rave tapes 1988-1993 + flyers (front & back)".
  .replace(/\s@\s(?:uk rave (?:mix)?tapes\b|a tape collection\b|rave tapes \().*$/i, '')
  // A stage is no night: "Hardwell @ Mainstage, Tomorrowland". Toru S. lists the producers of the tunes he played, not other DJs.
  .replace(/(?<=@\s*)(?:the )?main ?stage\s*,\s*/ig, '').replace(/^(\W*toru s\b.*?)\s+ft\b.*$/i, '$1').trim();

function yearFrom(y) {
  y = String(y).replace("'", '');
  if (y.length === 4) { const n = +y; return n >= 1987 && n <= THIS_YEAR ? n : null; }
  const n = +y;
  if (n >= 87 && n <= 99) return 1900 + n;
  if (n >= 0 && n <= THIS_YEAR - 2000) return 2000 + n;
  return null;
}
const pad = (n) => String(n).padStart(2, '0');

// "88-98", "1995 - 2005", "1989 to 1995", "93/95": somebody's history mix, or a box of tapes, and not a night in the first of those
// years. They are rubbed out before looking for a year, leaving as much space as they took up.
const SPANS = /(?<![\d./-])'?((?:19|20)\d\d|[5-9]\d)(\s*(?:[-–—/+&]|to|till?|until|al?|and|y|bis|tot)\s*)'?((?:19|20)\d\d|\d\d)(?!\d|[-–./]\d)/gi;
const noSpans = (t) => t.replace(SPANS, (x, a, sep, b) => {
  const y = a.length === 4 ? +a : 1900 + +a, z = b.length === 4 ? +b : +b > 12 ? 1900 + +b : 0; // "1998-05" is a month
  return z - y >= 2 && z - y <= 45 && (b.length === 4 || !/\s/.test(sep) || /to/i.test(sep)) ? ' '.repeat(x.length) : x;
});
export function parseDate(t) {
  let m;
  // 1996-12-14
  if ((m = /(?<!\d)(19[89]\d|20[0-2]\d)[-–./](\d{1,2})[-–./](\d{1,2})(?!\d)/.exec(t))) {
    const [y, mo, d] = [+m[1], +m[2], +m[3]];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y <= THIS_YEAR) return { date: `${y}-${pad(mo)}-${pad(d)}`, year: y, span: [m.index, m.index + m[0].length] };
  }
  // 14.12.96, 14/12/1996, 13,3,99, 8 4 06, 141296 is not handled on purpose
  const dmy = /(?<![\d.])(\d{1,2})\s?([./,\-]| )\s?(\d{1,2})\s?\2\s?((?:19|20)\d{2}|\d{2})(?![\d])/g;
  while ((m = dmy.exec(t))) {
    let [a, b] = [+m[1], +m[3]];
    const y = yearFrom(m[4]);
    if (!y) continue;
    let d = a, mo = b;
    if (a <= 12 && b > 12) { d = b; mo = a; }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    return { date: `${y}-${pad(mo)}-${pad(d)}`, year: y, span: [m.index, m.index + m[0].length] };
  }
  // 20th June 2015, 3rd December 1993, 1ST MAY 1999
  if ((m = new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}\\.?,?\\s+('?\\d{2}|\\d{4})(?!\\d|:\\d\\d)`, 'i').exec(t))) { // but not "4th April, 01:00"
    const y = yearFrom(m[3]); const mo = MONTHS[m[2].slice(0, 3).toLowerCase()] || MONTHS[m[2].slice(0, 4).toLowerCase()];
    if (y && +m[1] >= 1 && +m[1] <= 31) return { date: `${y}-${pad(mo)}-${pad(+m[1])}`, year: y, span: [m.index, m.index + m[0].length] };
  }
  // June 20th, 2015 and Aug.6 1995
  if ((m = new RegExp(`${MONTH_RE}(?:\\.\\s*|\\s+)(\\d{1,2})(?:st|nd|rd|th)?[.,]?\\s+(\\d{4})(?!\\d)`, 'i').exec(t))) {
    const y = yearFrom(m[3]); const mo = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (y && +m[2] >= 1 && +m[2] <= 31) return { date: `${y}-${pad(mo)}-${pad(+m[2])}`, year: y, span: [m.index, m.index + m[0].length] };
  }
  // March 20 99, Oct 7th '95
  if ((m = new RegExp(`\\b${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?[.,]?\\s+'?((?:8[89]|9\\d|0\\d))(?![\\d.:])`, 'i').exec(t))) {
    const y = yearFrom(m[3]); const mo = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (y && +m[2] >= 1 && +m[2] <= 31) return { date: `${y}-${pad(mo)}-${pad(+m[2])}`, year: y, span: [m.index, m.index + m[0].length] };
  }
  // NYE 1999, New Years Eve 96/97
  if ((m = /\b(?:nye|new year'?s? eve)\b[^\d]{0,12}('?\d{2}(?!\d)|\d{4})/i.exec(t))) {
    const y = yearFrom(m[1]);
    if (y) return { date: `${y}-12-31`, year: y, span: [m.index, m.index + m[0].length], keep: 'NYE' };
  }
  // June 98, Dec 1996
  if ((m = new RegExp(`\\b${MONTH_RE}\\.?\\s+('\\d{2}|\\d{4}|\\d{2}(?!(?:st|nd|rd|th)?[.,]?\\s+\\d{4}))(?!\\d|:\\d\\d)`, 'i').exec(t))) {
    const y = yearFrom(m[2]); const mo = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (y) return { date: `${y}-${pad(mo)}`, year: y, span: [m.index, m.index + m[0].length] };
  }
  // Winter 96
  if ((m = /\b(?:winter|summer|spring|autumn)\s+('?\d{2}|\d{4})(?!\d)/i.exec(t))) {
    const y = yearFrom(m[1]);
    if (y) return { date: null, year: y, span: [m.index, m.index + m[0].length] };
  }
  t = noSpans(t);
  // 1995
  if ((m = /(?<![\d.\-/]|\bback to )(19(?:8[7-9]|9\d)|20[0-2]\d)(?![\d./]\d|-(?:0?\d|1[0-2])(?!\d)|\d|\+|(?<=0)[´'’`]?s\b)/i.exec(t))) {
    const y = yearFrom(m[1]);
    if (y) return { date: null, year: y, span: [m.index, m.index + m[0].length] };
  }
  // Energy 97, Peace Fest 92 (two-digit years only from the nineties, so edition numbers are left alone)
  if ((m = /(?<!\b(?:back to|the|project|studio|class of|volume|vol|part|side|cd|no|number|fm|channel|track|episode|area|route)\s+'?)(?<=[A-Za-z]{3}\s+'?)(8[89]|9\d)(?![\d.]|(?<=0)[´'’`]?s\b)\b/i.exec(t))) {
    return { date: null, year: 1900 + +m[1], span: null };
  }
  return { date: null, year: null, span: null };
}

const GIVEN_NAME = /^(?:ali|ben|bob|dan|ed|ian|jan|jay|jim|jo|joe|jon|ken|kev|kim|lee|leo|liz|luc|max|ned|pat|pam|ray|rob|rod|ron|roy|sam|sid|stu|sue|ted|tim|tom|zoe)$/i;
function titleCase(s) {
  return s.split(' ').map((w) => {
    if (!w) return w;
    if (/^[A-Z0-9&'-]{2,3}$/.test(w) && !/^(?:AND|THE|VS|VAN|VON|DER|DEN)$/.test(w) && !GIVEN_NAME.test(w)) return w;
    return w.split('-').map((p) => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p)).join('-');
  }).join(' ');
}

export function makeParser(eventsDoc, artistsDoc, trustedList = []) {
  const trusted = new Set(trustedList.map((u) => u.toLowerCase()));
  const events = eventsDoc.events.map((e) => ({
    ...e,
    res: e.match.map((src) => new RegExp(src, 'ig')),
    nots: (e.not || []).map((src) => new RegExp(src, 'i')),
  }));

  // Name dictionary: lower-case variant -> { dj: name, mc: name }. DJ Storm and MC Storm are two different people.
  const dict = new Map();
  const add = (variant, name, role) => {
    const k = variant.toLowerCase();
    const cur = dict.get(k) || { dj: null, mc: null };
    cur[role] ??= name; dict.set(k, cur);
  };
  for (const n of artistsDoc.djs) { add(n, n, 'dj'); if (/^dj /i.test(n)) add(n.slice(3), n, 'dj'); }
  for (const n of artistsDoc.mcs) { add(n, n, 'mc'); if (/^mc /i.test(n)) add(n.slice(3), n, 'mc'); }
  for (const [variant, name] of Object.entries(artistsDoc.aliases || {})) {
    const base = dict.get(name.toLowerCase()), v = variant.toLowerCase();
    if (!base) continue;
    dict.set(v, base);
    if (/^dj /.test(v) && !dict.has(v.slice(3))) dict.set(v.slice(3), base);
  }
  for (const v of ['unknown', 'dj unknown', 'dj-unknown']) dict.delete(v); // see isUnknown
  // "Kenny Sharp" is also written "Kenny-Sharp" and "Kennysharp".
  for (const [v, base] of [...dict]) if (/[ -]/.test(v)) for (const gap of [' ', '-', '']) {
    const w = v.replace(/ - |[ -]/g, gap);
    if ((gap || w.length >= 7) && !dict.has(w)) dict.set(w, base);
  }
  const variants = [...dict.keys()].sort((a, b) => b.length - a.length);
  const careful = (v) => GIVEN.has(v) || ALONE.has(v) || WORDS.has(v);
  const strongVariants = variants.filter((v) => v.includes(' ') || v.includes('-') || (v.length >= 6 && !WEAK.has(v) && !careful(v)));
  const nameRe = (list) => new RegExp(`(?<![\\w'])(?:${oneOf(list)})(?![\\w'])`, 'ig');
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
  const beside = (w) => noName(w) || (careful(w.toLowerCase()) && dict.has(w.toLowerCase())); // "Daz Attack": two of them, not one
  const FOUND = '\u0002'; // where somebody has just been taken out
  // "Producer Mix" and "Vibes Vol 4" are descriptions.
  const DESCRIBED = /^\s*(?:vol(?:ume)?|sessions?|anthems?|classics?|mix(?:es)?|tour|records?|recordings|arena|room|fm|radio|podcast|show|party|magazine)\b/i;
  const standsAlone = (text, s, e, strict, list) => {
    let pre = text.slice(0, s), post = text.slice(e);
    if (strict && !list) return before.test(pre) && after.test(post);
    pre = pre.replaceAll(FOUND, ','); post = post.replaceAll(FOUND, ',');
    if (strict) { // a run of MCs: "Mcs Stompin Jet Massive"
      const l = /([^\s,&+/|]+)\s*$/.exec(pre), r = /^\s*([^\s,&+/|]+)/.exec(post), ours = (w) => w && careful(w[1].toLowerCase()) && dict.has(w[1].toLowerCase());
      return (before.test(pre) || ours(l)) && (after.test(post) || ours(r));
    }
    if (DESCRIBED.test(post)) return false;
    if (!before.test(pre) && !/\d\s*$/.test(pre)) { const w = /([^\s,&+/|]+)\s*$/.exec(pre); if (!w || !beside(w[1])) return false; }
    if (!after.test(post) && !/^\s*\d/.test(post)) { const w = /^\s*([^\s,&+/|]+)/.exec(post); if (!w || !beside(w[1])) return false; }
    return true;
  };
  const firstName = new RegExp(`(?<![\\w'])(?:${FIRST_NAMES})\\s$`, 'i');

  function matchEvents(title, uploader) {
    const hits = [];
    for (const e of events) {
      if (e.nots.some((r) => r.test(title) || (uploader !== 'ravetapepodcast' && r.test(uploader || '')))) continue;
      for (const r of e.res) {
        r.lastIndex = 0; let m;
        while ((m = r.exec(title))) {
          // "(Bionic Arena) @ Westfest": a name followed by Arena is a room, not the event.
          // "DJ Quest" is a person, not the event Quest.
          if (!/^\s+(?:arena|room|stage|tent)\b/i.test(title.slice(m.index + m[0].length)) && !(e.ambiguous && /(?:^|[^a-z])(?:dj|mc)\s+$/i.test(title.slice(0, m.index)))) hits.push({ e, s: m.index, t: m.index + m[0].length });
          if (m[0].length === 0) r.lastIndex++;
        }
      }
    }
    hits.sort((a, b) => (b.t - b.s) - (a.t - a.s) || a.s - b.s);
    const kept = [];
    for (const h of hits) if (!kept.some((k) => h.s < k.t && k.s < h.t)) kept.push(h);
    kept.sort((a, b) => a.s - b.s);
    return kept;
  }

  // A night we have no entry for is still worth having when the title reads like a recording of one:
  // a DJ or MC we know, at a place, with a date from the rave years. Shows, podcasts and studio mixes are not.
  const NOT_LIVE = /\b(?:\w*radio\w*|\w*fm|key ?103|kiss ?100|kool london|bbc|breezeblock|peel sessions?|\w+ feed|full album|unmixed|mixed by|podcasts?|studio|essential mix|guest mix|promo|episodes?|ep\.? ?\d+|mini ?mix|mega ?mix|mix ?tapes?|in the mix|classics mix|tribute|interviews?|documentary|trailer|tutorial|album|official|remix(?:es)?|playlist|hot 97|hip ?hop|r ?(?:&|n) ?b|live ?stream(?:ed)?|twitch|lockdown|quarantine|isolation|compilation|sessions? \d+|shows?|tracklist only)\b/i;
  // People digitising their own tapes often write no more than "DJ NOYA 9-12-1994 SIDE A".
  const LABELLED = new RegExp(`(?<![\\w'])(?:djs?|mcs?)\\.?\\s+(?:${oneOf(variants)})(?![\\w'])`, 'i');
  const ANY_LABEL = /(?<![\w'])(?:djs?|mcs?)\.?\s+[\w'][\w'.-]+/i;
  const SIDE = /\bside\s*(?:[ab12]|one|two)\b|\btape ?(?:pack|\d+)\b|\bc ?(?:60|90)\b/i;
  function liveSet(title, uploader) {
    const t = clean(title);
    if (NOT_LIVE.test(t) || /\b(?:radio|podcast)\b|fm$/i.test(uploader || '')) return false;
    const d = parseDate(t);
    const fullDate = Boolean(d.date && d.date.length === 10);
    const at = /@|\blive (?:at|from|in)\b| at (?=[A-Z])/.test(t);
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
    const take = (d, first, m) => {
      known++;
      // DJ Attack and MC Attack are two people, so if one of those words is straight in front it has the last say.
      if (first && opts.label) { const r = role === 'mc' ? 'mc' : 'dj'; add(r, d[r] || d.dj || d.mc, m); return; }
      if (d.dj && d.mc) either.push([d, m, first && opts.lead]); else { const r = d.mc ? 'mc' : 'dj'; seen[r]++; add(r, d[r], m); }
    };
    let rest = text.replace(anyName, (m, at) => {
      const k = m.toLowerCase(), first = !text.slice(0, at).trim();
      if (careful(k) && !(first && opts.label && (!GIVEN.has(k) || !text.slice(m.length + at).trim()))) return m; // looked at once the others are out
      if (!/[ -]/.test(m) && firstName.test(text.slice(0, at))) return m; // "James Hype" is not DJ Hype
      take(dict.get(k), first, m);
      return ' ' + FOUND + ' ';
    });
    // Everybody in this stretch is somebody we know: "Fallout & Energy", "Force &".
    const people = (role === 'dj' || opts.lead) && !rest.replace(carefulName, ' ').replace(/(?<![\w'])(?:b2b|vs?\.?|and|with|n|x|the)(?![\w'])|[\s,&+/|.\u0002-]/ig, '');
    const company = known > 0 || /\bb2b\b/i.test(text);
    rest = rest.replace(carefulName, (m, at, whole) => {
      const k = m.toLowerCase(), d = dict.get(k), first = !text.slice(0, text.toLowerCase().indexOf(k)).trim(), word = WORDS.has(k);
      if (!standsAlone(whole, at, at + m.length, word, role === 'mc' || opts.many)) return m;
      if (word && !(role === 'mc' || company || people)) return m;
      take(d, first, m);
      return ' ' + FOUND + ' ';
    });
    for (const [d, m, opener] of either) { const r = role === 'mc' || (seen.mc && !seen.dj && !opener) ? 'mc' : 'dj'; add(r, d[r], m); } // "Sharkey & Ribbs @ ...": the first is on the decks
    if (opts.knownOnly) return;
    let next = Boolean(opts.label); // the name straight after "DJ" or "MC"
    const parts = rest.split(/\s*(?:,|\u0002|&|\+|\/|(?<![\p{L}\p{N}'])(?:b2b|vs?\.?|and|n|x|a\.?k\.?a\.?|ft\.?|feat\.?|featuring)(?![\p{L}\p{N}']))\s*/iu);
    const several = known > 0 || parts.filter((x) => /\p{L}{2}/u.test(x)).length > 1;
    for (let part of parts) {
      part = part.replace(/["*!?.…~#<>«»]+/g, ' ').replace(/(?:^|\s)(?:live\s+)?p ?a\s*$/i, '').replace(/^['\s–—-]+|['\s–—-]+$/g, '').replace(/\s+/g, ' ').trim();
      if (!/\p{L}/u.test(part) || /\d/.test(part) || /www|\bcom\b|promotions?$|records$|radio$|\bfm$/i.test(part)) continue;
      const words = part.split(' '), told = next; next = false;
      const cut = words.findIndex((w) => STOP.has(w.toLowerCase().replace(/[^a-z?/]/g, '')));
      if (cut !== -1 && known) continue; // "Space debut set for ..." is a description, not another name
      const kept = (cut === -1 ? words : words.slice(0, cut)).filter((w) => !/^(?:dj|mc|djs|mcs)$/i.test(w));
      if (!kept.length || kept.length > 3 || kept.every((w) => LONE.has(w.toLowerCase()) || (!told && TOPIC.has(w.toLowerCase())))) continue;
      const place = kept.join('-').toLowerCase();
      if (PLACES.has(place) || kept.every((w) => PLACES.has(w.toLowerCase()))) { if (!out.city) out.city = titleCase(kept.join(' ')); continue; }
      // "Space Ibiza", "Club Space", "Turbo Session": a club or a description, unless it is somebody who DJs under that name.
      if (!told && kept.some((w) => WORDS.has(w.toLowerCase())) && kept.every((w) => WORDS.has(w.toLowerCase()) || noName(w)) && !(kept.length === 1 && role !== 'mc' && (opts.lead || ((role === 'cand' || several) && dict.get(place)?.dj)))) continue;
      if (NOT_NAMES.has(kept.join(' ').toLowerCase()) && !(told && kept.length === 1)) continue;
      let name = titleCase(kept.join(' '));
      if (name.length === 1 && known) continue; // "DJ Ratty B" is side B
      if (name.length === 1 && told && role === 'dj') name = 'DJ ' + name; // DJ Q
      if (kept.length === 1) name = dict.get(place)?.[role === 'mc' ? 'mc' : 'dj'] || name;
      if (name.length < 2 || name.length > 28) continue;
      if (!out.said.has(name)) out.said.set(name, kept.join(' '));
      if (opts.collect) opts.collect.push(name); else out[role === 'mc' ? 'mc' : 'dj'].add(name);
    }
    return known;
  }

  // "DJ w/ MC @ Event "Edition" 3rd June 1995 Venue" or "DJ - Event 'Edition' - Venue - 3.6.95".
  // Words that describe a recording and are no night's name.
  const PLAIN = /\b(?:(?:mini|mega|demo|promo|studio|guest|vinyl|pool)?mix(?:es|ed|tape)?|sessions?|dj ?sets?|sets?|demo|promo|show|radio|fm|parts?|pt|vol(?:ume)?|tapes?|live|unknown|studio|broadcast|countdown|top ?\d+|hits|podcast|episode|classics|cd ?\d*|side|interview|album|remix(?:es)?|ep|anthems?|tunes?|tracks?|years?|month|special|bash|guest|collection|kits|ktu|warm ?up)\b|\d{3}/i;
  function guessEvent(title, date) {
    let s = -1;
    const at = title.lastIndexOf('@');
    // "Miss Djax at "Rimbu" at Kompass (Gent - Belgium) - 5 May 2018": the place is what stands before the town.
    const place = at === -1 && /^.{2,}\s+at\s+(?=[^\s"'(][^()"@]{1,38}\s\((?![^()]*\d\d)[^()]*\p{L}{3}[^()]*\))/iu.exec(title);
    if (at !== -1) s = at + 1;
    else if (place) s = place[0].length;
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
    const name = title.slice(s, stop).replace(/\s+(?:nye|new year'?s? eve|\d{1,3}|(?:19|20)\d\d|part \d+|pt\.? ?\d+|vol(?:ume)?\.? ?\d+)\s*$/i, '').replace(/[\s,.:;!-]+$/, '');
    if (name.length < 3 || name.length > 40 || !/[a-z]{3}/i.test(name) || /^(?:the )?(?:best of|unknown|various|live|studio)\b/i.test(name) || /\b(?:djs?|mcs?)\b/i.test(name)) return null;
    const key = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!key) return null;
    return { name, key, s, t: s + name.length };
  }

  function parse(item) {
    const title = clean(item.title || '');
    const uploader = item.uploader || '';
    const isTrusted = trusted.has(uploader.toLowerCase());
    let hits = item.near ? [] : matchEvents(title, uploader);
    const date = parseDate(title);
    let guessed = null;
    if (!hits.length) {
      // Archive accounts we keep in full: read the event name from the title's layout instead.
      if (!item.keepAll && !liveSet(title, uploader) && !(item.collector && tape(title))) return null;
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
    const mcAndDj = (t) => { let mc = false, dj = false; t.replace(somebody, (m) => { const d = dict.get(m.toLowerCase()); if (d.mc && !d.dj) mc = true; else if (d.dj && !d.mc) dj = true; return m; }); return mc && dj; };
    for (const h of hits) {
      if (!h.e.ambiguous || h.sure) { accepted.push(h); continue; }
      // After Dark closed in 2003: a later "After Dark" with nobody we know on it is most likely somebody's radio show.
      if (h.e.until && date.year > h.e.until && !anyArtist && !isTrusted) { accepted.push({ ...h, weak: true }); continue; }
      // Where the name sits is evidence too: "Fabio @ Quest 9th May 1992" or a title that opens with the event.
      const before = title.slice(0, h.s);
      const numbered = /^ \d{1,3}(?!\d)/.test(title.slice(h.t));
      const cue = h.s <= 1 || /(?:^|\s)(?:at|-|–|—|\|)\s*$|@\s*$/i.test(before) || (anyArtist && /[a-z0-9]-$/i.test(before));
      // "Vibes Uprising 25th April 1996", "Hixxy Pleasuredome Lost In Paradise 02-03-1996": somebody we know, then the night, then a
      // date. And for somebody whose uploads are nearly all rave sets, less will do.
      const undated = date.span && date.span[1] <= h.s ? before.slice(0, date.span[0]) + before.slice(date.span[1]) : before;
      const billing = undated.trim() && !undated.replace(anyName, ' ').replace(/(?<![\w'])(?:djs?|mcs?|b2b|vs?|and|with|w\/|live|the|n|x|ft|feat)(?![\w'])|\d{1,2}(?=\s*$)|[\s,&+/|.~:()-]/ig, '') && hasPerson(before);
      // "Bad Company with MC Fearless at Innovation", "Steve Gurley @ Innovation 2000", "cd1 Maximes Allnighter Aug 05".
      const at = /(?:@|\bat)\s*["'(]*(?:the\s+(?:sound of\s+)?|club\s+)?$/i.test(before), disc = /^\W*(?:cd|tape|disc) ?\d+\W*$/i.test(before);
      if ((at && (hasArtist || date.date?.length === 10 || (date.year && date.year <= 2012))) || (disc && date.year)) { accepted.push(h); continue; }
      if ((date.year && (billing || (hasArtist && !h.e.strict))) || (item.keen && (anyArtist || date.year || cue || billing || SIDE.test(title)))) { accepted.push(h); continue; }
      if (h.e.strict) {
        if (isTrusted || firm.length || (hasMarker && (hasArtist || anyArtist) && date.year) || (cue && anyArtist && date.year) || (h.e.group === 'yorkshire' && mcAndDj(masked)) || onItsOwn(h)) accepted.push(h);
      } else if (isTrusted || firm.length || hasArtist || (hasMarker && date.year) || (cue && (date.year || anyArtist || numbered))) accepted.push(h);
      else if (hasMarker || cue) accepted.push({ ...h, weak: true });
    }
    // The night's name may be too ordinary to go on, and the title still read like a recording of a night.
    if (!accepted.length) return item.near || !(item.keepAll || liveSet(title, uploader) || (item.collector && tape(title))) ? null : parse({ ...item, near: hits.map((h) => h.e) });

    // Blank out the event names and the date so what is left is people, edition and venue.
    const chars = title.split('');
    const blank = (s, t) => { for (let i = s; i < t; i++) chars[i] = '\u0001'; };
    for (const h of hits) blank(h.s, h.t);
    if (date.span) blank(date.span[0], date.span[1]);
    let work = chars.join('').replace(/\u0001+/g, ' | ');
    // The sound is not a person: "Drum & Bass", "Happy Hardcore", "Power Hour".
    work = work.replace(/\bdrum\s*(?:'?n'?|and|&|\+)\s*bass\b|\bd\s?(?:&|n)\s?b\b|\b(?:happy|uplifting|hard|speed|acid|uk) (?:hardcore|trance|house|techno|garage)\b|\bpower hour\b/ig, ' ');

    // "Youri at Cherry Moon (Lokeren - Belgium)": a town and a country, not two more people.
    let town = null;
    work = work.replace(/\(\s*([\p{L}][\p{L}' .-]{1,38}?)\s*[-,/]\s*(?:belgium|holland|nl|the netherlands|netherlands|germany|france|spain|uk|england|scotland|wales|ireland|usa|italy|switzerland|austria|poland|portugal|brasil|brazil|japan|canada|hungary|czech republic|slovakia|slovenia|croatia|serbia|greece|sweden|norway|denmark|finland|russia|ukraine|romania|bulgaria|turkey|israel|australia|argentina|mexico|be|de|fr|ch)\s*\)/iu, (m, p) => { town = p.trim(); return ' | '; });

    let part = null;
    work = work.replace(/\(?\b(side\s*(?:a|b|one|two|[12])|part\s*\d+|pt\.?\s*\d+|cd\s*\d+|tape\s*\d+(?:\s*[ab]\b)?|disc\s*\d+)\b\)?/i, (m, p) => { part = titleCase(p.replace(/\s+/g, ' ')); return ' | '; });

    let arena = null;
    work = work.replace(/\b([a-z][\w']*(?: [a-z][\w']*)?)\s+(arena|room)\b/i, (m, a, kind) => {
      if (STOP.has(a.toLowerCase())) return m;
      arena = titleCase(a) + ' ' + titleCase(kind); return ' | ';
    });

    let edition = null;
    work = work.replace(/(?:^|[\s(])(['"])([^'"]{3,40})\1(?=$|[\s),.-])/, (m, q, inner) => { edition = inner.trim(); return ' | '; });
    // "Turbo-D's Birthday Bash" is the party, not one more person.
    work = work.replace(/(?<![\p{L}\p{N}'])((?:(?:dj|mc)\s+)?[\p{L}\p{N}][\p{L}\p{N}.-]*(?:\s[\p{L}\p{N}][\p{L}\p{N}.-]*)?(?:'s|s')\s+(?:\d+(?:st|nd|rd|th)\s+)?(?:birthday|b[ -]?day|retirement|farewell|leaving|last)(?:\s+(?:bash|party|special|set|do|night|dance))?)(?![\p{L}\p{N}])/iu,
      (m, x) => { edition ??= x === x.toUpperCase() || x === x.toLowerCase() ? edCase(x).replace(/'S\b/g, "'s") : x; return ' | '; });
    work = work.replace(/(?<![\p{L}\p{N}'])((?:back with a vengeance|(?:valentine'?s?|boxing|new year'?s?|st\.? patrick'?s?|labou?r|may|independence|australia) ?-?day(?: (?:special|bash|party|massacre|bonanza|cd))?|bank holiday(?: (?:monday|sunday|special|bash|party))*|easter(?: (?:sunday|monday|special|party|weekend))?|de[jg]a[- ]?vu|(?:golden |diamond )?jubilee(?: (?:special|party|jam))?|(?!djs?\b|mcs?\b|this\b|xmas\b|christmas\b)[\p{L}][\p{L}\p{N}-]*(?: b ?-?day|s (?:party|special|b ?-?day))(?: (?:bash|party|special|do))?))(?![\p{L}\p{N}])/giu,
      (m, x) => { edition ??= x === x.toUpperCase() || x === x.toLowerCase() ? edCase(x).replace(/'S\b/g, "'s") : x; return ' | '; });
    if (!edition) {
      const m = /\b(\d{1,2}(?:st|nd|rd|th) (?:birthday|anniversary)(?: (?:bash|party|special))?|birthday (?:bash|party|special)|new year'?s? eve|bank holiday(?: special)?|valentine'?s?(?: special)?|mayday|may day|boxing (?:day|night)|halloween(?: (?:special|ball|allnighter))?|allnighter|(?:xmas|christmas)(?: (?:eve|special|party|cracker))?|easter(?: (?:sunday|monday|special))?|b2b special|\d way b2b|millenn?ium)\b/i.exec(work);
      if (m) { edition = edCase(m[1]); work = work.slice(0, m.index) + ' | ' + work.slice(m.index + m[0].length); }
    }
    if (edition && edition === edition.toUpperCase() || edition && /birthday|special|holiday|b2b/i.test(edition)) edition = edCase(edition);
    // "Hysteria 12", "Dreamscape 23": a number straight after the event name.
    const lastHit = hits[hits.length - 1];
    const after = title.slice(lastHit.t);
    let editionNo = null;
    const num = /^ (\d{1,3})(?=$|[ ,'"(-]|\.{2}|…)(?![ ]?[./,-][ ]?\d)/.exec(after);
    if (num && +num[1] > 0 && +num[1] < 200 && !(date.span && lastHit.t + 1 >= date.span[0] && lastHit.t + 1 < date.span[1]) && !/^ \d{1,2} \d{1,2} \d{2}/.test(after)) {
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
      let lastExplicit = null;
      const segments = zone.split(/\s+[-–—]\s+|\s*[()[\]:;]+\s*|-(?=dj\b)/i).map((x) => x.trim()).filter(Boolean);
      segments.forEach((seg, si) => {
        if (zi > 0 && si === 0 && /^(?:v|vs|versus|meets)\.?\s/i.test(seg)) return; // "Event v Other Event"
        const pieces = seg.split(marker);
        if (pieces.length === 1) {
          const lead = zi === 0 && si === 0;
          if (lastExplicit) splitNames(seg, lastExplicit, out);
          else if (hasDjLabel || hits[0].e.id === 'other') splitNames(seg, 'cand', out, { knownOnly: true, lead });
          else { const names = []; const known = splitNames(seg, 'cand', out, { collect: names, lead }); if (names.length) pending.push({ names, zi, known }); }
          return;
        }
        for (let i = 0; i < pieces.length; i++) {
          const piece = pieces[i];
          if (i % 2 === 1) {
            const p = piece.toLowerCase().replace(/[^a-z/]/g, '');
            if (/^(?:feat|featuring|ft)$/.test(p)) role = lastExplicit || (mic || mcsOnly(pieces[i + 1] || '') ? 'mc' : 'dj'); else role = p.startsWith('d') ? 'dj' : 'mc';
            lastExplicit = role;
            continue;
          }
          if (!piece.trim()) continue;
          if (i === 0) {
            const next = pieces[1].toLowerCase().replace(/[^a-z/]/g, '');
            splitNames(piece, 'dj', out, { knownOnly: next.startsWith('d') || hasDjLabel, lead: zi === 0 && si === 0 });
          } else splitNames(piece, role, out, { label: /^(?:d\.?j|m\.?c)/i.test(pieces[i - 1]), many: /^(?:d\.?j|m\.?c).*s$/i.test(pieces[i - 1]) });
        }
      });
    });
    const hadDjs = out.dj.size > 0;
    for (const g of pending) {
      if ((!hadDjs && g === pending[0]) || (hadDjs && (g.known || g.zi === 0))) g.names.forEach((n) => out.dj.add(n));
      else if (g.zi > 0 && g.names.length === 1) {
        // After the date in a "DJ @ Event date Venue" title it is the venue; otherwise an edition name ("Northern Upraw Summer Slammer 3.8.13 ...").
        if (g.zi === zones.length - 1 && date.span && title.includes('@') && !venue) venue = g.names[0];
        else if (!edition) edition = g.names[0];
      }
    }
    // Any well-known name still sitting in the title.
    title.replace(NOT_PEOPLE, ' ').replace(/(?<![\w'])(?:dj|mc)(?:'?s)?[ .:]+(?=[\p{L}\p{N}"'*])/giu, ', ').replace(strongName, (m, at, all) => {
      const d = dict.get(m.toLowerCase());
      if (!/[ -]/.test(m) && firstName.test(all.slice(0, at))) return m;
      if (![d.dj, d.mc].some((n) => n && (out.dj.has(n) || out.mc.has(n)))) { out[d.mc && !d.dj ? 'mc' : 'dj'].add(d.dj || d.mc); out.said.set(d.dj || d.mc, m); }
      return m;
    });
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

    // Some names mean somebody else at certain nights: "Paulo" on an Uprising tape is Paul O.
    for (const [n, x] of Object.entries(artistsDoc.atEvents || {})) if (out.dj.has(n) && !(date.year > 2014) && accepted.some((h) => x.events.includes(h.e.id))) { out.dj.delete(n); out.dj.add(x.name); }

    // Genres from tags we can rely on, otherwise the event's usual sound.
    const genres = [];
    for (const tag of item.tags || []) for (const [re, g] of TAG_GENRES) if (re.test(String(tag).toLowerCase()) && !genres.includes(g)) genres.push(g);
    const primary = (accepted.find((h) => h.e.partOf) || accepted[0]).e;
    const useGenres = genres.length ? genres.slice(0, 2) : (primary.genres || []).slice(0, 2);

    let score = (isTrusted ? 2 : 0) + (item.keen ? 1 : 0) + (accepted.some((h) => !h.e.ambiguous) ? 2 : accepted.some((h) => !h.weak) ? 1 : 0)
      + (date.date && date.date.length === 10 ? 1 : date.year ? 0.5 : 0) + (out.dj.size || out.mc.size ? 1 : 0)
      + (SIDE.test(title) && accepted.some((h) => !h.e.ambiguous) ? 0.5 : 0); // "Side A" says it is off a tape
    // With no date to go on: somebody we know at a rave night ("Clarkee at Dreamscape 11", "Mickey Finn @ One Nation"), or a numbered tape.
    const weHold = [...out.dj, ...out.mc].some((n) => dict.has(n.toLowerCase()) || n === 'DJ Unknown'), rave = !['house', 'festival', 'europe'].includes(primary.group);
    if (!date.year && accepted.some((h) => !h.weak) && ((weHold && (rave || /@|\blive\b|\bat\b/i.test(title))) || (editionNo && !primary.ambiguous))) score += 0.5;
    if (date.year && accepted.some((h) => !h.weak) && !out.dj.size && !out.mc.size && /\b(?:cd|tape|disc|side) ?(?:\d|[ab]\b)/i.test(title)) score += 1; // "Maximes Nov 2003 Tape 1"
    // "Somebody @ Quest 1994", or a title that opens with the event and gives the night, is clear enough even if the event's name is an everyday word.
    const plain = accepted.some((h) => !h.weak && ((date.year && /(?:@|\bat)\s*$/i.test(title.slice(0, h.s))) || (h.s <= 1 && date.date?.length === 10))) ? 1 : 0;
    let confidence = score >= 4 && out.dj.size && date.year ? 2 : score + plain >= 2.5 ? 1 : 0;
    if (accepted.every((h) => h.weak)) confidence = 0;
    if (hits[0].e.id === 'other') confidence = Math.min(confidence, 1);

    // In the order the title gives them.
    const low = title.toLowerCase(), inWord = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
    const place = (n) => {
      const w = (out.said.get(n) || n).toLowerCase(); let i = low.indexOf(w);
      while (i !== -1 && (inWord(low[i - 1]) || inWord(low[i + w.length]))) i = low.indexOf(w, i + 1);
      return i < 0 ? 1e4 : i;
    };
    const billed = (names) => (names.size < 2 ? [...names] : [...names].map((n) => [place(n), n]).sort((x, y) => x[0] - y[0]).map((x) => x[1]));

    return {
      events: [...new Set([...accepted].sort((x, y) => (y.e.partOf ? 1 : 0) - (x.e.partOf ? 1 : 0)).map((h) => h.e.id))],
      edition: edition?.replace(/\s*\|\s*/g, ' ').trim() || null, date: date.date, year: date.year, part, arena, venue,
      city: town || out.city || primary.city || null,
      djs: billed(out.dj), mcs: billed(out.mc), genres: useGenres, confidence, weak: accepted.every((h) => h.weak), fallback: Boolean(item.near), trusted: isTrusted, autoName: guessed ? guessed.name : null,
    };
  }

  return { parse, mightMatch, names, liveSet, tape, events };
}
