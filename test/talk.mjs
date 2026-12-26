// What should and shouldn't be picked out of the talk under a video. Run with: node test/talk.mjs
import { readTalk, tunesWeKnow } from '../scripts/lib/talk.mjs';

const L = (...rows) => rows.map((r) => [-1, ...r.split(' | ')]);
const lists = [L('Awesome 3 | Don\'t Go', 'Baby D | Let Me Be Your Fantasy', 'Pont Aeri | Flying Free', 'Rank 1 | Airwave', 'SL2 | On A Ragga Tip', 'Ultrabeat | Pretty Green Eyes', 'DJ Demo | Your Mine (Slipmatt Remix)')];
lists.push(lists[0], lists[0], L('The Prodigy | Out Of Space', 'DJ Ruboy | Unknown'));
const known = tunesWeKnow(lists);
const djs = new Set(['sy', 'slipmatt', 'dj sy', 'nemesis', 'dj nemesis', 'tnt', 'stompin', 'ace', 'scotty jay', 'storm', 'domer', 'spinner', 'dj spinner', 'hixxy']);
const opt = { known, isDj: (t) => djs.has(t.toLowerCase()), isNight: (t) => /\b(?:new monkey|uprising|dizstruxshon|helter skelter|dreamscape)\b/i.test(t), length: 3600 };
const one = (text, ...replies) => [{ text, replies }];
const show = (r) => (r ? (r.p ? 'some: ' : 'all: ') + r.t.map(([at, by, name]) => `${at}|${by}|${name}`).join(' ; ') : '-');

