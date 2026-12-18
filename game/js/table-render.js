// table-render.js — turning duel state into the visible table.
//
// Everything drawn here is generated: suit emblems and creature art
// are inline SVG built from the card definition, so the game needs
// no image files and every card's art matches its suit by colour and
// shape. The render is a pure function of (state, selection); the
// main module owns the state and passes click handlers in.

import { SUITS, ABILITY_LABELS, RIVAL_NAMES } from './card-catalog.js';
import { cardDef, evaluatePosition } from './duel-engine.js';
import { rivalIntent } from './rival-ai.js';

const $ = (id) => document.getElementById(id);

// The three suit emblems as SVG paths in a 100x100 box: a flame
// triangle, a droplet, a leaf. Shape carries the suit even where
// colour cannot.
export function suitShapePath(shape) {
  if (shape === 'flame') {
    return 'M50 4 C58 26 82 38 82 62 a32 32 0 1 1 -64 0 C18 44 34 34 40 20 C44 30 48 34 52 36 C48 24 48 14 50 4 Z';
  }
  if (shape === 'droplet') {
    return 'M50 4 C62 30 84 48 84 68 a34 34 0 1 1 -68 0 C16 48 38 30 50 4 Z';
  }
  return 'M86 12 C50 16 20 40 16 84 C58 80 84 52 86 12 Z M24 76 C38 54 56 36 78 24';
}

export function suitIconSvg(suit, fill = '#160b26') {
  const shape = SUITS[suit].shape;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${suitShapePath(shape)}" fill="${fill}"/></svg>`;
}

export function bigSigilSvg(suit) {
  const s = SUITS[suit];
  return `<svg class="big-sigil" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="47" fill="${s.deep}" stroke="${s.hue}" stroke-width="4"/>
    <path d="${suitShapePath(s.shape)}" fill="${s.hue}" transform="translate(14 12) scale(0.72)"/>
  </svg>`;
}

// Which appendages each creature wears; the rest of the art (body,
// eyes, emblem, rays) is shared, tinted by suit.
const CREATURE_FEATURES = {
  imp: 'horns', hound: 'ears', acolyte: 'hood', knight: 'helm', golem: 'blocks',
  serpent: 'fins', phoenix: 'wings', warden: 'crown', sprite: 'wings', jelly: 'tentacles',
  reef: 'branches', caller: 'hood', dancer: 'fins', eel: 'fins', oracle: 'crown',
  leviathan: 'fins', seedling: 'sprout', wolf: 'ears', shaman: 'hood', dryad: 'branches',
  stag: 'antlers', ent: 'branches', queen: 'crown', titan: 'blocks',
};

function featureSvg(kind, dark, glow) {
  switch (kind) {
    case 'horns':
      return `<path d="M38 34 L28 12 L48 26 Z" fill="${dark}"/><path d="M62 34 L72 12 L52 26 Z" fill="${dark}"/>`;
    case 'ears':
      return `<path d="M34 38 L30 14 L50 30 Z" fill="${dark}"/><path d="M66 38 L70 14 L50 30 Z" fill="${dark}"/>`;
    case 'antlers':
      return `<path d="M40 32 C30 18 24 16 16 18 M34 24 C28 14 28 8 30 4 M60 32 C70 18 76 16 84 18 M66 24 C72 14 72 8 70 4" stroke="${dark}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    case 'branches':
      return `<path d="M42 30 C34 16 26 12 14 14 M58 30 C66 16 74 12 86 14 M50 26 L50 6" stroke="${dark}" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="14" cy="14" r="6" fill="${glow}"/><circle cx="86" cy="14" r="6" fill="${glow}"/><circle cx="50" cy="6" r="6" fill="${glow}"/>`;
    case 'wings':
      return `<path d="M34 52 C14 44 6 28 8 12 C22 22 32 34 38 46 Z" fill="${dark}"/><path d="M66 52 C86 44 94 28 92 12 C78 22 68 34 62 46 Z" fill="${dark}"/>`;
    case 'fins':
      return `<path d="M30 56 C14 58 6 48 6 36 C18 40 28 46 34 52 Z" fill="${dark}"/><path d="M70 56 C86 58 94 48 94 36 C82 40 72 46 66 52 Z" fill="${dark}"/>`;
    case 'tentacles':
      return `<path d="M34 66 C30 78 38 84 34 94 M50 68 C46 80 54 86 50 96 M66 66 C62 78 70 84 66 94" stroke="${dark}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
    case 'hood':
      return `<path d="M50 10 C30 10 24 30 26 48 L74 48 C76 30 70 10 50 10 Z" fill="${dark}"/>`;
    case 'helm':
      return `<path d="M28 44 L28 24 C28 12 72 12 72 24 L72 44 Z" fill="${dark}"/><rect x="46" y="4" width="8" height="18" rx="4" fill="${glow}"/>`;
    case 'crown':
      return `<path d="M30 30 L34 10 L46 24 L50 6 L54 24 L66 10 L70 30 Z" fill="${glow}"/>`;
    case 'blocks':
      return `<rect x="24" y="18" width="18" height="18" rx="3" fill="${dark}"/><rect x="58" y="14" width="20" height="20" rx="3" fill="${dark}"/><rect x="41" y="6" width="18" height="18" rx="3" fill="${dark}"/>`;
    case 'sprout':
      return `<path d="M50 30 C50 18 44 12 34 10 C36 22 42 28 50 30 C58 28 64 22 66 10 C56 12 50 18 50 30 Z" fill="${glow}"/>`;
    default:
      return '';
  }
}

