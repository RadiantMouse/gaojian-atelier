/* ================= 学科参考库、轻量贡献、依据核对与学生版导出 ================= */
'use strict';

let libCache = null, libFilter = 'all', libDiscipline = '教育学与教学研究', contribFulltext = '', editingEntryId = null;

function getTeacherName() {
  try { return (localStorage.getItem('gj_teacherName') || '').trim() || '本机评阅教师'; } catch (e) { return '本机评阅教师'; }
}
function setTeacherName(name) {
  const v = (name || '').trim().slice(0, 50);
  try { if (v) localStorage.setItem('gj_teacherName', v); else localStorage.removeItem('gj_teacherName'); } catch (e) {}
}
function getSelectedDiscipline() {
  try { return (localStorage.getItem('gj_discipline') || '').trim() || '教育学与教学研究'; } catch (e) { return '教育学与教学研究'; }
}
function setSelectedDiscipline(d) {
  libDiscipline = d || '教育学与教学研究';
  try { localStorage.setItem('gj_discipline', libDiscipline); } catch (e) {}
}
libDiscipline = getSelectedDiscipline();

async function fetchLibrary(discipline = libDiscipline) {
  const q = discipline && discipline !== 'all' ? ('?discipline=' + encodeURIComponent(discipline)) : '';
  const r = await fetch(API_BASE + '/api/library' + q);
  if (!r.ok) throw Error('无法读取学科参考库');
  libCache = await r.json();
  syncDisciplineSelectors(libCache.disciplines || []);
  updateLibOptMeta();
  return libCache;
}

function syncDisciplineSelectors(list) {
  const discs = Array.isArray(list) && list.length ? list : ['教育学与教学研究', 'AI 与社会学'];
  const fill = (sel, includeAll) => {
    if (!sel) return;
    const prev = sel.value || libDiscipline;
    sel.replaceChildren();
    if (includeAll) {
      const allOpt = part('option', '', '全部学科');
      allOpt.value = 'all';
      sel.append(allOpt);
    }
    discs.forEach(d => {
      const o = part('option', '', d);
      o.value = d;
      sel.append(o);
    });
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
    else sel.value = discs[0];
  };
  fill($('startDiscipline'), false);
  fill($('libDisciplineSelect'), true);
  if ($('cfDisciplineList')) {
    $('cfDisciplineList').replaceChildren(...discs.map(d => {
      const o = document.createElement('option');
      o.value = d;
      return o;
    }));
  }
}

function updateLibOptMeta() {
  const el = $('libOptMeta');
  if (!el) return;
  if (!libCache) { el.textContent = '本机服务未连接，暂未读取参考库'; return; }
  const official=(libCache.works||[]).filter(w=>!w.demo);const demo=(libCache.works||[]).length-official.length;
  el.textContent='正式资料 '+official.length+' 份 · '+official.filter(w=>w.hasPassage).length+' 份含原段'+(demo?' · '+demo+' 份演示语料已隔离':'');
}

async function refreshLibSummary() {
  try { await fetchLibrary(libDiscipline); } catch (e) { updateLibOptMeta(); }
}

function openLibrary() {
  $('teacherNameInput').value = getTeacherName() === '本机评阅教师' ? '' : getTeacherName();
  if (!$('libView').open) $('libView').showModal();
  $('libBody').replaceChildren(part('div', 'lib-notice', '正在读取学科参考库…'));
  fetchLibrary(libDiscipline).then(() => renderLibrary()).catch(e => {
    $('libBody').replaceChildren(part('div', 'lib-notice', '读取失败：' + e.message + '（请确认 python server.py 正在运行）'));
  });
}

function renderLibrary() {
  const box = $('libBody');
  if (!libCache) { box.replaceChildren(part('div', 'lib-notice', '暂无参考库数据。')); return; }
  const labelDisc = libDiscipline === 'all' ? '全部学科' : libDiscipline;
  $('libTitle').textContent = '学科参考库 · ' + labelDisc;
  const query=($('libSearch')?.value||'').trim().toLowerCase();
  const works = (libCache.works || []).filter(w => (libFilter === 'all' || w.kind === libFilter)&&(!query||[w.title,w.author,w.year,w.venue,...(w.tagList||[])].join(' ').toLowerCase().includes(query)));
  const official=(libCache.works||[]).filter(w=>!w.demo),demoCount=(libCache.works||[]).length-official.length,officialVerifiable=official.filter(w=>w.hasPassage).length;
  $('libHint').textContent='正式 '+official.length+' 份 · 演示 '+demoCount+' 份 · 当前筛选 '+works.length+' 份';
  box.replaceChildren();

  const hero = part('section', 'lib-hero');
  const hcopy = part('div', 'lib-hero-copy');
  hcopy.append(
    part('h3', '', labelDisc + ' · 学科参考库'),
    part('p', '', '正式资料可参与评阅检索；仅题录用于推荐阅读。演示语料只用于体验功能，不作为正式文献依据。教师可贡献已核验的真实资料。')
  );
  const pills = part('div', 'lib-hero-pills');
  const bibCount = official.length-officialVerifiable;
  pills.append(
    part('span', 'lib-hero-pill', '正式 '+official.length+' 份'),
    part('span', 'lib-hero-pill ok', officialVerifiable+' 份含可核对原段'),
    part('span', 'lib-hero-pill bib', bibCount+' 份仅题录 · '+demoCount+' 份演示')
  );
  hcopy.append(pills);
  const hart = part('div', 'lib-hero-art');
  const himg = part('img');
  himg.src = 'img/lib-banner.webp';
  himg.alt = '';
  himg.setAttribute('aria-hidden', 'true');
  hart.append(himg);
  hero.append(hcopy, hart);
  box.append(hero);

  if (!works.length) {
    box.append(part('div', 'lib-notice', '未找到匹配的资料。请调整搜索条件，或贡献新的资料。'));
    return;
  }

  works.forEach(w => {
    const card = part('article', 'lib-card');
    const head = part('div', 'lib-card-head');
    head.append(
      part('span', 'lib-badge ' + (w.kind === '评阅要求' ? 'rule' : 'peer'), w.kind),
      part('span', 'lib-badge ' + (w.hasPassage ? 'ok' : 'bib'), w.demo?(w.hasPassage?'演示原段':'演示题录'):(w.hasPassage?'含可核对原段 · 可支撑批评':'仅题录 · 推荐阅读'))
    );
    if (libDiscipline === 'all' && w.discipline) head.append(part('span', 'lib-tag', w.discipline));
    if(w.demo)head.append(part('span','lib-badge bib','演示语料 · 不用于正式评阅'));
    card.append(head, part('h3', '', w.title));

    const meta = part('div', 'lib-meta');
    if (w.author) meta.append(part('span', '', '作者：' + w.author));
    if (w.year) meta.append(part('span', '', '年份：' + w.year));
    if (w.venue) meta.append(part('span', '', '出处：' + w.venue));
    if (w.version) meta.append(part('span', '', '版本：' + w.version));
    if (w.doi) meta.append(part('span', '', 'DOI：' + w.doi));
    if (w.url&&!w.demo) {
      const a = part('a', '', '来源链接');
      a.href = w.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      meta.append(a);
    }
    card.append(meta);

    if (w.tagList && w.tagList.length) {
      const tbox = part('div', 'lib-tags');
      w.tagList.forEach(t => tbox.append(part('span', 'lib-tag', '# ' + t)));
      card.append(tbox);
    }

    if (w.entries && w.entries.length) {
      const list = part('div', 'lib-entries');
      w.entries.forEach(e => {
        const row = part('div', 'lib-entry');
        const who = part('div', 'lib-entry-who');
        who.append(part('b', '', e.contributor || '评阅教师'));
        if (e.locator) who.append(part('span', '', '定位：' + e.locator));
        const st = e.feedbackStats || {};
        if (st.appropriate || st.inappropriate) {
          who.append(part('span', '', '引用反馈：恰当 ' + (st.appropriate || 0) + ' · 不适用 ' + (st.inappropriate || 0)));
        }
        const eAct = part('span', 'lib-entry-actions');
        eAct.append(
          action('编辑', () => openContrib(w, e), 'lib-mini-btn'),
          action('删除', () => deleteLibraryEntry(e.id, w.title), 'lib-mini-btn danger')
        );
        who.append(eAct);
        row.append(who);
        if (e.note) row.append(part('div', 'lib-note', '适合用来说明：' + e.note));
        if (e.passage) row.append(part('div', 'lib-passage', e.passage));
        if (e.cautionNotes && e.cautionNotes.length) {
          row.append(part('div', 'lib-caution', '过往误用提醒（将自动带入下次批改）：' + e.cautionNotes.join('；')));
        }
        list.append(row);
      });
      card.append(list);
    }

    const foot = part('div', 'lib-card-foot');
    foot.append(part('span', 'lib-stats', '已有 ' + w.entries.length + ' 条教师评注/选段' + (w.appropriateCount || w.inappropriateCount ? ' · 累计引用反馈：恰当 ' + w.appropriateCount + ' / 不适用 ' + w.inappropriateCount : '')));
    foot.append(action('＋ 补充评注 / 选段', () => openContrib(w, null)));
    card.append(foot);
    box.append(card);
  });
}

