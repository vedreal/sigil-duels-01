// main.js — Sigil Duels at the table: input, turn flow, campaign.
//
// The engine decides what is legal, the renderer draws it, and this
// module is the conductor: mouse and keyboard selection, animated
// rival turns, sounds on events, the three-duel campaign, and the
// deterministic ?shot= states used for the entry screenshots.

import {
  createDuel, startTurn, playCard, attackWith, legalAttackTargets,
  makeCardInstance, refreshSurge, duelScore, cardDef,
} from './duel-engine.js';
import { chooseRivalMove } from './rival-ai.js';
import {
  renderTable, bigSigilSvg, rivalPortraitSvg, floatNumberOver,
  burstParticlesOver, rainSigilConfetti, flashStage, findCardElement, lifeOrbElement,
} from './table-render.js';
import { sounds, setMuted, isMuted } from './sound-synth.js';
import { RIVAL_NAMES } from './card-catalog.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const campaign = { tier: 0, wins: 0, totalScore: 0 };
let state = null;
let view = null;

function freshView(message) {
  return {
    state, tier: campaign.tier, wins: campaign.wins, totalScore: campaign.totalScore,
    selectedHand: null, pickedLane: null, targetLanes: [], dropLanes: [],
    keyLane: 1, message, busy: false,
    dealtUids: new Set(), playedUid: null, lungingUid: null,
    shakingUids: new Set(), dyingUids: new Set(),
  };
}

function draw() {
  view.state = state;
  view.tier = campaign.tier;
  view.wins = campaign.wins;
  view.totalScore = campaign.totalScore;
  renderTable(view, handlers);
}

function fitStageToWindow() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  $('stage').style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStageToWindow);

// ---------- duel lifecycle ----------

function beginDuel(tier, seed) {
  campaign.tier = tier;
  state = createDuel(seed, tier);
  view = freshView('Your move. Pick a card, then a lane.');
  const events = startTurn(state, 0);
  view.dealtUids = new Set([
    ...state.sides[0].hand.map((c) => c.uid),
    ...state.sides[1].hand.map((c) => c.uid),
  ]);
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  draw();
  sounds.deal();
  setTimeout(() => { view.dealtUids.clear(); draw(); }, 700);
  return events;
}

async function finishDuelIfOver() {
  if (state.winner === null) return false;
  view.busy = true;
  view.selectedHand = null;
  view.pickedLane = null;
  view.targetLanes = [];
  view.dropLanes = [];
  const won = state.winner === 0;
  const score = duelScore(state);
  campaign.totalScore += score;
  if (won) campaign.wins = Math.max(campaign.wins, campaign.tier + 1);
  view.message = won ? 'The Warden falls.' : 'Your sigil gutters out.';
  draw();
  await wait(900);
  if (won) { sounds.win(); rainSigilConfetti(); flashStage('rgba(255,210,110,0.55)'); }
  else { sounds.lose(); flashStage('rgba(40,50,110,0.6)'); }
  showEndScreen(won, score);
  return true;
}

function showEndScreen(won, score) {
  const screen = $('end-screen');
  screen.classList.remove('hidden');
  screen.classList.toggle('defeat', !won);
  $('end-sigil').textContent = won ? '✦' : '◐';
  const campaignDone = won && campaign.tier === 2;
  $('end-title').textContent = campaignDone ? 'CHAMPION' : won ? 'VICTORY' : 'DEFEAT';
  $('end-line').textContent = campaignDone
    ? 'All three sigils are yours. The table goes quiet.'
    : won
      ? `${RIVAL_NAMES[campaign.tier]}'s sigil shatters. Duel ${['I', 'II', 'III'][campaign.tier]} is yours.`
      : `${RIVAL_NAMES[campaign.tier]} keeps the table. Shuffle up and take it back.`;
  const [player, rival] = state.sides;
  $('end-stats').innerHTML = [
    [`${Math.max(0, player.life)} ♥`, 'YOUR LIFE LEFT'],
    [`${player.damageDealt}`, 'DAMAGE DEALT'],
    [`${Math.ceil(state.turn / 2)}`, 'TURNS'],
    [`+${score}`, 'DUEL SCORE'],
    [`${campaign.totalScore}`, 'CAMPAIGN SCORE'],
  ].map(([value, label]) => `<div class="stat-box"><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`).join('');
  $('next-button').textContent = campaignDone
    ? '▶ PLAY THE CAMPAIGN AGAIN'
    : won ? `▶ NEXT: DUEL ${['I', 'II', 'III'][campaign.tier + 1]}` : '▶ RETRY THIS DUEL';
}

// ---------- animated actions ----------

function laneSlotElement(sideIndex, lane) {
  return document.querySelector(`.lane-slot[data-side="${sideIndex}"][data-lane="${lane}"]`);
}

