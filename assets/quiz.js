// Standalone offline quiz engine for 2026 习思想概论 四套模拟卷 (260 objective questions)
(function() {
  const DATA = window.QUIZ_DATA || [];
  const STORE_KEY = 'xi2026_quiz_v1';

  // State shape: { answers: { [qid]: ['A'] }, submitted: { [qid]: true }, stars: { [qid]: true }, mode: 'practice'|'exam', examGraded: { [pid]: true } }
  let state = { answers: {}, submitted: {}, stars: {}, mode: 'practice', examGraded: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      state = Object.assign(state, saved);
    }
  } catch (e) {}

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  let curPaper = 'p1';       // 'p1'|'p2'|'p3'|'p4'|'all'
  let curType = 'all';       // 'all'|'single'|'multi'|'judge'
  let curFilter = 'all';     // 'all'|'wrong'|'unanswered'|'star'
  let skipExtra = false;     // skip 第15/16章非考 & 超纲/干扰
  let searchKw = '';

  const ptsOf = (t) => (t === 'multi' ? 1.0 : 0.5);
  const typeName = (t) => ({ single: '单选', multi: '多选', judge: '判断' }[t]);
  const ansText = (q) => q.type === 'judge'
    ? (q.ans[0] === 'T' ? '正确（✓）' : '错误（×）')
    : q.ans.join('');

  function isCorrect(q, picked) {
    if (!picked || picked.length === 0) return false;
    const a = q.ans.slice().sort().join(',');
    const p = picked.slice().sort().join(',');
    return a === p;
  }

  function isRevealed(q) {
    if (state.mode === 'exam') {
      return !!state.examGraded[q.pid];
    }
    return !!state.submitted[q.id];
  }

  function filteredQuestions() {
    const kw = searchKw.trim().toLowerCase();
    return DATA.filter(q => {
      if (curPaper !== 'all' && q.pid !== curPaper) return false;
      if (curType !== 'all' && q.type !== curType) return false;
      if (skipExtra && q.tag) return false;
      if (curFilter === 'wrong') {
        if (!state.submitted[q.id] || isCorrect(q, state.answers[q.id])) return false;
      } else if (curFilter === 'unanswered') {
        if (state.answers[q.id] && state.answers[q.id].length > 0 && state.submitted[q.id]) return false;
      } else if (curFilter === 'star') {
        if (!state.stars[q.id]) return false;
      }
      if (kw) {
        const hay = (q.stem + ' ' + (q.options || []).join(' ') + ' ' + q.exp).toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }

  function paperStats(pid) {
    const list = pid === 'all' ? DATA : DATA.filter(q => q.pid === pid);
    let done = 0, correct = 0, wrong = 0, score = 0, maxScore = 0;
    let sScore = 0, mScore = 0, jScore = 0;
    list.forEach(q => {
      const p = ptsOf(q.type);
      maxScore += p;
      const ans = state.answers[q.id];
      const graded = state.mode === 'exam' ? !!state.examGraded[q.pid] : !!state.submitted[q.id];
      if (ans && ans.length > 0 && (state.mode === 'exam' || state.submitted[q.id])) {
        done++;
      }
      if (graded && ans && ans.length > 0) {
        if (isCorrect(q, ans)) {
          correct++;
          score += p;
          if (q.type === 'single') sScore += p;
          else if (q.type === 'multi') mScore += p;
          else jScore += p;
        } else {
          wrong++;
        }
      }
    });
    return { total: list.length, done, correct, wrong, score, maxScore, sScore, mScore, jScore };
  }

  const elList = document.getElementById('quizList');
  const elSheet = document.getElementById('quizSheet');
  const elScore = document.getElementById('quizScoreBar');
  const elExamResult = document.getElementById('examResult');
  const elEmpty = document.getElementById('quizEmpty');

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderScoreBar() {
    const st = paperStats(curPaper);
    const allSt = paperStats('all');
    const gradedCnt = st.correct + st.wrong;
    const acc = gradedCnt ? Math.round((st.correct / gradedCnt) * 100) : 0;
    const scorePart = (curPaper !== 'all')
      ? `<span class="qstat accent">客观题得分 <strong>${st.score.toFixed(1)}</strong> / ${st.maxScore.toFixed(0)}</span>`
      : `<span class="qstat accent">累计得分 <strong>${allSt.score.toFixed(1)}</strong> / ${allSt.maxScore.toFixed(0)}</span>`;
    elScore.innerHTML =
      `<span class="qstat">已做 <strong>${st.done}</strong> / ${st.total}</span>` +
      `<span class="qstat ok">答对 <strong>${st.correct}</strong></span>` +
      `<span class="qstat bad">错题 <strong>${st.wrong}</strong></span>` +
      `<span class="qstat">正确率 <strong>${acc}%</strong></span>` +
      scorePart;

    // Exam mode grade banner
    if (state.mode === 'exam' && curPaper !== 'all') {
      if (state.examGraded[curPaper]) {
        elExamResult.style.display = 'block';
        elExamResult.innerHTML =
          `<strong>已交卷！本卷客观题得分：${st.score.toFixed(1)} / 40.0 分</strong>　` +
          `单选 ${st.sScore.toFixed(1)}/15 · 多选 ${st.mScore.toFixed(1)}/15 · 判断 ${st.jScore.toFixed(1)}/10 · ` +
          `答对 ${st.correct}/${st.total} 题（正确率 ${acc}%）` +
          ` <button type="button" class="btn" id="btnReExam" style="margin-left:8px;">重考本卷</button>`;
        document.getElementById('btnReExam').addEventListener('click', () => {
          resetPaper(curPaper);
        });
      } else {
        elExamResult.style.display = 'block';
        elExamResult.innerHTML =
          `模考模式进行中（已答 <strong>${st.done}</strong> / ${st.total} 题，答案暂不显示）` +
          ` <button type="button" class="btn active" id="btnSubmitExam" style="margin-left:8px;">交卷打分</button>`;
        document.getElementById('btnSubmitExam').addEventListener('click', () => {
          state.examGraded[curPaper] = true;
          DATA.filter(q => q.pid === curPaper).forEach(q => {
            if (state.answers[q.id] && state.answers[q.id].length > 0) {
              state.submitted[q.id] = true;
            }
          });
          save();
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      }
    } else {
      elExamResult.style.display = 'none';
    }
  }

  function renderSheet(list) {
    if (!elSheet) return;
    if (list.length === 0) { elSheet.innerHTML = ''; return; }
    elSheet.innerHTML = list.map((q, idx) => {
      const ans = state.answers[q.id];
      const rev = isRevealed(q);
      let cls = 'qdot';
      if (rev && ans && ans.length > 0) {
        cls += isCorrect(q, ans) ? ' ok' : ' bad';
      } else if (ans && ans.length > 0) {
        cls += ' picked';
      }
      return `<a class="${cls}" href="#card_${q.id}" title="${esc(q.pname + ' ' + typeName(q.type) + q.no)}">${idx + 1}</a>`;
    }).join('');
  }

  function render() {
    renderScoreBar();
    const list = filteredQuestions();
    renderSheet(list);

    if (list.length === 0) {
      elList.innerHTML = '';
      elEmpty.style.display = 'block';
      return;
    }
    elEmpty.style.display = 'none';

    const html = list.map((q, idx) => {
      const picked = state.answers[q.id] || [];
      const rev = isRevealed(q);
      const ok = rev && isCorrect(q, picked);
      const bad = rev && picked.length > 0 && !ok;
      const starred = !!state.stars[q.id];
      const tagHtml = q.tag ? `<span class="qtag-warn">${esc(q.tag)}</span>` : '';

      let optsHtml = '';
      if (q.type === 'judge') {
        optsHtml = ['T', 'F'].map(code => {
          const label = code === 'T' ? '✓ 正确' : '× 错误';
          const isPicked = picked.includes(code);
          const isAns = q.ans.includes(code);
          let cls = 'qopt';
          if (rev) {
            if (isAns) cls += ' is-correct';
            else if (isPicked && !isAns) cls += ' is-wrong';
          } else if (isPicked) {
            cls += ' is-picked';
          }
          return `<button type="button" class="${cls}" data-qid="${q.id}" data-opt="${code}">${label}</button>`;
        }).join('');
      } else {
        optsHtml = q.options.map(opt => {
          const letter = opt.trim().charAt(0);
          const isPicked = picked.includes(letter);
          const isAns = q.ans.includes(letter);
          let cls = 'qopt';
          if (rev) {
            if (isAns) cls += ' is-correct';
            else if (isPicked && !isAns) cls += ' is-wrong';
          } else if (isPicked) {
            cls += ' is-picked';
          }
          return `<button type="button" class="${cls}" data-qid="${q.id}" data-opt="${letter}">${esc(opt)}</button>`;
        }).join('');
      }

      const submitBtn = (state.mode === 'practice' && q.type === 'multi' && !rev)
        ? `<button type="button" class="btn active qsubmit" data-qid="${q.id}" ${picked.length === 0 ? 'disabled' : ''}>提交多选答案</button>`
        : '';

      const expHtml = rev
        ? `<div class="qexp ${ok ? 'ok' : (bad ? 'bad' : '')}">` +
          `<div><strong>${ok ? '✅ 回答正确' : (picked.length ? '❌ 回答错误' : '参考答案')}</strong>` +
          `　正确答案：<strong>${esc(ansText(q))}</strong>` +
          `${picked.length ? `　｜你的选择：<strong>${esc(q.type === 'judge' ? (picked[0] === 'T' ? '✓' : '×') : picked.slice().sort().join(''))}</strong>` : ''}</div>` +
          `<div class="qexp-body">${esc(q.exp)}</div>` +
          `</div>`
        : '';

      const redoBtn = (state.mode === 'practice' && rev)
        ? `<button type="button" class="qact" data-redo="${q.id}">重做此题</button>`
        : '';

      return (
        `<article class="qcard ${ok ? 'card-ok' : (bad ? 'card-bad' : '')}" id="card_${q.id}">` +
        `<div class="qcard-head">` +
        `<div class="qcard-meta">` +
        `<span class="qbadge-paper">${esc(q.pname)}</span>` +
        `<span class="qbadge-type t-${q.type}">${typeName(q.type)} ${q.no}</span>` +
        `<span class="qpts">${ptsOf(q.type)} 分</span>` +
        tagHtml +
        `</div>` +
        `<div class="qcard-acts">${redoBtn}` +
        `<button type="button" class="qact ${starred ? 'starred' : ''}" data-star="${q.id}" title="收藏此题">${starred ? '★ 已收藏' : '☆ 收藏'}</button>` +
        `</div></div>` +
        `<div class="qstem">${idx + 1}. ${esc(q.stem)}</div>` +
        `<div class="qopts ${q.type === 'judge' ? 'judge-row' : ''}">${optsHtml}</div>` +
        submitBtn +
        expHtml +
        `</article>`
      );
    }).join('');

    elList.innerHTML = html;

    // Bind option clicks
    elList.querySelectorAll('.qopt').forEach(btn => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.qid;
        const opt = btn.dataset.opt;
        const q = DATA.find(x => x.id === qid);
        if (!q || isRevealed(q)) return;

        if (q.type === 'multi') {
          const cur = (state.answers[qid] || []).slice();
          const i = cur.indexOf(opt);
          if (i >= 0) cur.splice(i, 1); else cur.push(opt);
          state.answers[qid] = cur.sort();
        } else {
          state.answers[qid] = [opt];
          if (state.mode === 'practice') {
            state.submitted[qid] = true;
          }
        }
        save();
        render();
      });
    });

    elList.querySelectorAll('.qsubmit').forEach(btn => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.qid;
        if ((state.answers[qid] || []).length === 0) return;
        state.submitted[qid] = true;
        save();
        render();
      });
    });

    elList.querySelectorAll('[data-redo]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.redo;
        delete state.answers[qid];
        delete state.submitted[qid];
        save();
        render();
      });
    });

    elList.querySelectorAll('[data-star]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.star;
        if (state.stars[qid]) delete state.stars[qid]; else state.stars[qid] = true;
        save();
        render();
      });
    });
  }

  function resetPaper(pid) {
    DATA.forEach(q => {
      if (pid === 'all' || q.pid === pid) {
        delete state.answers[q.id];
        delete state.submitted[q.id];
      }
    });
    if (pid === 'all') state.examGraded = {};
    else delete state.examGraded[pid];
    save();
    render();
  }

  // Bind control buttons
  document.querySelectorAll('[data-paper]').forEach(btn => {
    btn.addEventListener('click', () => {
      curPaper = btn.dataset.paper;
      document.querySelectorAll('[data-paper]').forEach(b => b.classList.toggle('active', b === btn));
      render();
    });
  });
  document.querySelectorAll('[data-qtype]').forEach(btn => {
    btn.addEventListener('click', () => {
      curType = btn.dataset.qtype;
      document.querySelectorAll('[data-qtype]').forEach(b => b.classList.toggle('active', b === btn));
      render();
    });
  });
  document.querySelectorAll('[data-qfilter]').forEach(btn => {
    btn.addEventListener('click', () => {
      curFilter = btn.dataset.qfilter;
      document.querySelectorAll('[data-qfilter]').forEach(b => b.classList.toggle('active', b === btn));
      render();
    });
  });

  const btnSkip = document.getElementById('btnSkipExtra');
  if (btnSkip) btnSkip.addEventListener('click', () => {
    skipExtra = !skipExtra;
    btnSkip.classList.toggle('active', skipExtra);
    btnSkip.textContent = skipExtra ? '已跳过非考/超纲' : '跳过非考/超纲';
    render();
  });

  const btnModeP = document.getElementById('btnModePractice');
  const btnModeE = document.getElementById('btnModeExam');
  function syncModeButtons() {
    if (btnModeP) btnModeP.classList.toggle('active', state.mode === 'practice');
    if (btnModeE) btnModeE.classList.toggle('active', state.mode === 'exam');
  }
  if (btnModeP) btnModeP.addEventListener('click', () => {
    state.mode = 'practice'; save(); syncModeButtons(); render();
  });
  if (btnModeE) btnModeE.addEventListener('click', () => {
    state.mode = 'exam';
    if (curPaper === 'all') {
      curPaper = 'p1';
      document.querySelectorAll('[data-paper]').forEach(b => b.classList.toggle('active', b.dataset.paper === 'p1'));
    }
    save(); syncModeButtons(); render();
  });

  const btnResetFiltered = document.getElementById('btnResetFiltered');
  if (btnResetFiltered) btnResetFiltered.addEventListener('click', () => {
    const list = filteredQuestions();
    if (!list.length) return;
    if (!confirm(`确定清空当前筛选的 ${list.length} 道题的作答记录吗？（保留收藏）`)) return;
    list.forEach(q => { delete state.answers[q.id]; delete state.submitted[q.id]; });
    if (curPaper !== 'all') delete state.examGraded[curPaper];
    save(); render();
  });

  const btnResetAll = document.getElementById('btnResetAll');
  if (btnResetAll) btnResetAll.addEventListener('click', () => {
    if (!confirm('确定清空全部 260 道题的作答记录吗？（保留收藏）')) return;
    state.answers = {};
    state.submitted = {};
    state.examGraded = {};
    save(); render();
  });

  const qSearch = document.getElementById('quizSearch');
  if (qSearch) {
    let t = null;
    qSearch.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => { searchKw = qSearch.value; render(); }, 100);
    });
  }

  const btnSheetToggle = document.getElementById('btnSheetToggle');
  if (btnSheetToggle && elSheet) {
    let open = false;
    elSheet.style.display = 'none';
    btnSheetToggle.addEventListener('click', () => {
      open = !open;
      elSheet.style.display = open ? 'grid' : 'none';
      btnSheetToggle.textContent = open ? '收起题卡' : '展开题卡';
    });
  }

  syncModeButtons();
  render();
})();