async function deleteLibraryEntry(entryId, title) {
  if (!confirm('确认从学科参考库删除《' + (title || '该资料') + '》的这条评注/选段？')) return;
  try {
    const r = await fetch(API_BASE + '/api/library?entryId=' + encodeURIComponent(entryId), { method: 'DELETE' });
    const j = await r.json();
    if (!r.ok) throw Error((j.error && j.error.message) || '删除失败');
    await fetchLibrary(libDiscipline);
    if ($('libView').open) renderLibrary();
    toast('已删除该条参考库记录');
  } catch (e) {
    toast('删除失败：' + e.message);
  }
}

function fillRubricFromLibrary() {
  const apply = () => {
    const rules = (libCache && libCache.works || []).filter(w => w.kind === '评阅要求'&&!w.demo);
    const passages = [];
    rules.forEach(w => w.entries.forEach(e => {
      if (e.passage) passages.push('【' + w.title + (w.version ? ' · ' + w.version : '') + '】\n' + e.passage);
    }));
    if (!passages.length) { toast('当前学科参考库中暂无含条款正文的评阅要求'); return; }
    const cur = $('criteriaInput').value.trim();
    const joined = passages.filter(x=>!cur.includes(x)).join('\n\n');
    if(!joined){toast('评阅细则已经带入');return;}
    $('criteriaInput').value = cur ? (cur + '\n\n' + joined) : joined;
    $('criteriaInput').dispatchEvent(new Event('input'));
    $('optionsPanel').open = true;
    toast('已带入当前学科评阅细则');
  };
  if (libCache) apply();
  else fetchLibrary(libDiscipline).then(apply).catch(() => toast('未能连接参考库服务'));
}

function openContrib(prefillWork = null, editEntry = null) {
  contribFulltext = '';
  editingEntryId = editEntry ? editEntry.id : null;
  $('contribForm').reset();
  $('cfParaBox').classList.add('hidden'); $('cfParaBox').replaceChildren();
  $('cfFullConsentRow').classList.add('hidden'); $('cfFullConsent').checked = false;
  $('cfSubmitStatus').textContent = '';
  $('cfDiscipline').value = (prefillWork && prefillWork.discipline) || (libDiscipline === 'all' ? '教育学与教学研究' : libDiscipline);

  if (prefillWork) {
    $('cfKind').value = (editEntry ? editEntry.kind : prefillWork.kind) === '评阅要求' ? '评阅要求' : '同行研究示例';
    $('cfTitle').value = prefillWork.title || '';
    $('cfAuthor').value = prefillWork.author || '';
    $('cfYear').value = prefillWork.year || '';
    $('cfVenue').value = prefillWork.venue || '';
    $('cfVersion').value = prefillWork.version || '';
    $('cfUrlInput').value = prefillWork.url || '';
    $('cfDoi').value = prefillWork.doi || '';
  }

  if (editEntry) {
    $('contribTitle').textContent = '编辑参考库条目';
    $('cfSubmitBtn').textContent = '保存修改';
    $('cfNote').value = editEntry.note || '';
    $('cfTags').value = editEntry.tags || '';
    $('cfLocator').value = editEntry.locator || '';
    $('cfPassage').value = editEntry.passage || '';
    $('cfConsent').checked = true;
    $('cfQuickStatus').textContent = '正在编辑已有条目，修改后将立即更新学科参考库。';
  } else if (prefillWork) {
    $('contribTitle').textContent = '为已有论文补充评注或选段';
    $('cfSubmitBtn').textContent = '确认补充评注';
    $('cfQuickStatus').textContent = '已带入该论文题录。提交后将自动合并至同一篇论文，并保留您本人的评注。';
  } else {
    $('contribTitle').textContent = '向学科参考库贡献资料';
    $('cfSubmitBtn').textContent = '确认收录进参考库';
    $('cfQuickStatus').textContent = '粘贴链接自动补齐，或上传有权共享的 Word / PDF；系统尽量补齐题名、作者与年份，请确认。';
  }
  if (!$('contribView').open) $('contribView').showModal();
}

async function resolveContribUrl() {
  const raw = $('cfUrlInput').value.trim();
  if (!raw) { toast('请先粘贴论文链接或 DOI'); $('cfUrlInput').focus(); return; }
  const btn = $('cfResolveBtn'); btn.disabled = true; btn.textContent = '解析中…';
  $('cfQuickStatus').textContent = '正在尝试提取题名、作者与年份…';
  try {
    const r = await fetch(API_BASE + '/api/library/resolve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: raw })
    });
    const j = await r.json();
    const m = j.meta || {};
    if (m.title && !$('cfTitle').value.trim()) $('cfTitle').value = m.title;
    if (m.author && !$('cfAuthor').value.trim()) $('cfAuthor').value = m.author;
    if (m.year && !$('cfYear').value.trim()) $('cfYear').value = m.year;
    if (m.venue && !$('cfVenue').value.trim()) $('cfVenue').value = m.venue;
    if (m.doi && !$('cfDoi').value.trim()) $('cfDoi').value = m.doi;
    if (m.url) $('cfUrlInput').value = m.url;
    $('cfQuickStatus').textContent = j.note || '解析完成，请核对下方信息。';
  } catch (e) {
    $('cfQuickStatus').textContent = '未能连接本机解析服务，请手动补全题名、作者与年份。';
  } finally {
    btn.disabled = false; btn.textContent = '自动补齐题录';
  }
}

