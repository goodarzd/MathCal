// MathCal web app: the screens (mode choice, Today, Calendar, Rewards, the game) and navigation.
import {
  SLOTS, SLOT_NAMES, MAX_TRIES, PERFECT, ERRORS,
  num, op, fn, OPEN, CLOSE,
  Equation, ExpressionError, SolveTimer,
  canInsert, isWellFormed, deleteBefore, pieceText, isBinaryOperator,
  openDepth, formatTokens, formatNumber, expectsOperandAfter,
  perfectRightSides, dateKey, dateFromKey, startOfDay, sameDay,
} from './logic.js';
import {
  ScoreStore, settings, WEEKLY, BADGES, currentRank, nextRank, rankProgress,
} from './store.js';

// MARK: - Icons (simple line drawings in the text colour)

const svg = (body, fill = false) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  sun: svg('<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>'),
  calendar: svg('<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 17h2M11 17h2"/>'),
  trophy: svg('<path d="M7 3h10v6a5 5 0 0 1-10 0V3Z"/><path d="M7 5H3.5v1.5A3.5 3.5 0 0 0 7 10M17 5h3.5v1.5A3.5 3.5 0 0 1 17 10M12 14v3.5M8 21h8M9 17.5h6V21H9z"/>'),
  trophyFill: svg('<path d="M6 2h12v2h3.5v2.5A4.5 4.5 0 0 1 17.6 11 6 6 0 0 1 13 14.9V17h3v5H8v-5h3v-2.1A6 6 0 0 1 6.4 11 4.5 4.5 0 0 1 2.5 6.5V4H6V2Zm0 4H4.5v.5A2.5 2.5 0 0 0 6 8.8V6Zm12 0v2.8a2.5 2.5 0 0 0 1.5-2.3V6H18Z"/>', true),
  flame: svg('<path d="M12 22c4.4 0 7-2.9 7-6.6 0-4-3-6.4-4-10.4-1.6 1.3-2.4 3-2.5 4.6C11 8 10 6 10.3 2.5 6.6 5 5 9.6 5 13.9 5 18.6 7.9 22 12 22Zm0-2c-1.7 0-3-1.3-3-3 0-1.9 1.4-3 2.2-4.6.5 1.1 1.1 1.7 1.8 2.2.4-.6.6-1.3.6-2 1 .9 1.4 2.4 1.4 3.6 0 2.1-1.3 3.8-3 3.8Z" fill-rule="evenodd"/>', true),
  star: svg('<path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6-4.9-4.6 6.6-.8z"/>', true),
  chevronLeft: svg('<path d="M15 4l-8 8 8 8"/>'),
  chevronRight: svg('<path d="M9 4l8 8-8 8"/>'),
  bulb: svg('<path d="M9 18h6M10 21.5h4M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.5.4.8 1 .8 1.7V16h6v-.1c0-.7.3-1.3.8-1.7A6.5 6.5 0 0 0 12 2.5Z"/>'),
  check: svg('<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M7.5 12.5l3 3 6-6.5" stroke="var(--accent)" stroke-width="2.4"/>'),
  flag: svg('<path d="M5 21.5V3.5M5 4h13l-2.5 4.5L18 13H5"/>'),
  del: svg('<path d="M21 5H9l-6.5 7L9 19h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1Z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/>'),
  lock: svg('<rect x="4.5" y="10.5" width="15" height="11" rx="2.5" fill="currentColor"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  stopwatch: svg('<circle cx="12" cy="13.5" r="8"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5M19 6l1.5-1.5"/>'),
  fx: svg('<path d="M14.5 3.5c-2.6-.6-4 .6-4.5 3.2L8 18c-.4 2-1.6 2.8-3.5 2.4M6.5 9.5h7M14 12l6 7M20 12l-6 7"/>'),
  alertCircle: svg('<circle cx="12" cy="12" r="9.5"/><path d="M12 7v6M12 16.5v.5"/>'),
};

// MARK: - Helpers

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const medalClass = (score) => (score >= 30 ? 'medal-30' : score >= 20 ? 'medal-20' : 'medal-10');
const textMedal = (score) => `text-${medalClass(score)}`;
const plural = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const fmt = (date, opts) => date.toLocaleDateString('en-US', opts);
const listJoin = (items) => new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(items);
const vibrate = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* not supported */ } };

// MARK: - Solver in a background worker

const solver = {
  worker: null,
  cache: new Map(), // "mode-key" -> solution (null when none)
  waiting: new Map(), // "mode-key" -> [resolve]
  nextId: 0,
  pending: new Map(), // id -> cacheKey
  best(key, mode) {
    const cacheKey = `${mode}-${key}`;
    if (this.cache.has(cacheKey)) return Promise.resolve(this.cache.get(cacheKey));
    return new Promise((resolve) => {
      if (this.waiting.has(cacheKey)) { this.waiting.get(cacheKey).push(resolve); return; }
      this.waiting.set(cacheKey, [resolve]);
      if (!this.worker) {
        this.worker = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' });
        this.worker.onmessage = ({ data }) => {
          const ck = this.pending.get(data.id);
          this.pending.delete(data.id);
          this.cache.set(ck, data.solution);
          for (const r of this.waiting.get(ck) ?? []) r(data.solution);
          this.waiting.delete(ck);
        };
      }
      const id = ++this.nextId;
      this.pending.set(id, cacheKey);
      this.worker.postMessage({ id, key, mode });
    });
  },
};

