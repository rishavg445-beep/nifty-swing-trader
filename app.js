/**
 * Swing Edge – Nifty / Sensex Swing Trading Web App
 * Pure client-side, GitHub Pages ready, no API keys.
 * Self-learning via localStorage performance tracking.
 */

const STORAGE_KEY = 'swing_edge_trades_v1';
const LEARNING_KEY = 'swing_edge_learning_v1';
const PROXY = 'https://proxy.cors.dev/';

// ---------- State ----------
let marketData = null;
let historical = { nifty: [], sensex: [] };
let learning = loadLearning();
let trades = loadTrades();

// ---------- DOM ----------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ---------- Init ----------
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  bindEvents();
  loadAllData();
  renderJournal();
  updateLearningStats();
  loadTradingView('NSE:NIFTY');
});

function bindEvents() {
  $('#btn-refresh').addEventListener('click', () => loadAllData(true));
  $('#btn-theme').addEventListener('click', toggleTheme);
  $('#btn-add-trade').addEventListener('click', () => openModal());
  $('#btn-cancel').addEventListener('click', closeModal);
  $('#trade-form').addEventListener('submit', saveTrade);
  $$('.tab').forEach(t => t.addEventListener('click', (e) => {
    $$('.tab').forEach(x => x.classList.remove('active'));
    e.target.classList.add('active');
    loadTradingView(e.target.dataset.symbol);
  }));
}

// ---------- Theme ----------
function initTheme() {
  const saved = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
  $('#btn-theme').textContent = saved === 'dark' ? '☾' : '☀';
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
  $('#btn-theme').textContent = next === 'dark' ? '☾' : '☀';
}

// ---------- Data Fetching ----------
async function loadAllData(force = false) {
  try {
    // 1. Live overview (no key)
    const overview = await fetch('https://downstox.com/api/india-markets/overview')
      .then(r => r.json())
      .catch(() => null);

    if (overview?.success) {
      marketData = overview;
      renderIndices(overview);
      renderDrivers(overview);
    }

    // 2. Historical for regime + signals (Yahoo via CORS proxy)
    await Promise.all([
      fetchYahooHistory('^NSEI', 'nifty'),
      fetchYahooHistory('^BSESN', 'sensex')
    ]);

    computeRegimeAndSignals();
  } catch (err) {
    console.warn('Data load error', err);
    $('#regime-value').textContent = 'Data unavailable';
    $('#regime-desc').textContent = 'Check connection or try refresh';
  }
}

async function fetchYahooHistory(symbol, key) {
  try {
    const url = `${PROXY}https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=6mo&interval=1d`;
    const res = await fetch(url);
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) return;

    const timestamps = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};
    const closes = quote.close || [];
    const highs = quote.high || [];
    const lows = quote.low || [];
    const opens = quote.open || [];

    historical[key] = timestamps.map((t, i) => ({
      date: new Date(t * 1000),
      open: opens[i],
      high: highs[i],
      low: lows[i],
      close: closes[i]
    })).filter(b => b.close != null);
  } catch (e) {
    console.warn('Yahoo history failed for', symbol, e);
  }
}

// ---------- Technical Calculations ----------
function ema(data, period) {
  if (data.length < period) return null;
  const k = 2 / (period + 1);
  let emaVal = data.slice(0, period).reduce((s, d) => s + d.close, 0) / period;
  for (let i = period; i < data.length; i++) {
    emaVal = data[i].close * k + emaVal * (1 - k);
  }
  return emaVal;
}

