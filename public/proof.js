// Whatever the words say, the picture shows. After a reply that put something on the
// monitor, the finished picture is compared with the text the player has just read, and
// anything described but not there is added. Two steps: a few common things are settled
// at once, here; then Claude looks at the picture itself and corrects the rest.
import { PICTURE_GUIDE } from './gm-prompt.js';
import { overhead } from './air.js';
import { census } from './stage.js';
import { asWritten, spread } from './body.js';

const NOT = /\b(no|not|never|without|stops?|stopped|no longer|used to|if|would|could)\b/i;
const THREAD = /\b(div(e|es|ing)|dropp?(s|ed|ing)?|fl(y|ies|ying)|swoop\w*|thread\w*|weav\w*|slip\w*|skim\w*|rac(e|es|ing)|streak\w*|sweep\w*|plung\w*)\b[^.]{0,80}\b(between|among|through|down)\b[^.]{0,30}\b(towers|skyscrapers|buildings|high-?rises|avenues?|office blocks)\b/i;
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : typeof v === 'string' ? { shape: v } : {});
const COLORS = { red: '#ff3a24', crimson: '#ff2038', orange: '#ff8a34', amber: '#ffae3c', gold: '#ffc45a', yellow: '#ffe066', green: '#3cff8a', teal: '#30e8c8', turquoise: '#30e8c8', cyan: '#40e8ff', blue: '#4a90ff', violet: '#9a60ff', purple: '#a050ff', pink: '#ff70b0', magenta: '#ff40c0', white: '#e8f0ff' };

// The words of one reply, as the player reads them: no directives, no chat.
export const prose = (raw) => String(raw || '').split('\n').filter((l) => !/^\s*(@@|>>|<<)/.test(l)).join('\n').trim();

// Returns an update for the picture, or null.
export function settled(feed, words, raw = '') {
  if (feed?.scene !== 'build' || feed.recorded) return null; const up = {}, inside = feed.inside ? obj(feed.inside) : null, sky = obj(feed.sky);
  for (const s of `${feed.caption || ''}. ${words || ''}`.split(/(?<=[.!?;\n])\s*/)) {
    if (NOT.test(s)) continue;
    if (inside && !(up.inside || inside).pulse && !/\b(your|his|her|their|my|its|a|the|no|of) pulse\b/i.test(s) && /\b(walls?|hull|ribs?|veins|corridor|passage|tunnel|chamber|ship|ceiling|seams?|light)\b/i.test(s) && /\b(puls(e|es|ing|ed|ates?|ating)|throb\w*|breath(e|es|ing) (with )?light|light (moves|runs|travels|ripples|beats)|(brightens?|glows?) and (dims?|fades?))\b/i.test(s) && /\b(walls?|hull|ribs?|veins|corridor|passage|tunnel|chamber|ship|ceiling|seams?)\b/i.test(s)) { const c = Object.keys(COLORS).find((k) => new RegExp(`\\b${k}\\b`, 'i').test(s)); up.inside = { ...inside, ...up.inside, pulse: { rate: /\b(fast|quick|rapid|racing|frantic)\w*\b/i.test(s) ? 1.3 : /\b(heartbeat|heart)\b/i.test(s) ? 0.9 : 0.45, ...(c ? { color: COLORS[c] } : {}) } }; }
    if (inside && inside.shape !== 'ship' && !(up.inside || inside).ribs && /\b(ribs|ribbed|(under|between|behind|beside) (a|the) rib)\b/i.test(s) && !/\bbroken ribs\b/i.test(s)) up.inside = { ...inside, ...up.inside, ribs: true };
    if (!(sky.stars >= 0.9) && !up.sky && (/\b(thousands|millions|countless|endless|dense|thick|crowded|packed|full|field|blanket|sea|carpet|river)\b[^.]{0,24}\bstars\b/i.test(s) || /\bstars\b[^.]{0,30}\b(everywhere|by the thousand|in (their )?(thousands|millions)|too many|crowd\w*|packed)\b/i.test(s))) up.sky = { top: '#02040a', low: '#080c16', ...sky, stars: 1 };
  }
  // They dive between the towers: so does the craft.
  if (feed.below && feed.flight && !feed.inside && !feed.flight.run && !/"between"\s*:\s*true/.test(raw) && String(words || '').split(/(?<=[.!?;\n])\s*/).some((s) => !NOT.test(s) && THREAD.test(s) && /\b(you|your|we|the craft|k-?\d+|arv\S*|she|it)\b/i.test(s))) up.below = { ...feed.below, between: true, begun: undefined };
  const down = overhead(feed, words); if (down) { up.below = down; if (inside) up.from = 'cockpit'; }
  return Object.keys(up).length ? up : null;
}