// MARK: - App state

const app = document.getElementById('app');
const state = {
  today: new Date(),
  monthOffset: 0,
  game: null, // { key, rhs, tokens, message, timer, best, searching, success, shake }
  modal: null, // { kind: 'hint' | 'reset', text }
};
let store = null;

function currentStore() {
  const mode = settings.mode;
  if (!mode) return null;
  if (!store || store.mode !== mode) store = new ScoreStore(mode);
  return store;
}

/** "#/today", "#/calendar", "#/rewards", "#/today/play/2026-12-01" */
function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const tab = ['today', 'calendar', 'rewards'].includes(parts[0]) ? parts[0] : 'today';
  const play = parts[1] === 'play' && /^\d{4}-\d{2}-\d{2}$/.test(parts[2] ?? '') ? parts[2] : null;
  return { tab, play };
}

function go(hash) {
  if (location.hash === hash) render(); else location.hash = hash;
}

// MARK: - Rendering

function render() {
  const s = currentStore();
  if (!s) {
    leaveGame();
    app.innerHTML = modeChoiceView();
    document.title = 'MathCal';
    return;
  }
  const { tab, play } = route();
  let body;
  if (play && dateFromKey(play) <= startOfDay(state.today)) {
    enterGame(play);
    body = gameView(s, tab);
  } else {
    leaveGame();
    body = tab === 'calendar' ? calendarView(s) : tab === 'rewards' ? rewardsView(s) : homeView(s);
  }
  app.innerHTML = body + tabBar(tab) + modalView(s);
  const shaking = app.querySelector('.equation.shake');
  if (shaking) setTimeout(() => shaking.classList.remove('shake'), 450);
}

function tabBar(active) {
  const item = (tab, icon, label) =>
    `<a href="#/${tab}" class="${active === tab ? 'active' : ''}" ${active === tab ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></a>`;
  return `<nav class="tabbar">${item('today', ICON.sun, 'Today')}${item('calendar', ICON.calendar, 'Calendar')}${item('rewards', ICON.trophyFill, 'Rewards')}</nav>`;
}

function tile(caption, value, on = false, attrs = '') {
  const tag = attrs ? 'button' : 'div';
  return `<${tag} class="tile ${on ? 'on' : ''}" ${attrs}><span class="value">${esc(value)}</span><span class="caption">${esc(caption)}</span></${tag}>`;
}

// Mode choice

function modeChoiceView() {
  const choice = (mode, icon, colour, headline, detail) => `
    <button class="card choice" data-action="choose" data-mode="${mode}" aria-label="${headline}. Starts the ${mode === 'junior' ? 'Junior' : 'Standard'} version">
      <span class="badge" style="background:${colour}">${icon}</span>
      <span><h2>${headline}</h2><p>${detail}</p></span>
    </button>`;
  return `<main class="screen stack" style="padding-bottom:40px">
    <h1 class="large-title" style="font-size:40px;margin-top:40px">MathCal</h1>
    <p style="font-size:20px;margin:0 4px">Would you like to play the <b>Junior</b> version?</p>
    ${choice('junior', ICON.star, 'var(--olive)', 'Yes, play Junior', 'Uses <b>+&nbsp; −&nbsp; ×&nbsp; ÷</b> as often as you like, with <b>÷</b> only when it gives a whole number. No square roots.')}
    ${choice('standard', ICON.fx, 'var(--accent)', 'No, play Standard', 'Uses <b>+&nbsp; −&nbsp; ×&nbsp; ÷</b>, <b>√</b> (square root), <b>round</b> and <b>int</b>, each up to three times.')}
    <p class="footnote" style="margin:0 4px">Each version keeps its own scores and trophies. You can switch later from the Today page.</p>
  </main>`;
}

// Today