async function parseContribFile(file) {
  if (!file) return;
  const st = $('cfQuickStatus'); st.textContent = '正在读取文件：' + file.name + '…';
  $('cfFileBtn').disabled = true;
  try {
    let text = '', pdfTitle = '', pdfAuthor = '';
    if (/\.pdf$/i.test(file.name)) {
      const { pdf, cMapUrl } = await ensurePdfJs();
      const buf = await file.arrayBuffer();
      const loading = pdf.getDocument({ data: buf, cMapUrl, cMapPacked: true, isEvalSupported: false, useSystemFonts: true });
      const doc = await loading.promise;
      try {
        try {
          const meta = await doc.getMetadata();
          pdfTitle = (meta && meta.info && meta.info.Title || '').trim();
          pdfAuthor = (meta && meta.info && meta.info.Author || '').trim();
        } catch (e) {}
        const pages = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const content = await page.getTextContent();
          pages.push(content.items.filter(it => typeof it.str === 'string').map(it => it.str + (it.hasEOL ? '\n' : '')).join('').trim());
        }
        text = pages.join('\n\n').trim();
      } finally { await loading.destroy(); }
    } else {
      await ensureMammoth();
      const buf = await file.arrayBuffer();
      const r = await mammoth.extractRawText({ arrayBuffer: buf });
      text = (r.value || '').trim();
    }
    if (text.length < 20) { st.textContent = '未能从该文件提取到足够文字（可能是扫描版 PDF），请手动填写或粘贴选段。'; return; }
    contribFulltext = text.slice(0, 580000);
    $('cfFullConsentRow').classList.remove('hidden');
    const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const guessTitle = pdfTitle || (lines[0] && lines[0].length <= 160 ? lines[0] : file.name.replace(/\.(pdf|docx)$/i, ''));
    const guessAuthor = pdfAuthor || (lines[1] && lines[1].length <= 60 && !/^摘要|abstract/i.test(lines[1]) ? lines[1] : '');
    const yearMatch = text.slice(0, 2500).match(/\b(19|20)\d{2}\b/);
    if (!$('cfTitle').value.trim() && guessTitle) $('cfTitle').value = guessTitle;
    if (!$('cfAuthor').value.trim() && guessAuthor) $('cfAuthor').value = guessAuthor;
    if (!$('cfYear').value.trim() && yearMatch) $('cfYear').value = yearMatch[0];
    const paras = text.split(/\n{2,}/).map(p => p.replace(/\s+/g, ' ').trim()).filter(p => p.length >= 35).slice(0, 12);
    const picker = $('cfParaBox'); picker.replaceChildren();
    if (paras.length) {
      picker.append(part('div', 'lib-stats', '点击下方任一段落，可快速填入「可核对原段」：'));
      paras.forEach((p, idx) => {
        const b = part('button', 'para-pick', '[' + (idx + 1) + '] ' + (p.length > 150 ? p.slice(0, 150) + '…' : p));
        b.type = 'button';
        b.onclick = () => {
          $('cfPassage').value = p;
          if (!$('cfLocator').value.trim()) $('cfLocator').value = '导入文件第 ' + (idx + 1) + ' 段（请核对具体章节/页码）';
          toast('已填入可核对原段，请确认定位信息');
        };
        picker.append(b);
      });
      picker.classList.remove('hidden');
    }
    st.textContent = '已读取 ' + file.name + '（' + text.length + ' 字），已尽量补齐题名、作者与年份，请您核对确认。';
  } catch (e) {
    st.textContent = '读取文件失败：请上传未加密的 .docx 或文字版 PDF。';
  } finally {
    $('cfFileBtn').disabled = false; $('cfFileInput').value = '';
  }
}

async function submitContrib(e) {
  e.preventDefault();
  const status = $('cfSubmitStatus'), btn = $('cfSubmitBtn');
  status.textContent = ''; btn.disabled = true;
  const payload = {
    contributor: getTeacherName(),
    discipline: $('cfDiscipline').value.trim() || '教育学与教学研究',
    kind: $('cfKind').value,
    title: $('cfTitle').value.trim(),
    author: $('cfAuthor').value.trim(),
    year: $('cfYear').value.trim(),
    venue: $('cfVenue').value.trim(),
    version: $('cfVersion').value.trim(),
    url: $('cfUrlInput').value.trim(),
    doi: $('cfDoi').value.trim(),
    note: $('cfNote').value.trim(),
    tags: $('cfTags').value.trim(),
    locator: $('cfLocator').value.trim(),
    passage: $('cfPassage').value.trim(),
    consent: $('cfConsent').checked,
    fulltext: $('cfFullConsent').checked ? contribFulltext : '',
    fullConsent: $('cfFullConsent').checked
  };
  const endpoint = editingEntryId ? '/api/library/update' : '/api/library/contribute';
  if (editingEntryId) payload.entryId = editingEntryId;
  try {
    const r = await fetch(API_BASE + endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    const j = await r.json();
    if (!r.ok) throw Error((j.error && j.error.message) || '提交失败');
    $('contribView').close();
    if (libDiscipline !== 'all' && payload.discipline !== libDiscipline) setSelectedDiscipline(payload.discipline);
    await fetchLibrary(libDiscipline);
    if ($('libView').open) renderLibrary();
    toast(editingEntryId ? '参考库条目已更新' : (j.merged ? '已合并至已有论文，并保留您的评注' : '已收录进学科参考库'));
  } catch (err) {
    status.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
}

/* ---- 并排核对评阅依据 + 引用纠错（含可选误用原因反哺下次批改） ---- */
async function submitCitationFeedback(it, refEntry, issueKey, verdict, readingSample, reason = '') {
  it.refFeedback = verdict;
  it.refFeedbackReason = verdict === '不适用于此处' ? (reason || '').trim() : '';
  if(readingSample){toast('演示反馈仅保留在当前页面，不会写入正式参考库。');return;}
  if (!state.snapshotOnly) saveSession();
  if (!refEntry || !refEntry.id) return;
  try {
    const r = await fetch(API_BASE + '/api/library/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        review: readingSample ? 'example-preview' : (state.sessionId || 'local'),
        issue: issueKey,
        entry: Number(refEntry.id),
        verdict: verdict,
        reason: it.refFeedbackReason,
        contributor: getTeacherName()
      })
    });
    if (r.ok) {
      toast('已记录引用反馈：「' + verdict + '」' + (it.refFeedbackReason ? '（原因已记入下次批改提醒）' : '（与“采纳建议”相互独立）'));
      refreshLibSummary();
      return;
    }
  } catch (e) {}
  toast('已在本页记录引用反馈：「' + verdict + '」');
}

