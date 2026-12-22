// BotArena app: Arena live duel, Replay from seed, Leaderboard round-robin,
// Compare bot versions, Developer page with bot interface + JSON export/import.
// Every screen is driven by the real duel engine in duel-engine.js.
import { runDuel, flatLog, START_CAPACITY } from './duel-engine.js';
import { REFERENCE_BOTS, botById } from './reference-bots.js';
import { BOT_INTERFACE } from './bot-interface.js';
import { replayFromSeed, explainOrder, runningTotalsAt } from './replay.js';
import { roundRobinLeaderboard } from './leaderboard.js';
import { compareBotVersions, changedOrders } from './version-compare.js';
import { exportDuelLogJson, importDuelLogJson } from './duel-log-export-import.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

const state = {
  tab: 'arena',
  botA: 'taktik',
  botB: 'geduld',
  seed: '19',
  duel: null,
  step: 25, // order 26 of playing 1: equal bids, seat priority decides
  playing: false,
  timer: null,
  replay: null,
  replayStep: 52,
  replayPlaying: false,
  replayTimer: null,
};

function fillBotSelect(select, selectedId) {
  select.innerHTML = REFERENCE_BOTS
    .map((bot) => `<option value="${bot.id}"${bot.id === selectedId ? ' selected' : ''}>${bot.name}</option>`)
    .join('');
}

function bidOf(entry, botId) {
  return entry.bids.find((b) => b.botId === botId);
}

function totalsAt(step) {
  return runningTotalsAt(state.duel, step);
}

function renderBotCard(element, bot, entry, side) {
  const bid = bidOf(entry, bot.id);
  const totals = totalsAt(state.step);
  const won = entry.winnerBotId === bot.id;
  const capacity = entry.capacityAfter[bot.id];
  element.className = `botcard side-${side}${won ? ' winner' : ''}`;
  element.innerHTML = `
    <div class="seat">SEAT ${side.toUpperCase()}${state.duel.playings[entry.playing - 1].seatPriorityBotId === bot.id ? ' · TIE PRIORITY' : ''}</div>
    <h2>${bot.name}</h2>
    <div class="tagline">${bot.tagline}</div>
    <div class="bidrow">
      <span class="bidlabel">SEALED BID</span>
      <span class="bid${bid.bid === null ? ' pass' : ''}">${bid.bid === null ? 'PASS' : bid.bid}</span>
      <span class="verdict ${won ? 'win' : 'lose'}">${won ? `★ WINS +${entry.profit}` : (bid.bid === null ? 'no bid' : 'loses')}</span>
    </div>
    <div class="meters">
      <div class="meter">
        <div class="num">${totals[bot.id]}</div>
        <div class="lab">Running score</div>
      </div>
      <div class="meter">
        <div class="num">${capacity}<small style="font-size:18px;color:var(--muted)"> / ${START_CAPACITY}</small></div>
        <div class="lab">Capacity left</div>
        <div class="capbar"><div style="width:${(capacity / START_CAPACITY) * 100}%"></div></div>
      </div>
    </div>`;
}

