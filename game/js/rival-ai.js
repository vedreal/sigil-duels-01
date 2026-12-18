// rival-ai.js — how the Warden thinks.
//
// The rival plays one greedy, legible plan per turn: it searches
// every affordable play and every legal attack on cloned boards,
// keeps the move that leaves the position best by evaluatePosition,
// and repeats until nothing improves its lot. Because the search is
// exhaustive over single moves, it finds lethal, blocks with guards,
// takes good trades, and holds a mend when its life is already full.
// Its intent icon telegraphs the plan's flavour before it moves, so
// the player can read and counter it.

import {
  legalPlays, legalAttacks, playCard, attackWith, cloneDuel, evaluatePosition, cardDef,
  startTurn,
} from './duel-engine.js';

// Score one candidate move on a clone; the real board is untouched.
function scoreMove(state, sideIndex, move) {
  const trial = cloneDuel(state);
  if (move.kind === 'play') playCard(trial, sideIndex, move.handIndex, move.lane);
  else attackWith(trial, sideIndex, move.lane, move.targetLane);
  let score = evaluatePosition(trial, sideIndex);
  // Small nudges the raw valuation cannot see:
  if (move.kind === 'play') {
    const def = cardDef(state.sides[sideIndex].hand[move.handIndex]);
    if (def.ability === 'mend' && state.sides[sideIndex].life >= 18) score -= 4; // don't waste the heal
    if (def.ability === 'guard') score += 1.5; // guards first, they protect the plan
    score += def.cost * 0.35; // spend mana rather than float it
  } else {
    const foe = state.sides[1 - sideIndex];
    if (!foe.lanes[move.targetLane]) score += 2; // face damage closes games
  }
  return score;
}

// The single best next move, or null when passing is best. Attacks
// that do not improve the position are still taken when they deal
// face damage, because evaluatePosition already prices the threat.
export function chooseRivalMove(state, sideIndex) {
  const baseline = evaluatePosition(state, sideIndex);
  let best = null;
  let bestScore = baseline + 0.01;
  for (const play of legalPlays(state, sideIndex)) {
    const move = { kind: 'play', ...play };
    const score = scoreMove(state, sideIndex, move);
    if (score > bestScore) { best = move; bestScore = score; }
  }
  for (const attack of legalAttacks(state, sideIndex)) {
    const move = { kind: 'attack', ...attack };
    const score = scoreMove(state, sideIndex, move);
    if (score > bestScore) { best = move; bestScore = score; }
  }
  return best;
}

// Plan the whole turn up front (for the intent icon and for tests):
// apply best moves to a clone until the rival is done.
export function planRivalTurn(state, sideIndex) {
  const trial = cloneDuel(state);
  const plan = [];
  for (let guard = 0; guard < 24 && trial.winner === null; guard++) {
    const move = chooseRivalMove(trial, sideIndex);
    if (!move) break;
    if (move.kind === 'play') {
      move.defId = trial.sides[sideIndex].hand[move.handIndex].defId;
      playCard(trial, sideIndex, move.handIndex, move.lane);
    } else {
      attackWith(trial, sideIndex, move.lane, move.targetLane);
    }
    plan.push(move);
  }
  return plan;
}

// One icon + word summarising the plan, shown above the rival's
// portrait during the player's turn: what is coming next.
export function rivalIntent(state, sideIndex) {
  // Telegraph the NEXT turn: clone, wake the rival up with refilled
  // mana, and plan from there. During the rival's own turn the plan
  // is simply what remains of this one.
  const preview = cloneDuel(state);
  if (preview.active !== sideIndex) startTurn(preview, sideIndex);
  const plan = planRivalTurn(preview, sideIndex);
  const foeLife = preview.sides[1 - sideIndex].life;
  const faceDamage = plan
    .filter((m) => m.kind === 'attack' && !preview.sides[1 - sideIndex].lanes[m.targetLane])
    .reduce((sum, m) => sum + (preview.sides[sideIndex].lanes[m.lane]?.attack || 0), 0);
  if (faceDamage >= foeLife && faceDamage > 0) return { icon: '✖✖', label: 'LETHAL NEXT TURN' };
  if (plan.some((m) => m.kind === 'play' && cardDef({ defId: m.defId }).ability === 'guard')) {
    return { icon: '◆', label: 'RAISING A GUARD' };
  }
  if (plan.filter((m) => m.kind === 'attack').length >= 2) return { icon: '✖', label: 'ALL-OUT ATTACK' };
  if (plan.some((m) => m.kind === 'play')) return { icon: '✦', label: 'SUMMONING' };
  if (plan.some((m) => m.kind === 'attack')) return { icon: '✖', label: 'STRIKING' };
  return { icon: '◐', label: 'WAITING' };
}