function openEvidence(ctx) {
  const { issueSeq, issueKey, it, paper, hits, location, refEntry, readingSample, snapshotOnly, onFeedbackChange } = ctx;
  $('evidenceTitle').textContent = '第 ' + issueSeq + ' 条意见 · 核对评阅依据';
  $('evidenceSub').textContent = '并排查看学生原句、参考文献原段与适用理由';
  const body = $('evidenceBody'); body.replaceChildren();
  const cols = part('div', 'evidence-cols');

  const left = part('section', 'evidence-pane');
  left.append(part('h3', '', '学生原句（' + location + '）'));
  left.append(part('blockquote', 'evidence-quote', it.quote ? '“' + it.quote + '”' : '（本条未提供完整学生原句）'));
  left.append(part('p', 'lib-stats', '对应意见：' + (it.problem || '')));
  if(hits.length===1){
    const hit=hits[0],start=Math.max(0,paper.lastIndexOf('\n',hit.start)+1),next=paper.indexOf('\n',hit.end),end=next<0?paper.length:next;
    const context=part('div','evidence-context');context.append(part('span','context-label','原文上下文 · 第 '+hit.paragraph+' 段'));
    const excerpt=part('p','');const lead=paper.slice(start,hit.start),tail=paper.slice(hit.end,end);
    excerpt.append(document.createTextNode((lead.length>180?'…':'')+lead.slice(-180)),part('mark','context-match',paper.slice(hit.start,hit.end)),document.createTextNode(tail.slice(0,180)+(tail.length>180?'…':'')));context.append(excerpt);left.append(context);
  }
  left.append(action(hits.length ? '在论文原文中定位' : '阅读论文全文', () => { $('evidenceView').close(); openSource(paper, hits); }));

  const right = part('section', 'evidence-pane');
  right.append(part('h3', '', '参考文献原段（' + (refEntry.kind || '参考资料') + '）'));
  right.append(part('blockquote', 'evidence-quote', refEntry.passage || '（未附原段）'));
  const rmeta = part('div', 'lib-meta');
  rmeta.append(part('span', '', '《' + refEntry.title + '》'));
  if (refEntry.author) rmeta.append(part('span', '', refEntry.author));
  if (refEntry.year) rmeta.append(part('span', '', refEntry.year));
  if (refEntry.venue) rmeta.append(part('span', '', refEntry.venue));
  if (refEntry.version) rmeta.append(part('span', '', refEntry.version));
  if (refEntry.locator) rmeta.append(part('span', '', '位置：' + refEntry.locator));
  if (refEntry.url&&!readingSample) { const a = part('a', '', '查看来源'); a.href = refEntry.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; rmeta.append(a); }
  right.append(rmeta);if(readingSample)right.append(part('p','demo-source-note','本段为虚构演示语料，不是经核验的真实学术文献。'));
  if (refEntry.note) right.append(part('p', 'lib-stats', '参考库教师评注（' + (refEntry.contributor || '教师') + '）：' + refEntry.note));

  cols.append(left, right);
  body.append(cols);

  const reasonBox = part('section', 'evidence-reason');
  reasonBox.append(part('h3', '', '这段材料为什么适用于本条意见'));
  reasonBox.append(part('p', '', it.refReason || it.basis || '模型未单列适用说明，请结合上方两段原文自行判断。'));
  body.append(reasonBox);

  const foot = $('evidenceFoot'); foot.replaceChildren();
  foot.append(part('span', 'lib-stats', '纠正引用反馈与「我的审定（采纳建议）」相互独立：您可采纳修改意见，同时指出所引文献并不适用。'));
  const grp = part('div', 'cite-fb-group');

  const misuseBar = part('div', 'misuse-bar' + (it.refFeedback === '不适用于此处' ? '' : ' hidden'));
  misuseBar.append(part('span', '', '不适用原因（选填，将用于下次批改避坑）：'));
  const mInput = part('input', 'misuse-input');
  mInput.type = 'text'; mInput.maxLength = 120;
  mInput.placeholder = '如：研究方法不同 / 仅限特定样本';
  mInput.value = it.refFeedbackReason || '';
  ['研究方法不同', '样本对象不符', '仅限特定语境'].forEach(tag => {
    const chip = action(tag, async () => {
      mInput.value = tag;
      await submitCitationFeedback(it, refEntry, issueKey, '不适用于此处', readingSample, tag);
      if (onFeedbackChange) onFeedbackChange();
    }, 'misuse-chip');
    misuseBar.append(chip);
  });
  const saveReasonBtn = action('保存原因', async () => {
    await submitCitationFeedback(it, refEntry, issueKey, '不适用于此处', readingSample, mInput.value.trim());
    if (onFeedbackChange) onFeedbackChange();
  }, 'lib-mini-btn');
  misuseBar.append(mInput, saveReasonBtn);

  const syncModalFb = () => {
    mOk.setAttribute('aria-pressed', String(it.refFeedback === '引用恰当'));
    mBad.setAttribute('aria-pressed', String(it.refFeedback === '不适用于此处'));
    misuseBar.classList.toggle('hidden', it.refFeedback !== '不适用于此处');
    if (onFeedbackChange) onFeedbackChange();
  };
  const mOk = action('引用恰当', async () => {
    await submitCitationFeedback(it, refEntry, issueKey, '引用恰当', readingSample, '');
    syncModalFb();
  }, 'cite-btn ok');
  const mBad = action('不适用于此处', async () => {
    await submitCitationFeedback(it, refEntry, issueKey, '不适用于此处', readingSample, mInput.value.trim());
    syncModalFb();
  }, 'cite-btn bad');
  if (snapshotOnly && !readingSample) { mOk.disabled = true; mBad.disabled = true; }
  syncModalFb();
  grp.append(mOk, mBad);
  foot.append(grp, misuseBar);

  if (!$('evidenceView').open) $('evidenceView').showModal();
}