function renderArena() {
  const duel = state.duel;
  const steps = flatLog(duel);
  state.step = Math.max(0, Math.min(state.step, steps.length - 1));
  const entry = steps[state.step];
  const botA = botById(duel.botA);
  const botB = botById(duel.botB);
  renderBotCard($('botCardA'), botA, entry, 'a');
  renderBotCard($('botCardB'), botB, entry, 'b');
  const priorityBot = botById(duel.playings[entry.playing - 1].seatPriorityBotId);
  $('orderCard').innerHTML = `
    <div class="kicker">DELIVERY ORDER · PLAYING ${entry.playing} OF 2</div>
    <div class="ordernum">Order ${entry.orderIndex} / 30</div>
    <div class="bigorder">${entry.size}<small> units</small></div>
    <div class="orderfacts">
      <div class="fact"><div class="num">${entry.ceiling}</div><div class="lab">Ceiling</div></div>
      <div class="fact"><div class="num">${entry.cost}</div><div class="lab">Cost (3/unit)</div></div>
      <div class="fact"><div class="num">${entry.ceiling - entry.cost}</div><div class="lab">Max profit</div></div>
    </div>
    <div class="priority">Equal bids → <strong>${priorityBot.name}</strong> (fixed seat priority, swaps in playing 2)</div>`;
  const winnerName = entry.winnerBotId ? botById(entry.winnerBotId).name : null;
  $('whyBar').innerHTML = entry.winnerBotId
    ? `${entry.why} <span class="profit">${winnerName} +${entry.profit} points</span>, capacity ${entry.capacityAfter[entry.winnerBotId]} left.`
    : `${entry.why} Both bots keep their capacity.`;
  $('playingLabel').textContent = entry.playing === 1
    ? 'Playing 1 of 2 — same 30 orders again with seats swapped'
    : 'Playing 2 of 2 — seats swapped, capacity reset to 24';
  $('seedPill').textContent = `SEED ${duel.seed} · HASH ${duel.hash}`;
  $('footerHash').textContent = `Duel ${botA.name} vs ${botB.name} · seed ${duel.seed} · log hash ${duel.hash} · final ${duel.totals[duel.botA]}–${duel.totals[duel.botB]}`;
  // Order chips for the current playing: size/ceiling, coloured by winner.
  const playingSteps = steps.filter((e) => e.playing === entry.playing);
  $('orderChips').innerHTML = playingSteps.map((e) => {
    const cls = e.orderIndex === entry.orderIndex ? 'current'
      : e.orderIndex > entry.orderIndex ? 'future'
      : e.winnerBotId === duel.botA ? 'won-a'
      : e.winnerBotId === duel.botB ? 'won-b' : 'nobody';
    return `<div class="chip ${cls}">#${e.orderIndex}<small>${e.size}u · ≤${e.ceiling}</small></div>`;
  }).join('');
  $('playBtn').textContent = state.playing ? '⏸ Pause' : '▶ Play';
}

function newDuel(step = 0) {
  if (state.botA === state.botB) state.botB = REFERENCE_BOTS.find((b) => b.id !== state.botA).id;
  state.duel = runDuel(botById(state.botA), botById(state.botB), state.seed);
  state.step = step;
  fillBotSelect($('botASelect'), state.botA);
  fillBotSelect($('botBSelect'), state.botB);
  $('seedInput').value = state.seed;
  renderArena();
  loadReplay(state.botA, state.botB, state.seed, state.replayStep);
}

function stopArenaTimer() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function toggleArenaPlay() {
  if (state.playing) { stopArenaTimer(); renderArena(); return; }
  if (state.step >= 59) state.step = 0;
  state.playing = true;
  const tick = () => {
    if (state.step >= 59) { stopArenaTimer(); renderArena(); return; }
    state.step++;
    renderArena();
  };
  state.timer = setInterval(tick, Number($('speedSelect').value));
  renderArena();
}

/* ---------- Replay screen ---------- */
function loadReplay(botAId, botBId, seed, step = 0) {
  state.replay = replayFromSeed(botAId, botBId, seed);
  state.replayStep = Math.max(0, Math.min(step, 59));
  fillBotSelect($('replayBotA'), botAId);
  fillBotSelect($('replayBotB'), botBId);
  $('replaySeedInput').value = seed;
  renderReplay();
}