// Show the consequences of engine events: floating numbers, shakes,
// particles, life-orb pulses and the matching sounds.
async function presentEvents(events, actingSide) {
  for (const event of events) {
    if (event.type === 'play') {
      view.playedUid = event.uid;
      draw();
      sounds.playCard();
      burstParticlesOver(findCardElement(event.uid), cardDef({ defId: event.defId }).suit);
      await wait(340);
      view.playedUid = null;
    } else if (event.type === 'mend' && event.amount > 0) {
      sounds.mend();
      const orb = lifeOrbElement(event.side);
      orb.classList.add('healed');
      floatNumberOver(orb, `+${event.amount} ♥`, 'heal');
      await wait(420);
    } else if (event.type === 'draw' && event.side === actingSide) {
      sounds.draw();
      view.dealtUids.add(event.uid);
      draw();
      await wait(240);
      view.dealtUids.delete(event.uid);
    } else if (event.type === 'attack') {
      view.lungingUid = event.uid;
      draw();
      sounds.attack();
      await wait(300);
      view.lungingUid = null;
    } else if (event.type === 'clash') {
      sounds.clash();
      const foeSlot = laneSlotElement(1 - event.side, event.targetLane);
      const mySlot = laneSlotElement(event.side, event.lane);
      floatNumberOver(foeSlot, `-${event.dealt}`);
      if (event.taken > 0) floatNumberOver(mySlot, `-${event.taken}`);
      const defender = state.sides[1 - event.side].lanes[event.targetLane];
      const attacker = state.sides[event.side].lanes[event.lane];
      if (defender) view.shakingUids.add(defender.uid);
      if (attacker) view.shakingUids.add(attacker.uid);
      draw();
      await wait(430);
      view.shakingUids.clear();
    } else if (event.type === 'lifeHit') {
      sounds.lifeHit();
      const orb = lifeOrbElement(event.side);
      orb.classList.add('hurt');
      floatNumberOver(orb, `-${event.amount} ♥`, 'life-damage');
      if (event.side === 0) flashStage('rgba(200,40,30,0.5)');
      draw();
      await wait(480);
    } else if (event.type === 'death') {
      burstParticlesOver(laneSlotElement(event.side, event.lane), cardDef({ defId: event.defId }).suit);
      await wait(220);
    } else if (event.type === 'fatigue') {
      floatNumberOver(lifeOrbElement(event.side), `-${event.amount} ♥`, 'life-damage');
      await wait(360);
    }
  }
  draw();
}

async function playerPlaysCard(handIndex, lane) {
  if (view.busy || state.active !== 0 || state.winner !== null) return;
  view.busy = true;
  view.selectedHand = null;
  view.dropLanes = [];
  const events = playCard(state, 0, handIndex, lane);
  view.message = events.length ? 'Played. Attack with a glowing card, or end the turn.' : view.message;
  draw();
  await presentEvents(events, 0);
  view.busy = false;
  draw();
  await finishDuelIfOver();
}

async function playerAttacks(lane, targetLane) {
  if (view.busy || state.active !== 0 || state.winner !== null) return;
  view.busy = true;
  view.pickedLane = null;
  view.targetLanes = [];
  const events = attackWith(state, 0, lane, targetLane);
  draw();
  await presentEvents(events, 0);
  view.busy = false;
  view.message = 'Your move. Play, attack, or end the turn (Space).';
  draw();
  await finishDuelIfOver();
}

async function rivalTakesTurn() {
  view.busy = true;
  view.selectedHand = null;
  view.pickedLane = null;
  view.targetLanes = [];
  view.dropLanes = [];
  view.message = `${RIVAL_NAMES[campaign.tier]} is thinking…`;
  draw();
  await wait(650);
  const startEvents = startTurn(state, 1);
  sounds.turnStart();
  draw();
  await presentEvents(startEvents.filter((e) => e.type !== 'turnStart'), 1);
  if (await finishDuelIfOver()) return;

  for (let step = 0; step < 24 && state.winner === null; step++) {
    const move = chooseRivalMove(state, 1);
    if (!move) break;
    const events = move.kind === 'play'
      ? playCard(state, 1, move.handIndex, move.lane)
      : attackWith(state, 1, move.lane, move.targetLane);
    if (!events.length) break;
    const played = events.find((e) => e.type === 'play');
    view.message = played
      ? `${RIVAL_NAMES[campaign.tier]} plays ${cardDef({ defId: played.defId }).name}.`
      : `${RIVAL_NAMES[campaign.tier]} attacks!`;
    draw();
    await presentEvents(events, 1);
    await wait(180);
  }
  if (await finishDuelIfOver()) return;

  const myEvents = startTurn(state, 0);
  sounds.turnStart();
  view.busy = false;
  view.message = `Your turn — ${state.sides[0].mana} mana. Pick a card, then a lane.`;
  draw();
  await presentEvents(myEvents.filter((e) => e.type !== 'turnStart'), 0);
  draw();
  await finishDuelIfOver();
}