/* ---- 导出学生版意见书（仅含采纳建议，隐藏内部审定与不适用引用） ---- */
function buildStudentMarkdown(data, allRows, paperName) {
  const adopted = allRows.filter(r => r.it.decision === '采纳建议');
  const isDemo = data.demo===true||(typeof state!=='undefined'&&state.demo)||data===EXAMPLE_REPORT;
  const useRows = isDemo ? allRows.filter(r=>r.it.decision!=='保留意见') : adopted;
  const lines = [isDemo?'# 示例论文修改意见书（虚构资料）':'# 论文修改意见书', '', '**稿件**：' + (paperName || '未命名稿件')];
  if (data.facultyNote && data.facultyNote.trim()) {
    lines.push('', '## 教师总评', '', data.facultyNote.trim());
  } else if (data.summary && data.summary.trim()) {
    lines.push('', '## 总体评价', '', data.summary.trim());
  }
  lines.push('', '## 具体修改建议' + (adopted.length ? '（已审定采纳 ' + adopted.length + ' 条）' : '（共 ' + useRows.length + ' 条）'));
  if (!useRows.length) {
    lines.push('', '本轮暂无需要修改的条目。');
  } else {
    useRows.forEach((row, idx) => {
      const it = row.it;
      lines.push('', '### ' + (idx + 1) + '. ' + (it.problem || '修改建议') + '（优先级：' + row.priority + '）');
      if (it.quote) lines.push('', '> 原文（' + row.location + '）：「' + it.quote + '」');
      if (it.basis) lines.push('', '- **说明**：' + it.basis);
      if (it.suggestion) lines.push('- **修改建议**：' + it.suggestion);
      if (it.refEntry && it.refEntry.passage && it.refFeedback !== '不适用于此处') {
        lines.push('- **参考依据**：' + (it.refEntry.author ? it.refEntry.author + ' ' : '') + (it.refEntry.year ? '(' + it.refEntry.year + ') ' : '') + '《' + it.refEntry.title + '》' + (it.refEntry.locator ? ' · ' + it.refEntry.locator : ''));
      }
    });
  }
  const readings = Array.isArray(data.recommendedReadings) ? data.recommendedReadings.filter(r => r && r.title) : [];
  if (readings.length) {
    lines.push('', '## 延伸推荐阅读');
    readings.forEach(r => {
      lines.push('- ' + (r.author ? r.author + ' ' : '') + (r.year ? '(' + r.year + ') ' : '') + '《' + r.title + '》' + (r.reason ? '：' + r.reason : ''));
    });
  }
  return { text: lines.join('\n'), adoptedCount: adopted.length, totalExported: useRows.length };
}

function exportStudentMarkdown(data, allRows, paperName) {
  const res = buildStudentMarkdown(data, allRows, paperName);
  if(!res.totalExported&&!confirm('尚无已采纳建议，仍要导出仅含总评的学生版吗？'))return;
  copyText(res.text).then(() => {
    toast(res.adoptedCount ? ('已复制学生版（仅含已采纳的 ' + res.adoptedCount + ' 条建议）') : '已复制学生版，共 ' + res.totalExported + ' 条意见；正式稿仅导出已采纳建议');
  });
}