export const PICTURE_PROMPT = `You check the pictures of a serious science-fiction game played in a terminal. The player reads text on the left and watches a monitor on the right. The rule: whatever the words say can be seen, is seen. If the text says the walls pulse with light, they pulse. If it says something is wedged under a rib of the ship, there is a rib and the thing is under it, and both can be made out. If it says thousands of stars, there are thousands.

You get the words the player has just read, the description the picture was made from (JSON), and usually two frames of the picture about a second apart. Trust the frames over the JSON: something listed there may be hidden behind a wall or a table, too dark, too small, out of shot, or swallowed by the floor.

Go through the words. List every visible claim about the place on the monitor: people and what they are doing, creatures, objects and where they lie, light and how it behaves, colours, materials, movement (what is said to drive, walk or come closer must change place between the two frames), sky, damage, number of people and things. Leave out what is said of other places, the past, plans, thoughts, sounds, smells, and what the text says cannot be seen. Then judge each claim against the frames.

Then go the other way: take each entry of "things" and ask whether it is truly there, by ONE REAL PLACE in the guide below. Something from another scene or from the other side of a wall or window, somebody who only speaks over a link, a thing that floats with nothing to hold it up, or one of an absurd size is wrong, just as a missing thing is: take it out or put it where it belongs. What the words do not mention but such a place would have may stay. The place must also work, by PLACES WORK: a stair, ramp or ladder that begins or ends in mid-air, a platform nobody can get up to, a building without a door one can reach, or a room without any way onward is wrong too: mend it with as few changes as you can.

Answer with ONE JSON object and nothing else:
{"wrong":["short list of the claims that fail, and why"],"update":{...}}
"update" holds only the fields of the description that must change, and is null when the picture already agrees. Do not improve, tidy or restyle a picture that agrees. Rules for it:
- Use "add":[...] for new things. Use "things":[...] only when existing ones must move, change or go; it replaces the whole list, so repeat every thing that stays, unchanged ([] if nothing does).
- "inside", "sky", "fog", "lamps" and "camera" replace the old value as a whole: repeat what stays.
- If the words put the player in the air over a place (not in orbit: from there one sees the round world in the "sky", and no "below"), that place must fill the view below: give "below", and "inside":null if a room is in the way.
- OUT OF A CRAFT ("from" cockpit or porthole): only what is outside the glass belongs in the picture. The seats, desk, lamps, the crew, and whoever is talking to the player over a link are never added, and are not missing. With "below", the page itself draws and moves the city, its streets, traffic and crowds: never add those.
- OUTDOORS there is always ground to the horizon, or "below". Cliffs, hills or towers that hang in an empty sky are wrong, even if the words are about nothing else: give "below" with its "kind" (no "speed" if nobody is in a craft) and take out the ones the page draws.
- Keep the place recognisable: same room, same colours, same people. Change as little as gives the player what they were told.
- COUNT. When the words give a number of people or things, that many are drawn and can be counted, all in the frame together, each at the place the words give them (at the tables, in the seats, along the wall), lit. A thing with "repeat" counts as many. A group matters as much as the one person who is named: never turn or zoom to that one and lose the others; stand further back, higher, or widen the view.
- What matters in the text must be easy to find: 3 to 7 m from the camera (further for a group), inside the frame, lit, not hidden. If it is small or far, turn the camera to it, zoom, or put a lamp near it.
- Never put rescue text in the picture. If something cannot be drawn with the parts below, build the nearest honest likeness out of solids. If even that is impossible, give a "caption" that claims only what is there, and "cannot":["what could not be shown"].
- A thing the text mentions gets a "name" in the text's own words.

How pictures are described:
${PICTURE_GUIDE.slice(0, PICTURE_GUIDE.indexOf('Examples of the form, not to be reused'))}`;

export function proofBrief(feed, words, second, others = []) {
  const { frame, told, went, auto, flight, seen, ...f } = feed, n = census(feed); if (f.things) f.things = asWritten(f.things); return `THE WORDS THE PLAYER HAS JUST READ:\n${String(words || '').slice(-5000) || '(only the caption)'}\n\n${others.length ? `THE SAME REPLY ALSO OPENED OTHER PICTURES: ${others.join('; ')}. This one is "${feed.title || feed.cam || feed.scene}". Hold it only to the words that are about it, and never add what belongs in the others.\n\n` : ''}CAPTION UNDER THE PICTURE:\n${f.caption || '(none)'}\n\nTHE PICTURE'S DESCRIPTION:\n${JSON.stringify(f).slice(0, 14000)}\n\n${n?.all ? `COUNTED BY THE PAGE: ${n.all} ${n.all === 1 ? 'person or being is' : 'people and beings are'} in the description, and about ${n.shown} can be told apart from where the camera stands.\n\n` : ''}${second ? 'You corrected this picture a moment ago. These frames show the result. Give an update only if something the words claim still cannot be seen.\n\n' : ''}Answer with the JSON object only.`;
}
export const KEYS = ['below', 'from', 'drive', 'things', 'add', 'inside', 'sky', 'fog', 'lamps', 'camera', 'ground', 'groundColor', 'hills', 'ambient', 'lamp', 'light', 'air', 'underwater', 'outside', 'outsideColor', 'caption', 'osd', 'sound', 'color', 'people', 'cannot', 'travel', 'vision', 'light', 'detail', 'place', 'anomaly'];
export function readProof(text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b <= a) return null; let o; try { o = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  const u = o?.update; if (!u || typeof u !== 'object' || Array.isArray(u)) return { wrong: o?.wrong || [], update: null }; const up = {}; for (const k of KEYS) if (u[k] !== undefined && (u[k] !== null || k === 'inside' || k === 'below')) up[k] = u[k];
  for (const k of ['things', 'add']) if (Array.isArray(up[k])) up[k] = spread(up[k]);
  if (up.things !== undefined && !Array.isArray(up.things)) delete up.things; if (up.add !== undefined && !Array.isArray(up.add)) delete up.add;
  return { wrong: Array.isArray(o.wrong) ? o.wrong.map(String).slice(0, 12) : [], update: Object.keys(up).length ? up : null };
}