// ---------- input ----------

const handlers = {
  onHandCard(handIndex) {
    if (view.busy || state.active !== 0 || state.winner !== null) return;
    const card = state.sides[0].hand[handIndex];
    if (!card) return;
    if (cardDef(card).cost > state.sides[0].mana) {
      sounds.denied();
      view.message = `${cardDef(card).name} costs ${cardDef(card).cost} mana — you have ${state.sides[0].mana}.`;
      draw();
      return;
    }
    if (view.selectedHand === handIndex) {
      view.selectedHand = null;
      view.dropLanes = [];
    } else {
      view.selectedHand = handIndex;
      view.pickedLane = null;
      view.targetLanes = [];
      view.dropLanes = state.sides[0].lanes
        .map((laneCard, lane) => (laneCard ? -1 : lane)).filter((lane) => lane >= 0);
      sounds.select();
      view.message = view.dropLanes.length
        ? `${cardDef(card).name} — now click a glowing lane.`
        : 'Every lane is full. Attack or end the turn.';
    }
    draw();
  },
  onLane(lane) {
    if (view.selectedHand !== null) playerPlaysCard(view.selectedHand, lane);
  },
  onBoardCard(lane) {
    if (view.busy || state.active !== 0 || state.winner !== null) return;
    const card = state.sides[0].lanes[lane];
    if (!card) return;
    if (card.exhausted) {
      sounds.denied();
      view.message = `${cardDef(card).name} is resting — it attacks next turn.`;
      draw();
      return;
    }
    view.pickedLane = lane;
    view.selectedHand = null;
    view.dropLanes = [];
    view.targetLanes = legalAttackTargets(state, 0, lane);
    view.keyLane = view.targetLanes[0];
    sounds.select();
    const foeCard = state.sides[1].lanes[view.targetLanes[0]];
    view.message = foeCard && cardDef(foeCard).ability === 'guard'
      ? `A Guard blocks the way — ${cardDef(card).name} must strike it. Click the red card.`
      : `${cardDef(card).name} attacks for ${card.attack}. Click the red target.`;
    draw();
  },
  onTargetLane(targetLane) {
    if (view.pickedLane !== null && view.targetLanes.includes(targetLane)) {
      playerAttacks(view.pickedLane, targetLane);
    }
  },
};

function handleKey(event) {
  const key = event.key;
  if (key === 'h' || key === 'H') { toggleHelp(); return; }
  if (key === 'm' || key === 'M') { toggleMute(); return; }
  if (!$('title-screen').classList.contains('hidden')) {
    if (key === 'Enter' || key === ' ') { event.preventDefault(); startCampaign(); }
    return;
  }
  if (!$('end-screen').classList.contains('hidden')) {
    if (key === 'Enter' || key === ' ') { event.preventDefault(); advanceCampaign(); }
    return;
  }
  if (!state || view.busy || state.active !== 0 || state.winner !== null) return;
  if (key >= '1' && key <= '6') {
    handlers.onHandCard(Number(key) - 1);
  } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    event.preventDefault();
    const delta = key === 'ArrowLeft' ? -1 : 1;
    view.keyLane = (view.keyLane + delta + 3) % 3;
    sounds.select();
    draw();
  } else if (key === 'Enter') {
    event.preventDefault();
    if (view.selectedHand !== null) {
      const lane = view.dropLanes.includes(view.keyLane) ? view.keyLane : view.dropLanes[0];
      if (lane !== undefined) playerPlaysCard(view.selectedHand, lane);
    } else if (view.pickedLane !== null) {
      const target = view.targetLanes.includes(view.keyLane) ? view.keyLane : view.targetLanes[0];
      playerAttacks(view.pickedLane, target);
    } else if (state.sides[0].lanes[view.keyLane]) {
      handlers.onBoardCard(view.keyLane);
    }
  } else if (key === ' ') {
    event.preventDefault();
    rivalTakesTurn();
  } else if (key === 'Escape') {
    view.selectedHand = null;
    view.pickedLane = null;
    view.targetLanes = [];
    view.dropLanes = [];
    draw();
  }
}
window.addEventListener('keydown', handleKey);

function toggleHelp() {
  $('help-screen').classList.toggle('hidden');
  sounds.select();
}

function toggleMute() {
  const nowMuted = setMuted(!isMuted());
  $('mute-button').textContent = nowMuted ? '♪ SOUND OFF' : '♪ SOUND ON';
  if (!nowMuted) sounds.select();
}