function downloadStudentWord(data, allRows, paperName) {
  const res = buildStudentMarkdown(data, allRows, paperName);
  if(!res.totalExported&&!confirm('尚无已采纳建议，仍要导出仅含总评的学生版吗？'))return;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const htmlBody = res.text.split('\n').map(line => {
    if (line.startsWith('# ')) return '<h1 style="font-size:18pt;margin:0 0 10pt">' + esc(line.slice(2)) + '</h1>';
    if (line.startsWith('## ')) return '<h2 style="font-size:14pt;margin:14pt 0 6pt;border-bottom:1px solid #ccc;padding-bottom:3pt">' + esc(line.slice(3)) + '</h2>';
    if (line.startsWith('### ')) return '<h3 style="font-size:12pt;margin:10pt 0 4pt">' + esc(line.slice(4)) + '</h3>';
    if (line.startsWith('> ')) return '<blockquote style="margin:6pt 0;padding:6pt 10pt;border-left:3pt solid #37326e;background:#f5f4f0">' + esc(line.slice(2)) + '</blockquote>';
    if (line.startsWith('- ')) return '<p style="margin:3pt 0 3pt 12pt">• ' + esc(line.slice(2)).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>') + '</p>';
    if (!line.trim()) return '';
    return '<p style="margin:4pt 0">' + esc(line).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>') + '</p>';
  }).join('\n');
  const docHtml = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>论文修改意见书</title></head><body style="font-family:\'Microsoft YaHei\',SimSun,sans-serif;font-size:11pt;line-height:1.7;color:#1f2328;margin:24pt">' + htmlBody + '</body></html>';
  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (paperName || '论文修改意见书').replace(/[\\/:*?"<>|]/g, '_').slice(0, 36) + '-学生版意见书.doc';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('已下载 Word 格式学生版意见书');
}

/* ---- 网页抓取并由 AI 提炼语料入库 ---- */
let ingestDrafts = [];

function openIngest() {
  ingestDrafts = [];
  $('ingestUrls').value = '';
  $('ingestDiscipline').value = libDiscipline === 'all' ? 'AI 与社会学' : libDiscipline;
  $('ingestStatus').textContent = '仅抓取公开网页；后端会自动逐字核验 AI 摘出的每一段原段，防止编造。';
  $('ingestResults').replaceChildren();
  $('ingestSaveBtn').disabled = true;
  $('ingestSaveBtn').textContent = '确认收录已勾选项进参考库';
  if (!$('ingestView').open) $('ingestView').showModal();
  $('ingestUrls').focus();
}

function updateIngestSaveState() {
  let count = 0;
  ingestDrafts.forEach(d => {
    if (d.passages && d.passages.length) {
      count += d.passages.filter(p => p.checked).length;
    } else if (d.saveBibOnly) {
      count += 1;
    }
  });
  $('ingestSaveBtn').disabled = count === 0;
  $('ingestSaveBtn').textContent = count ? ('确认收录已勾选的 ' + count + ' 条语料进参考库') : '确认收录已勾选项进参考库';
}

function renderIngestResults() {
  const box = $('ingestResults');
  box.replaceChildren();
  if (!ingestDrafts.length) { updateIngestSaveState(); return; }

  ingestDrafts.forEach((draft, dIdx) => {
    const card = part('article', 'ingest-card');
    const head = part('div', 'ingest-card-head');
    head.append(
      part('span', 'lib-badge ' + (draft.fetched ? 'ok' : 'bib'), draft.fetched ? (draft.aiUsed ? '抓取 + AI 提炼完成' : '已抓取正文') : '仅提取到题录'),
      part('span', 'lib-stats', draft.note || '')
    );
    card.append(head);

    const grid = part('div', 'contrib-grid');
    const mkInput = (label, val, onChg, placeholder = '') => {
      const w = part('label', 'cfield');
      w.append(part('span', '', label));
      const inp = part('input', 'ingest-edit-input');
      inp.type = 'text'; inp.value = val || ''; inp.placeholder = placeholder;
      inp.oninput = () => onChg(inp.value.trim());
      w.append(inp);
      return w;
    };
    const kindWrap = part('label', 'cfield');
    kindWrap.append(part('span', '', '资料类型'));
    const kSel = document.createElement('select');
    ['同行研究示例', '评阅要求'].forEach(k => {
      const o = part('option', '', k); o.value = k; kSel.append(o);
    });
    kSel.value = draft.kind === '评阅要求' ? '评阅要求' : '同行研究示例';
    kSel.onchange = () => { draft.kind = kSel.value; };
    kindWrap.append(kSel);

    grid.append(
      kindWrap,
      mkInput('题名（必填）', draft.meta.title, v => { draft.meta.title = v; }, '请确认或补全题名'),
      mkInput('作者', draft.meta.author, v => { draft.meta.author = v; }),
      mkInput('年份', draft.meta.year, v => { draft.meta.year = v; }),
      mkInput('出处', draft.meta.venue, v => { draft.meta.venue = v; }),
      mkInput('方法 / 问题标签', draft.tags, v => { draft.tags = v; }, '逗号分隔，如：硅基采样,因果推论')
    );
    card.append(grid);

    if (draft.passages && draft.passages.length) {
      const plist = part('div', 'ingest-passage-list');
      draft.passages.forEach((p, pIdx) => {
        const item = part('div', 'ingest-passage-item');
        const top = part('div', 'ingest-passage-top');
        const lbl = document.createElement('label');
        const chk = document.createElement('input');
        chk.type = 'checkbox'; chk.checked = !!p.checked;
        chk.onchange = () => { p.checked = chk.checked; updateIngestSaveState(); };
        lbl.append(chk, document.createTextNode('收录第 ' + (pIdx + 1) + ' 条原段'));
        top.append(
          lbl,
          part('span', 'verif-badge ' + (p.verified ? 'ok' : 'warn'), p.verified ? '已逐字核验（取自网页原文）' : 'AI 有改写 · 建议核对原文后再勾选')
        );
        const locInp = part('input', 'ingest-edit-input');
        locInp.type = 'text'; locInp.value = p.locator || ''; locInp.placeholder = '章节或段落定位';
        locInp.style.maxWidth = '15rem';
        locInp.oninput = () => { p.locator = locInp.value.trim(); };
        top.append(locInp);
        item.append(top);

        const pText = part('div', 'lib-passage', p.passage);
        item.append(pText);

        const noteInp = part('input', 'ingest-edit-input');
        noteInp.type = 'text'; noteInp.value = p.note || '';
        noteInp.placeholder = '这段原段适合用来说明什么？';
        noteInp.oninput = () => { p.note = noteInp.value.trim(); };
        item.append(noteInp);
        plist.append(item);
      });
      card.append(plist);
    } else {
      const bibRow = part('label', 'cfield-check');
      const chk = document.createElement('input');
      chk.type = 'checkbox'; chk.checked = !!draft.saveBibOnly;
      chk.onchange = () => { draft.saveBibOnly = chk.checked; updateIngestSaveState(); };
      bibRow.append(chk, document.createTextNode('仅作为题录收录进参考库（可用于推荐延伸阅读，不支撑具体批评）'));
      card.append(bibRow);
    }

    box.append(card);
  });
  updateIngestSaveState();
}

async function runIngestBatch() {
  const rawLines = $('ingestUrls').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!rawLines.length) { toast('请先粘贴至少一个公开文章链接或 DOI'); $('ingestUrls').focus(); return; }
  const urls = rawLines.slice(0, 6);
  const disc = $('ingestDiscipline').value.trim() || '教育学与教学研究';
  const btn = $('ingestRunBtn');
  btn.disabled = true; btn.textContent = '抓取与提炼中…';
  ingestDrafts = [];
  $('ingestResults').replaceChildren();
  updateIngestSaveState();

  for (let i = 0; i < urls.length; i++) {
    $('ingestStatus').textContent = '正在抓取并由 AI 提炼第 ' + (i + 1) + ' / ' + urls.length + ' 篇：' + urls[i].slice(0, 48) + '…';
    try {
      const r = await fetch(API_BASE + '/api/library/ingest-url', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urls[i], discipline: disc })
      });
      const j = await r.json();
      if (!r.ok) throw Error((j.error && j.error.message) || '抓取失败');
      const passages = (j.passages || []).map(p => Object.assign({}, p, { checked: !!p.verified }));
      // 若全部未通过逐字校验，也不默认勾选，留给教师人工确认
      ingestDrafts.push({
        discipline: disc,
        fetched: !!j.fetched,
        aiUsed: !!j.aiUsed,
        note: j.note || '',
        meta: Object.assign({ title: '', author: '', year: '', venue: '', version: '', url: urls[i], doi: '' }, j.meta || {}),
        kind: j.kind === '评阅要求' ? '评阅要求' : '同行研究示例',
        tags: j.tags || '',
        summaryNote: j.summaryNote || '',
        passages: passages,
        saveBibOnly: !passages.length && !!(j.meta && j.meta.title)
      });
    } catch (e) {
      ingestDrafts.push({
        discipline: disc, fetched: false, aiUsed: false,
        note: '处理失败：' + e.message,
        meta: { title: '', author: '', year: '', venue: '', version: '', url: urls[i], doi: '' },
        kind: '同行研究示例', tags: '', summaryNote: '', passages: [], saveBibOnly: false
      });
    }
    renderIngestResults();
  }
  $('ingestStatus').textContent = '共处理 ' + urls.length + ' 个链接。请核对题录与已勾选原段后，点击右下角收录进参考库。';
  btn.disabled = false; btn.textContent = '开始抓取并由 AI 提炼';
}

async function confirmIngestItems() {
  if (!$('ingestConsent').checked) { toast('请先勾选确认资料共享权限'); return; }
  const btn = $('ingestSaveBtn');
  btn.disabled = true; btn.textContent = '正在收录…';
  let saved = 0, failed = 0, lastErr = '';
  const contributor = getTeacherName();
  let targetDisc = null;

  for (const draft of ingestDrafts) {
    const title = (draft.meta.title || '').trim();
    const toSubmit = [];
    if (draft.passages && draft.passages.length) {
      draft.passages.filter(p => p.checked).forEach(p => {
        toSubmit.push({
          locator: p.locator || '网页节选',
          passage: p.passage || '',
          note: p.note || draft.summaryNote || '',
          tags: p.tags || draft.tags || ''
        });
      });
    } else if (draft.saveBibOnly) {
      toSubmit.push({ locator: '', passage: '', note: draft.summaryNote || '', tags: draft.tags || '' });
    }
    if (!toSubmit.length) continue;
    if (!title) { failed += toSubmit.length; lastErr = '有已勾选项缺少题名，请补全后再保存'; continue; }
    targetDisc = draft.discipline;
    for (const item of toSubmit) {
      try {
        const r = await fetch(API_BASE + '/api/library/contribute', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contributor, consent: true,
            discipline: draft.discipline, kind: draft.kind,
            title, author: draft.meta.author || '', year: draft.meta.year || '',
            venue: draft.meta.venue || '', version: draft.meta.version || '',
            url: draft.meta.url || '', doi: draft.meta.doi || '',
            locator: item.locator, passage: item.passage, note: item.note, tags: item.tags
          })
        });
        const j = await r.json();
        if (!r.ok) throw Error((j.error && j.error.message) || '入库失败');
        saved++;
      } catch (e) { failed++; lastErr = e.message; }
    }
  }

  if (saved > 0) {
    if (targetDisc && libDiscipline !== 'all' && targetDisc !== libDiscipline) setSelectedDiscipline(targetDisc);
    await fetchLibrary(libDiscipline);
    if ($('libView').open) renderLibrary();
    if (!failed) {
      $('ingestView').close();
      toast('已成功收录 ' + saved + ' 条语料进学科参考库，下次评阅将自动参与检索');
    } else {
      $('ingestStatus').textContent = '已收录 ' + saved + ' 条，另有 ' + failed + ' 条失败：' + lastErr;
      toast('部分收录成功（' + saved + ' 条），请检查失败项');
    }
  } else {
    $('ingestStatus').textContent = lastErr || '未能收录，请检查题名与勾选状态。';
    toast(lastErr || '未能收录');
  }
  updateIngestSaveState();
}

