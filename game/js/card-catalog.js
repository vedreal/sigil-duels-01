// card-catalog.js — every card in Sigil Duels, defined once.
//
// Three suits, told apart by colour AND shape so a thumbnail still
// reads: Ember is a red-orange flame triangle, Tide a blue droplet,
// Thorn a green leaf. Each card carries one keyword ability:
//   guard  — enemies must attack this card before anything else
//   swift  — may attack the turn it is played
//   mend   — restores 3 life to its owner when played
//   draw   — its owner draws a card when it is played
//   surge  — +2 attack while another friendly card shares its suit
//   pierce — damage beyond a kill spills onto the enemy life total

export const SUITS = {
  ember: { label: 'Ember', shape: 'flame', hue: '#ff7a2f', deep: '#7a1e05', glow: '#ffc46b' },
  tide: { label: 'Tide', shape: 'droplet', hue: '#2fa8ff', deep: '#073a63', glow: '#a8e2ff' },
  thorn: { label: 'Thorn', shape: 'leaf', hue: '#4ade6e', deep: '#0d4a22', glow: '#c2ffb0' },
};

export const ABILITY_LABELS = {
  guard: 'GUARD',
  swift: 'SWIFT',
  mend: 'MEND +3',
  draw: 'DRAW',
  surge: 'SURGE +2',
  pierce: 'PIERCE',
};

function card(id, name, suit, cost, attack, health, ability, text, art) {
  return { id, name, suit, cost, attack, health, ability, text, art };
}

export const CARD_CATALOG = [
  // ---- Ember: fast, hot, hits through ----
  card('spark-imp', 'Spark Imp', 'ember', 1, 2, 1, 'swift', 'Swift. Strikes the turn it lands.', 'imp'),
  card('cinder-hound', 'Cinder Hound', 'ember', 2, 3, 2, 'swift', 'Swift. All teeth, no patience.', 'hound'),
  card('flame-acolyte', 'Flame Acolyte', 'ember', 2, 2, 3, 'surge', 'Surge: +2 ⚔ beside Ember.', 'acolyte'),
  card('pyre-knight', 'Pyre Knight', 'ember', 3, 4, 3, 'pierce', 'Pierce: overkill burns the rival.', 'knight'),
  card('ash-golem', 'Ash Golem', 'ember', 4, 3, 6, 'guard', 'Guard. A wall that smoulders.', 'golem'),
  card('magma-serpent', 'Magma Serpent', 'ember', 5, 6, 4, 'pierce', 'Pierce. The flow goes through.', 'serpent'),
  card('phoenix-herald', 'Phoenix Herald', 'ember', 6, 5, 6, 'draw', 'Draw a card when played.', 'phoenix'),
  card('cinder-warden', 'Cinder Warden', 'ember', 7, 8, 7, 'guard', 'Guard. The last door of the pyre.', 'warden'),

  // ---- Tide: patient, mending, card advantage ----
  card('mist-sprite', 'Mist Sprite', 'tide', 1, 1, 3, 'draw', 'Draw a card when played.', 'sprite'),
  card('moon-jelly', 'Moon Jelly', 'tide', 2, 2, 2, 'mend', 'Mend: restore 3 life.', 'jelly'),
  card('reef-guardian', 'Reef Guardian', 'tide', 2, 1, 5, 'guard', 'Guard. The reef does not move.', 'reef'),
  card('tidecaller', 'Tidecaller', 'tide', 3, 3, 4, 'mend', 'Mend: restore 3 life.', 'caller'),
  card('wave-dancer', 'Wave Dancer', 'tide', 3, 4, 2, 'swift', 'Swift. Already hit you.', 'dancer'),
  card('storm-eel', 'Storm Eel', 'tide', 4, 5, 3, 'swift', 'Swift. Lightning with fins.', 'eel'),
  card('pearl-oracle', 'Pearl Oracle', 'tide', 5, 4, 6, 'draw', 'Draw a card when played.', 'oracle'),
  card('deep-leviathan', 'Deep Leviathan', 'tide', 6, 7, 7, 'guard', 'Guard. Older than the shoreline.', 'leviathan'),

  // ---- Thorn: grows wide, surges together ----
  card('seedling', 'Seedling', 'thorn', 1, 1, 2, 'mend', 'Mend: restore 3 life.', 'seedling'),
  card('bramble-wolf', 'Bramble Wolf', 'thorn', 2, 3, 2, 'surge', 'Surge: +2 ⚔ beside Thorn.', 'wolf'),
  card('spore-shaman', 'Spore Shaman', 'thorn', 3, 2, 4, 'draw', 'Draw a card when played.', 'shaman'),
  card('venom-dryad', 'Venom Dryad', 'thorn', 3, 4, 3, 'pierce', 'Pierce. The thorn goes through.', 'dryad'),
  card('grove-stag', 'Grove Stag', 'thorn', 4, 5, 5, 'surge', 'Surge: +2 ⚔ beside Thorn.', 'stag'),
  card('thornwall-ent', 'Thornwall Ent', 'thorn', 4, 2, 8, 'guard', 'Guard. Old oak, eight deep.', 'ent'),
  card('briar-queen', 'Briar Queen', 'thorn', 6, 6, 7, 'guard', 'Guard. Bow, or bleed.', 'queen'),
  card('root-titan', 'Root Titan', 'thorn', 7, 7, 9, 'guard', 'Guard. The forest, standing up.', 'titan'),
];