function startCampaign() {
  campaign.tier = 0;
  campaign.wins = 0;
  campaign.totalScore = 0;
  beginDuel(0, (Date.now() % 2147483647) + 1);
}

function advanceCampaign() {
  const won = state.winner === 0;
  if (won && campaign.tier === 2) { startCampaign(); return; }
  const nextTier = won ? campaign.tier + 1 : campaign.tier;
  beginDuel(nextTier, (Date.now() % 2147483647) + 7);
}

$('start-button').addEventListener('click', startCampaign);
$('next-button').addEventListener('click', advanceCampaign);
$('end-turn').addEventListener('click', () => {
  if (state && !view.busy && state.active === 0 && state.winner === null) rivalTakesTurn();
});
$('help-button').addEventListener('click', toggleHelp);
$('help-close').addEventListener('click', toggleHelp);
$('mute-button').addEventListener('click', toggleMute);

// ---------- deterministic screenshot states ----------
// ?shot=table|title|victory|defeat builds a fixed, rich position and
// renders it with the game's own code, motion frozen. These are the
// entry screenshots; they are also handy for eyeballing the table.

function placedCard(defId, { health = null, exhausted = false } = {}) {
  const instance = makeCardInstance(defId);
  if (health !== null) instance.health = health;
  instance.exhausted = exhausted;
  return instance;
}

function buildShotState() {
  campaign.tier = 1;
  campaign.wins = 1;
  campaign.totalScore = 1240;
  state = createDuel(20261218, 1);
  const [player, rival] = state.sides;
  player.life = 14;
  rival.life = 11;
  player.maxMana = 6; player.mana = 5;
  rival.maxMana = 6; rival.mana = 0;
  state.turn = 11;
  state.active = 0;
  player.hand = ['pyre-knight', 'tidecaller', 'grove-stag', 'spark-imp', 'briar-queen']
    .map((id) => placedCard(id));
  rival.hand = ['cinder-hound', 'reef-guardian', 'venom-dryad', 'storm-eel']
    .map((id) => placedCard(id));
  player.lanes = [
    placedCard('flame-acolyte'),
    placedCard('ash-golem', { health: 4 }),
    null,
  ];
  rival.lanes = [
    placedCard('bramble-wolf', { health: 1, exhausted: true }),
    placedCard('thornwall-ent', { health: 5, exhausted: true }),
    placedCard('magma-serpent', { exhausted: true }),
  ];
  refreshSurge(state);
  view = freshView('Your move — a Guard blocks every lane. Pierce through it!');
  view.selectedHand = 0;
  view.dropLanes = [2];
  view.keyLane = 2;
}

function setupShotMode(mode) {
  document.body.classList.add('shot-mode');
  buildShotState();
  if (mode === 'title') {
    campaign.tier = 0;
    campaign.wins = 0;
    campaign.totalScore = 0;
    draw();
    $('title-screen').classList.remove('hidden');
    return;
  }
  $('title-screen').classList.add('hidden');
  draw();
  if (mode === 'table') {
    floatNumberOver(lifeOrbElement(1), '-6 ♥', 'life-damage', 86, -6);
    floatNumberOver(laneSlotElement(1, 1), '-3', '', 0, -34);
    floatNumberOver(lifeOrbElement(0), '+3 ♥', 'heal', 30, -64);
  } else if (mode === 'victory' || mode === 'defeat') {
    const won = mode === 'victory';
    state.winner = won ? 0 : 1;
    state.sides[0].life = won ? 14 : 0;
    state.sides[1].life = won ? 0 : 9;
    state.sides[0].damageDealt = 23;
    campaign.wins = won ? 2 : 1;
    campaign.totalScore = won ? 2015 : 1560;
    draw();
    showEndScreen(won, won ? 775 : 320);
    if (won) {
      rainSigilConfetti();
      document.querySelectorAll('.confetti-sigil').forEach((el, i) => {
        el.style.animation = 'none';
        el.style.top = `${(i * 137) % 640 + 20}px`;
        el.style.transform = `rotate(${(i * 53) % 360}deg)`;
      });
    }
  }
}

// ---------- boot ----------

$('rival-portrait').innerHTML = rivalPortraitSvg();
$('title-sigils').innerHTML = ['ember', 'tide', 'thorn'].map(bigSigilSvg).join('');
fitStageToWindow();

const shotMode = new URLSearchParams(window.location.search).get('shot');
if (shotMode) {
  setupShotMode(shotMode);
} else {
  // A live table waits behind the title screen.
  buildShotState();
  campaign.tier = 0;
  campaign.wins = 0;
  campaign.totalScore = 0;
  view = freshView('Welcome to the ritual table.');
  draw();
}