/* ---- 绑定参考库事件 ---- */
function initLibraryBindings() {
  $('libBtn1').onclick = openLibrary;
  $('libBtn').onclick = openLibrary;
  $('libOptOpen').onclick = openLibrary;
  $('heroLibBtn').onclick = openLibrary;
  $('fillRubricBtn').onclick = fillRubricFromLibrary;
/* ---- 本地 Agent 一键建库（单一隔离语料文件夹） ---- */
let lcLastScan = null;

function buildLocalAgentPrompt() {
  const folder = ($('lcFolderInput')?.value || '').trim();
  const disc = ($('lcDiscipline')?.value || '').trim() || '教育学与教学研究';
  const who = getTeacherName();
  const outputRule = folder
    ? ('- 输出目录固定为：' + folder + '（若该目录不存在请先创建）')
    : '- 输出目录：请先询问我想把语料库建在电脑的哪个文件夹（例如 D:\\我的稿见语料库），待我确认路径后再创建并写入该目录';
  return [
    '请你作为我的本地学术语料整理助手，帮我把电脑里的论文与评阅细则整理成「稿见 · 学科参考库」可直接读取的标准 Markdown 文件。',
    '',
    '【第一步：确认待整理的原始论文位置】',
    '- 先询问我原始论文（.pdf / .docx / .txt）放在哪个文件夹，或者读取我马上发给你的文件夹路径。',
    '- 严禁修改、移动或删除我的任何原始论文文件。',
    '',
    '【第二步：仅写入唯一隔离输出目录】',
    outputRule,
    '- 所有整理好的 .md 文件（UTF-8 编码，每篇论文一个 .md 文件，文件名用「年份-第一作者-简短题名.md」）只能写进这一个目录，不要动我电脑上的其他目录。',
    '',
    '【第三步：严格遵守 Markdown 格式与防幻觉规则】',
    '- 每篇文件必须包含 YAML Frontmatter、`## 适合用来说明什么` 和 `## 可核对原段` 三部分：',
    '- `kind` 只能填 `评阅要求` 或 `同行研究示例`；',
    '- `discipline` 默认填 `' + disc + '`（若某篇属于其他学科可据实填写）；',
    '- `contributor` 填 `' + who + '`；',
    '- **防幻觉铁律**：`## 可核对原段` 下的每一段必须是**从原论文逐字连续复制的真实原文**，并标清 `### 定位：第 X 节（第 Y 页）`，严禁改写、概括或用省略号拼接！',
    '- 如果某篇 PDF 是扫描版无法提取清晰正文，请只填写 YAML 题录和 `## 适合用来说明什么`，将 `## 可核对原段` 留空（稿见会自动把它归为“仅题录推荐阅读”）。',
    '',
    '【标准输出模板（每篇照此生成）】',
    '```markdown',
    '---',
    'title: 同伴互评对大学生学术写作修订效果的准实验研究',
    'author: 林致远, 周明月',
    'year: 2024',
    'venue: 开放教育教学研究',
    'version: 第 18 卷第 3 期',
    'discipline: ' + disc,
    'kind: 同行研究示例',
    'tags: [因果推论, 准实验, 对照组]',
    'url: https://example.org/paper',
    'doi: ',
    'contributor: ' + who,
    '---',
    '',
    '## 适合用来说明什么',
    '适合用来说明为何单班前后测提分不能直接归结为单一教学干预的排他性因果。',
    '',
    '## 可核对原段',
    '### 定位：第 4.2 节 · 讨论与研究局限（第 52 页）',
    '> 这里粘贴从论文原文逐字连续复制的段落（1–3 段最有审稿参考价值的原段即可）。',
    '```',
    '',
    '整理完成后，请向我汇报：共处理多少篇、成功生成多少个含可核对原段的 .md、有多少篇扫描版仅生成了题录。'
  ].join('\n');
}

function updateLcPrompt() {
  if ($('lcPromptText')) $('lcPromptText').value = buildLocalAgentPrompt();
}

function renderLcPresets(presets) {
  const box = $('lcPresets');
  if (!box) return;
  box.replaceChildren();
  const list = Array.isArray(presets) ? presets : [];
  if (!list.length) return;
  box.append(part('span', 'lib-stats', '一键选择本机常用路径：'));
  list.forEach(item => {
    const b = action(item.label, () => {
      $('lcFolderInput').value = item.path;
      updateLcPrompt();
      saveLocalCorpusFolder();
    }, 'lib-mini-btn');
    b.title = item.path;
    box.append(b);
  });
}

async function openLocalCorpus() {
  lcLastScan = null;
  $('lcDiscipline').value = libDiscipline === 'all' ? '教育学与教学研究' : libDiscipline;
  $('lcScanList').replaceChildren();
  $('lcScanStatus').textContent = 'Agent 整理完后点击上方按钮，即可预览校验报告并一键同步。';
  $('lcImportBtn').disabled = true;
  $('lcImportBtn').textContent = '确认同步已通过条目进参考库';
  if (!$('localCorpusView').open) $('localCorpusView').showModal();
  $('lcFolderStatus').textContent = '正在读取本地隔离语料目录…';
  try {
    const r = await fetch(API_BASE + '/api/library/local-corpus');
    const j = await r.json();
    if (!r.ok) throw Error((j.error && j.error.message) || '读取失败');
    $('lcFolderInput').value = j.folder || '';
    renderLcPresets(j.presets);
    $('lcFolderStatus').textContent = j.configured
      ? ('当前已锁定您的语料目录，现有 ' + (j.mdCount || 0) + ' 个 .md 语料文件。')
      : '尚未指定路径：可直接点上方快捷目录一键选用，或手动输入自定义路径并点「保存目录」。';
  } catch (e) {
    $('lcFolderStatus').textContent = '未能连接本机服务：' + e.message;
  }
  updateLcPrompt();
}

async function saveLocalCorpusFolder() {
  const folder = ($('lcFolderInput').value || '').trim();
  if (!folder) { toast('请先填写本地文件夹路径'); $('lcFolderInput').focus(); return; }
  const btn = $('lcSaveFolderBtn'); btn.disabled = true;
  try {
    const r = await fetch(API_BASE + '/api/library/local-corpus/config', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder })
    });
    const j = await r.json();
    if (!r.ok) throw Error((j.error && j.error.message) || '保存失败');
    $('lcFolderInput').value = j.folder;
    $('lcFolderStatus').textContent = '已锁定唯一隔离目录，现有 ' + (j.mdCount || 0) + ' 个 .md 语料文件。';
    updateLcPrompt();
    toast('隔离语料目录已保存');
  } catch (e) {
    $('lcFolderStatus').textContent = e.message;
    toast(e.message);
  } finally {
    btn.disabled = false;
  }
}

