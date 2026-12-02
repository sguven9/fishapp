(function () {
  const D = window.Dalis;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => n.toLocaleString('tr-TR');
  const STORAGE_KEY = 'derin-dalis/v1';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Kayıt ----------
  const EMPTY = { streak: 0, best: 0, lastDay: null, history: {} };
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...EMPTY, ...JSON.parse(raw) } : { ...EMPTY };
    } catch {
      return { ...EMPTY };
    }
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch {
      /* Kaydedilemezse oyun yine çalışır. */
    }
  }
  let stats = load();

  // ---------- Derinlik: su sütunu + cetvel ----------
  function buildGauge() {
    const scale = $('gaugeScale');
    for (let m = 0; m <= D.MAX_DEPTH; m += 500) {
      const t = document.createElement('div');
      t.className = 'tick' + (m % 1000 === 0 ? ' major' : '');
      t.style.top = (m / D.MAX_DEPTH) * 100 + '%';
      if (m % 1000 === 0) t.innerHTML = `<span>${m === 0 ? '0' : m / 1000 + ' km'}</span>`;
      scale.appendChild(t);
    }
  }

  function setDepth(meters) {
    const f = Math.min(1, meters / D.MAX_DEPTH);
    const col = $('seaColumn');
    const travel = col.offsetHeight - window.innerHeight;
    col.style.transform = `translateY(${-f * travel}px)`;
    $('sub').style.top = `calc(9% + ${f * 84}%)`;
    $('subDepth').textContent = fmt(meters) + ' m';
    document.querySelector('meta[name="theme-color"]').content = f < 0.15 ? '#2BA9C7' : f < 0.5 ? '#0B3B5C' : '#04121F';
    currentDepth = meters;
  }
  let currentDepth = 0;
  window.addEventListener('resize', () => {
    setDepth(currentDepth);
    if (lastResult && !$('screenResult').hidden) drawChart(lastResult.results);
  });

  // ---------- Deniz karı ----------
  function startSnow() {
    const c = $('snow');
    const ctx = c.getContext('2d');
    let w, h, flakes;
    function size() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = w * dpr;
      c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = Array.from({ length: Math.round((w * h) / 9000) }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.6 + 0.4,
        v: Math.random() * 0.25 + 0.08,
        p: Math.random() * Math.PI * 2,
      }));
    }
    size();
    window.addEventListener('resize', size);
    if (reduceMotion) return;
    function frame() {
      ctx.clearRect(0, 0, w, h);
      const depthF = Math.min(1, currentDepth / D.MAX_DEPTH);
      const alpha = 0.25 + depthF * 0.45;
      ctx.fillStyle = `rgba(225, 248, 255, ${alpha})`;
      for (const f of flakes) {
        f.y -= f.v * (1 + depthF);
        f.p += 0.01;
        if (f.y < -4) { f.y = h + 4; f.x = Math.random() * w; }
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(f.p) * 6, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ---------- Ekranlar ----------
  function show(id) {
    ['screenHome', 'screenGame', 'screenResult'].forEach((s) => ($(s).hidden = s !== id));
    window.scrollTo(0, 0);
  }

  function shownStreak() {
    return stats.lastDay !== null && stats.lastDay < D.dayNumber() - 1 ? 0 : stats.streak;
  }

  function renderHome() {
    const day = D.dayNumber();
    const today = stats.history[D.todayKey()];
    $('homeMeta').innerHTML =
      `<span>Dalış <b>#${day}</b></span>` +
      `<span>Seri <b>${shownStreak()} gün</b></span>` +
      `<span>Rekor <b>${fmt(stats.best)} m</b></span>`;

    const actions = $('homeActions');
    actions.innerHTML = '';
    if (today) {
      const done = document.createElement('div');
      done.className = 'today-done';
      done.innerHTML = `<p>Bugünkü dalışın</p><strong>${fmt(today.depth)} m</strong><p>${D.zoneForDepth(today.depth)}. Yeni sorular gece yarısı geliyor.</p>`;
      actions.appendChild(done);
      actions.appendChild(button('Bugünün sonucunu gör', 'btn-lamp', () => showResult({ ...today, day, mode: 'daily' }, false)));
    } else {
      actions.appendChild(button('Bugünün dalışına başla', 'btn-lamp', () => startDive('daily')));
    }
    actions.appendChild(button('Serbest dalış', 'btn-glass', () => startDive('free')));

    $('tierList').innerHTML = tierRows();
    $('homeCountdown').hidden = !today;
    renderArchive();
    setDepth(0);
    show('screenHome');
  }

  function tierRows() {
    return D.TIERS.map(
      (t) => `<li><i style="background:${t.color}"></i><span>${t.name}</span><b>${fmt(t.points * D.METERS_PER_POINT)} m</b></li>`,
    ).join('');
  }

  function renderArchive() {
    const today = D.dayNumber();
    const grid = $('archiveGrid');
    grid.innerHTML = '';
    const archive = stats.archive || {};
    for (let day = today - 1; day >= 1; day--) {
      const date = D.dateForDay(day);
      const done = archive[day] ?? stats.history[D.todayKey(date)]?.depth;
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.className = 'archive-day' + (done !== undefined ? ' done' : '');
      b.innerHTML = `<b>#${day}</b><span>${date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span><em>${done !== undefined ? fmt(done) + ' m' : 'Oyna'}</em>`;
      b.addEventListener('click', () => startDive('archive', day));
      li.appendChild(b);
      grid.appendChild(li);
    }
    if (!grid.children.length) grid.innerHTML = '<li class="small">Henüz geçmiş dalış yok.</li>';
  }

  function untilMidnight() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const s = Math.max(0, Math.floor((next - now) / 1000));
    const p = (n) => String(n).padStart(2, '0');
    return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  }
  function updateCountdowns() {
    const text = `Sonraki dalış <b>${untilMidnight()}</b> sonra`;
    if (!$('homeCountdown').hidden) $('homeCountdown').innerHTML = text;
    $('resultCountdown').innerHTML = text;
  }
  setInterval(updateCountdowns, 1000);

  function button(label, cls, onClick) {
    const b = document.createElement('button');
    b.className = 'btn ' + cls;
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  // ---------- Oyun ----------
  let game = null;

  function startDive(mode, day = D.dayNumber()) {
    game = {
      mode,
      day,
      ids: mode === 'free' ? D.randomPromptIds() : D.dailyPromptIds(day),
      index: 0,
      results: [],
      timer: null,
      deadline: 0,
      answered: false,
    };
    $('pips').innerHTML = game.ids.map(() => '<li></li>').join('');
    setDepth(0);
    show('screenGame');
    askQuestion();
  }

  function depthSoFar() {
    return game.results.reduce((s, r) => s + r.meters, 0);
  }

  function askQuestion() {
    const id = game.ids[game.index];
    game.answered = false;
    const prompt = $('prompt');
    prompt.textContent = D.PROMPTS[id].q;
    prompt.classList.remove('enter');
    void prompt.offsetWidth;
    prompt.classList.add('enter');
    $('qCount').textContent = `${game.index + 1} / ${game.ids.length}`;
    [...$('pips').children].forEach((li, i) => {
      li.classList.toggle('current', i === game.index);
      const r = game.results[i];
      li.style.background = r ? D.tierInfo(r.tier).color : '';
    });

    $('verdict').hidden = true;
    $('answerForm').hidden = false;
    const input = $('answer');
    input.value = '';
    $('dive').disabled = true;
    input.focus();

    game.deadline = performance.now() + D.SECONDS_PER_QUESTION * 1000;
    clearInterval(game.timer);
    tick();
    game.timer = setInterval(tick, 100);
  }

  function tick() {
    const left = Math.max(0, game.deadline - performance.now());
    const total = D.SECONDS_PER_QUESTION * 1000;
    $('timerFill').style.transform = `scaleX(${left / total})`;
    $('timerText').textContent = Math.ceil(left / 1000);
    const timer = document.querySelector('.timer');
    timer.classList.toggle('urgent', left <= 5000);
    timer.classList.toggle('low', left / total < 0.12);
    if (left <= 0) submit();
  }

  function submit() {
    if (!game || game.answered) return;
    game.answered = true;
    clearInterval(game.timer);
    const id = game.ids[game.index];
    const text = $('answer').value.trim();
    const v = D.judge(id, text);
    game.results.push({ promptId: id, answer: text, ...v });

    const info = D.tierInfo(v.tier);
    const verdict = $('verdict');
    verdict.style.setProperty('--tier', v.tier < 0 ? '#FF6B5B' : info.color);
    $('verdictTier').textContent = v.tier < 0 ? (text ? 'Böyle bir şey yok' : 'Süre doldu') : info.name;
    $('verdictMeters').textContent = `+${fmt(v.meters)} m`;
    const showLabel = v.label && D.normalize(v.label) !== D.normalize(text);
    $('verdictAnswer').textContent = text ? `“${text}”${showLabel ? ` olarak sayıldı: ${v.label}` : ''}` : 'Cevap yazılmadı.';
    $('next').textContent = game.index + 1 < game.ids.length ? 'Sonraki soru' : 'Dalışı bitir';
    $('answerForm').hidden = true;
    verdict.hidden = false;
    $('next').focus();

    const li = $('pips').children[game.index];
    li.style.background = info.color;
    setDepth(depthSoFar());
  }

  function next() {
    if (!game || !game.answered) return;
    if (game.index + 1 >= game.ids.length) return finish();
    game.index += 1;
    askQuestion();
  }

  function finish() {
    const depth = depthSoFar();
    const result = { results: game.results, depth, day: game.day, mode: game.mode };
    if (game.mode === 'archive') {
      stats.archive = { ...(stats.archive || {}), [game.day]: Math.max(depth, (stats.archive || {})[game.day] || 0) };
    }
    if (game.mode === 'daily') {
      const already = stats.lastDay === game.day;
      stats.streak = already ? stats.streak : stats.lastDay === game.day - 1 ? stats.streak + 1 : 1;
      stats.lastDay = game.day;
      stats.history[D.todayKey()] = { depth, results: game.results };
    }
    stats.best = Math.max(stats.best, depth);
    save();
    game = null;
    showResult(result, true);
  }

  // ---------- Sonuç ----------
  let lastResult = null;

  function showResult(result, animate) {
    lastResult = result;
    $('resultLabel').textContent =
      result.mode === 'free' ? 'Serbest dalış' : result.mode === 'archive' ? `Dalış #${result.day}, arşivden` : `Dalış #${result.day} tamamlandı`;
    $('resultZone').textContent = D.zoneForDepth(result.depth);
    $('resultStrip').textContent = result.results.map((r) => D.tierInfo(r.tier).emoji).join(' ');
    $('toast').hidden = true;
    $('log').innerHTML = result.results
      .map((r) => {
        const info = D.tierInfo(r.tier);
        const status = r.tier < 0 ? (r.answer ? 'böyle bir şey yok' : 'süre doldu') : info.name;
        return `<li style="--tier:${info.color}">
          <span class="q">${escapeHtml(D.PROMPTS[r.promptId].q)}</span>
          <span class="m">+${fmt(r.meters)} m</span>
          <span class="a">${escapeHtml(r.answer || '—')}<em>${status}</em></span>
          <span class="hint">Dipsiz çukurdan örnekler: ${D.rareExamples(r.promptId).join(', ')}</span>
        </li>`;
      })
      .join('');
    renderLogbook();
    $('tierList2').innerHTML = tierRows();
    updateCountdowns();
    setDepth(result.depth);
    show('screenResult');
    drawChart(result.results);
    countUp($('resultDepth'), result.depth, animate && !reduceMotion);
  }

  function renderLogbook() {
    const days = Object.values(stats.history);
    const played = days.length;
    const avg = played ? Math.round(days.reduce((s, d) => s + d.depth, 0) / played) : 0;
    const best = days.reduce((m, d) => Math.max(m, d.depth), 0);
    const items = [
      ['Seri', `${shownStreak()} gün`],
      ['Oynanan', fmt(played)],
      ['Ortalama', `${fmt(avg)} m`],
      ['En iyi', `${fmt(best)} m`],
    ];
    $('logbook').innerHTML = items.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }

  // Dalış kaydı: her soru bir ip, ucundaki işaret cevabın derinliği.
  function drawChart(results) {
    const svgEl = $('chart');
    const W = Math.max(280, Math.round(svgEl.parentElement.clientWidth || 560));
    const H = W < 420 ? 300 : 330;
    svgEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const top = 34, bottom = H - 40, left = 66, right = W - 18;
    const max = D.TIERS[D.TIERS.length - 1].points * D.METERS_PER_POINT;
    const y = (m) => top + (m / max) * (bottom - top);
    const step = (right - left) / results.length;
    let svg = `<defs><radialGradient id="glow"><stop offset="0" stop-color="#FFF7D6" stop-opacity=".9"/><stop offset="1" stop-color="#FFF7D6" stop-opacity="0"/></radialGradient></defs>`;
    let wave = `M${left} ${top} q 14 -8 28 0`;
    for (let x = left + 28; x < right; x += 28) wave += ' t 28 0';
    svg += `<path d="${wave}" class="wave"/>`;
    for (let m = 0; m <= max; m += 250) {
      svg += `<line x1="${left}" x2="${right}" y1="${y(m)}" y2="${y(m)}" class="grid"/>`;
      svg += `<text x="${left - 10}" y="${y(m) + 4}" class="axis" text-anchor="end">${m === 0 ? '0' : fmt(m) + ' m'}</text>`;
    }
    results.forEach((r, i) => {
      const cx = left + step * (i + 0.5);
      const info = D.tierInfo(r.tier);
      svg += `<text x="${cx}" y="${bottom + 30}" class="axis" text-anchor="middle">${i + 1}</text>`;
      if (r.tier < 0) {
        svg += `<circle cx="${cx}" cy="${top}" r="9" class="miss"/>`;
        return;
      }
      const cy = y(r.meters);
      svg += `<line x1="${cx}" x2="${cx}" y1="${top}" y2="${cy}" class="line" style="stroke:${info.color}"/>`;
      if (r.tier >= 4) svg += `<circle cx="${cx}" cy="${cy}" r="26" fill="url(#glow)" opacity=".5"/>`;
      svg += `<circle cx="${cx}" cy="${cy}" r="10" fill="${info.color}"/>`;
      svg += `<text x="${cx}" y="${cy - 16}" class="mark" text-anchor="middle">${info.emoji}</text>`;
    });
    svgEl.innerHTML = svg;
  }

  function countUp(el, target, animate) {
    if (!animate) { el.textContent = fmt(target); return; }
    const start = performance.now();
    const dur = 1600;
    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  async function share() {
    if (!lastResult) return;
    const text = D.shareText(lastResult) + '\n' + location.href.split('#')[0];
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast('Sonuç panoya kopyalandı.');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      toast('Kopyalanamadı. Sonucu elle seçip kopyalayabilirsin.');
    }
  }

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  // ---------- Bağlantılar ----------
  $('answerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if ($('answer').value.trim()) submit();
  });
  $('answer').addEventListener('input', (e) => ($('dive').disabled = !e.target.value.trim()));
  $('next').addEventListener('click', next);
  $('quit').addEventListener('click', () => {
    if (game) clearInterval(game.timer);
    game = null;
    renderHome();
  });
  $('share').addEventListener('click', share);
  $('home').addEventListener('click', renderHome);
  $('again').addEventListener('click', () => startDive('free'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && game && game.answered && document.activeElement !== $('next')) next();
  });

  buildGauge();
  startSnow();
  renderHome();
})();