function renderReplay() {
  const { duel, steps } = state.replay;
  const entry = steps[state.replayStep];
  const botA = botById(duel.botA);
  const botB = botById(duel.botB);
  const totals = runningTotalsAt(duel, state.replayStep);
  $('replaySeed').textContent = `SEED ${duel.seed}`;
  $('replayHash').textContent = `HASH ${duel.hash} ${state.replay.hashVerified ? '✓ verified' : '✗ MISMATCH'}`;
  $('replaySlider').value = state.replayStep;
  $('replayStepLabel').textContent =
    `Step ${state.replayStep + 1} / 60 · Playing ${entry.playing} · Order ${entry.orderIndex} · ` +
    `${botA.name} ${totals[duel.botA]} — ${totals[duel.botB]} ${botB.name}` +
    (state.replayStep === 59 ? ` · FINAL: ${duel.winnerBotId ? botById(duel.winnerBotId).name + ' wins' : 'draw'}` : '');
  const bidA = bidOf(entry, duel.botA);
  const bidB = bidOf(entry, duel.botB);
  $('replayOrder').innerHTML = `
    <div class="kicker">PLAYING ${entry.playing} · ORDER ${entry.orderIndex} / 30</div>
    <div class="bigorder">${entry.size} units</div>
    <div style="font-size:20px;font-weight:800">ceiling ${entry.ceiling} · cost ${entry.cost} · max profit ${entry.ceiling - entry.cost}</div>
    <div class="bids">
      <div><div class="num" style="color:var(--cyan)">${bidA.bid ?? 'PASS'}</div><div>${botA.name}<br>capacity ${entry.capacityAfter[duel.botA]} left</div></div>
      <div><div class="num" style="color:var(--amber)">${bidB.bid ?? 'PASS'}</div><div>${botB.name}<br>capacity ${entry.capacityAfter[duel.botB]} left</div></div>
    </div>
    <div style="margin-top:12px;font-size:21px;font-weight:900" class="${entry.winnerBotId ? 'diff-pos' : ''}">
      ${entry.winnerBotId ? `★ ${botById(entry.winnerBotId).name} takes it, +${entry.profit}` : 'Nobody takes this order'}
    </div>`;
  $('replayWhy').innerHTML = `<h3>Why this order was ${entry.winnerBotId ? 'won' : 'lost'}</h3>
    <ul>${explainOrder(entry, duel).map((line) => `<li>${line}</li>`).join('')}</ul>`;
  $('replayList').innerHTML = `<h3>All 60 orders</h3><table>
    <tr><th>Step</th><th>Order</th><th>${botA.name}</th><th>${botB.name}</th><th>Winner</th></tr>
    ${steps.map((e, i) => `<tr class="${i === state.replayStep ? 'current' : ''}">
      <td>${i + 1}</td><td>P${e.playing} #${e.orderIndex} · ${e.size}u ≤${e.ceiling}</td>
      <td>${bidOf(e, duel.botA).bid ?? 'pass'}</td><td>${bidOf(e, duel.botB).bid ?? 'pass'}</td>
      <td>${e.winnerBotId ? botById(e.winnerBotId).name + ' +' + e.profit : '—'}</td></tr>`).join('')}
    </table>`;
  $('replayPlayBtn').textContent = state.replayPlaying ? '⏸ Pause' : '▶ Play';
}

/* ---------- Leaderboard screen ---------- */
function renderLeaderboard() {
  const { rows, duels, pairs, seeds } = roundRobinLeaderboard();
  $('leaderboardMeta').textContent =
    `${rows.length} built-in bots · ${pairs} pairs · both seat orders · ${seeds} seeds per pair · ${duels} duels (60 orders each), all recomputed live by the engine.`;
  const bestAvg = Math.max(...rows.map((r) => r.averageScore));
  $('leaderboardTable').innerHTML = `<table class="league">
    <tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th></tr>
    ${rows.map((row, i) => `<tr class="${i === 0 ? 'champion' : ''}">
      <td><span class="rank">${i + 1}</span><span class="botname">${row.bot.name}</span>
        <span class="strategy">${row.bot.strategy} — ${row.bot.tagline}</span></td>
      <td>${row.played}</td><td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td>
      <td class="pts">${row.points}</td>
      <td>${row.averageScore.toFixed(1)}<div class="avgbar"><div style="width:${(row.averageScore / bestAvg) * 100}%"></div></div></td>
    </tr>`).join('')}
    </table>`;
}