function homeView(s) {
  document.title = 'MathCal';
  const puzzle = s.puzzle(state.today);
  const record = s.record(puzzle);
  const streak = s.currentStreak(state.today);
  const week = s.weekSummary(state.today);
  const junior = s.mode === 'junior';
  const playLabel = s.isTurnOver(puzzle) ? "See today's answer"
    : !record ? "Play today's puzzle"
    : record.bestScore < PERFECT ? 'Go for 30 points' : 'Play again';

  const examples = junior
    ? { date: '12 / 3 / 15', thirty: '12 + 3 = 15', twenty: '(12 + 12) − (3 × 3) = 15', ten: '12 + 3 + 3 − 3 = 15' }
    : { date: '16 / 4 / 20', thirty: '16 + 4 = 20', twenty: '√(16) × 4 + 4 = 20', ten: '16 + 4 × 4 ÷ 4 = 20' };
  const rule = (n, html) => `<div class="rule"><span class="n">${n}</span><span>${html}</span></div>`;
  const scoreRow = (points, html, example) => `
    <div class="score-row"><span class="pill ${medalClass(points)}">${points}</span>
      <div><div>${html}</div><div class="example">${example}</div></div></div>`;

  return `<main class="screen stack">
    <h1 class="large-title">MathCal</h1>
    <div class="version-row">
      <span class="label ${s.mode}">${junior ? ICON.star : ICON.fx} ${junior ? 'Junior' : 'Standard'} version</span>
      <button class="link-button" data-action="switch-version">Switch version</button>
    </div>

    <section class="today-card">
      <div class="today-band"><span class="month">${fmt(puzzle.date, { month: 'long' }).toUpperCase()}</span><span class="year">${puzzle.date.getFullYear()}</span></div>
      <div class="today-body">
        <div class="weekday-row">
          <span class="weekday">${fmt(puzzle.date, { weekday: 'long' })}</span>
          <span class="streak" aria-label="Current streak ${streak} days">${ICON.flame} ${streak}</span>
        </div>
        <div class="tiles">${SLOTS.map((slot) => tile(SLOT_NAMES[slot], puzzle.label(slot))).join('')}</div>
        ${record ? `<div class="best-line"><span class="${textMedal(record.bestScore)}">${ICON.star}</span> Today's best: ${record.bestScore} points</div>` : ''}
        <a class="primary-button" href="#/today/play/${puzzle.key}">${playLabel}</a>
        <div class="trophy-line">
          <span style="color:${week.earnedTrophy ? 'var(--gold)' : 'var(--ink-2)'}">${ICON.trophyFill}</span>
          <span class="grow">${week.earnedTrophy ? 'Weekly trophy won!' : `Trophy: ${week.daysPlayed}/${WEEKLY.minDays} days · ${week.points}/${WEEKLY.minPoints} pts`}</span>
          <span>Total ${s.totalPoints} pts</span>
        </div>
      </div>
    </section>

    <section class="card">
      <h2 class="section-title">How to play</h2>
      <div>
        ${rule(1, `Take today's <b>day</b>, <b>month</b> and <b>year</b> (last two digits) — today that's <b>${puzzle.label(0)}</b>, <b>${puzzle.label(1)}</b> and <b>${puzzle.label(2)}</b>.`)}
        ${rule(2, 'Choose one of these numbers as the <b>right-hand side</b> of your equation.')}
        ${rule(3, 'Use <b>both</b> other numbers on the <b>left-hand side</b> with simple math so the equation holds.')}
        ${junior
          ? rule(4, 'Allowed: <b>+&nbsp; −&nbsp; ×&nbsp; ÷</b>, <b>round</b> and <b>int</b>, as many times as you like. <b>÷</b> must give a whole number: 12 ÷ 3 is fine, 12 ÷ 5 is not. Brackets are free.')
          : rule(4, 'Allowed: <b>+&nbsp; −&nbsp; ×&nbsp; ÷</b>, <b>√</b> (square root), <b>round</b> (nearest whole number) and <b>int</b> (whole-number part, e.g. int(7.9) = 7). Each operation can be used <b>at most three times</b>; brackets are free.')}
        ${rule(5, `You get <b>${MAX_TRIES} tries</b> a day. After the third wrong answer your turn ends and the best-scoring answer is revealed.`)}
      </div>
    </section>

    <section class="card">
      <h2 class="section-title">Scoring</h2>
      <div>
        ${scoreRow(30, 'Both numbers used <b>once each</b>', examples.thirty)}
        ${scoreRow(20, 'A number used <b>twice</b>', examples.twenty)}
        ${scoreRow(10, 'A number used <b>3 or more times</b>', examples.ten)}
        <div class="score-row"><span class="pill medal-30" style="font-size:18px">${ICON.trophyFill}</span>
          <div><b>Weekly trophy:</b> play at least ${WEEKLY.minDays} days in a week and collect at least ${WEEKLY.minPoints} points.</div></div>
        <p class="footnote" style="margin-bottom:0">Examples for ${examples.date}. Your best score for each day counts toward your total.</p>
      </div>
    </section>
  </main>`;
}

// Calendar

function calendarMonth() {
  return new Date(state.today.getFullYear(), state.today.getMonth() + state.monthOffset, 1);
}

function calendarView(s) {
  document.title = 'Calendar · MathCal';
  const month = calendarMonth();
  const today = startOfDay(state.today);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < month.getDay(); i++) cells.push('<span></span>');
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(month.getFullYear(), month.getMonth(), d);
    const puzzle = s.puzzle(date);
    const record = s.record(puzzle);
    const isToday = sameDay(date, today);
    const isFuture = date > today;
    const missed = !record && s.isTurnOver(puzzle);
    const cls = ['day', isToday && 'today', isFuture && 'future', record && medalClass(record.bestScore), missed && 'missed'].filter(Boolean).join(' ');
    const long = fmt(date, { month: 'long', day: 'numeric', year: 'numeric' });
    const inner = `<span>${d}</span><span class="dot"></span>`;
    if (isFuture) {
      cells.push(`<span class="${cls}" aria-label="${long}, not yet available">${inner}</span>`);
    } else {
      const status = record ? `best ${record.bestScore} points` : missed ? 'out of tries' : 'not solved';
      cells.push(`<a class="${cls}" href="#/calendar/play/${puzzle.key}" aria-label="${long}, ${status}">${inner}</a>`);
    }
  }
  const stats = s.pointsInMonthOf(month);
  const legendDot = (colour, text) => `<span><i style="background:${colour}"></i>${text}</span>`;
  return `<main class="screen stack">
    <h1 class="large-title">Calendar</h1>
    <section class="card">
      <div class="cal-header">
        <button data-action="month" data-delta="-1" aria-label="Previous month">${ICON.chevronLeft}</button>
        <span class="month">${fmt(month, { month: 'long', year: 'numeric' })}</span>
        <button data-action="month" data-delta="1" aria-label="Next month" ${state.monthOffset >= 0 ? 'disabled' : ''}>${ICON.chevronRight}</button>
      </div>
      <div class="cal-grid">
        ${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<span class="dow">${d}</span>`).join('')}
        ${cells.join('')}
      </div>
    </section>
    <section class="card split">
      <div class="stat"><div class="value">${stats.points}</div><div class="caption">Points this month</div></div>
      <div class="divider"></div>
      <div class="stat"><div class="value">${stats.days}</div><div class="caption">Days solved</div></div>
    </section>
    <div class="legend">
      ${legendDot('var(--gold)', '30 pts')}${legendDot('var(--silver)', '20 pts')}${legendDot('var(--bronze)', '10 pts')}${legendDot('var(--sand)', 'Out of tries')}
    </div>
  </main>`;
}

// Rewards

function rewardsView(s) {
  document.title = 'Rewards · MathCal';
  const st = s.stats(state.today);
  const rank = currentRank(st.totalPoints);
  const next = nextRank(st.totalPoints);
  const week = s.weekSummary(state.today);
  const trophies = s.trophyWeeks();
  const progressRow = (title, value, p) => `
    <div style="margin-top:8px"><div class="row"><span>${title}</span><b>${value}</b></div>
    <div class="progress ${p >= 1 ? 'full' : ''}" style="margin:4px 0 0"><div style="width:${Math.round(p * 100)}%"></div></div></div>`;
  const stat = (value, caption) => `<div class="card stat"><div class="value">${value}</div><div class="caption">${caption}</div></div>`;

  return `<main class="screen stack">
    <h1 class="large-title">Rewards</h1>
    <section class="card">
      <div class="points-big"><span class="n">${st.totalPoints}</span><span class="secondary" style="font-size:20px">points</span></div>
      <div class="rank-title">${rank.title}</div>
      <div class="progress"><div style="width:${Math.round(rankProgress(st.totalPoints) * 100)}%"></div></div>
      <div class="footnote">${next ? `${next.minPoints - st.totalPoints} points to ${next.title}` : 'Top rank reached!'}</div>
    </section>

    <section class="card">
      <div class="trophy-head"><h2 class="section-title">Weekly trophies</h2>
        <span class="trophy-count" aria-label="${trophies.length} trophies won">${ICON.trophyFill} ${trophies.length}</span></div>
      <p class="footnote">Play at least ${WEEKLY.minDays} days in a week and collect at least ${WEEKLY.minPoints} points to win that week's trophy.</p>
      <div class="inset">
        <div style="display:flex;justify-content:space-between;font-size:15px;font-weight:600">
          <span>This week · ${week.rangeText}</span>
          ${week.earnedTrophy ? `<span style="color:var(--gold)">${ICON.trophyFill} Won!</span>` : ''}
        </div>
        ${progressRow('Days played', `${week.daysPlayed} / ${WEEKLY.minDays}`, week.dayProgress)}
        ${progressRow('Points', `${week.points} / ${WEEKLY.minPoints}`, week.pointProgress)}
      </div>
      ${trophies.map((t) => `<div class="trophy-week"><span style="color:var(--gold)">${ICON.trophyFill}</span><span class="grow">${t.rangeText}</span><span class="footnote">${t.daysPlayed} days · ${t.points} pts</span></div>`).join('')}
    </section>

    <div class="stat-row">${stat(`🔥 ${st.currentStreak}`, 'Current streak')}${stat(st.longestStreak, 'Longest streak')}</div>
    <div class="stat-row">${stat(st.daysSolved, 'Days solved')}${stat(`⭐️ ${st.perfectDays}`, 'Perfect days')}</div>

    <section class="card">
      <h2 class="section-title">Badges</h2>
      <div class="badges">
        ${BADGES.map((b) => {
          const on = b.unlocked(st);
          return `<div class="badge-tile ${on ? '' : 'locked'}" aria-label="${b.title}, ${b.detail}, ${on ? 'unlocked' : 'locked'}">
            <div class="glyph">${on ? b.icon : ICON.lock}</div><div class="t">${b.title}</div><div class="d">${b.detail}</div></div>`;
        }).join('')}
      </div>
    </section>
    <p class="footnote center">Streaks and weekly trophies count puzzles solved on their own day. Catch-up puzzles from the calendar still earn points.</p>
    <button class="reset-link" data-action="ask-reset">Reset all progress</button>
  </main>`;
}

// MARK: - Game

function enterGame(key) {
  if (state.game?.key === key && state.game.mode === store.mode) return;
  leaveGame();
  const game = {
    key, mode: store.mode, rhs: null, tokens: [], cursor: 0, message: null,
    timer: new SolveTimer(), best: null, searching: true, success: null, shake: false,
  };
  state.game = game;
  window.scrollTo(0, 0);
  if (!store.isTurnOver(store.puzzle(dateFromKey(key))) && !document.hidden) game.timer.start();
  solver.best(key, store.mode).then((solution) => {
    game.best = solution;
    game.searching = false;
    if (state.game === game) render();
  });
}

function leaveGame() {
  state.game?.timer.pause();
  state.game = null;
}

function gameView(s, tab) {
  const g = state.game;
  const puzzle = s.puzzle(dateFromKey(g.key));
  const turnOver = s.isTurnOver(puzzle);
  const record = s.record(puzzle);
  const equation = g.rhs != null ? new Equation(puzzle, g.rhs, g.tokens) : null;
  document.title = `${fmt(puzzle.date, { day: 'numeric', month: 'short', year: 'numeric' })} · MathCal`;

  const parts = [];
  if (record) {
    parts.push(`<section class="card banner"><span class="star ${textMedal(record.bestScore)}">${ICON.star}</span>
      <div><div class="small" style="font-weight:600">${record.bestScore >= PERFECT ? 'Perfect score on this day!' : `Best so far: ${record.bestScore} points — can you get 30?`}</div>
      <div class="footnote mono">${esc(record.equation)}</div></div></section>`);
  }
  if (!turnOver && !g.searching && !g.best) {
    parts.push(`<section class="card"><h2 class="notice-title">${ICON.alertCircle} No answer today</h2>
      <p class="small secondary" style="margin:0">There's no equation for this date with the ${puzzle.mode.title} operations. Pick another day from the calendar to keep playing.</p></section>`);
  }
  if (turnOver) parts.push(revealCard(puzzle, g));
  parts.push(`<section class="card"><div class="step-title">1 · Pick the right-hand side</div>
    <div class="tiles">${SLOTS.map((slot) => tile(g.rhs === slot ? '= right side' : SLOT_NAMES[slot], puzzle.label(slot), g.rhs === slot,
      `data-action="rhs" data-slot="${slot}" aria-pressed="${g.rhs === slot}" aria-label="${SLOT_NAMES[slot]} ${puzzle.value(slot)}" ${turnOver ? 'disabled' : ''}`)).join('')}</div></section>`);
  parts.push(equationCard(puzzle, g, equation));
  if (!turnOver) parts.push(keypad(puzzle, g));

  const topbar = `<header class="topbar">
    <a class="bar-button left" href="#/${tab}" data-action="back">${ICON.chevronLeft} ${tab === 'calendar' ? 'Calendar' : tab === 'rewards' ? 'Rewards' : 'Today'}</a>
    <span class="title">${fmt(puzzle.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
    ${turnOver ? '<span></span>' : `<button class="bar-button right" data-action="hint">${ICON.bulb} Hint</button>`}
  </header>`;

  return `${topbar}<main class="screen stack ${turnOver ? '' : 'has-check'}" style="padding-top:8px">${parts.join('')}</main>
    ${turnOver ? '' : checkBar(s, puzzle, g, equation)}${g.success ? successSheet(g) : ''}`;
}

function revealCard(puzzle, g) {
  let body;
  if (g.best) {
    body = `<div class="answer">${esc(g.best.text)}</div>
      <div class="answer-row"><span class="footnote">Right-hand side: ${SLOT_NAMES[g.best.rhs].toLowerCase()} (${puzzle.label(g.best.rhs)})</span>
      <span class="worth ${medalClass(g.best.points)}">Worth ${g.best.points}</span></div>`;
  } else if (g.searching) {
    body = '<div class="searching"><span class="spinner"></span> Finding the best answer…</div>';
  } else {
    body = '<p class="small">No equation could be found for this date with the allowed operations.</p>';
  }
  return `<section class="card stack" style="--gap:12px">
    <h2 class="notice-title" style="margin:0">${ICON.flag} Turn over</h2>
    <p class="small secondary" style="margin-top:12px">You've used all ${MAX_TRIES} tries for this day. Here's the answer with the best score:</p>
    ${body}
    <p class="footnote" style="margin-top:12px">${sameDay(puzzle.date, state.today) ? 'Come back tomorrow for a new puzzle.' : 'Pick another day from the calendar to keep playing.'}</p>
  </section>`;
}

function equationCard(puzzle, g, equation) {
  let display, length = 0;
  if (equation) {
    // Each piece can be tapped to move the cursor next to it.
    const caret = '<span class="caret" aria-hidden="true"></span>';
    const pieces = g.tokens.map((_, i) =>
      `${i === g.cursor ? caret : ''}<span class="piece ${isBinaryOperator(g.tokens, i) ? 'bin' : ''}" data-action="piece" data-index="${i}">${esc(pieceText(g.tokens, i))}</span>`).join('');
    const lhs = g.tokens.length ? `${pieces}${g.cursor === g.tokens.length ? caret : ''}` : `${caret}<span class="placeholder">?</span>`;
    const ghost = ')'.repeat(Math.max(0, openDepth(g.tokens)));
    length = formatTokens(g.tokens).length + ghost.length;
    display = `<span>${lhs}<span class="ghost">${ghost}</span> = <span class="rhs">${puzzle.label(g.rhs)}</span></span>`;
  } else {
    display = '<span class="placeholder">? = ?</span>';
  }
  const size = length > 26 ? 'longer' : length > 16 ? 'long' : '';
  let usage = '';
  if (equation) {
    const chips = equation.leftSlots.map((slot) => {
      const uses = equation.usage[slot];
      return `<span class="chip ${uses >= 2 ? 'twice' : ''}">${puzzle.label(slot)} used ×${uses}</span>`;
    }).join('');
    const points = equation.potentialPoints;
    usage = `<div class="usage-row">${chips}<span class="grow"></span>${points != null ? `<span class="chip worth ${medalClass(points)}">Worth ${points}</span>` : ''}</div>`;
  }
  return `<section class="card"><div class="step-title">2 · Build the left-hand side</div>
    <div class="equation ${size} ${g.shake ? 'shake' : ''}" ${equation ? 'data-action="cursor-end"' : ''} aria-live="polite" aria-label="${esc(equation?.text ?? 'Equation empty')}">${display}</div>
    ${usage}
    <div class="status ${g.message ? 'error' : ''}" role="status">${esc(statusLine(puzzle, g, equation))}</div>
    ${g.tokens.length >= 2 && !cursorTipSeen() ? '<div class="footnote" style="margin-top:4px">Tip: tap inside the formula to fix something in the middle.</div>' : ''}</section>`;
}

function statusLine(puzzle, g, equation) {
  if (g.message) return g.message;
  if (!equation) return 'Start by choosing which date number goes on the right.';
  const names = (slots) => slots.map((s) => puzzle.label(s)).join(' and ');
  if (g.tokens.length === 0) return `Tap the keys below. Use ${names(equation.leftSlots)} — both of them.`;
  try {
    return `Left side currently equals ${formatNumber(equation.evaluateLHS())}`;
  } catch (e) {
    const last = g.tokens[g.tokens.length - 1];
    if (e instanceof ExpressionError && e.code === 'divisionNotWhole') return ERRORS.divisionNotWhole;
    if (e instanceof ExpressionError && e.code === 'needsBothNumbers' && !expectsOperandAfter(last)) {
      return `Now use ${names(equation.leftSlots.filter((s) => equation.usage[s] === 0))} too.`;
    }
    return 'Keep going…';
  }
}

const KEY_TOKENS = {
  '+': op('+'), '−': op('−'), '×': op('×'), '÷': op('÷'),
  sqrt: fn('sqrt'), round: fn('round'), int: fn('int'), open: OPEN, close: CLOSE,
};

function keypad(puzzle, g) {
  const enabled = g.rhs != null;
  const can = (tok) => enabled && canInsert(tok, g.tokens, g.cursor, puzzle.mode);
  const key = (id, label, style, extra = '') =>
    `<button class="key ${style} ${extra}" data-action="key" data-key="${id}" ${can(KEY_TOKENS[id]) ? '' : 'disabled'} aria-label="${label === '√' ? 'square root' : esc(label)}">${label}</button>`;
  const numbers = enabled
    ? SLOTS.filter((s) => s !== g.rhs).map((slot) =>
        `<button class="key number" data-action="num" data-slot="${slot}" ${can(num(slot, puzzle.value(slot))) ? '' : 'disabled'}>${puzzle.label(slot)}</button>`).join('')
    : '<button class="key number" disabled>··</button><button class="key number" disabled>··</button>';
  const empty = g.tokens.length === 0;
  const back = `<button class="key control" data-action="backspace" aria-label="Delete" ${g.cursor === 0 ? 'disabled' : ''}>${ICON.del}</button>`;
  const clear = (span) => `<button class="key control ${span}" data-action="clear" ${empty ? 'disabled' : ''}>Clear</button>`;
  const ops = ['+', '−', '×', '÷'].map((o) => key(o, o, 'operator')).join('');
  const rows = puzzle.mode.id === 'junior'
    ? `${ops}${key('round', 'round', 'function')}${key('int', 'int', 'function')}${key('open', '(', 'function')}${key('close', ')', 'function')}${back}${clear('span3')}`
    : `${ops}${key('sqrt', '√', 'function')}${key('round', 'round', 'function')}${key('int', 'int', 'function')}${key('open', '(', 'function')}${key('close', ')', 'function')}${back}${clear('span2')}`;
  return `<div class="keypad ${enabled ? '' : 'off'}">${numbers}${rows}</div>`;
}

function checkBar(s, puzzle, g, equation) {
  const left = s.triesLeft(puzzle);
  const last = g.tokens[g.tokens.length - 1];
  // Not until both numbers are used, so a missing number never costs a try.
  const ready = equation?.usesBothNumbers && !(last && expectsOperandAfter(last)) && isWellFormed(g.tokens);
  const dots = Array.from({ length: MAX_TRIES }, (_, i) => `<span class="dot ${i < left ? 'on' : ''}"></span>`).join('');
  return `<div class="check-bar"><div class="inner">
    <button class="primary-button" data-action="check" ${ready ? '' : 'disabled'}>${ICON.check} Check equation</button>
    <div class="tries ${left === 1 ? 'last' : ''}" aria-label="${left} of ${MAX_TRIES} tries left">${dots} ${left === 1 ? '1 try left' : `${left} tries left`}</div>
  </div></div>`;
}

function successSheet(g) {
  const info = g.success;
  const best = g.best;
  let outcome;
  if (info.outcome.isNewBest) {
    outcome = `<div class="plus ${textMedal(info.points)}">+${info.outcome.pointsAdded} points</div>
      ${info.outcome.previousBest != null ? `<div class="big">New best for this day (was ${info.outcome.previousBest}).</div>` : ''}`;
  } else {
    outcome = `<div class="big">Worth ${info.points} points — your best for this day is already ${info.outcome.previousBest ?? 0}.</div>`;
  }
  let trophy = '';
  if (info.wonTrophy) {
    trophy = `<div><span class="won">${ICON.trophyFill} Weekly trophy won! ${info.week.daysPlayed} days · ${info.week.points} points</span></div>`;
  } else if (!info.week.earnedTrophy && info.outcome.isNewBest) {
    trophy = `<div class="secondary">Weekly trophy: ${info.week.daysPlayed}/${WEEKLY.minDays} days · ${info.week.points}/${WEEKLY.minPoints} points</div>`;
  }
  const elegant = best
    ? `<div class="label">${best.points >= PERFECT ? 'Most elegant 30-point answer' : 'No 30-point answer exists today. Best answer'}</div>
       <div class="eq">${esc(best.text)}</div>
       ${best.text === info.equation ? '<div class="match">That\'s exactly your answer. Beautiful!</div>' : ''}`
    : '<div class="searching"><span class="spinner"></span> Finding the most elegant answer…</div>';
  return `<div class="overlay" data-action="close-success">
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Correct!" data-stop>
      <div><span class="big-medal ${textMedal(info.points)}">${info.points >= PERFECT ? ICON.star : ICON.check.replace('var(--accent)', 'var(--bg)')}</span></div>
      <h2 class="correct-title">Correct!</h2>
      <div class="solved-time">${ICON.stopwatch} Solved in ${SolveTimer.format(info.seconds)} seconds</div>
      <div class="eq">${esc(info.equation)}</div>
      <div class="secondary">${info.usage.map((u) => `${u.label} used ×${u.count}`).join('&nbsp;&nbsp;&nbsp;')}</div>
      ${outcome}
      ${trophy}
      <div class="elegant">${elegant}</div>
      <button class="done-button" data-action="close-success">Done</button>
    </div></div>`;
}

function modalView(s) {
  const m = state.modal;
  if (!m) return '';
  if (m.kind === 'hint') {
    return `<div class="overlay center" data-action="close-modal"><div class="dialog" role="alertdialog" aria-label="Hint" data-stop>
      <h3>Hint</h3><p>${esc(m.text)}</p><div class="buttons"><button class="ok" data-action="close-modal">OK</button></div></div></div>`;
  }
  if (m.kind === 'reset') {
    return `<div class="overlay center" data-action="close-modal"><div class="dialog" role="alertdialog" aria-label="Reset all progress?" data-stop>
      <h3>Reset all progress?</h3><p>This deletes every score, streak and badge for the ${s.mode === 'junior' ? 'Junior' : 'Standard'} version. It can't be undone.</p>
      <div class="buttons"><button data-action="close-modal">Cancel</button><button class="destructive" data-action="reset">Reset</button></div></div></div>`;
  }
  return '';
}

// MARK: - Actions

const TIP_KEY = 'MathCal.cursorTipSeen';
function cursorTipSeen() {
  try { return localStorage.getItem(TIP_KEY) === '1'; } catch { return false; }
}

function insertAtCursor(g, tok) {
  g.tokens = [...g.tokens.slice(0, g.cursor), tok, ...g.tokens.slice(g.cursor)];
  g.cursor += 1;
  g.message = null;
  render();
}

function moveCursor(g, index) {
  const next = Math.max(0, Math.min(g.tokens.length, index));
  if (next !== g.tokens.length) {
    try { localStorage.setItem(TIP_KEY, '1'); } catch { /* not saved */ }
  }
  if (next === g.cursor) return;
  g.cursor = next;
  render();
}

function hintText(puzzle) {
  const solvable = perfectRightSides(puzzle);
  if (solvable.length === 0) {
    return "The hint finder couldn't find a 30-point equation for this date. Try using a number twice for 20 points!";
  }
  const names = solvable.map((s) => `${SLOT_NAMES[s].toLowerCase()} (${puzzle.label(s)})`);
  return `A 30-point equation exists with the ${listJoin(names)} on the right-hand side.`;
}

function check() {
  const g = state.game;
  const puzzle = store.puzzle(dateFromKey(g.key));
  const equation = new Equation(puzzle, g.rhs, g.tokens);
  const result = equation.check();
  if (result.kind === 'correct') {
    g.timer.pause();
    const seconds = g.timer.elapsed();
    const hadTrophy = store.weekSummary(puzzle.date).earnedTrophy;
    const outcome = store.submit(result.points, equation.text, puzzle, new Date());
    const week = store.weekSummary(puzzle.date);
    g.success = {
      points: result.points, outcome, equation: equation.text, seconds, week,
      wonTrophy: !hadTrophy && week.earnedTrophy,
      usage: equation.leftSlots.map((s) => ({ label: puzzle.label(s), count: equation.usage[s] })),
    };
    g.message = null;
    vibrate(30);
  } else {
    const text = result.kind === 'incorrect'
      ? `Not quite — the left side equals ${formatNumber(result.value)}, not ${puzzle.label(g.rhs)}.`
      : ERRORS[result.code];
    const left = store.recordFailure(puzzle);
    g.shake = true;
    vibrate([40, 60, 40]);
    if (left === 0) {
      g.timer.pause();
      g.message = `${text} That was your last try.`;
    } else {
      g.message = `${text} ${plural(left, 'try', 'tries')} left.`;
    }
  }
  render();
  g.shake = false;
}

app.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  // Clicks inside a sheet or dialog shouldn't reach the overlay behind it.
  const stop = event.target.closest('[data-stop]');
  if (stop && !stop.contains(target)) return;
  if (stop && target.classList.contains('overlay')) return;

  const action = target.dataset.action;
  const g = state.game;
  switch (action) {
    case 'choose':
      settings.choose(target.dataset.mode);
      state.game = null;
      go('#/today');
      break;
    case 'switch-version':
      settings.askAgain();
      render();
      window.scrollTo(0, 0);
      break;
    case 'month':
      state.monthOffset = Math.min(0, state.monthOffset + Number(target.dataset.delta));
      render();
      break;
    case 'ask-reset':
      state.modal = { kind: 'reset' };
      render();
      break;
    case 'reset':
      store.resetAll();
      state.modal = null;
      render();
      break;
    case 'close-modal':
      state.modal = null;
      render();
      break;
    case 'hint':
      state.modal = { kind: 'hint', text: hintText(store.puzzle(dateFromKey(g.key))) };
      render();
      break;
    case 'rhs': {
      const slot = Number(target.dataset.slot);
      if (g.rhs === slot) return;
      g.rhs = slot; g.tokens = []; g.cursor = 0; g.message = null;
      render();
      break;
    }
    case 'num': {
      const slot = Number(target.dataset.slot);
      const puzzle = store.puzzle(dateFromKey(g.key));
      insertAtCursor(g, num(slot, puzzle.value(slot)));
      break;
    }
    case 'key':
      insertAtCursor(g, KEY_TOKENS[target.dataset.key]);
      break;
    case 'backspace':
      Object.assign(g, deleteBefore(g.tokens, g.cursor));
      g.message = null;
      render();
      break;
    case 'clear':
      g.tokens = []; g.cursor = 0; g.message = null;
      render();
      break;
    case 'piece': {
      // Tapping the left half of a piece puts the cursor before it, the right half after it.
      const rect = target.getBoundingClientRect();
      const index = Number(target.dataset.index) + (event.clientX > rect.left + rect.width / 2 ? 1 : 0);
      moveCursor(g, index);
      break;
    }
    case 'cursor-end':
      moveCursor(g, g.tokens.length);
      break;
    case 'check':
      check();
      break;
    case 'close-success':
      if (!g?.success) return;
      // Clear the board and start a fresh clock.
      g.success = null;
      g.tokens = [];
      g.cursor = 0;
      g.timer.reset(!document.hidden);
      render();
      break;
  }
});

// Escape closes any open sheet or dialog.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (state.modal) { state.modal = null; render(); }
  else if (state.game?.success) app.querySelector('.done-button')?.click();
});

window.addEventListener('hashchange', () => {
  state.modal = null;
  render();
});

// The hidden timer only runs while the page is on screen; "today" rolls over at midnight.
document.addEventListener('visibilitychange', () => {
  const g = state.game;
  if (document.hidden) {
    g?.timer.pause();
    return;
  }
  const before = dateKey(state.today);
  state.today = new Date();
  if (g && !g.success && store && !store.isTurnOver(store.puzzle(dateFromKey(g.key)))) g.timer.start();
  if (dateKey(state.today) !== before) render();
});

function scheduleMidnight() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  setTimeout(() => {
    state.today = new Date();
    render();
    scheduleMidnight();
  }, midnight - now);
}

scheduleMidnight();
render();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
}
