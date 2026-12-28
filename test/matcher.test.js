const test = require('node:test');
const assert = require('node:assert/strict');
const { compileTopic, tokenize } = require('../src/lib/matcher.js');

const ironman = compileTopic({ topic: 'iron man edits' });
const yes = (rule, t) => assert.equal(rule.match(t).ok, true, `should match: ${t}`);
const no = (rule, t) => assert.equal(rule.match(t).ok, false, `should NOT match: ${t}`);

test('splits a topic into subject and style', () => {
  assert.equal(ironman.subject, 'iron man');
  assert.equal(ironman.style, 'edit');
  assert.deepEqual(tokenize('Iron-Man EDITS!!'), ['iron', 'man', 'edit']);
});

test('iron man edits: matches the obvious titles', () => {
  yes(ironman, 'Iron Man Edit | Believer 4K');
  yes(ironman, 'IRON MAN 🔥 edit');
  yes(ironman, 'Iron-Man x Spider-Man edit');
  yes(ironman, '#ironmanedit #marvel');
  no(ironman, 'Ironman - I am Iron Man scene'); // a raw scene, not an edit
  yes(ironman, 'Tony Stark edit | After Dark');
  no(ironman, 'Thanos vs Iron Man 4K'); // doesn't say it's an edit
});

test('iron man edits: rejects other videos', () => {
  no(ironman, 'Arijit Singh latest song 2026');
  no(ironman, 'Spider-Man edit | Miles Morales');
  no(ironman, 'Man of Steel trailer');
  no(ironman, 'The Iron Giant full movie, a man and his robot friend in 1957 Maine');
  no(ironman, 'Ironing my shirt like a man');
});

test('strict mode needs the style word too', () => {
  const strict = compileTopic({ topic: 'iron man edits', strictness: 'strict' });
  yes(strict, 'Iron Man edit | Believer');
  yes(strict, '#ironmanedit');
  no(strict, 'Iron Man 3 official trailer');
});

test('loose mode accepts a main word on its own', () => {
  const loose = compileTopic({ topic: 'iron man edits', strictness: 'loose' });
  yes(loose, 'Iron legion assemble');
  no(loose, 'Man of Steel trailer'); // "man" is too short to count alone
});

test('extra keywords and block words', () => {
  const r = compileTopic({ topic: 'iron man edits', extraKeywords: ['mark 85'], blockWords: ['reaction'] });
  yes(r, 'Mark 85 suit up edit');
  no(r, 'Iron Man edit REACTION');
});

test('ranks edits above plain mentions', () => {
  const a = ironman.match('Iron Man edit').score;
  const b = ironman.match('Iron Man 3 review').score;
  assert.ok(a > b);
});

test('works for other topics and scripts', () => {
  const gojo = compileTopic({ topic: 'gojo edits' });
  yes(gojo, 'Satoru Gojo 4K edit');
  no(gojo, 'Sukuna edit');
  const cr7 = compileTopic({ topic: 'ronaldo skills' });
  yes(cr7, 'CR7 best skills 2026');
  const hindi = compileTopic({ topic: 'शाहरुख खान' });
  yes(hindi, 'शाहरुख खान best scenes');
  const lofi = compileTopic({ topic: 'lofi' });
  yes(lofi, 'Lofi beats to study');
});

test('short subjects do not match inside other words', () => {
  const thor = compileTopic({ topic: 'thor edits' });
  yes(thor, 'Thor Odinson edit');
  no(thor, 'Author interview edit');
});

test('edits only: asking for edits skips scene packs, free clips, trailers and other raw or promo videos', () => {
  const r = compileTopic({ topic: 'tony stark edit 4k' });
  assert.equal(r.wantsEdits, true);
  // Real titles Kam got from autoplay, plus the usual raw and promo kinds.
  const notEdits = [
    'Tony Stark || 4K Scene Pack || Free Clips Zenox Twixtor',
    'IRON MAN | ENDGAME | 4K60FPS TWIXTOR | FREE CLIPS Ronin',
    'Iron Man 3 official trailer Marvel',
    'Tony Stark scenepack for edits',
    'Iron Man best scenes 4K Movie Clips',
    'Avengers Endgame reaction Iron Man',
    'Iron Man 4K twixtor clips Stark Edits',
    'Iron Man x Pepper Potts scene',
    'Robert Downey Jr interview Tony Stark',
    'Iron Man end credits scene',
  ];
  for (const t of notEdits) assert.equal(r.match(t).ok, false, t);
  const edits = [
    'Tony Stark edit | After Dark Marvel Cuts',
    'Iron Man x Believer',
    'IRONMAN EDIT 4K | Mark 85',
    '#ironmanedit #tonystark',
    'Iron Man - Legends Never Die (AMV)',
    'Tony Stark Velocity Edit',
    'Iron Man tribute | I love you 3000',
    'Iron Man | Phonk Stark Edz',
  ];
  for (const t of edits) assert.equal(r.match(t).ok, true, t);
});

test('edits only applies just to edit topics, and Loose turns it off', () => {
  assert.equal(compileTopic({ topic: 'iron man' }).match('Iron Man 3 official trailer').ok, true);
  assert.equal(compileTopic({ topic: 'iron man edits', strictness: 'loose' }).match('Iron Man 3 official trailer').ok, true);
  assert.equal(compileTopic({ topic: 'blue eyes' }).wantsEdits, false);
});