/* ---------- Compare screen ---------- */
function renderCompare() {
  const versionXId = $('versionXSelect').value;
  const versionYId = $('versionYSelect').value;
  const opponents = ['sprint', 'marge', 'geduld'].filter((id) => id !== versionXId && id !== versionYId);
  while (opponents.length < 3) {
    const extra = REFERENCE_BOTS.find((b) => b.id !== versionXId && b.id !== versionYId && !opponents.includes(b.id));
    if (!extra) break;
    opponents.push(extra.id);
  }
  const result = compareBotVersions(versionXId, versionYId, opponents.slice(0, 3));
  const { changed, duelX, duelY } = changedOrders(versionXId, versionYId, opponents[2], 1001);
  const diff = result.totals.difference;
  $('compareResult').innerHTML = `
    <div class="compare-summary">${result.versionY.name} vs ${result.versionX.name}:
      <span class="${diff >= 0 ? 'diff-pos' : 'diff-neg'}">${diff >= 0 ? '+' : ''}${diff} points</span>
      over ${result.perOpponent.length * result.seeds.length} duels
      (${result.totals.yWins} wins vs ${result.totals.xWins})</div>
    <div class="compare-grid">
      <article class="card tablecard">
        <table class="compare">
          <tr><th>Opponent (20 seeds)</th><th>${result.versionX.name}</th><th>${result.versionY.name}</th><th>Difference</th><th>Wins X → Y</th></tr>
          ${result.perOpponent.map((row) => `<tr>
            <td><strong>${row.opponent.name}</strong></td>
            <td>${row.xScore}</td><td>${row.yScore}</td>
            <td class="${row.difference >= 0 ? 'diff-pos' : 'diff-neg'}">${row.difference >= 0 ? '+' : ''}${row.difference}</td>
            <td>${row.xWins} → ${row.yWins} / ${row.duels}</td></tr>`).join('')}
          <tr><td><strong>Total</strong></td><td><strong>${result.totals.xScore}</strong></td>
            <td><strong>${result.totals.yScore}</strong></td>
            <td class="${diff >= 0 ? 'diff-pos' : 'diff-neg'}">${diff >= 0 ? '+' : ''}${diff}</td>
            <td>${result.totals.xWins} → ${result.totals.yWins}</td></tr>
        </table>
        <div class="devstrip">
          <span>Developer: bot = <code>bid(visibleState) → int | null</code></span>
          <span>Duel log JSON export / import with hash verify → Developer tab</span>
        </div>
      </article>
      <article class="card changed-list">
        <h3 style="margin:4px 0 8px;font-size:22px">Orders where the result changed</h3>
        <p style="color:var(--muted);margin:0 0 8px">vs ${botById(opponents[2]).name}, seed 1001:
          ${result.versionX.name} scored ${duelX.totals[versionXId]}, ${result.versionY.name} scored ${duelY.totals[versionYId]}.
          ${changed.length} of 60 orders changed hands or profit.</p>
        <table>
          <tr><th>Order</th><th>X bid</th><th>Y bid</th><th>Rival</th><th>X → Y</th></tr>
          ${changed.slice(0, 14).map((c) => `<tr>
            <td>P${c.playing} #${c.orderIndex} · ${c.size}u ≤${c.ceiling}</td>
            <td>${c.xBid ?? 'pass'}</td><td>${c.yBid ?? 'pass'}</td><td>${c.opponentBid ?? 'pass'}</td>
            <td>${c.xResult} → <strong>${c.yResult}</strong></td></tr>`).join('')}
        </table>
      </article>
    </div>`;
}

/* ---------- Developer screen ---------- */
function renderDeveloper() {
  $('interfaceTable').innerHTML = `<table>
    <tr><td><code>bid(visibleState)</code></td><td>${BOT_INTERFACE.name}</td></tr>
    ${BOT_INTERFACE.visibleState.map(([field, meaning]) =>
      `<tr><td><code>${field}</code></td><td>${meaning}</td></tr>`).join('')}
    </table>`;
  $('validBidLine').textContent = BOT_INTERFACE.validBid;
  $('exampleBot').textContent = BOT_INTERFACE.example;
}

/* ---------- Wiring ---------- */
function showTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.tab').forEach((el) => el.classList.toggle('active', el.dataset.tab === tab));
  document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('active', el.id === `screen-${tab}`));
  if (tab === 'leaderboard') renderLeaderboard();
  if (tab === 'compare') renderCompare();
  if (tab === 'developer') renderDeveloper();
  if (tab === 'replay') renderReplay();
}

document.querySelectorAll('.tab').forEach((el) =>
  el.addEventListener('click', () => showTab(el.dataset.tab)));