export const CARD_BY_ID = Object.fromEntries(CARD_CATALOG.map((c) => [c.id, c]));

// The player's ritual deck: a balanced 20 across all three suits, so
// surge combos are a choice, not a given.
export const PLAYER_DECK = [
  'spark-imp', 'spark-imp', 'mist-sprite', 'seedling',
  'cinder-hound', 'flame-acolyte', 'moon-jelly', 'bramble-wolf',
  'pyre-knight', 'tidecaller', 'wave-dancer', 'venom-dryad',
  'ash-golem', 'storm-eel', 'grove-stag', 'thornwall-ent',
  'magma-serpent', 'pearl-oracle', 'briar-queen', 'deep-leviathan',
];

// Three rival decks for the campaign. Each duel the Warden leans
// harder into one suit and fields bigger bodies.
export const RIVAL_DECKS = [
  [ // Duel I — an even, teachable deck
    'seedling', 'mist-sprite', 'spark-imp', 'moon-jelly',
    'bramble-wolf', 'cinder-hound', 'reef-guardian', 'flame-acolyte',
    'tidecaller', 'venom-dryad', 'spore-shaman', 'pyre-knight',
    'ash-golem', 'grove-stag', 'storm-eel', 'thornwall-ent',
    'magma-serpent', 'pearl-oracle', 'briar-queen', 'deep-leviathan',
  ],
  [ // Duel II — Ember pressure with pierce
    'spark-imp', 'spark-imp', 'cinder-hound', 'cinder-hound',
    'flame-acolyte', 'flame-acolyte', 'pyre-knight', 'pyre-knight',
    'wave-dancer', 'venom-dryad', 'ash-golem', 'storm-eel',
    'grove-stag', 'magma-serpent', 'magma-serpent', 'phoenix-herald',
    'briar-queen', 'cinder-warden', 'deep-leviathan', 'root-titan',
  ],
  [ // Duel III — the Warden's own court: guards and titans
    'reef-guardian', 'reef-guardian', 'moon-jelly', 'tidecaller',
    'ash-golem', 'ash-golem', 'thornwall-ent', 'thornwall-ent',
    'pyre-knight', 'storm-eel', 'pearl-oracle', 'phoenix-herald',
    'magma-serpent', 'briar-queen', 'deep-leviathan', 'deep-leviathan',
    'cinder-warden', 'root-titan', 'root-titan', 'grove-stag',
  ],
];

export const RIVAL_NAMES = ['Warden of Cinders', 'Warden of Cinders, Unbound', 'The First Warden'];
export const STARTING_LIFE = 20;
export const MAX_MANA = 8;
export const HAND_LIMIT = 6;
export const LANE_COUNT = 3;