// One card's artwork: suit-tinted sky, radiating rays, the suit
// emblem huge behind a dark creature silhouette with glowing eyes.
export function creatureArtSvg(def) {
  const s = SUITS[def.suit];
  const dark = '#150826';
  const rays = Array.from({ length: 8 }, (_, i) => {
    const angle = (i * Math.PI) / 4;
    const x = 50 + Math.cos(angle) * 62;
    const y = 52 + Math.sin(angle) * 62;
    return `<line x1="50" y1="52" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${s.glow}" stroke-width="3" opacity="0.35"/>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sky-${def.id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${s.hue}"/><stop offset="1" stop-color="${s.deep}"/>
    </linearGradient></defs>
    <rect width="100" height="100" fill="url(#sky-${def.id})"/>
    ${rays}
    <path d="${suitShapePath(s.shape)}" fill="${s.glow}" opacity="0.62" transform="translate(7 1) scale(0.86)"/>
    ${featureSvg(CREATURE_FEATURES[def.art], dark, s.glow)}
    <ellipse cx="50" cy="76" rx="24" ry="21" fill="${dark}"/>
    <circle cx="50" cy="48" r="17" fill="${dark}"/>
    <circle cx="43" cy="45" r="3.6" fill="${s.glow}"/>
    <circle cx="57" cy="45" r="3.6" fill="${s.glow}"/>
    <path d="M42 56 Q50 61 58 56" stroke="${s.glow}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <ellipse cx="50" cy="97" rx="38" ry="7" fill="#000" opacity="0.35"/>
  </svg>`;
}

export function rivalPortraitSvg() {
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><radialGradient id="warden-face" cx="0.5" cy="0.38" r="0.75">
      <stop offset="0" stop-color="#8a3a10"/><stop offset="1" stop-color="#200a02"/>
    </radialGradient></defs>
    <rect width="100" height="100" fill="url(#warden-face)"/>
    <path d="M28 34 L22 8 L44 24 Z" fill="#150826"/><path d="M72 34 L78 8 L56 24 Z" fill="#150826"/>
    <ellipse cx="50" cy="58" rx="26" ry="30" fill="#2a1206"/>
    <circle cx="40" cy="52" r="4.5" fill="#ffb35c"/><circle cx="60" cy="52" r="4.5" fill="#ffb35c"/>
    <path d="M38 74 Q50 66 62 74" stroke="#ff7a2f" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="${suitShapePath('flame')}" fill="#ff7a2f" opacity="0.85" transform="translate(38 76) scale(0.24)"/>
  </svg>`;
}

// Build one card element. `sizeClass` is card-hand, card-board or
// card-mini; `flags` toggles the state classes the CSS animates.
export function cardElement(instance, sizeClass, flags = {}) {
  const def = cardDef(instance);
  const suit = SUITS[def.suit];
  const el = document.createElement('div');
  el.className = `card ${sizeClass}`;
  el.dataset.uid = instance.uid;
  el.dataset.defId = def.id;
  el.style.setProperty('--suit-hue', suit.hue);
  el.style.setProperty('--suit-deep', suit.deep);
  el.style.setProperty('--suit-glow', suit.glow);
  for (const [name, on] of Object.entries(flags)) {
    if (on) el.classList.add(name);
  }
  const wounded = instance.health < instance.maxHealth;
  const boosted = instance.surgeBonus > 0;
  el.innerHTML = `
    <div class="cost-orb" title="Mana cost">${def.cost}</div>
    <div class="suit-badge" title="${suit.label}">${suitIconSvg(def.suit)}</div>
    <div class="suit-label">${suit.label.toUpperCase()}</div>
    <div class="card-name">${def.name}</div>
    <div class="art">${creatureArtSvg(def)}</div>
    <div class="ability-band">${ABILITY_LABELS[def.ability]}</div>
    <div class="card-text">${def.text}</div>
    <div class="stat stat-attack${boosted ? ' boosted' : ''}" title="Attack"><span class="stat-icon">⚔</span>${instance.attack}</div>
    <div class="stat stat-health${wounded ? ' wounded' : ''}" title="Health"><span class="stat-icon">♥</span>${instance.health}</div>`;
  return el;
}

function manaPipsHtml(side) {
  let html = '';
  for (let i = 0; i < side.maxMana; i++) {
    html += `<span class="mana-pip${i < side.mana ? '' : ' spent'}"></span>`;
  }
  return html || '<span class="mana-pip spent"></span>';
}

const ROMAN = ['I', 'II', 'III'];

// Render the whole table from the view the main module hands over:
// { state, tier, totalScore, wins, selectedHand, pickedLane,
//   targetLanes, dropLanes, keyLane, message, busy, dealtUids,
//   playedUid, lungingUid, shakingUids, dyingUids }
export function renderTable(view, handlers) {
  const { state } = view;
  const [player, rival] = state.sides;

  $('rival-name').textContent = RIVAL_NAMES[view.tier];
  $('rival-life').textContent = Math.max(0, rival.life);
  $('player-life').textContent = Math.max(0, player.life);
  $('rival-mana').innerHTML = manaPipsHtml(rival);
  $('player-mana').innerHTML = manaPipsHtml(player);
  $('rival-deck').textContent = `Deck ${rival.deck.length} · Hand ${rival.hand.length}`;
  $('player-deck').textContent = `Deck ${player.deck.length}`;
  $('turn-badge').textContent = `DUEL ${ROMAN[view.tier]} · TURN ${Math.max(1, Math.ceil(state.turn / 2))}`;
  $('total-score').textContent = view.totalScore;
  $('campaign-pips').innerHTML = [0, 1, 2]
    .map((i) => `<span>${i < view.wins ? '◆' : '◇'}</span>`).join('');
  $('table-message').textContent = view.message;

  const intent = state.winner === null ? rivalIntent(state, 1) : { icon: '✦', label: 'DUEL OVER' };
  $('intent-icon').textContent = intent.icon;
  $('intent-label').textContent = intent.label;

  const momentum = Math.round(evaluatePosition(state, 0));
  $('momentum-value').textContent = (momentum > 0 ? '+' : '') + momentum;
  const fill = $('momentum-fill');
  const clamped = Math.max(-30, Math.min(30, momentum));
  if (clamped >= 0) { fill.style.left = '50%'; fill.style.width = `${clamped / 30 * 50}%`; }
  else { fill.style.left = `${50 + clamped / 30 * 50}%`; fill.style.width = `${-clamped / 30 * 50}%`; }

  // Rival hand, face up: reading it is part of the game.
  const rivalHand = $('rival-hand');
  rivalHand.innerHTML = '';
  rival.hand.forEach((card) => {
    rivalHand.appendChild(cardElement(card, 'card-mini', {
      dealt: view.dealtUids.has(card.uid),
    }));
  });

  // Lanes, both sides.
  renderLaneRow($('rival-lanes'), state, 1, view, handlers);
  renderLaneRow($('player-lanes'), state, 0, view, handlers);

  // Player hand.
  const playerHand = $('player-hand');
  playerHand.innerHTML = '';
  player.hand.forEach((card, handIndex) => {
    const affordable = cardDef(card).cost <= player.mana && state.active === 0 && !view.busy;
    const el = cardElement(card, 'card-hand', {
      affordable,
      unaffordable: cardDef(card).cost > player.mana,
      selected: view.selectedHand === handIndex,
      dealt: view.dealtUids.has(card.uid),
    });
    el.title = `${cardDef(card).name} — press ${handIndex + 1}`;
    el.addEventListener('click', () => handlers.onHandCard(handIndex));
    playerHand.appendChild(el);
  });

  $('end-turn').disabled = view.busy || state.active !== 0 || state.winner !== null;
}

function renderLaneRow(rowEl, state, sideIndex, view, handlers) {
  rowEl.innerHTML = '';
  state.sides[sideIndex].lanes.forEach((card, lane) => {
    const slot = document.createElement('div');
    slot.className = 'lane-slot';
    slot.dataset.side = sideIndex;
    slot.dataset.lane = lane;
    const isDrop = sideIndex === 0 && view.dropLanes.includes(lane);
    if (isDrop) slot.classList.add('drop-ok');
    if (sideIndex === 0 && view.keyLane === lane && (view.selectedHand !== null || view.pickedLane !== null)) {
      slot.classList.add('key-focus');
    }
    if (!card) {
      const isTarget = sideIndex === 1 && view.targetLanes.includes(lane);
      if (isTarget) slot.classList.add('drop-ok');
      slot.innerHTML = `<span class="lane-glyph">${isDrop ? '▼' : isTarget ? '⚔' : '◇'}</span>`;
      if (isDrop) slot.addEventListener('click', () => handlers.onLane(lane));
      if (isTarget) slot.addEventListener('click', () => handlers.onTargetLane(lane));
    } else {
      slot.classList.add('occupied');
      const mine = sideIndex === 0;
      const el = cardElement(card, 'card-board', {
        ready: mine && !card.exhausted && state.active === 0 && !view.busy,
        exhausted: card.exhausted,
        'attacker-picked': mine && view.pickedLane === lane,
        targetable: !mine && view.targetLanes.includes(lane),
        'played-in': view.playedUid === card.uid,
        lunging: view.lungingUid === card.uid,
        shaking: view.shakingUids.has(card.uid),
        dying: view.dyingUids.has(card.uid),
      });
      el.style.setProperty('--lunge-y', mine ? '-52px' : '52px');
      if (mine) el.addEventListener('click', () => handlers.onBoardCard(lane));
      else el.addEventListener('click', () => handlers.onTargetLane(lane));
      slot.appendChild(el);
    }
    rowEl.appendChild(slot);
  });
}

// Floating combat numbers and suit particles over a board element.
export function floatNumberOver(element, text, kind = '', dx = 0, dy = 0) {
  if (!element) return;
  const stage = $('stage').getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  const scale = stage.width / 1280;
  const el = document.createElement('div');
  el.className = `float-number ${kind}`;
  el.textContent = text;
  el.style.left = `${(rect.left + rect.width / 2 - stage.left) / scale + dx}px`;
  el.style.top = `${(rect.top + rect.height / 2 - stage.top) / scale + dy}px`;
  $('fx-layer').appendChild(el);
  if (!document.body.classList.contains('shot-mode')) setTimeout(() => el.remove(), 1250);
}

export function burstParticlesOver(element, suit) {
  if (!element) return;
  const stage = $('stage').getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  const scale = stage.width / 1280;
  const cx = (rect.left + rect.width / 2 - stage.left) / scale;
  const cy = (rect.top + rect.height / 2 - stage.top) / scale;
  for (let i = 0; i < 16; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const angle = (i / 16) * Math.PI * 2;
    const distance = 60 + (i % 4) * 26;
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    p.style.background = i % 3 === 0 ? '#ffe9a8' : SUITS[suit].hue;
    p.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * distance - 30}px`);
    $('fx-layer').appendChild(p);
    setTimeout(() => p.remove(), 900);
  }
}

export function rainSigilConfetti() {
  const suits = ['ember', 'tide', 'thorn'];
  const glyphs = { ember: '▲', tide: '●', thorn: '◆' };
  for (let i = 0; i < 46; i++) {
    const el = document.createElement('div');
    const suit = suits[i % 3];
    el.className = 'confetti-sigil';
    el.textContent = glyphs[suit];
    el.style.left = `${(i * 173) % 1240 + 16}px`;
    el.style.color = SUITS[suit].hue;
    el.style.animationDuration = `${2.2 + (i % 7) * 0.35}s`;
    el.style.animationDelay = `${(i % 9) * 0.14}s`;
    $('fx-layer').appendChild(el);
    setTimeout(() => el.remove(), 5200);
  }
}

export function flashStage(colour) {
  const el = document.createElement('div');
  el.className = 'screen-flash';
  el.style.background = colour;
  $('fx-layer').appendChild(el);
  setTimeout(() => el.remove(), 500);
}

export function findCardElement(uid) {
  return document.querySelector(`.card[data-uid="${uid}"]`);
}

export function lifeOrbElement(sideIndex) {
  return document.querySelector(sideIndex === 0 ? '.life-player' : '.life-rival');
}