function rsi(data, period = 14) {
  if (data.length < period + 1) return null;
  let gains = 0, losses = 0;
  for (let i = data.length - period; i < data.length; i++) {
    const diff = data[i].close - data[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const avgGain = gains / period;
  const avgLoss = losses / period || 0.0001;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

function weeklyPivot(data) {
  // Approximate last complete week
  if (data.length < 5) return null;
  const week = data.slice(-5);
  const high = Math.max(...week.map(d => d.high));
  const low = Math.min(...week.map(d => d.low));
  const close = week[week.length - 1].close;
  const pp = (high + low + close) / 3;
  const r1 = (2 * pp) - low;
  const s1 = (2 * pp) - high;
  return { pp, r1, s1, high, low };
}

// ---------- Regime & Signals ----------
function computeRegimeAndSignals() {
  const nifty = historical.nifty;
  if (nifty.length < 50) {
    $('#regime-value').textContent = 'Insufficient data';
    return;
  }

  const price = nifty[nifty.length - 1].close;
  const ema20 = ema(nifty, 20);
  const ema50 = ema(nifty, 50);
  const ema200 = ema(nifty, 200) || ema(nifty, Math.min(100, nifty.length - 1));
  const rsi14 = rsi(nifty, 14);
  const pivot = weeklyPivot(nifty);

  // Regime
  let regime = 'neutral';
  let desc = '';
  if (price > ema50 && ema50 > (ema200 || ema50 * 0.98)) {
    regime = 'bull';
    desc = `Price above rising 50 & 200 EMA • Full size longs preferred`;
  } else if (price < ema50 && ema50 < (ema200 || ema50 * 1.02)) {
    regime = 'bear';
    desc = `Price below falling MAs • Prefer cash / selective shorts`;
  } else {
    regime = 'neutral';
    desc = `Mixed structure • Reduce size 50%`;
  }

  const card = $('#regime-card');
  card.className = `card regime-card regime-${regime}`;
  $('#regime-value').textContent = regime.toUpperCase();
  $('#regime-desc').textContent = desc;

  // Signals
  const signals = [];
  const confBoost = learning.setupConfidence || {};

  // 1. EMA Pullback
  if (regime !== 'bear' && ema20 && price <= ema20 * 1.008 && price >= ema20 * 0.992) {
    const conf = Math.min(92, 65 + (confBoost.ema_pullback || 0) + (rsi14 && rsi14 < 50 ? 10 : 0));
    signals.push({
      title: 'EMA Pullback – Nifty',
      type: 'bull',
      setup: 'ema_pullback',
      meta: `Near 20-EMA (${ema20.toFixed(0)}) • RSI ${rsi14 ? rsi14.toFixed(1) : '—'} • Regime ${regime}`,
      conf
    });
  }

  // 2. Weekly Pivot
  if (pivot && regime !== 'bear') {
    const distToPP = Math.abs(price - pivot.pp) / pivot.pp;
    if (distToPP < 0.008) {
      const conf = Math.min(88, 60 + (confBoost.weekly_pivot || 0));
      signals.push({
        title: 'Weekly Pivot Pullback',
        type: 'bull',
        setup: 'weekly_pivot',
        meta: `PP ${pivot.pp.toFixed(0)} • R1 ${pivot.r1.toFixed(0)} • S1 ${pivot.s1.toFixed(0)}`,
        conf
      });
    }
  }

  // 3. Over-extension warning
  if (rsi14 && rsi14 > 70 && regime === 'bull') {
    signals.push({
      title: 'Caution – RSI Overbought',
      type: 'bear',
      setup: 'other',
      meta: `RSI ${rsi14.toFixed(1)} • Wait for pullback to 20-EMA`,
      conf: 70
    });
  }

  // 4. Deep oversold in uptrend
  if (rsi14 && rsi14 < 35 && regime === 'bull') {
    signals.push({
      title: 'Oversold Bounce Candidate',
      type: 'bull',
      setup: 'ema_pullback',
      meta: `RSI ${rsi14.toFixed(1)} in bull regime – high probability swing long`,
      conf: Math.min(90, 75 + (confBoost.ema_pullback || 0))
    });
  }

  if (signals.length === 0) {
    signals.push({
      title: 'No high-quality setup right now',
      type: 'neutral',
      meta: 'Wait for pullback to 20-EMA or weekly pivot in the direction of regime',
      conf: 0
    });
  }

  renderSignals(signals);
}

function renderSignals(signals) {
  const list = $('#signals-list');
  list.innerHTML = signals.map(s => `
    <div class="signal ${s.type}">
      <div class="signal-title">${s.title}</div>
      <div class="signal-meta">${s.meta}</div>
      ${s.conf ? `<span class="signal-conf">Confidence ${s.conf}%</span>` : ''}
    </div>
  `).join('');
}

// ---------- Indices & Drivers ----------
function renderIndices(data) {
  const n = data.indices?.nse;
  const s = data.indices?.bse;
  const vix = data.extras?.find(e => e.name === 'India VIX');

  if (n) {
    $('#nifty-price').textContent = n.price.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    const chg = n.change;
    $('#nifty-change').textContent = `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}% (${n.changeAbs >= 0 ? '+' : ''}${n.changeAbs.toFixed(2)})`;
    $('#nifty-change').className = `index-change ${chg >= 0 ? 'up' : 'down'}`;
  }
  if (s) {
    $('#sensex-price').textContent = s.price.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    const chg = s.change;
    $('#sensex-change').textContent = `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`;
    $('#sensex-change').className = `index-change ${chg >= 0 ? 'up' : 'down'}`;
  }
  if (vix) {
    $('#vix-price').textContent = vix.price.toFixed(2);
  }
}

function renderDrivers(data) {
  const extras = data.extras || [];
  const sectors = (data.sectors || []).slice(0, 6);

  const items = [
    ...extras.filter(e => ['Crude Oil', 'USD/INR', 'India VIX', 'Gold', 'US 10Y'].includes(e.name)),
    ...sectors.map(s => ({ name: s.name, price: s.price, change: s.change }))
  ];

  $('#drivers-grid').innerHTML = items.map(d => {
    const chg = d.change ?? 0;
    return `
      <div class="driver">
        <span class="driver-name">${d.name}</span>
        <span class="driver-val">${typeof d.price === 'number' ? d.price.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : d.price}</span>
        <span class="driver-chg ${chg >= 0 ? 'up' : 'down'}">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</span>
      </div>
    `;
  }).join('');
}

// ---------- TradingView Widget ----------
function loadTradingView(symbol) {
  const container = document.getElementById('tv-chart');
  container.innerHTML = '<div class="tradingview-widget-container__widget"></div>';

  const script = document.createElement('script');
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    autosize: true,
    symbol: symbol,
    interval: 'D',
    timezone: 'Asia/Kolkata',
    theme: document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark',
    style: '1',
    locale: 'en',
    enable_publishing: false,
    hide_top_toolbar: false,
    hide_legend: false,
    save_image: false,
    calendar: false,
    hide_volume: false,
    support_host: 'https://www.tradingview.com'
  });
  container.appendChild(script);
}

// ---------- Journal & Self-Learning ----------
function loadTrades() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch { return []; }
}
function saveTrades() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trades));
}
function loadLearning() {
  try {
    return JSON.parse(localStorage.getItem(LEARNING_KEY) || '{"setupConfidence":{},"totalR":0,"wins":0,"losses":0}');
  } catch {
    return { setupConfidence: {}, totalR: 0, wins: 0, losses: 0 };
  }
}
function saveLearning() {
  localStorage.setItem(LEARNING_KEY, JSON.stringify(learning));
}

