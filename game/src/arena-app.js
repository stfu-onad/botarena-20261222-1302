// BotArena app: Arena (live duel), Replay (step a finished log), Leaderboard (round-robin),
// Version comparison (Taktik X vs Y on identical seeds), Developer (bot interface + log JSON).
// Every screen is driven by duel-engine.js — no hard-coded results anywhere.
import { referenceBots, botById, makeTaktikBot } from './bot-strategies.js';
import { createDuelLog, exportDuelLogJson, importDuelLogJson, runRoundRobinLeague, compareBotVersions, START_CAPACITY } from './duel-engine.js';

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const state = {
  screen: 'arena', botA: 'taktik', botB: 'marge', seed: 'arena-42',
  log: null, step: 0, playing: false, timer: null,
  leagueSeed: 'league-7', league: null,
  paramsX: { aggression: 0.35, reserve: 0.5, minMarginPerUnit: 0.9 },
  paramsY: { aggression: 0.75, reserve: 0.25, minMarginPerUnit: 0.3 },
  comparison: null, importMsg: '',
};
const flatSteps = (log) => log.legs.flatMap((l) => l.steps);
function newDuel(step = 0) {
  state.log = createDuelLog(botById(state.botA), botById(state.botB), state.seed);
  state.step = Math.min(step, 59); stopPlay();
}
function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }
const botOptions = (sel) => referenceBots.map((b) => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${b.name} — ${b.tagline}</option>`).join('');
const seedBanner = (log) => `<div class="seedbanner"><div><small>Seed</small><span class="big">${esc(log.seed)}</span></div>
  <div><small>Duel-log hash</small><span class="big">#${log.hash}</span></div>
  <div><small>Same seed + same bots</small><span class="big" style="font-size:24px">= same log, always</span></div></div>`;

function botCard(log, step, seat) {
  const bot = botById(log.legs[step.leg - 1].seatBotIds[seat]);
  const bid = step.bids[seat];
  const won = step.winnerSeat === seat;
  const cap = step.capacityAfter[seat], score = step.scoreAfter[seat];
  return `<section class="botcard ${won ? 'winner' : ''}" style="border-top:8px solid ${bot.color}">
    <div class="seat">SEAT ${seat}${seat === 'A' ? ' · WINS TIES' : ''} · LEG ${step.leg}</div>
    <h2>${bot.name}</h2><p class="tag">${bot.tagline}</p>
    <div class="bid">${bid === null ? 'PASS' : bid}<small> ${bid === null ? 'no valid bid' : 'sealed bid'}</small></div>
    <div class="meter"><i style="width:${(cap / START_CAPACITY) * 100}%;background:${bot.color}"></i></div>
    <div class="stats"><span>Capacity <b>${cap}</b>/24</span><span>Score <b>${score}</b></span>${won ? `<span class="pos">Won order +${step.profit}</span>` : ''}</div>
  </section>`;
}
function duelView(log, stepIdx, heading) {
  const steps = flatSteps(log), step = steps[stepIdx];
  const strip = steps.map((s, i) => {
    const color = s.winnerBotId ? botById(s.winnerBotId).color : '#232f55';
    return `<span class="${i === stepIdx ? 'cur' : ''} ${s.leg === 2 ? 'leg2' : ''}" style="background:${color}33;border:1px solid ${color}" title="Leg ${s.leg} order ${s.orderIndex + 1}">${s.orderIndex + 1}</span>`;
  }).join('');
  const [x, y] = log.bots;
  const finished = stepIdx === 59;
  const verdict = finished
    ? (log.winnerBotId ? `${botById(log.winnerBotId).name} wins the duel ${log.totals[x.id]}–${log.totals[y.id]}`
      : `Draw ${log.totals[x.id]}–${log.totals[y.id]}`) : '';
  return `<div class="panel"><h2 style="margin:0">${heading}</h2>${seedBanner(log)}
    <div class="versus">${botCard(log, step, 'A')}
      <div class="ordercard"><div class="n">LEG ${step.leg} OF 2 · ORDER ${step.orderIndex + 1} OF 30</div>
        <div class="size">${step.order.size} units</div>
        <p>Ceiling <b>${step.order.ceiling}</b> pts · Cost <b>${step.cost}</b> pts</p>
        <p>${step.winnerSeat ? `Seat ${step.winnerSeat} takes it` : 'Nobody takes it'}</p></div>
      ${botCard(log, step, 'B')}</div>
    <p class="why"><b>Why:</b> ${esc(step.why)}</p>
    ${verdict ? `<p class="why" style="border-color:#ffb020"><b>Final:</b> ${verdict} (both legs, seats swapped).</p>` : ''}
    <div class="strip">${strip}</div>
    <div class="transport">
      <button class="btn" id="toStart">⏮ Start</button><button class="btn" id="stepBack">◀ Step back</button>
      <button class="btn primary" id="playPause">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
      <button class="btn" id="stepFwd">Step forward ▶</button><button class="btn" id="toEnd">End ⏭</button>
      <input type="range" id="scrub" min="0" max="59" value="${stepIdx}" aria-label="Step">
      <b>Step ${stepIdx + 1}/60</b></div></div>`;
}
function wireTransport(rerender) {
  const go = (n) => { state.step = Math.max(0, Math.min(59, n)); rerender(); };
  document.getElementById('toStart').onclick = () => { stopPlay(); go(0); };
  document.getElementById('toEnd').onclick = () => { stopPlay(); go(59); };
  document.getElementById('stepBack').onclick = () => { stopPlay(); go(state.step - 1); };
  document.getElementById('stepFwd').onclick = () => { stopPlay(); go(state.step + 1); };
  document.getElementById('scrub').oninput = (e) => { stopPlay(); go(Number(e.target.value)); };
  document.getElementById('playPause').onclick = () => {
    if (state.playing) { stopPlay(); rerender(); return; }
    if (state.step >= 59) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      if (state.step >= 59) { stopPlay(); rerender(); return; }
      state.step++; rerender();
    }, 650);
    rerender();
  };
}
function renderArena() {
  if (!state.log) newDuel();
  app.innerHTML = `<div class="panel"><div class="controls">
    <div class="field"><label>Bot A (seat A, leg 1)</label><select id="botA">${botOptions(state.botA)}</select></div>
    <div class="field"><label>Bot B</label><select id="botB">${botOptions(state.botB)}</select></div>
    <div class="field"><label>Seed</label><input type="text" id="seed" value="${esc(state.seed)}"></div>
    <button class="btn primary" id="newDuel">New duel</button>
    <button class="btn" id="randomSeed">Random seed</button></div>
    <p class="muted">Both bots bid sealed on every order; bids reveal together. Leg 2 replays the identical 30 orders with seats swapped, so seat priority cannot decide the duel.</p></div>
    ${duelView(state.log, state.step, 'Arena — live duel')}`;
  document.getElementById('newDuel').onclick = () => {
    state.botA = document.getElementById('botA').value; state.botB = document.getElementById('botB').value;
    state.seed = document.getElementById('seed').value.trim() || 'arena-42'; newDuel(); renderArena();
  };
  document.getElementById('randomSeed').onclick = () => {
    document.getElementById('seed').value = 'seed-' + Math.floor(Math.random() * 1e6);
  };
  wireTransport(renderArena);
}
function renderReplay() {
  if (!state.log) newDuel(59);
  const log = state.log, steps = flatSteps(log);
  const rows = steps.map((s, i) => `<tr class="${i === state.step ? 'cur' : ''}"><td>${s.leg}</td><td>${s.orderIndex + 1}</td>
    <td class="num">${s.order.size}</td><td class="num">${s.order.ceiling}</td><td class="num">${s.cost}</td>
    <td class="num">${s.bids.A ?? 'pass'}</td><td class="num">${s.bids.B ?? 'pass'}</td>
    <td>${s.winnerBotId ? botById(s.winnerBotId).name : '—'}</td><td class="num">${s.profit ? '+' + s.profit : ''}</td>
    <td>${esc(s.why)}</td></tr>`).join('');
  app.innerHTML = `<div class="panel"><div class="controls">
    <div class="field"><label>Replay seed</label><input type="text" id="rSeed" value="${esc(state.seed)}"></div>
    <div class="field"><label>Bot A</label><select id="rBotA">${botOptions(state.botA)}</select></div>
    <div class="field"><label>Bot B</label><select id="rBotB">${botOptions(state.botB)}</select></div>
    <button class="btn primary" id="loadReplay">Open replay from seed</button></div>
    <p class="muted">A replay is rebuilt from the seed alone — the hash proves it is the same duel, order by order.</p></div>
    ${duelView(log, state.step, 'Replay — why every order was won or lost')}
    <div class="panel scroll"><table><thead><tr><th>Leg</th><th>#</th><th class="num">Size</th><th class="num">Ceiling</th><th class="num">Cost</th><th class="num">Bid A</th><th class="num">Bid B</th><th>Winner</th><th class="num">Profit</th><th>Why</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  document.getElementById('loadReplay').onclick = () => {
    state.seed = document.getElementById('rSeed').value.trim() || 'arena-42';
    state.botA = document.getElementById('rBotA').value; state.botB = document.getElementById('rBotB').value;
    newDuel(0); renderReplay();
  };
  wireTransport(renderReplay);
}
function renderLeaderboard() {
  if (!state.league) state.league = runRoundRobinLeague(referenceBots, state.leagueSeed);
  const rows = state.league.rows.map((r, i) => `<tr><td><b>${i + 1}</b></td>
    <td><span class="dot" style="background:${r.bot.color}"></span><b>${r.bot.name}</b><br><span class="muted">${r.bot.tagline}</span></td>
    <td class="num">${r.played}</td><td class="num">${r.wins}</td><td class="num">${r.draws}</td><td class="num">${r.losses}</td>
    <td class="num"><b>${r.points}</b></td><td class="num">${r.avgScore.toFixed(1)}</td></tr>`).join('');
  app.innerHTML = `<div class="panel"><div class="controls">
    <div class="field"><label>League seed</label><input type="text" id="leagueSeed" value="${esc(state.leagueSeed)}"></div>
    <button class="btn primary" id="runLeague">Run round-robin</button></div>
    <p class="muted">All ${referenceBots.length} built-in bots, every ordered pair duels (both seat orders, and each duel already swaps seats for leg 2). 3 league points per win, 1 per draw. ${state.league.duels.length} duels, fully deterministic from the league seed.</p>
    <table><thead><tr><th>#</th><th>Bot</th><th class="num">Played</th><th class="num">W</th><th class="num">D</th><th class="num">L</th><th class="num">League pts</th><th class="num">Avg score</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  document.getElementById('runLeague').onclick = () => {
    state.leagueSeed = document.getElementById('leagueSeed').value.trim() || 'league-7';
    state.league = runRoundRobinLeague(referenceBots, state.leagueSeed); renderLeaderboard();
  };
}
const sliderRow = (group, key, label, min, max, step) => `<div class="sliderrow"><label>${label}</label>
  <input type="range" data-group="${group}" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${state[group][key]}">
  <b id="${group}-${key}">${state[group][key]}</b></div>`;
function renderVersions() {
  if (!state.comparison) runComparison();
  const c = state.comparison, delta = c.totalY - c.totalX;
  const changed = c.changedOrders.slice(0, 40).map((o) => `<tr><td>${o.opponent}</td><td>${esc(o.seed)}</td><td>${o.leg}</td>
    <td>${o.orderIndex + 1}</td><td class="num">${o.size}</td><td class="num">${o.ceiling}</td><td>${o.x}</td><td>${o.y}</td></tr>`).join('');
  const perOpp = ['Sprint', 'Marge', 'Zufall-fix'].map((name) => {
    const runs = c.runs.filter((r) => r.opponent.name === name);
    const tx = runs.reduce((a, r) => a + r.x.totals['taktik-x'], 0);
    const ty = runs.reduce((a, r) => a + r.y.totals['taktik-y'], 0);
    return `<tr><td>vs ${name}</td><td class="num">${tx}</td><td class="num">${ty}</td><td class="num ${ty - tx >= 0 ? 'pos' : 'neg'}">${ty - tx >= 0 ? '+' : ''}${ty - tx}</td></tr>`;
  }).join('');
  app.innerHTML = `<div class="grid2">
    <div class="panel"><h2 style="margin-top:0">Taktik X (current)</h2>
      ${sliderRow('paramsX', 'aggression', 'Aggression', 0, 1, 0.05)}
      ${sliderRow('paramsX', 'reserve', 'Capacity reserve', 0, 1, 0.05)}
      ${sliderRow('paramsX', 'minMarginPerUnit', 'Min margin / unit', 0, 2, 0.1)}</div>
    <div class="panel"><h2 style="margin-top:0">Taktik Y (candidate)</h2>
      ${sliderRow('paramsY', 'aggression', 'Aggression', 0, 1, 0.05)}
      ${sliderRow('paramsY', 'reserve', 'Capacity reserve', 0, 1, 0.05)}
      ${sliderRow('paramsY', 'minMarginPerUnit', 'Min margin / unit', 0, 2, 0.1)}</div></div>
    <div class="panel"><button class="btn primary" id="runCompare">Compare on identical seeds</button>
    <p class="muted">Both versions face the same three opponents (Sprint, Marge, Zufall-fix) on the same three seeds each — 9 duels per version, only the parameters differ.</p>
    <div class="stats" style="align-items:center"><span>X total <b>${c.totalX}</b></span><span>Y total <b>${c.totalY}</b></span>
    <span class="delta ${delta >= 0 ? 'pos' : 'neg'}">${delta >= 0 ? '+' : ''}${delta}</span><span class="muted">${delta === 0 ? 'dead even' : delta > 0 ? 'Y is better on these seeds' : 'X is better on these seeds'} · ${c.changedOrders.length} orders changed</span></div>
    <table><thead><tr><th>Opponent</th><th class="num">X score</th><th class="num">Y score</th><th class="num">Difference</th></tr></thead><tbody>${perOpp}</tbody></table></div>
    <div class="panel scroll"><h3 style="margin-top:0">Orders where the result changed (${c.changedOrders.length})</h3>
    <table><thead><tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>#</th><th class="num">Size</th><th class="num">Ceiling</th><th>X</th><th>Y</th></tr></thead><tbody>${changed || '<tr><td colspan="8">No order changed — the versions play identically on these seeds.</td></tr>'}</tbody></table></div>`;
  app.querySelectorAll('input[type=range][data-group]').forEach((el) => {
    el.oninput = () => { state[el.dataset.group][el.dataset.key] = Number(el.value);
      document.getElementById(`${el.dataset.group}-${el.dataset.key}`).textContent = el.value; };
  });
  document.getElementById('runCompare').onclick = () => { runComparison(); renderVersions(); };
}
function runComparison() {
  const versionX = { id: 'taktik-x', name: 'Taktik X', bid: makeTaktikBot(state.paramsX) };
  const versionY = { id: 'taktik-y', name: 'Taktik Y', bid: makeTaktikBot(state.paramsY) };
  state.comparison = compareBotVersions(versionX, versionY,
    [botById('sprint'), botById('marge'), botById('zufall-fix')], ['cmp-1', 'cmp-2', 'cmp-3']);
}
function renderDeveloper() {
  if (!state.log) newDuel(59);
  app.innerHTML = `<div class="grid2"><div class="panel"><h2 style="margin-top:0">Bot interface</h2>
    <p>A bot is a pure JavaScript function. It receives only what it may see — the order, its own capacity and score — never the rival's bid. Return an integer bid, or <code>null</code> to pass. A bid counts only if it is above cost (3 × size), at most the ceiling, and the bot can still carry the order.</p>
    <pre>// game/src/bot-strategies.js
export function myBot(visibleState) {
  const { order, cost, ownCapacity,
          ordersLeft, seed, leg, orderIndex } = visibleState;
  if (ownCapacity &lt; order.size) return null; // pass
  return cost + 2; // sealed integer bid
}
// register it in referenceBots:
// { id:'my-bot', name:'MyBot', tagline:'…',
//   color:'#ffffff', bid: myBot }</pre>
    <p class="muted">Determinism rule: no <code>Math.random()</code>, no clock. Derive any pseudo-randomness from <code>seed + leg + orderIndex</code> like Zufall-fix does, or replays will not match.</p></div>
    <div class="panel"><h2 style="margin-top:0">Duel log JSON — export / import</h2>
    <p class="muted">Export the current duel (${esc(state.log.seed)}, hash #${state.log.hash}), or paste a log to import it. Import recomputes the hash and refuses a tampered log.</p>
    <textarea id="logJson">${esc(exportDuelLogJson(state.log))}</textarea>
    <div class="transport" style="margin-top:10px"><button class="btn" id="downloadLog">Download JSON</button>
    <button class="btn primary" id="importLog">Import &amp; open replay</button></div>
    <p id="importMsg" class="muted">${esc(state.importMsg)}</p></div></div>`;
  document.getElementById('downloadLog').onclick = () => {
    const blob = new Blob([document.getElementById('logJson').value], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `botarena-${state.log.seed}-${state.log.hash}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  document.getElementById('importLog').onclick = () => {
    try {
      const log = importDuelLogJson(document.getElementById('logJson').value);
      state.log = log; state.seed = log.seed; state.botA = log.bots[0].id; state.botB = log.bots[1].id;
      state.step = 0; state.importMsg = `Imported ${log.seed} · hash #${log.hash} verified.`;
      show('replay');
    } catch (err) { state.importMsg = 'Import refused: ' + err.message; renderDeveloper(); }
  };
}
const renderers = { arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard, versions: renderVersions, developer: renderDeveloper };
function show(screen) {
  stopPlay(); state.screen = screen;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.screen === screen));
  renderers[screen]();
}
document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => show(b.dataset.screen); });
document.addEventListener('keydown', (e) => { // ←/→ step through a duel, space plays/pauses
  if (!['arena', 'replay'].includes(state.screen) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.key === 'ArrowRight') { stopPlay(); state.step = Math.min(59, state.step + 1); renderers[state.screen](); }
  if (e.key === 'ArrowLeft') { stopPlay(); state.step = Math.max(0, state.step - 1); renderers[state.screen](); }
  if (e.key === ' ') { e.preventDefault(); document.getElementById('playPause')?.click(); }
});

// Screenshot / deep-link states: ?shot=arena|replay|leaderboard|versions&seed=arena-42
const q = new URLSearchParams(location.search);
if (q.get('seed')) state.seed = q.get('seed');
const shot = q.get('shot');
if (shot === 'replay') { newDuel(9); show('replay'); } // order 10: equal bids, seat priority decides
else if (shot === 'leaderboard') show('leaderboard');
else if (shot === 'versions') show('versions');
else { newDuel(shot === 'arena' ? 13 : 0); show('arena'); }