$('newDuelBtn').addEventListener('click', () => {
  stopArenaTimer();
  state.botA = $('botASelect').value;
  state.botB = $('botBSelect').value;
  state.seed = $('seedInput').value.trim() || '19';
  newDuel(0);
});
$('botASelect').addEventListener('change', () => { state.botA = $('botASelect').value; stopArenaTimer(); newDuel(state.step); });
$('botBSelect').addEventListener('change', () => { state.botB = $('botBSelect').value; stopArenaTimer(); newDuel(state.step); });
$('playBtn').addEventListener('click', toggleArenaPlay);
$('stepFwdBtn').addEventListener('click', () => { stopArenaTimer(); state.step = Math.min(59, state.step + 1); renderArena(); });
$('stepBackBtn').addEventListener('click', () => { stopArenaTimer(); state.step = Math.max(0, state.step - 1); renderArena(); });
$('speedSelect').addEventListener('change', () => { if (state.playing) { toggleArenaPlay(); toggleArenaPlay(); } });

$('replayLoadBtn').addEventListener('click', () =>
  loadReplay($('replayBotA').value, $('replayBotB').value, $('replaySeedInput').value.trim() || '19', 0));
$('replayBackBtn').addEventListener('click', () => { state.replayStep = Math.max(0, state.replayStep - 1); renderReplay(); });
$('replayFwdBtn').addEventListener('click', () => { state.replayStep = Math.min(59, state.replayStep + 1); renderReplay(); });
$('replaySlider').addEventListener('input', () => { state.replayStep = Number($('replaySlider').value); renderReplay(); });
$('replayPlayBtn').addEventListener('click', () => {
  if (state.replayPlaying) {
    state.replayPlaying = false;
    clearInterval(state.replayTimer);
  } else {
    if (state.replayStep >= 59) state.replayStep = 0;
    state.replayPlaying = true;
    state.replayTimer = setInterval(() => {
      if (state.replayStep >= 59) {
        state.replayPlaying = false;
        clearInterval(state.replayTimer);
      } else state.replayStep++;
      renderReplay();
    }, 800);
  }
  renderReplay();
});

$('compareBtn').addEventListener('click', renderCompare);
$('versionXSelect').addEventListener('change', renderCompare);
$('versionYSelect').addEventListener('change', renderCompare);

$('exportBtn').addEventListener('click', () => {
  $('logText').value = exportDuelLogJson(state.duel);
  $('importResult').className = 'import-result ok';
  $('importResult').textContent = `Exported duel seed ${state.duel.seed}, hash ${state.duel.hash}.`;
});
$('downloadBtn').addEventListener('click', () => {
  const blob = new Blob([exportDuelLogJson(state.duel)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `botarena-duel-seed-${state.duel.seed}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
});
$('importBtn').addEventListener('click', () => {
  const result = importDuelLogJson($('logText').value);
  const box = $('importResult');
  if (result.ok) {
    box.className = 'import-result ok';
    box.textContent = `✓ Import verified: seed ${result.duel.seed}, hash ${result.hash}, final ${result.duel.totals[result.duel.botA]}–${result.duel.totals[result.duel.botB]}. Loaded into Replay.`;
    loadReplay(result.duel.botA, result.duel.botB, result.duel.seed, 59);
  } else {
    box.className = 'import-result bad';
    box.textContent = `✗ ${result.error}`;
  }
});

/* ---------- Boot, including screenshot presets (?shot=arena|replay|leaderboard|compare) ---------- */
fillBotSelect($('versionXSelect'), 'taktik-v1');
fillBotSelect($('versionYSelect'), 'taktik');
if (params.get('seed')) state.seed = params.get('seed');
if (params.get('a')) state.botA = params.get('a');
if (params.get('b')) state.botB = params.get('b');
newDuel(params.get('step') ? Number(params.get('step')) : 25);
const shot = params.get('shot');
if (shot === 'replay') {
  loadReplay(state.botA, state.botB, state.seed, params.get('rstep') ? Number(params.get('rstep')) : 52);
  showTab('replay');
} else if (shot === 'leaderboard' || shot === 'compare' || shot === 'developer') {
  showTab(shot);
} else {
  showTab('arena');
}
window.__botarena = { state, runDuel, REFERENCE_BOTS };