const cases = [
  // one tune at a time
  [one("12:40 Awesome 3 - Don't Go"), "some: 760|Awesome 3|Don't Go"],
  [one('12:40 awesome 3 dont go what a tune!!'), "some: 760|Awesome 3|Don't Go"],
  [one("tune at 12:40 is Awesome 3 - Don't Go, absolute classic"), "some: 760|Awesome 3|Don't Go"],
  [one("Awesome 3 - Don't Go @ 12:40"), "some: 760|Awesome 3|Don't Go"],
  [one('Flying Free by Pont Aeri at 1:02:10', ), '-'], // past the end of a one hour set
  [one('Flying Free by Pont Aeri at 32:10'), 'some: 1930|Pont Aeri|Flying Free'],
  [one('32:10 🔥🔥 pont aeri flying free'), 'some: 1930|Pont Aeri|Flying Free'],
  [one('21:07 - 25:10 Rank 1 - Airwave'), 'some: 1267|Rank 1|Airwave'],
  [one('43:12 DJ Kay - Spanish Harlem'), 'some: 2592|DJ Kay|Spanish Harlem'], // a new one, but it looks right
  // asked and answered
  [one("What's the tune at 32:10?", 'pont aeri - flying free'), 'some: 1930|Pont Aeri|Flying Free'],
  [one('track id 32:10 anyone?', '@ravermick its flying free by pont aeri mate'), 'some: 1930|Pont Aeri|Flying Free'],
  [one('whats this at 32:10 pls', '@user-ab1cd2 Rank 1 Airwave'), 'some: 1930|Rank 1|Airwave'],
  [one('Tune at 5:05??', 'No idea mate', '@bob Subsonic - Eyes Like Fire'), 'some: 305|Subsonic|Eyes Like Fire'],
  [one('Anyone know the name of the tune at 18:22', "I think it's Ultrabeat - Pretty Green Eyes"), 'some: 1102|Ultrabeat|Pretty Green Eyes'],
  [one("tune at 14.20?", 'Flying Free'), 'some: 860|Pont Aeri|Flying Free'],
  [one('Whats the tune 23 mins in?', '@jay_91 subsonic - eyes like fire'), 'some: 1380|subsonic|eyes like fire'],
  [one("what's the first tune called", "dj demo - your mine (slipmatt remix)"), 'some: 0|DJ Demo|Your Mine (Slipmatt Remix)'],
  [one('12:40 is that Rank 1 - Airwave?', 'aye it is'), 'some: 760|Rank 1|Airwave'],
  [one('12:40 is that Rank 1 - Airwave?', 'nah'), '-'],
  [one('9:15 the prodigy out of space'), 'some: 555|The Prodigy|Out Of Space'],
  [one('9:15 Unheard Thing - Baby D'), 'some: 555|Baby D|Unheard Thing'],
  [one('Que tema es 9:15?', 'Pont Aeri Flying Free'), 'some: 555|Pont Aeri|Flying Free'],
  // two people, two tunes, and the same tune twice
  [[{ text: "2:10 SL2 - On A Ragga Tip", replies: [] }, { text: '2:15 on a ragga tip sl2!!', replies: [] }, { text: '9:09 Baby D - Let Me Be Your Fantasy', replies: [] }], 'some: 130|SL2|On A Ragga Tip ; 549|Baby D|Let Me Be Your Fantasy'],
  // nothing to do with the tunes
  [one('Was there that night, best night of my life, 23 years ago'), '-'],
  [one('12:40 what a tune, goosebumps every time'), '-'],
  [one('12:40 DJ Nemesis - MC Stompin'), '-'],
  [one('MC Stompin at 12:40 - unreal lyrics'), '-'],
  [one('12:40 Stompin - Ace'), '-'],
  [one('New Monkey - Sunderland 12:40'), '-'],
  [one('24:15 absolute scenes - remember this like yesterday'), '-'],
  [one('what tune is this at 12:40?', 'dont know mate but its class'), '-'],
  [one('what tune is this at 12:40?', 'Been after this for years as well'), '-'],
  [one('Got this on tape. Side A finishes at 45:00 - Side B starts'), '-'],
  [one('Set starts 22:00 - 23:00 DJ Sy'), '-'],
  [one('10:15 mc ace and tnt - Best Mcs ever'), '-'],
  [one('0:00 Side A - Slipmatt\n45:00 Side B - Sy'), '-'],
  [one('Room 2 - Hixxy 12:40'), '-'],
  [one('12:40 Sy - Slipmatt b2b Hixxy'), '-'],
  [one('tune at 12:40?', 'cant find it - been looking for years'), '-'],
  [one('tune at 12:40?', 'not a clue - sorry'), '-'],
  [one('Paid 14.20 for this tape pack - Bargain'), '-'],
  [one('RIP Stu Allan - Legend 23:00'), '-'],
  [one('5:00 Hixxy - Toytown'), 'some: 300|Hixxy|Toytown'],
  // the lot
  [one("Tracklist:\n0:00 Baby D - Let Me Be Your Fantasy\n4:10 SL2 - On A Ragga Tip\n8:22 Awesome 3 - Don't Go\n12:40 The Prodigy - Out Of Space\n16:05 Rank 1 - Airwave\n21:30 Pont Aeri - Flying Free\n26:00 Ultrabeat - Pretty Green Eyes\n30:15 Manix - Feel Real Good\n34:10 Acen - Trip To The Moon"), 'all: 0|Baby D|Let Me Be Your Fantasy ; 250|SL2|On A Ragga Tip ; 502|Awesome 3|Don\'t Go ; 760|The Prodigy|Out Of Space ; 965|Rank 1|Airwave ; 1290|Pont Aeri|Flying Free ; 1560|Ultrabeat|Pretty Green Eyes ; 1815|Manix|Feel Real Good ; 2050|Acen|Trip To The Moon'],
];
let bad = 0;
for (const [threads, want] of cases) { const got = show(readTalk(threads, opt)); if (got !== want) { bad++; console.log(`WRONG  ${JSON.stringify(threads[0].text.slice(0, 80))} ${JSON.stringify(threads[0].replies)}\n  want ${want}\n  got  ${got}`); } }
console.log(`${cases.length - bad} of ${cases.length} right`); if (bad) process.exitCode = 1;