function openModal() {
  $('#modal').classList.remove('hidden');
}
function closeModal() {
  $('#modal').classList.add('hidden');
  $('#trade-form').reset();
}

function saveTrade(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const entry = parseFloat(fd.get('entry'));
  const stop = parseFloat(fd.get('stop'));
  const exit = parseFloat(fd.get('exit')) || null;
  let r = parseFloat(fd.get('r'));

  if (!r && exit && entry && stop) {
    const risk = Math.abs(entry - stop);
    r = risk > 0 ? (exit - entry) / risk * (fd.get('direction') === 'short' ? -1 : 1) : 0;
  }

  const trade = {
    id: Date.now(),
    symbol: fd.get('symbol'),
    setup: fd.get('setup'),
    direction: fd.get('direction'),
    entry, stop, exit, r: r || 0,
    outcome: fd.get('outcome'),
    notes: fd.get('notes'),
    date: new Date().toISOString()
  };

  trades.unshift(trade);
  saveTrades();

  // Self-learning update
  if (trade.outcome === 'win' || trade.outcome === 'loss' || trade.outcome === 'be') {
    updateLearning(trade);
  }

  renderJournal();
  updateLearningStats();
  closeModal();
}

function updateLearning(trade) {
  if (trade.outcome === 'win') {
    learning.wins = (learning.wins || 0) + 1;
    learning.totalR = (learning.totalR || 0) + (trade.r || 1);
    learning.setupConfidence[trade.setup] = (learning.setupConfidence[trade.setup] || 0) + 3;
  } else if (trade.outcome === 'loss') {
    learning.losses = (learning.losses || 0) + 1;
    learning.totalR = (learning.totalR || 0) + (trade.r || -1);
    learning.setupConfidence[trade.setup] = (learning.setupConfidence[trade.setup] || 0) - 4;
  }
  // Cap confidence adjustment
  Object.keys(learning.setupConfidence).forEach(k => {
    learning.setupConfidence[k] = Math.max(-15, Math.min(20, learning.setupConfidence[k]));
  });
  saveLearning();
  // Recompute signals with new confidence
  computeRegimeAndSignals();
}

function renderJournal() {
  const list = $('#journal-list');
  if (!trades.length) {
    list.innerHTML = '<div class="empty">No trades logged yet. Log your first swing trade to start self-learning.</div>';
    return;
  }
  list.innerHTML = trades.slice(0, 20).map(t => {
    const rClass = t.outcome === 'win' ? 'win' : t.outcome === 'loss' ? 'loss' : '';
    const rText = t.r ? (t.r > 0 ? `+${t.r.toFixed(1)}R` : `${t.r.toFixed(1)}R`) : t.outcome;
    return `
      <div class="trade-item">
        <div class="trade-info">
          <strong>${t.symbol}</strong> • ${t.setup.replace('_', ' ')} • ${t.direction}
          <div style="font-size:0.75rem;color:var(--muted)">${new Date(t.date).toLocaleDateString('en-IN')}</div>
        </div>
        <div class="trade-r ${rClass}">${rText}</div>
      </div>
    `;
  }).join('');
}

function updateLearningStats() {
  const closed = trades.filter(t => t.outcome === 'win' || t.outcome === 'loss' || t.outcome === 'be');
  const wins = closed.filter(t => t.outcome === 'win').length;
  const total = closed.length;
  const winrate = total ? ((wins / total) * 100).toFixed(0) + '%' : '—';
  const expectancy = total ? (learning.totalR / total).toFixed(2) : '—';

  $('#stat-winrate').textContent = winrate;
  $('#stat-expectancy').textContent = expectancy;
  $('#stat-trades').textContent = total;
}

// Auto-refresh every 5 min during market hours (rough)
setInterval(() => {
  const now = new Date();
  const istHour = (now.getUTCHours() + 5.5) % 24;
  if (istHour >= 9 && istHour < 16) loadAllData();
}, 5 * 60 * 1000);