function renderLcScanReport(data) {
  const box = $('lcScanList');
  box.replaceChildren();
  $('lcScanStatus').textContent = '共扫描 ' + data.totalFiles + ' 个 .md 文件 · 校验通过 ' + data.validCount + ' 篇 · 需修正 ' + data.invalidCount + ' 篇';
  $('lcImportBtn').disabled = !data.validCount;
  $('lcImportBtn').textContent = data.validCount ? ('确认同步已通过的 ' + data.validCount + ' 篇进参考库') : '确认同步已通过条目进参考库';
  if (!data.items || !data.items.length) {
    box.append(part('div', 'lib-notice', '书匣内尚无 .md 笔记文件。请复制第二步的理卷口令交予桌面 AI 书僮整理论文，完成后再点「开匣扫描校勘」。'));
    return;
  }
  data.items.forEach(item => {
    const row = part('article', 'lc-item' + (item.ok ? '' : ' err'));
    const head = part('div', 'lc-item-head');
    const rec = item.record || {};
    const pCount = (rec.passages || []).length;
    head.append(
      part('span', 'verif-badge ' + (item.ok ? 'ok' : 'warn'), item.ok ? '校验通过' : '需修正'),
      part('b', '', rec.title || item.file),
      part('span', 'lib-stats', item.file)
    );
    if (item.ok) {
      head.append(part('span', 'lib-badge ' + (pCount ? 'ok' : 'bib'), pCount ? ('含 ' + pCount + ' 段可核对原段') : '仅题录 · 推荐阅读'));
    }
    row.append(head);
    if (rec.author || rec.year || rec.discipline) {
      row.append(part('div', 'lib-stats', [rec.discipline, rec.kind, rec.author, rec.year, rec.venue].filter(Boolean).join(' · ')));
    }
    if (item.errors && item.errors.length) {
      row.append(part('div', 'lc-item-err', '错误：' + item.errors.join('；')));
    }
    if (item.warnings && item.warnings.length) {
      row.append(part('div', 'lc-item-warn', '提示：' + item.warnings.join('；')));
    }
    box.append(row);
  });
}

async function scanLocalCorpus(doImport = false) {
  const folder = ($('lcFolderInput').value || '').trim();
  const disc = ($('lcDiscipline').value || '').trim() || '教育学与教学研究';
  const btn = doImport ? $('lcImportBtn') : $('lcScanBtn');
  const oldLabel = btn.textContent;
  btn.disabled = true; btn.textContent = doImport ? '正在同步入库…' : '正在只读扫描…';
  try {
    const r = await fetch(API_BASE + '/api/library/local-corpus/scan', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder, discipline: disc, import: !!doImport, contributor: getTeacherName() })
    });
    const j = await r.json();
    if (!r.ok) throw Error((j.error && j.error.message) || '扫描失败');
    lcLastScan = j;
    renderLcScanReport(j);
    $('lcFolderStatus').textContent = '当前隔离目录：' + j.folder + '（共 ' + j.totalFiles + ' 个 .md 文件）';
    if (doImport) {
      await fetchLibrary(libDiscipline);
      if ($('libView').open) renderLibrary();
      toast('同步完成：共写入 ' + (j.importedEntries || 0) + ' 条参考库记录（合并已有论文 ' + (j.mergedCount || 0) + ' 条）');
      if (j.importErrors && j.importErrors.length) {
        $('lcScanStatus').textContent += ' · 部分条目写入提示：' + j.importErrors.join('；');
      }
    }
  } catch (e) {
    $('lcScanStatus').textContent = '操作失败：' + e.message;
    toast(e.message);
  } finally {
    if (!doImport) { btn.disabled = false; btn.textContent = oldLabel; }
    else if (lcLastScan) renderLcScanReport(lcLastScan);
  }
}

  $('libSearch').addEventListener('input',renderLibrary);
  $('libClose').onclick = () => $('libView').close();
  $('libAddBtn').onclick = () => openContrib(null, null);
  $('libLocalBtn').onclick = openLocalCorpus;
  $('lcClose').onclick = () => $('localCorpusView').close();
  $('lcCancel').onclick = () => $('localCorpusView').close();
  $('lcSaveFolderBtn').onclick = saveLocalCorpusFolder;
  $('lcFolderInput').oninput = updateLcPrompt;
  $('lcDiscipline').oninput = updateLcPrompt;
  $('lcCopyPromptBtn').onclick = () => copyText($('lcPromptText').value).then(() => toast('已复制理卷口令，直接交予桌面 AI 书僮即可'));
  $('lcScanBtn').onclick = () => scanLocalCorpus(false);
  $('lcImportBtn').onclick = () => scanLocalCorpus(true);
  $('libIngestBtn').onclick = openIngest;
  $('ingestClose').onclick = () => $('ingestView').close();
  $('ingestCancel').onclick = () => $('ingestView').close();
  $('ingestRunBtn').onclick = runIngestBatch;
  $('ingestSaveBtn').onclick = confirmIngestItems;
  $('contribClose').onclick = () => $('contribView').close();
  $('contribCancel').onclick = () => $('contribView').close();
  $('evidenceClose').onclick = () => $('evidenceView').close();
  $('cfResolveBtn').onclick = resolveContribUrl;
  $('cfFileBtn').onclick = () => $('cfFileInput').click();
  $('cfFileInput').onchange = e => parseContribFile(e.target.files[0]);
  $('contribForm').onsubmit = submitContrib;
  $('teacherNameInput').oninput = e => setTeacherName(e.target.value);
  if ($('startDiscipline')) {
    $('startDiscipline').onchange = e => {
      setSelectedDiscipline(e.target.value);
      refreshLibSummary();
    };
  }
  if ($('libDisciplineSelect')) {
    $('libDisciplineSelect').onchange = e => {
      setSelectedDiscipline(e.target.value);
      fetchLibrary(libDiscipline).then(() => renderLibrary()).catch(() => {});
    };
  }
  document.querySelectorAll('.lib-tab').forEach(btn => {
    btn.onclick = () => {
      libFilter = btn.dataset.kind;
      document.querySelectorAll('.lib-tab').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderLibrary();
    };
  });
  refreshLibSummary();
}

// Native student handoff (separate from legacy compatibility .doc).
function downloadStudentDocx(data, rows, name) {
  const res=buildStudentMarkdown(data,rows,name);
  if(!res.totalExported&&!confirm('尚无已采纳建议，仍要导出仅含总评的学生版吗？'))return;
  const paragraphs=res.text.split('\n').map(line=>({text:line.replace(/^#{1,3} /,'').replace(/\*\*/g,''),heading:/^#/.test(line)}));
  GJRevision.saveFile(GJRevision.safeName(name)+'-学生版意见书.docx',GJRevision.docx(paragraphs));
}
