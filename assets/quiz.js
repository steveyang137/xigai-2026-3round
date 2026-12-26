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
  const elProg = document.getElementById('stickyProgBar');
  const elStatsDrawer = document.getElementById('quizStatsDrawer');
  const elExamResult = document.getElementById('examResult');
  const elEmpty = document.getElementById('quizEmpty');

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function typeStats(list) {
    const res = {
      single: { total: 0, done: 0, ok: 0, bad: 0 },
      multi:  { total: 0, done: 0, ok: 0, bad: 0 },
      judge:  { total: 0, done: 0, ok: 0, bad: 0 },
    };
    list.forEach(q => {
      const r = res[q.type];
      r.total++;
      const ans = state.answers[q.id];
      const hasAns = ans && ans.length > 0;
      const graded = state.mode === 'exam' ? !!state.examGraded[q.pid] : !!state.submitted[q.id];
      if (hasAns && (state.mode === 'exam' || state.submitted[q.id])) r.done++;
      if (graded && hasAns) {
        if (isCorrect(q, ans)) r.ok++; else r.bad++;
      }
    });
    return res;
  }

  function buildProgressSegments(st) {
    const denom = st.total || 1;
    const pOk = (st.correct / denom) * 100;
    const pBad = (st.wrong / denom) * 100;
    const pending = Math.max(0, st.done - st.correct - st.wrong);
    const pPick = (pending / denom) * 100;
    return (
      `<div class="qprog-track">` +
      `<div class="qprog-seg ok" style="width:${pOk.toFixed(2)}%"></div>` +
      `<div class="qprog-seg bad" style="width:${pBad.toFixed(2)}%"></div>` +
      `<div class="qprog-seg pick" style="width:${pPick.toFixed(2)}%"></div>` +
      `</div>`
    );
  }

  function renderStatsDrawer() {
    if (!elStatsDrawer || elStatsDrawer.style.display === 'none') return;
    const papers = [
      { id: 'p1', name: '第一套卷' },
      { id: 'p2', name: '第二套卷' },
      { id: 'p3', name: '第三套卷' },
      { id: 'p4', name: '第四套卷' },
    ];
    const allSt = paperStats('all');
    const starCnt = Object.keys(state.stars).filter(k => state.stars[k]).length;
    const ts = typeStats(DATA);

    const paperRows = papers.map(p => {
      const s = paperStats(p.id);
      const pct = Math.round((s.done / (s.total || 1)) * 100);
      const gc = s.correct + s.wrong;
      const acc = gc ? Math.round((s.correct / gc) * 100) : 0;
      return (
        `<div class="qmini-row">` +
        `<span class="qmini-name">${p.name}</span>` +
        `${buildProgressSegments(s)}` +
        `<span class="qmini-val">${s.done}/${s.total} (${pct}%) · 正确 ${acc}% · ${s.score.toFixed(1)}/40</span>` +
        `</div>`
      );
    }).join('');

    const typeRows = ['single', 'multi', 'judge'].map(t => {
      const r = ts[t];
      const gc = r.ok + r.bad;
      const acc = gc ? Math.round((r.ok / gc) * 100) : 0;
      return (
        `<div class="qstat-card">` +
        `<div class="qstat-card-lbl">${typeName(t)}题</div>` +
        `<div class="qstat-card-big">${r.done} / ${r.total}</div>` +
        `<div class="qstat-card-sub">对 ${r.ok} · 错 ${r.bad} · 正确率 ${acc}%</div>` +
        `</div>`
      );
    }).join('');

    const allPct = Math.round((allSt.done / (allSt.total || 1)) * 100);
    elStatsDrawer.innerHTML =
      `<div class="qstats-float-top">` +
      `<strong>全部 260 题统计</strong>` +
      `<button type="button" class="btn" id="btnCloseStats">收起 ×</button>` +
      `</div>` +
      `<div class="qstats-head">` +
      `已刷 <strong>${allSt.done}</strong> / ${allSt.total}（${allPct}%） · ` +
      `答对 ${allSt.correct} · 错题 ${allSt.wrong} · 收藏 ${starCnt} · 未做 ${allSt.total - allSt.done}` +
      `</div>` +
      `<div class="qmini-list">${paperRows}</div>` +
      `<div class="qstats-grid">${typeRows}</div>` +
      `<div class="qstats-float-acts">` +
      `<button type="button" class="btn" id="btnFloatCopy">📋 复制复盘 (MD)</button>` +
      `<button type="button" class="btn" id="btnFloatDown">⬇ 下载复盘 .md</button>` +
      `</div>`;
    const btnCloseStats = document.getElementById('btnCloseStats');
    if (btnCloseStats) btnCloseStats.addEventListener('click', () => setStatsOpen(false));
    const btnFloatCopy = document.getElementById('btnFloatCopy');
    if (btnFloatCopy) btnFloatCopy.addEventListener('click', () => copyReview(btnFloatCopy));
    const btnFloatDown = document.getElementById('btnFloatDown');
    if (btnFloatDown) btnFloatDown.addEventListener('click', () => downloadReview());
  }

  function buildReviewMarkdown() {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 16).replace('T', ' ');
    const allSt = paperStats('all');
    const gcAll = allSt.correct + allSt.wrong;
    const accAll = gcAll ? Math.round((allSt.correct / gcAll) * 100) : 0;
    const ts = typeStats(DATA);

    const lines = [
      `# 2026 习思想概论 · 四套模拟卷刷题复盘报告`,
      ``,
      `> 导出时间：${dateStr} ｜ 当前模式：${state.mode === 'exam' ? '模考模式' : '刷题模式'}`,
      ``,
      `## 一、总体统计`,
      `- **总进度**：已做 **${allSt.done} / ${allSt.total}** 题（${Math.round((allSt.done / (allSt.total || 1)) * 100)}%），未做 ${allSt.total - allSt.done} 题`,
      `- **正确率**：答对 **${allSt.correct}** · 错题 **${allSt.wrong}** · 正确率 **${accAll}%**`,
      `- **累计得分**：**${allSt.score.toFixed(1)} / ${allSt.maxScore.toFixed(1)}** 分`,
      `- **收藏题数**：${Object.keys(state.stars).filter(k => state.stars[k]).length} 题`,
      ``,
      `## 二、分试卷情况`,
      `| 试卷 | 已做/总题 | 答对 | 错题 | 正确率 | 客观题得分 |`,
      `| :--- | :---: | :---: | :---: | :---: | :---: |`,
    ];
    [
      { id: 'p1', name: '第一套卷' },
      { id: 'p2', name: '第二套卷' },
      { id: 'p3', name: '第三套卷' },
      { id: 'p4', name: '第四套卷' },
    ].forEach(p => {
      const s = paperStats(p.id);
      const gc = s.correct + s.wrong;
      const acc = gc ? Math.round((s.correct / gc) * 100) : 0;
      lines.push(`| ${p.name} | ${s.done}/${s.total} | ${s.correct} | ${s.wrong} | ${acc}% | ${s.score.toFixed(1)}/40.0 |`);
    });

    lines.push(``, `## 三、分题型正确率`, `| 题型 | 已做/总题 | 答对 | 错题 | 正确率 |`, `| :--- | :---: | :---: | :---: | :---: |`);
    ['single', 'multi', 'judge'].forEach(t => {
      const r = ts[t];
      const gc = r.ok + r.bad;
      const acc = gc ? Math.round((r.ok / gc) * 100) : 0;
      lines.push(`| ${typeName(t)}题 | ${r.done}/${r.total} | ${r.ok} | ${r.bad} | ${acc}% |`);
    });

    const wrongs = DATA.filter(q => {
      const ans = state.answers[q.id];
      const graded = state.mode === 'exam' ? !!state.examGraded[q.pid] : !!state.submitted[q.id];
      return graded && ans && ans.length > 0 && !isCorrect(q, ans);
    });
    lines.push(``, `## 四、全部错题明细（共 ${wrongs.length} 题）`);
    if (wrongs.length === 0) {
      lines.push(`暂无已判错题目。`);
    } else {
      wrongs.forEach((q, i) => {
        const picked = (state.answers[q.id] || []).slice().sort();
        const pickedStr = q.type === 'judge' ? (picked[0] === 'T' ? '正确（✓）' : '错误（×）') : picked.join('');
        const tag = q.tag ? ` [${q.tag}]` : '';
        const star = state.stars[q.id] ? ' ★收藏' : '';
        lines.push(``, `### ${i + 1}. ${q.pname} · ${typeName(q.type)} ${q.no}${tag}${star}`);
        lines.push(`- **题干**：${q.stem}`);
        if (q.options) {
          q.options.forEach(o => lines.push(`  - ${o}`));
        }
        lines.push(`- **我的选择**：${pickedStr}`);
        lines.push(`- **参考答案**：${ansText(q)}`);
        lines.push(`- **解析**：${q.exp}`);
      });
    }

    const starredOnly = DATA.filter(q => state.stars[q.id] && !wrongs.includes(q));
    if (starredOnly.length > 0) {
      lines.push(``, `## 五、其他收藏题目（共 ${starredOnly.length} 题）`);
      starredOnly.forEach(q => {
        lines.push(`- **${q.pname} ${typeName(q.type)} ${q.no}**：${q.stem}（参考答案：${ansText(q)}）`);
      });
    }

    lines.push(
      ``,
      `---`,
      ``,
      `## 请 AI 帮我复盘`,
      `请根据以上错题和统计数据，帮我：`,
      `1. 找出我最薄弱的 **3–5 个章节或知识点**（如定位词混淆、多选漏选、易混概念、时间会议）；`,
      `2. 把每组易错点整理成**极简对比表**（错因 + 正确区分）；`,
      `3. 给我接下来 **30 分钟内最划算的针对性补漏顺序**。`
    );
    return lines.join('\n');
  }

  function renderScoreBar() {
    const st = paperStats(curPaper);
    const allSt = paperStats('all');
    const gradedCnt = st.correct + st.wrong;
    const acc = gradedCnt ? Math.round((st.correct / gradedCnt) * 100) : 0;
    const donePct = Math.round((st.done / (st.total || 1)) * 100);
    const scorePart = (curPaper !== 'all')
      ? `<span class="qstat accent">客观题得分 <strong>${st.score.toFixed(1)}</strong> / ${st.maxScore.toFixed(0)}</span>`
      : `<span class="qstat accent">累计得分 <strong>${allSt.score.toFixed(1)}</strong> / ${allSt.maxScore.toFixed(0)}</span>`;
    elScore.innerHTML =
      `<span class="qstat">已做 <strong>${st.done}</strong> / ${st.total}</span>` +
      `<span class="qstat ok">答对 <strong>${st.correct}</strong></span>` +
      `<span class="qstat bad">错题 <strong>${st.wrong}</strong></span>` +
      `<span class="qstat">正确率 <strong>${acc}%</strong></span>` +
      scorePart;
    if (elProg) {
      elProg.innerHTML =
        `${buildProgressSegments(st)}` +
        `<span class="qprog-lbl">${st.done}/${st.total} (${donePct}%)</span>`;
    }
    renderStatsDrawer();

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

  // Collapsible floating stats drawer (no scrolling to top needed!)
  const btnStatsToggle = document.getElementById('btnStatsToggle');
  let statsOpen = false;
  function setStatsOpen(next) {
    statsOpen = next;
    if (elStatsDrawer) elStatsDrawer.style.display = statsOpen ? 'block' : 'none';
    if (btnStatsToggle) {
      btnStatsToggle.classList.toggle('active', statsOpen);
      btnStatsToggle.textContent = statsOpen ? '收起统计' : '📊 统计';
    }
    if (statsOpen) renderStatsDrawer();
  }
  if (btnStatsToggle && elStatsDrawer) {
    elStatsDrawer.style.display = 'none';
    btnStatsToggle.addEventListener('click', () => setStatsOpen(!statsOpen));
  }

  // Export review report for AI (Copy Markdown + Download .md)
  const btnCopyReport = document.getElementById('btnCopyReport');
  const btnDownloadReport = document.getElementById('btnDownloadReport');
  const exportModal = document.getElementById('exportModal');
  const exportText = document.getElementById('exportText');
  const btnCloseModal = document.getElementById('btnCloseModal');
  if (btnCloseModal && exportModal) {
    btnCloseModal.addEventListener('click', () => { exportModal.style.display = 'none'; });
  }

  async function copyReview(btn) {
    const md = buildReviewMarkdown();
    try {
      await navigator.clipboard.writeText(md);
      const orig = btn.textContent;
      btn.textContent = '✅ 已复制！';
      btn.classList.add('active');
      setTimeout(() => { btn.textContent = orig; btn.classList.remove('active'); }, 2000);
    } catch (e) {
      setStatsOpen(false);
      if (exportModal && exportText) {
        exportText.value = md;
        exportModal.style.display = 'block';
        exportModal.scrollIntoView({ behavior: 'smooth', block: 'center' });
        exportText.select();
      }
    }
  }
  function downloadReview() {
    const md = buildReviewMarkdown();
    const dateTag = new Date().toISOString().slice(0, 10);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `习概四套卷_刷题复盘_${dateTag}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  if (btnCopyReport) btnCopyReport.addEventListener('click', () => copyReview(btnCopyReport));
  if (btnDownloadReport) btnDownloadReport.addEventListener('click', () => downloadReview());

  syncModeButtons();
  render();
})();
