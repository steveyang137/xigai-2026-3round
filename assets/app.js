
(function() {
  const STORE_KEY = 'xi2026_r1_done_v1';
  let doneMap = {};
  try { doneMap = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) {}
  function saveDone() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(doneMap)); } catch (e) {}
  }

  const progEl = document.getElementById('progText');
  function updateProgress() {
    if (!progEl) return;
    const allIds = document.querySelectorAll('.qblock[data-qid]');
    const total = allIds.length || 53;
    let count = 0;
    Object.keys(doneMap).forEach(k => { if (doneMap[k]) count++; });
    progEl.textContent = `已掌握 ${count} / ${total}`;
  }

  function setQuestionDone(qid, val) {
    if (val) doneMap[qid] = 1; else delete doneMap[qid];
    saveDone();
    document.querySelectorAll(`[data-qid="${qid}"]`).forEach(el => {
      if (el.tagName !== 'INPUT') el.classList.toggle('done', !!val);
    });
    document.querySelectorAll(`input[data-qid="${qid}"]`).forEach(cb => {
      cb.checked = !!val;
    });
    updateProgress();
    applyFilters();
  }

  document.querySelectorAll('input[data-qid]').forEach(cb => {
    const qid = cb.dataset.qid;
    cb.checked = !!doneMap[qid];
    cb.addEventListener('change', () => setQuestionDone(qid, cb.checked));
  });
  document.querySelectorAll('[data-qid]').forEach(el => {
    if (el.tagName !== 'INPUT') el.classList.toggle('done', !!doneMap[el.dataset.qid]);
  });
  updateProgress();

  // Click-to-toggle mask boxes (答 2 default hidden)
  function setMaskState(box, hidden) {
    box.classList.toggle('is-hidden', hidden);
    box.setAttribute('aria-expanded', hidden ? 'false' : 'true');
    const lbl = box.dataset.label || '答案';
    const status = box.querySelector('.mask-status');
    if (status) status.textContent = hidden ? `点击显示${lbl}` : `点击隐藏${lbl}`;
  }

  document.querySelectorAll('.mask-box').forEach(box => {
    setMaskState(box, box.classList.contains('is-hidden'));
    box.addEventListener('click', (e) => {
      const sel = window.getSelection();
      if (sel && sel.toString().length > 0 && !e.target.closest('.mask-bar')) return;
      if (e.target.closest('a')) return;
      setMaskState(box, !box.classList.contains('is-hidden'));
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setMaskState(box, !box.classList.contains('is-hidden'));
      }
    });
  });

  // Collapsible 原文 / section toggles
  document.querySelectorAll('.yw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const wrap = btn.closest('.yw-wrap');
      const collapsed = wrap.classList.toggle('collapsed');
      const chev = btn.querySelector('.chev');
      if (chev) chev.textContent = collapsed ? '点击展开 ▸' : '收起 ▾';
    });
  });

  // Filtering + Search
  let onlyStar = false;
  let onlyUndone = false;
  let maskAns1 = false;
  let kw = '';

  const btnStar = document.getElementById('btnStar');
  const btnUndone = document.getElementById('btnUndone');
  const btnMaskA1 = document.getElementById('btnMaskA1');
  const btnShowAllA2 = document.getElementById('btnShowAllA2');
  const btnHideAllA2 = document.getElementById('btnHideAllA2');
  const btnToggleYW = document.getElementById('btnToggleYW');
  const searchInput = document.getElementById('searchInput');
  const emptyNote = document.getElementById('emptyNote');

  function applyFilters() {
    const qLower = kw.trim().toLowerCase();
    const isRound1 = !!document.querySelector('.qblock');
    const isMn = !!document.querySelector('.mn-card');
    let visibleTotal = 0;

    if (isRound1) {
      document.querySelectorAll('.chap-card').forEach(card => {
        let cardVisible = 0;
        card.querySelectorAll('.qblock').forEach(q => {
          const isStar = q.dataset.star === '1';
          const isDone = !!doneMap[q.dataset.qid];
          const matchKw = !qLower || q.textContent.toLowerCase().includes(qLower);
          const hide = (onlyStar && !isStar) || (onlyUndone && isDone) || !matchKw;
          q.classList.toggle('hidden-by-filter', hide);
          if (!hide) { cardVisible++; visibleTotal++; }
        });
        card.classList.toggle('hidden-by-filter', (onlyStar || onlyUndone || qLower) && cardVisible === 0);
      });
      document.querySelectorAll('.chk-item').forEach(item => {
        const isStar = item.dataset.star === '1';
        const isDone = !!doneMap[item.dataset.qid];
        const matchKw = !qLower || item.textContent.toLowerCase().includes(qLower);
        item.classList.toggle('hidden-by-filter', (onlyStar && !isStar) || (onlyUndone && isDone) || !matchKw);
      });
    } else if (isMn) {
      document.querySelectorAll('.mn-card').forEach(card => {
        const isStar = card.dataset.star === '1';
        const matchKw = !qLower || card.textContent.toLowerCase().includes(qLower);
        const hide = (onlyStar && !isStar) || !matchKw;
        card.classList.toggle('hidden-by-filter', hide);
        if (!hide) visibleTotal++;
      });
    } else {
      document.querySelectorAll('.chap-card').forEach(card => {
        let cardVisible = 0;
        card.querySelectorAll('.bd-block').forEach(blk => {
          const matchKw = !qLower || blk.textContent.toLowerCase().includes(qLower);
          blk.classList.toggle('hidden-by-filter', !matchKw);
          if (matchKw) { cardVisible++; visibleTotal++; }
        });
        card.classList.toggle('hidden-by-filter', qLower && cardVisible === 0);
      });
    }
    if (emptyNote) {
      const filtering = onlyStar || onlyUndone || !!qLower;
      emptyNote.style.display = (filtering && visibleTotal === 0) ? 'block' : 'none';
    }
  }

  if (btnStar) btnStar.addEventListener('click', () => {
    onlyStar = !onlyStar; btnStar.classList.toggle('active', onlyStar); applyFilters();
  });
  if (btnUndone) btnUndone.addEventListener('click', () => {
    onlyUndone = !onlyUndone; btnUndone.classList.toggle('active', onlyUndone); applyFilters();
  });
  if (btnShowAllA2) btnShowAllA2.addEventListener('click', () => {
    document.querySelectorAll('.mask-box[data-kind="a2"]').forEach(b => setMaskState(b, false));
  });
  if (btnHideAllA2) btnHideAllA2.addEventListener('click', () => {
    document.querySelectorAll('.mask-box[data-kind="a2"]').forEach(b => setMaskState(b, true));
  });
  const btnShowAllMn = document.getElementById('btnShowAllMn');
  const btnHideAllMn = document.getElementById('btnHideAllMn');
  if (btnShowAllMn) btnShowAllMn.addEventListener('click', () => {
    document.querySelectorAll('.mask-box[data-kind="mn"]').forEach(b => setMaskState(b, false));
  });
  if (btnHideAllMn) btnHideAllMn.addEventListener('click', () => {
    document.querySelectorAll('.mask-box[data-kind="mn"]').forEach(b => setMaskState(b, true));
  });
  const btnToggleMnNotes = document.getElementById('btnToggleMnNotes');
  if (btnToggleMnNotes) {
    let notesHidden = false;
    btnToggleMnNotes.addEventListener('click', () => {
      notesHidden = !notesHidden;
      document.body.classList.toggle('hide-mn-notes', notesHidden);
      btnToggleMnNotes.classList.toggle('active', notesHidden);
      btnToggleMnNotes.textContent = notesHidden ? '显示口诀备注' : '隐藏口诀备注';
    });
  }
  if (btnMaskA1) btnMaskA1.addEventListener('click', () => {
    maskAns1 = !maskAns1;
    btnMaskA1.classList.toggle('active', maskAns1);
    btnMaskA1.textContent = maskAns1 ? '显示全部答 1' : '遮住答 1 自测';
    document.querySelectorAll('.mask-box[data-kind="a1"]').forEach(b => setMaskState(b, maskAns1));
  });
  if (btnToggleYW) {
    let ywCollapsed = false;
    btnToggleYW.addEventListener('click', () => {
      ywCollapsed = !ywCollapsed;
      btnToggleYW.classList.toggle('active', ywCollapsed);
      btnToggleYW.textContent = ywCollapsed ? '展开原文' : '收起原文';
      document.querySelectorAll('.yw-wrap').forEach(wrap => {
        wrap.classList.toggle('collapsed', ywCollapsed);
        const chev = wrap.querySelector('.chev');
        if (chev) chev.textContent = ywCollapsed ? '点击展开 ▸' : '收起 ▾';
      });
    });
  }
  if (searchInput) {
    let timer = null;
    searchInput.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { kw = searchInput.value; applyFilters(); }, 100);
    });
  }
  const THEME_KEY = 'xi2026_theme_v1';
  const btnTheme = document.getElementById('btnTheme');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    if (btnTheme) btnTheme.textContent = (t === 'dark') ? '☀️ 白天' : '🌙 黑夜';
  }
  const initTheme = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(initTheme);
  if (btnTheme) {
    btnTheme.addEventListener('click', () => {
      const next = (document.documentElement.getAttribute('data-theme') === 'dark') ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    });
  }

  document.getElementById('btnTop').addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
