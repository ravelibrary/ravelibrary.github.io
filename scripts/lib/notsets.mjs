// Uploads that share a name with one of our nights or DJs and have nothing to do with raves (The Prophet is a gabber DJ, and Thunderdome
// was a Mad Max film first), and ones where people talk about raves instead of playing at one. The library is for sets, so they stay out.

// On any site: people talking, keep-fit videos, somebody watching a set, wrestling, and rap shows off American radio.
const ANYWHERE = [
  /(?<!(?:\+|\b(?:set|mix|with|w|plus|inc|incl|including)\b).*)\binterviews?\b(?!.*\b(?:set|mix)\b)|\b(?:in discussion w|after talks?:|pre talk:|talks rave|lecture\b|untold story|rave history -|rave culture explained|line-?up review|vlog|behind the scenes|(?:the )?making of (?!a dj)|speed ?run|event walkthrough|festival walkthrough|warrior workout|red race|tweeka tv|infomercial|campaign launch|sent to prison|serial killer|held at gunpoint|poetry after dark)\b/i,
  /(?<!chain )(?<!chemical )\breactions?\b ?!|\breacts to\b/i,
  /\bdocumentar(?:y|ies)\b|\bbbc ?2 ecstasy\b/i,
  /\b(?:corinthians|genesis|exodus|matthew|luke|galatians|ephesians|romans|hebrews|psalms?|proverbs|james) \d{1,3} ?: ?\d|\bsermon (?:january|february|march|april|may|june|july|august|september|october|november|december)\b|\b(?:lent|advent) 20\d\d \|/i,
  /\becw\b|\brf online\b|\bhoroscope\b|\bpaintball\b|\bcharles mans.n\b|\bcielo drive\b|\bzodiac mindwarp\b|\bdaytona fever sensation\b|\byoga class\b|\bkids wb\b/i,
  /^\W*(?:a classic in concert|anita baker|george michael|tina turner|nirvana\W+live|red hot chili peppers|u2 live|the popguns|genesis dan|green day live|korn - live|yes live at|bowie in concert|simple minds\b.*\blive|lionel richie|grateful dead|the skatalites|burning spear|clear blues|prince (?:- live at|the nude tour|clubbing it|press conference|under the cherry moon)|(?:\[rec\] )?capleton in concert|concert sharon jones|kid dynamite live|herbie hancock, santana|blink 182|dmx live in concert|bowie|bow1Ɛ|avril lavigne|oasis - |ozzy osbourne|lou reed|nick lowe|pj harvey|smashing pumpkins|portishead - live|eurythmics|mike \+ the mechanics|marianne faithfull|jeff buckley|ziggy marley|bunny wailer|the milltown brothers|basti live|galliano live|the fall\W+(?:live|at)|new order\W+(?:live|june|at)|fad gadget|fine young cannibals|my bloody valentine|dire straits|ghostly talk)(?![a-z])|\blate night with conan\b|\bsingles chart\b|\btop ?\d\d (?:singles|chart)\b/i, // bands, charts and telly
  /\b(?:wrestling nostalgia|wwe|summerslam|wrestlemania|wrestleplex|action movie anatomy|(?:movie|film) review|game playthrough|winners announcement|a talk by|speaking at the|stay sober|in conversation with(?!.*\b(?:set|mix)\b))\b|\b(?:indie|uk|singles) top \d0\b|\bhouse top 1000\b|\bbruno brookes\b|\b4 ?beat at it['’]?s best\b|\btime to get ill\b|\bvs street fighter\b/i, // more telly, talks and charts, a few mix albums and a computer game
  /\b(?:wkcr|rap attack|future flavas|rap exchange|stretch (?:&|and) bobbito)\b|\bmarley marl\b.*\b(?:wbls|in ?control|pete rock|recreates)\b|\bwbls\b.*\bmarley marl\b/i,
  /^\W*(?:0\d )?(?:(?:devo|genesis|the police|david bowie|michael jackson|james brown)\b.*\blive in roma|(?:the )?(?:stone roses|happy mondays|charlatans|sisters of mercy|skatalites|white stripes|beastie boys)\b|(?:bauhaus|ian brown|sade|jamiroquai|bjork|u2) - live\b|sonic youth|electrelane|blind melon|skinny puppy|fields of the nephilim|swans live|lisa gerrard|1995 (?:concert in|recording side|cassette recording incl)|miles davis - |page & plant|brant bjork|tangerine dream|jean michel jarre|eminem\b|cypress hill at|public enemy|gang starr live|das efx live|biggie smalls)/i, // bands on stage
  /\bph\.?d\b.*\bmsw\b/i,
];

// On the open archives, where everything under the sun gets uploaded: sermons, news, films, telly, trains and games.
const ARCHIVES = [
  /\b(?:pastor|rev\.? ?dr|reverend|sermons?|advent (?:series|nativity)|jesus|christ the|(?<!jon the )baptist|sabbath|bible study|mouthpiece|prayer|noble drew|god and the prophet|(?:life|finality|way|seerah) of the prophet|prophet (?:muhammad|mohamm?ed|saw|of islam|elijah|isaiah|jeremiah)|isaiah the prophet|the prophet (?:saw|motive)|(?:the )?prophet of (?:islam|yesterday)|shaykh|sheikh|maulana|mufti|serving gods?|vision (?:&|and) impact|vision school)\b/i,
  /\b(?:trump\W?s?|terrorist attack|protest streams?|civil liberties|coronavirus|warning for americans|news review|political lifer|carlson'?s take|police (?:station|intervention)|kundgebung|menschenkette|stammheim demo|jva stammheim|stammheim jva|fashion content|heat dome|snapshot of the news)\b|\bfree ?\w*ballweg|michael ballweg/i,
  /\bamerican fusion\b|\besai morales\b/i, // a film
  /\bmad max\b.*\b(?:beyond|thunderdome|fury|fuel)\b|\bthunderdome\b.*\b(?:movie|film|1985|video magazine preview)\b|\bback to the future\b.*(?:\(19(?:85|89|90)\)|laserdisc)|\blaserdisc\b|\brush hour (?:2|3|opening)\b|\brush hour\b.*\b(?:railroad|rail road|woodside|station|mineola|amtrak)\b|\b(?:amc previews|dvdrip|s\d\d?-?e\d\d|monstervision|blank check|junk food dinner|scooby'?s escape|creature feature|warner home video|fast & furious|terraria|dynamite cop|asmr|roleplay|call of the wild|cotwtheangler|jfd \d+|gsb\d+|gbbv \d+|climbtalk|weekly scan|capzeyez|viking myths|lirr|railfan\w*|279,480pts)\b/i,
  /\b(?:iwgp|championship match|bam bam bigelow|improv thunderdome|\w+ clan record)\b/i,
  /\b(?:grateful dead|kraftwerk (?:live )?(?:at|in|19)|\) commentary|commentary$|snoop dogg|tim westwood|pearl jam|aerosmith|reo speedwagon|bruce dickinson|ned doheny|herman brood|queen singer|diana krall|jodeci|vomito live|george michael)\b/i,
  /^SPACE \d\d\.\d\d\.\d\d\b/, // recorded off the telly
  /\b(?:exxxotica|conscious tribal gathering|maui after dark|storm the wire|disney vacation|dr[os]+phipping|on avatars|phaedo|iliad|koh phi phi with|swiss street parade 20|street parade day 20|summer carnival street parade)\b/i,
];

// People and shows that only talk, or make something else.
const NOT_THESE = /^(?:kool4plus1$|technopop2000$|behindthemask2$|aa gaming|tom w \(tommy salami\)|dearly departed tours|el fumadero de quetz|lunatic astrology|nratv|the current|powerfuljre|city church|community church|windsor baptist|the victory channel|sarah_westall|the tulsi gabbard|bristol broadband|funhaus|revision 3|the daily zeitgeis|project moonbase|sasktel|lunar monkey|therealshookon3|akaku maui|wdis am|andy c\. ngo|soundtrack alley|highly combustible|mosaique fm|billboard battalion|matplaysgames|chicagoevent|chicago event|alles ?verschw|brother malachi|gilbert lachance|climbtalk|4cornersradio2|mondaynightflaw|mattsmadness|actionmovieanatomy|the soca vault|broken-balance$|housetop1000|karleldridge5$|ibiza hall of fame$|djalbmusic$|worldwebradio$|max-mix-dj$|welofi$|remember a time$|culture of england$|alan ?watt|fixate$|johan n\. lecander|humankebab$|supermezclas$|thiseguy$|maeloc$|harvard ?business|ecomedios$|georg095210$)/i; // the last two: John Peel's shows from the eighties, and a podcast that only talks

// Uncle Dugs numbers his days out, and posts whole sets and old videos beside them.
const DIARY = /^(?:\d{2,3}(?:\.|\s[A-Z]{4,}\b)|[Ee][Pp] \d|PROBABLY THE|Rave Diaries)/;

// Churches post their Sundays on Mixcloud too ("Temptation").
const CHURCH = /sermons|(?:community|grace|cowboy|desertsprings|reddoor|mvc|family|faith|bible|baptist|hope|calvary|renewal|covenant)[\w .-]*ch(?:urch|apel)|gracechurch|fwbcollege|episcopal/i;

// Somebody at home playing a famous set's records again: "Recreations - Easygroove at Fantazia", "Fantazia Summertime 1992 (Tribute Mix) 2007".
// A tribute set played out at a night of its own ("Ricta Tribute Set @ Core Blimey, 20th December 2014") is a set like any other.
const AGAIN = /\bre-?creat(?:ed|ions?)\b(?! (?:cent(?:re|er)|areas?|grounds?|hall|park|complex|set fubar))(?<!\b(?:arts (?:&|and)|consumer|boom) recreation)/i, TRIBUTE = /\btribute (?:mix|set)\b/i, REMAKE = /(?<!audio )\bre-?make\b|\b20[12]\d rebuild\b|\brebuilt at home\b|\brecreates\b|\bremade (?:by\b|(?:\S+ ){1,3}set\b)|busbeschallungsmix/i; // "Remake of Sasha @ Universe 19.06.92"
// "Ellis Dee @ Fantazia 1992 Tribute", "Fantazia Takes You Into 1993 - Tribute Show", "Vinyl - Fubar Tribute Vol 1", "A mix inspired by my old clubbing
// days". A tribute night, or one held for somebody at a club ("A Tribute to Boccaccio @ Cherry Moon"), is a night like any other.
const HOMAGE = new RegExp([
  /\btribute (?:show|stream|rework|edition|history|p(?:ar)?t\b|vol(?:ume)?\b|with dj|\[part|\|)/, /^the tribute sessions\b/, /^tributes? (?:from|to)\b(?!.*@)/, /\b(?:session|-) ?tribute (?:love|thunderdome)\b/, /\bla bush tribute\b/,
  /\btribute(?: (?:19|20)\d\d(?:\d{4})?| \d{1,2})?(?:\W*(?:p(?:ar)?t\W*[\divx]+|vol\W*\d+|sl(?: 20\d\d)?|mix by\b.*|by\b.*|\([^)]*\)|\[[^\]]*\]|- (?:second ?life|gumgumking)\b.*|\d\d[-.]\d\d[-.]\d\d))*[\Wx]*$/,
  /\bmy tribute to\b/, /-tribute thunderdome\b/, /\btribute to (?:dj|music is revolution|mayday)\b/, /\bthunderdome (?:oldschool )?tribute 20\d\d\b/, /\(a tribute to\.{2,3}\)/, /@ home\b.*\btribute\b/, /\bhomage to\b(?!.*@)/,
  /\bmix\b[^|]{0,12}\b(?:dedicated to|inspired by)\b/, /\bdj spuddy - dedicated to\b/, /\bremembering the republic\b/, /^(?!.*@).*\([^()]*\bdedicated to [^()]*\)$/,
].map((r) => r.source).join('|'), 'i'), NIGHT_OUT = /\btribute (?:night|rave|party)\b|@ ?tribute\b|\bstevie hyper d\b|\brandall tribute\b|\bkiss (?:fm|100)\b|\bkool ?(?:fm|london)\b|\bclubnight\b|\((?:dj|mc) [^)]*tribute\)|\brip\b/i, MAKERS = /^(?:dave ?junglist|jay ?cunning(?:dj)?|djstuzy|gumgumking|sy1975|the rave shed|paul-derriscott|djretrofaze)$/i;
const homemade = (t, by) => /tribute|homage|dedicated to|inspired by|remembering the republic/i.test(t) && !NIGHT_OUT.test(t) && (HOMAGE.test(t) || (MAKERS.test(by.trim()) && /\btributes?\b/i.test(t)));
const remade = (t, by) => AGAIN.test(t) || REMAKE.test(t) || homemade(t.replace(/_/g, ' '), by) || (TRIBUTE.test(t) && !(/@|\blive\b|\bat\b/i.test(t) && /\b20(?:0[3-9]|[12]\d)\b|\d\d[./-]\d\d[./-][012]\d\b/.test(t) && !/(?:\b(?:19)?|')(?:8[7-9]|9\d)\b/.test(t)));

// The two thousand mixes Toru S. of Tokyo put a date on and no club; Melvin's own mixes, numbered, among martin-green3's old tapes; mixes DJ Arnie made "for Sundissential, Tidy, Polysexual, Frantic crew"; and those that DJ Mash and SkyRaver2000 made themselves and put up beside real tapes.
const SERIES = (t, by) => (/^\W*phase \d{1,3}\b/i.test(t) && by === 'martin-green3') || (/^andy-arnie/i.test(by) && /\bfor sundissential\b/i.test(t)) || (/^\W*toru ?s\b/i.test(t) && !/@|\blive\b/i.test(t) && /nohashi|toru s/i.test(by)) || (/^\W*dj mash\b/i.test(t) && /^thedjmash$/i.test(by)) || (/^\W*sky ?raver/i.test(t) && /^dani-raver$/i.test(by));

export const notASet = (platform, title, by = '') => remade(title, by) || SERIES(title, by) || NOT_THESE.test(by.trim()) || CHURCH.test(by) || (/^run come follow uncle/i.test(by) && DIARY.test(title)) || ANYWHERE.some((re) => re.test(title)) || (/^(?:archive|odysee|youtube)$/.test(platform) && ARCHIVES.some((re) => re.test(title)));
