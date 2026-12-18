// duel-engine.js — the rules of Sigil Duels, with no DOM in sight.
//
// A duel is a plain state object; every action mutates it and returns
// a list of events the table layer turns into animation and sound.
// Keeping the rules pure lets the same code run in the browser, in
// the AI's look-ahead clones, and in headless self-tests.
//
// The board has three lanes. A card played into a lane faces the
// opposing lane: it fights that card, or strikes the rival's life
// directly when the lane is empty. A Guard anywhere on the far side
// must be attacked before anything else. Combat is simultaneous.

import {
  CARD_BY_ID, PLAYER_DECK, RIVAL_DECKS, STARTING_LIFE, MAX_MANA, HAND_LIMIT, LANE_COUNT,
} from './card-catalog.js';

// Small seeded RNG (mulberry32) so a duel can be replayed exactly.
export function makeSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextUid = 1;
export function makeCardInstance(defId) {
  const def = CARD_BY_ID[defId];
  return {
    uid: nextUid++,
    defId,
    attack: def.attack,
    health: def.health,
    maxHealth: def.health,
    exhausted: true, // cannot attack until it has rested a turn (or Swift)
    surgeBonus: 0,
  };
}

export function cardDef(instance) {
  return CARD_BY_ID[instance.defId];
}

function shuffledDeck(defIds, random) {
  const deck = defIds.map((id) => makeCardInstance(id));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function freshSide(deck) {
  return {
    life: STARTING_LIFE,
    mana: 0,
    maxMana: 0,
    hand: [],
    deck,
    lanes: Array(LANE_COUNT).fill(null),
    fatigue: 0,
    damageDealt: 0,
    cardsPlayed: 0,
  };
}

// Create a duel. `tier` picks the rival deck (0, 1 or 2); the player
// always opens, drawing four against the rival's four.
export function createDuel(seed, tier = 0) {
  const random = makeSeededRandom(seed);
  const state = {
    seed,
    tier,
    turn: 0,
    active: 0, // 0 = player, 1 = rival
    winner: null,
    sides: [
      freshSide(shuffledDeck(PLAYER_DECK, random)),
      freshSide(shuffledDeck(RIVAL_DECKS[tier], random)),
    ],
    log: [],
  };
  for (let i = 0; i < 4; i++) {
    drawCard(state, 0);
    drawCard(state, 1);
  }
  return state;
}

export function drawCard(state, sideIndex) {
  const side = state.sides[sideIndex];
  if (side.deck.length === 0) {
    side.fatigue += 1;
    side.life -= side.fatigue;
    return [{ type: 'fatigue', side: sideIndex, amount: side.fatigue }];
  }
  const drawn = side.deck.pop();
  if (side.hand.length >= HAND_LIMIT) {
    return [{ type: 'burn', side: sideIndex, uid: drawn.uid, defId: drawn.defId }];
  }
  side.hand.push(drawn);
  return [{ type: 'draw', side: sideIndex, uid: drawn.uid }];
}

// Begin a side's turn: mana grows by one (to the cap), refills, the
// board wakes up, and a card is drawn. Turn one is the exception:
// the opening hand already stands, so no extra draw.
export function startTurn(state, sideIndex) {
  const side = state.sides[sideIndex];
  state.active = sideIndex;
  state.turn += 1;
  side.maxMana = Math.min(MAX_MANA, side.maxMana + 1);
  side.mana = side.maxMana;
  for (const card of side.lanes) {
    if (card) card.exhausted = false;
  }
  const events = [{ type: 'turnStart', side: sideIndex, turn: state.turn, mana: side.mana }];
  if (state.turn > 1) events.push(...drawCard(state, sideIndex));
  refreshSurge(state);
  checkWinner(state);
  return events;
}

// Surge is always derived, never stored stale: +2 attack while a
// second friendly card of the same suit stands on the board.
export function refreshSurge(state) {
  for (const side of state.sides) {
    const suitCount = {};
    for (const card of side.lanes) {
      if (card) suitCount[cardDef(card).suit] = (suitCount[cardDef(card).suit] || 0) + 1;
    }
    for (const card of side.lanes) {
      if (!card) continue;
      const def = cardDef(card);
      card.surgeBonus = def.ability === 'surge' && suitCount[def.suit] >= 2 ? 2 : 0;
      card.attack = def.attack + card.surgeBonus;
    }
  }
}

export function legalPlays(state, sideIndex) {
  const side = state.sides[sideIndex];
  const plays = [];
  side.hand.forEach((card, handIndex) => {
    if (cardDef(card).cost > side.mana) return;
    side.lanes.forEach((laneCard, lane) => {
      if (!laneCard) plays.push({ handIndex, lane });
    });
  });
  return plays;
}

// Play hand[handIndex] into a lane, resolving its on-play ability.
export function playCard(state, sideIndex, handIndex, lane) {
  const side = state.sides[sideIndex];
  const card = side.hand[handIndex];
  if (!card || side.lanes[lane]) return [];
  const def = cardDef(card);
  if (def.cost > side.mana) return [];
  side.hand.splice(handIndex, 1);
  side.mana -= def.cost;
  side.cardsPlayed += 1;
  card.exhausted = def.ability !== 'swift';
  side.lanes[lane] = card;
  const events = [{ type: 'play', side: sideIndex, lane, uid: card.uid, defId: card.defId }];
  if (def.ability === 'mend') {
    const healed = Math.min(3, STARTING_LIFE - side.life);
    side.life += healed;
    events.push({ type: 'mend', side: sideIndex, amount: healed, lane });
  }
  if (def.ability === 'draw') events.push(...drawCard(state, sideIndex));
  refreshSurge(state);
  return events;
}

// Which lanes may the card in `lane` attack? A Guard on the far side
// narrows the choice to guard lanes only; otherwise the facing lane
// (card or life) is the target.
export function legalAttackTargets(state, sideIndex, lane) {
  const attacker = state.sides[sideIndex].lanes[lane];
  if (!attacker || attacker.exhausted) return [];
  const foe = state.sides[1 - sideIndex];
  const guardLanes = foe.lanes
    .map((card, i) => (card && cardDef(card).ability === 'guard' ? i : -1))
    .filter((i) => i >= 0);
  if (guardLanes.length > 0) return guardLanes;
  return [lane];
}

export function legalAttacks(state, sideIndex) {
  const attacks = [];
  state.sides[sideIndex].lanes.forEach((card, lane) => {
    if (card && !card.exhausted) {
      for (const targetLane of legalAttackTargets(state, sideIndex, lane)) {
        attacks.push({ lane, targetLane });
      }
    }
  });
  return attacks;
}

// Resolve one attack. Returns events; deaths and pierce spill are
// settled here so the table only has to show them.
export function attackWith(state, sideIndex, lane, targetLane) {
  const side = state.sides[sideIndex];
  const foe = state.sides[1 - sideIndex];
  const attacker = side.lanes[lane];
  if (!attacker || attacker.exhausted) return [];
  if (!legalAttackTargets(state, sideIndex, lane).includes(targetLane)) return [];
  attacker.exhausted = true;
  const defender = foe.lanes[targetLane];
  const events = [{
    type: 'attack', side: sideIndex, lane, targetLane,
    uid: attacker.uid, targetUid: defender ? defender.uid : null,
    amount: attacker.attack,
  }];
  if (!defender) {
    foe.life -= attacker.attack;
    side.damageDealt += attacker.attack;
    events.push({ type: 'lifeHit', side: 1 - sideIndex, amount: attacker.attack, lane: targetLane });
  } else {
    defender.health -= attacker.attack;
    attacker.health -= defender.attack;
    events.push({
      type: 'clash', side: sideIndex, lane, targetLane,
      dealt: attacker.attack, taken: defender.attack,
    });
    if (defender.health <= 0) {
      const spill = cardDef(attacker).ability === 'pierce' ? -defender.health : 0;
      foe.lanes[targetLane] = null;
      events.push({ type: 'death', side: 1 - sideIndex, lane: targetLane, uid: defender.uid, defId: defender.defId });
      if (spill > 0) {
        foe.life -= spill;
        side.damageDealt += spill;
        events.push({ type: 'lifeHit', side: 1 - sideIndex, amount: spill, lane: targetLane, pierce: true });
      }
    }
    if (attacker.health <= 0) {
      side.lanes[lane] = null;
      events.push({ type: 'death', side: sideIndex, lane, uid: attacker.uid, defId: attacker.defId });
    }
  }
  refreshSurge(state);
  checkWinner(state);
  return events;
}

export function checkWinner(state) {
  if (state.winner !== null) return state.winner;
  const [player, rival] = state.sides;
  if (rival.life <= 0 && player.life > 0) state.winner = 0;
  else if (player.life <= 0 && rival.life > 0) state.winner = 1;
  else if (player.life <= 0 && rival.life <= 0) state.winner = player.life >= rival.life ? 0 : 1;
  return state.winner;
}

// Deep copy for AI look-ahead; uids are preserved so a chosen move
// maps back onto the real board.
export function cloneDuel(state) {
  return JSON.parse(JSON.stringify(state));
}

// A rough board-and-life valuation from one side's point of view.
// The rival AI maximises this; it is also the momentum score shown
// on the table, so what the player sees is what the rival thinks.
export function evaluatePosition(state, sideIndex) {
  const me = state.sides[sideIndex];
  const foe = state.sides[1 - sideIndex];
  if (foe.life <= 0) return 10000 + me.life;
  if (me.life <= 0) return -10000 - foe.life;
  let score = (me.life - foe.life) * 3;
  score += (me.hand.length - foe.hand.length) * 1.5;
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const mine = me.lanes[lane];
    const theirs = foe.lanes[lane];
    if (mine) score += mine.attack * 1.6 + mine.health * 1.1 + cardDef(mine).cost * 0.6;
    if (theirs) score -= theirs.attack * 1.6 + theirs.health * 1.1 + cardDef(theirs).cost * 0.6;
    if (mine && cardDef(mine).ability === 'guard') score += 2;
    if (theirs && cardDef(theirs).ability === 'guard') score -= 2;
    if (mine && !theirs) score += mine.attack * 0.9; // open lane threatens life
    if (theirs && !mine) score -= theirs.attack * 0.9;
  }
  // Lethal awareness, added after self-play showed the rival
  // drifting past winning face damage: when the attack already
  // standing in open lanes covers the foe's remaining life, that
  // position is worth far more than its raw stats — and the mirror
  // image is an emergency the rival must answer with a guard.
  const foeHasGuard = foe.lanes.some((c) => c && cardDef(c).ability === 'guard');
  const meHasGuard = me.lanes.some((c) => c && cardDef(c).ability === 'guard');
  if (!foeHasGuard) {
    let openAttack = 0;
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      if (me.lanes[lane] && !foe.lanes[lane]) openAttack += me.lanes[lane].attack;
    }
    if (openAttack >= foe.life) score += 60;
    else if (openAttack >= foe.life - 3) score += 10;
  }
  if (!meHasGuard) {
    let incomingAttack = 0;
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      if (foe.lanes[lane] && !me.lanes[lane]) incomingAttack += foe.lanes[lane].attack;
    }
    if (incomingAttack >= me.life) score -= 60;
    else if (incomingAttack >= me.life - 3) score -= 10;
  }
  return score;
}

// Score for a finished duel, used by the campaign tally.
export function duelScore(state) {
  const [player, rival] = state.sides;
  const won = state.winner === 0;
  return Math.max(0, Math.round(
    (won ? 500 : 0)
    + player.damageDealt * 12
    + Math.max(0, player.life) * 15
    + player.cardsPlayed * 8
    - state.turn * 4,
  ));
}
