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
  window.addEventListener('resize', () => setDepth(currentDepth));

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
      actions.appendChild(button('Bugünün sonucunu gör', 'btn-lamp', () => showResult({ ...today, day, practice: false }, false)));
    } else {
      actions.appendChild(button('Bugünün dalışına başla', 'btn-lamp', () => startDive(false)));
    }
    actions.appendChild(button('Serbest dalış', 'btn-glass', () => startDive(true)));

    $('tierList').innerHTML = D.TIERS.map(
      (t) => `<li><i style="background:${t.color}"></i><span>${t.name}</span><b>${fmt(t.points * D.METERS_PER_POINT)} m</b></li>`,
    ).join('');
    setDepth(0);
    show('screenHome');
  }

  function button(label, cls, onClick) {
    const b = document.createElement('button');
    b.className = 'btn ' + cls;
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  // ---------- Oyun ----------
  let game = null;

  function startDive(practice) {
    game = {
      practice,
      day: D.dayNumber(),
      ids: practice ? D.randomPromptIds() : D.dailyPromptIds(),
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
    verdict.style.setProperty('--tier', info.color);
    $('verdictTier').textContent = v.tier < 0 ? (text ? 'Bu cevap listede yok' : 'Süre doldu') : info.name;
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
    const result = { results: game.results, depth, day: game.day, practice: game.practice };
    if (!game.practice) {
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
    $('resultLabel').textContent = result.practice ? 'Serbest dalış' : `Dalış #${result.day}`;
    $('resultZone').textContent = D.zoneForDepth(result.depth);
    $('resultStrip').textContent = result.results.map((r) => D.tierInfo(r.tier).emoji).join(' ');
    $('toast').hidden = true;
    $('log').innerHTML = result.results
      .map((r) => {
        const info = D.tierInfo(r.tier);
        const status = r.tier < 0 ? (r.answer ? 'listede yok' : 'süre doldu') : info.name;
        return `<li style="--tier:${info.color}">
          <span class="q">${escapeHtml(D.PROMPTS[r.promptId].q)}</span>
          <span class="m">+${fmt(r.meters)} m</span>
          <span class="a">${escapeHtml(r.answer || '—')}<em>${status}</em></span>
          <span class="hint">Dipsiz çukurdan örnekler: ${D.rareExamples(r.promptId).join(', ')}</span>
        </li>`;
      })
      .join('');
    setDepth(result.depth);
    show('screenResult');
    countUp($('resultDepth'), result.depth, animate && !reduceMotion);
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
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && game && game.answered && document.activeElement !== $('next')) next();
  });

  buildGauge();
  startSnow();
  renderHome();
})();
