/* ============================================================================
   GAOJIAN ATELIER · 34 全局学术雅致交互组件套件（零依赖原生 JS）
   覆盖：全局仪式感组件 / 底部悬浮 Dock & Ctrl+K 命令盘 / 稿笺分析与清洗 /
         学科风向标与规范核查清单 / 审稿与讨论筛选 / WebAudio 书房氛围音 / 组件总览
   ============================================================================ */
'use strict';
(function () {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const btn = (label, fn, cls = 'ac-btn') => {
    const b = el('button', cls, label);
    b.type = 'button';
    b.onclick = fn;
    return b;
  };
  const say = msg => (typeof window.toast === 'function' ? window.toast(msg) : null);

  const REGISTRY = [
    ['01', 'ReadingProgressBar', '顶部鎏金阅读进度条'],
    ['02', 'AmbientGridCanvas', '宣纸微光交互网格（React Bits Squares）'],
    ['03', 'ClickSparkLayer', '落墨金星点击微效（React Bits ClickSpark）'],
    ['04', 'AtelierStatusTicker', '书案时段问候与运行灯'],
    ['05', 'QuickCommandTrigger', 'Ctrl+K 全局命令盘入口'],
    ['06', 'ThemeToneSwitcher', '三套东方纸面色温切换（宣纸/竹青/羊皮）'],
    ['07', 'ZenFocusToggle', '沉浸审稿专注模式开关'],
    ['08', 'BackToTopSeal', '朱文「上」字返回顶部悬浮印'],
    ['09', 'FloatingAtelierDock', '底部毛玻璃缩放悬浮坞（React Bits Dock）'],
    ['10', 'CommandPaletteModal', 'Ctrl+K 全局模糊搜索命令盘'],
    ['11', 'ShortcutCheatSheet', '键盘快捷键速查弹窗'],
    ['12', 'WordCountLiveRing', '圆形字数达标进度环'],
    ['13', 'ReadingTimeEstimator', '预计阅读与五席评阅耗时预估卡'],
    ['14', 'ManuscriptStructureRadar', '论文结构五维雷达指示灯（题/摘/法/结/引）'],
    ['15', 'PaperQuickToolsBar', '稿笺一键编辑工具条'],
    ['16', 'PaperFormatCleaner', '一键去除多余空行组件'],
    ['17', 'PunctuationNormalizer', '一键规整中英文标点与空白组件'],
    ['18', 'ParagraphCounterChip', '实时段落数与平均段长统计胶囊'],
    ['19', 'DraftSnapshotChip', '本地草稿一键暂存与恢复组件'],
    ['20', 'DisciplineShowcaseBar', '双学科风向标快捷切换卡'],
    ['21', 'ReviewModeToggle', '评阅节奏快捷切换（标准复核/动态点名）'],
    ['22', 'CitationRuleChecklist', '4 项学术规范核查清单（一键写入细则）'],
    ['23', 'EvidenceFlowInteractive', '首屏 FIG.01 三学科证据链交互切换器'],
    ['24', 'ReviewerMatrixCompare', '五席评审能力侧重对比条'],
    ['25', 'QuoteOfTheDayCard', '每日治学格言签（可随机换签）'],
    ['26', 'ReportDecisionSummaryBar', '意见书审定进度实时仪表条'],
    ['27', 'ReportPriorityFilterBar', '意见书优先级与核验状态筛选胶囊'],
    ['28', 'DiscussionRoleFilterBar', '评审讨论按角色过滤条'],
    ['29', 'QuickPromptChips', '讨论区 4 枚一键学术追问胶囊'],
    ['30', 'PrintPreviewBanner', '意见书导出形态速览胶囊'],
    ['31', 'AtelierToastEnhancer', '书签式交互反馈联动'],
    ['32', 'LocalCorpusQuickLaunch', '首页直达「本地 Agent 建库」快捷入口'],
    ['33', 'AmbientSoundscapeToggle', '书房雨声白噪音 WebAudio 氛围开关']
  ];

  /* ---- [01] ReadingProgressBar ---- */
  function mountReadingProgress() {
    const bar = el('div', 'ac-progress-bar');
    bar.id = 'acProgressBar';
    const fill = el('span', 'ac-progress-fill');
    bar.append(fill);
    document.body.append(bar);
    const update = scroller => {
      if (!scroller) return;
      const max = scroller.scrollHeight - scroller.clientHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (scroller.scrollTop / max) * 100)) : 0;
      fill.style.width = pct.toFixed(1) + '%';
      const topBtn = $('acBackTop');
      if (topBtn) topBtn.classList.toggle('show', scroller.scrollTop > 260);
    };
    ['.start-main', '#reportView', '#chatFlow'].forEach(sel => {
      const node = document.querySelector(sel);
      if (node) node.addEventListener('scroll', () => update(node), { passive: true });
    });
  }

  /* ---- [02] AmbientGridCanvas (React Bits Squares) ---- */
  function mountAmbientGrid() {
    if (reduced || !canHover) return;
    const startMain = document.querySelector('#startView .start-main');
    if (!startMain) return;
    const cv = el('canvas', 'ac-squares-canvas');
    cv.setAttribute('aria-hidden', 'true');
    startMain.prepend(cv);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let w = 0, h = 0, mx = -999, my = -999, off = 0, raf = 0;
    const size = 56;
    const resize = () => {
      w = cv.width = startMain.clientWidth || window.innerWidth;
      h = cv.height = startMain.clientHeight || window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });
    startMain.addEventListener('pointermove', e => {
      const r = cv.getBoundingClientRect();
      mx = e.clientX - r.left; my = e.clientY - r.top;
    }, { passive: true });
    startMain.addEventListener('pointerleave', () => { mx = -999; my = -999; });
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      off = (off + 0.14) % size;
      ctx.strokeStyle = 'rgba(16, 45, 40, 0.045)';
      ctx.lineWidth = 1;
      for (let x = -size + off; x < w; x += size) {
        for (let y = -size + off; y < h; y += size) {
          if (mx >= x && mx <= x + size && my >= y && my <= y + size) {
            ctx.fillStyle = 'rgba(176, 141, 87, 0.11)';
            ctx.fillRect(x, y, size, size);
          }
          ctx.strokeRect(x + 0.5, y + 0.5, size, size);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
  }

  /* ---- [03] ClickSparkLayer (React Bits ClickSpark) ---- */
  function mountClickSpark() {
    if (reduced) return;
    document.addEventListener('click', e => {
      const target = e.target.closest('button, .metric-pill, .roster-card');
      if (!target) return;
      const box = el('span', 'ac-spark-burst');
      box.style.left = e.clientX + 'px';
      box.style.top = e.clientY + 'px';
      for (let i = 0; i < 6; i++) {
        const ray = el('i', 'ac-spark-ray');
        ray.style.setProperty('--ang', (i * 60) + 'deg');
        box.append(ray);
      }
      document.body.append(box);
      setTimeout(() => box.remove(), 480);
    }, { passive: true });
  }

  /* ---- [04][05][06][07][33] 全局书案顶部微工具带 ---- */
  let audioCtx = null, audioGain = null, audioOn = false;
  function toggleAmbientSound(buttonEl) {
    try {
      if (!audioOn) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { say('当前浏览器不支持书房氛围音'); return; }
        if (!audioCtx) {
          audioCtx = new AC();
          const bufSize = audioCtx.sampleRate * 2;
          const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
          const data = buf.getChannelData(0);
          let last = 0;
          for (let i = 0; i < bufSize; i++) {
            const white = Math.random() * 2 - 1;
            data[i] = (last + 0.02 * white) / 1.02;
            last = data[i];
            data[i] *= 2.4;
          }
          const src = audioCtx.createBufferSource();
          src.buffer = buf; src.loop = true;
          const filter = audioCtx.createBiquadFilter();
          filter.type = 'lowpass'; filter.frequency.value = 520;
          audioGain = audioCtx.createGain();
          audioGain.gain.value = 0.045;
          src.connect(filter); filter.connect(audioGain); audioGain.connect(audioCtx.destination);
          src.start();
        } else if (audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
        audioGain.gain.setTargetAtTime(0.045, audioCtx.currentTime, 0.25);
        audioOn = true;
        say('已开启静谧书房雨声白噪音');
      } else {
        if (audioGain && audioCtx) audioGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.2);
        audioOn = false;
        say('已关闭书房氛围音');
      }
      if (buttonEl) {
        buttonEl.setAttribute('aria-pressed', String(audioOn));
        buttonEl.textContent = audioOn ? '雨声 · 开' : '书房雨声';
      }
    } catch (e) { say('音频初始化未就绪'); }
  }

  function applyTone(tone) {
    document.documentElement.dataset.atelierTone = tone;
    try { localStorage.setItem('gj_atelier_tone', tone); } catch (e) {}
    document.querySelectorAll('.ac-tone-btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tone === tone)));
  }

  function getTimeGreeting(hr) {
    if (hr < 5) return ['子夜深宵', '深夜寒重，审稿虽要紧，也别忘了早些歇息'];
    if (hr < 9) return ['晨光熹微', '晨光正好，泡盏清茶，慢慢展开今日第一卷'];
    if (hr < 11.5) return ['上午研读', '清气朗朗，思维最明，正是细校立论的好辰光'];
    if (hr < 14) return ['午间小憩', '午时将近，读完这段不妨起身舒展、吃口热饭'];
    if (hr < 18) return ['午后批注', '午后静谧，慢品字句，记得喝口温水润润嗓'];
    if (hr < 22) return ['华灯初上', '暮色四合，灯下审稿请护好双眼，劳逸相宜'];
    return ['灯下夜读', '夜深露重，审完这一卷便早些休息，莫熬坏了神思'];
  }

  function mountTopRibbon() {
    const topBar = document.querySelector('.workspace-top');
    if (!topBar) return;
    const ribbon = el('div', 'ac-top-ribbon');
    // [04] AtelierStatusTicker（实时时钟 + 分时段关怀寄语）
    const ticker = el('span', 'ac-ticker');
    const clockEl = el('time', 'ac-clock', '');
    const stageEl = el('b', 'ac-stage', '');
    const careEl = el('span', 'ac-care-msg', '');
    ticker.append(el('i', 'ac-dot'), clockEl, stageEl, careEl);
    const updateClock = () => {
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      clockEl.textContent = pad(now.getHours()) + ':' + pad(now.getMinutes());
      clockEl.setAttribute('datetime', now.toISOString());
      const [stage, care] = getTimeGreeting(now.getHours() + now.getMinutes() / 60);
      stageEl.textContent = stage;
      careEl.textContent = '· ' + care;
    };
    updateClock();
    setInterval(updateClock, 15000);
    // [07] ZenFocusToggle
    const zenBtn = btn('沉浸专注', () => {
      const on = document.body.classList.toggle('ac-zen');
      zenBtn.setAttribute('aria-pressed', String(on));
      say(on ? '已进入沉浸审稿模式（隐藏多余装饰）' : '已恢复完整书案视图');
    }, 'ac-chip-btn');
    zenBtn.setAttribute('aria-pressed', 'false');
    // [33] AmbientSoundscapeToggle
    const soundBtn = btn('书房雨声', () => toggleAmbientSound(soundBtn), 'ac-chip-btn');
    soundBtn.setAttribute('aria-pressed', 'false');
    // [05] QuickCommandTrigger
    const cmdBtn = btn('⌘K 快捷指令', openCommandPalette, 'ac-chip-btn ac-cmd-btn');
    ribbon.append(ticker, zenBtn, soundBtn, cmdBtn);
    topBar.after(ribbon);
    document.documentElement.dataset.atelierTone = 'ivory';
  }

  /* ---- [08] BackToTopSeal ---- */
  function mountBackToTop() {
    const b = btn('上', () => {
      const active = !($('startView').classList.contains('hidden'))
        ? document.querySelector('.start-main')
        : (!($('chatFlow').classList.contains('hidden')) ? $('chatFlow') : $('reportView'));
      if (active) active.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    }, 'ac-back-top');
    b.id = 'acBackTop';
    b.title = '返回顶部';
    b.setAttribute('aria-label', '返回顶部');
    document.body.append(b);
  }

  /* ---- [09] FloatingAtelierDock (React Bits Dock · 东方鎏金线性 SVG 图标) ---- */
  function mountFloatingDock() {
    const dock = el('nav', 'ac-dock');
    dock.setAttribute('aria-label', '书案悬浮快捷坞');
    const svg = body => '<svg class="ac-dock-svg" viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>';
    const items = [
      {
        ico: svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 7h7M9 11h5"/>'),
        label: '学科参考库',
        fn: () => $('libBtn1')?.click()
      },
      {
        ico: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M12 10.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z"/>'),
        label: '书僮批量理卷',
        fn: () => { $('libBtn1')?.click(); setTimeout(() => $('libLocalBtn')?.click(), 120); }
      },
      {
        ico: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a13.5 13.5 0 0 1 0 18"/><path d="M12 3a13.5 13.5 0 0 0 0 18"/>'),
        label: '采撷网页佳文',
        fn: () => { $('libBtn1')?.click(); setTimeout(() => $('libIngestBtn')?.click(), 120); }
      },
      {
        ico: svg('<path d="M6 3h11a2 2 0 0 1 2 2v12a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8 8h7M8 12h7M8 16h4"/>'),
        label: '历史评审',
        fn: () => $('histBtn')?.click()
      },
      {
        ico: svg('<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/><path d="M9 8h6"/>'),
        label: '藏稿阁',
        fn: () => $('collBtn1')?.click()
      },
      {
        ico: svg('<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"/>'),
        label: '快捷指令 (Ctrl+K)',
        fn: openCommandPalette
      },
      {
        ico: svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M10.5 10h.01M14 10h.01M17.5 10h.01M7 14h10"/>'),
        label: '快捷键速查',
        fn: openShortcutsModal
      }
    ];
    const btns = items.map(it => {
      const b = btn('', it.fn, 'ac-dock-item');
      const icoSpan = el('span', 'ac-dock-ico');
      icoSpan.innerHTML = it.ico;
      b.append(icoSpan, el('span', 'ac-dock-tip', it.label));
      b.setAttribute('aria-label', it.label);
      dock.append(b);
      return b;
    });
    if (canHover && !reduced) {
      dock.addEventListener('pointermove', e => {
        btns.forEach(b => {
          const r = b.getBoundingClientRect();
          const dist = Math.abs(e.clientY - (r.top + r.height / 2));
          const scale = Math.max(1, 1.3 - (dist / 120) * 0.3);
          b.style.setProperty('--dock-s', scale.toFixed(3));
        });
      });
      dock.addEventListener('pointerleave', () => {
        btns.forEach(b => b.style.setProperty('--dock-s', '1'));
      });
    }
    document.body.append(dock);
  }

  /* ---- [10] CommandPaletteModal (Ctrl+K) ---- */
  const COMMANDS = [
    { name: '体验三栏审稿台（示例预览）', tag: '演示', fn: () => $('demoHint')?.click() },
    { name: '打开学科参考库', tag: '语料', fn: () => $('libBtn1')?.click() },
    { name: '书僮批量理卷（复制理卷口令）', tag: '书库', fn: () => { $('libBtn1')?.click(); setTimeout(() => $('libLocalBtn')?.click(), 120); } },
    { name: '采撷网页佳文收入参考库', tag: '书库', fn: () => { $('libBtn1')?.click(); setTimeout(() => $('libIngestBtn')?.click(), 120); } },
    { name: '填入 AI × 社会学实战试评稿', tag: '示例', fn: () => $('loadAiSocPaper')?.click() },
    { name: '填入教育学示例稿件', tag: '示例', fn: () => $('loadExamplePaper')?.click() },
    { name: '打开历史评审卷宗', tag: '归档', fn: () => $('histBtn')?.click() },
    { name: '打开我的收藏（藏稿阁）', tag: '归档', fn: () => $('collBtn1')?.click() },
    { name: '打开评审工坊（模型与自定义视角）', tag: '工坊', fn: () => $('setupBtn1')?.click() },
    { name: '开启 / 关闭新手教程气泡', tag: '帮助', fn: () => $('tourBtn1')?.click() }
  ];

  function openCommandPalette() {
    let dlg = $('acCmdDialog');
    if (!dlg) {
      dlg = el('dialog', 'ac-modal');
      dlg.id = 'acCmdDialog';
      dlg.setAttribute('aria-label', '全局快捷指令盘');
      const head = el('div', 'ac-modal-head');
      const inp = el('input', 'ac-cmd-input');
      inp.id = 'acCmdInput'; inp.type = 'search'; inp.placeholder = '输入关键词搜索任意功能，如“参考库”“Agent”“色温”…';
      head.append(inp, btn('Esc', () => dlg.close(), 'ac-mini-close'));
      const list = el('div', 'ac-cmd-list');
      list.id = 'acCmdList';
      dlg.append(head, list);
      document.body.append(dlg);
      const render = () => {
        const q = inp.value.trim().toLowerCase();
        list.replaceChildren();
        const hits = COMMANDS.filter(c => !q || (c.name + c.tag).toLowerCase().includes(q));
        if (!hits.length) { list.append(el('div', 'ac-cmd-empty', '未找到匹配指令')); return; }
        hits.forEach(c => {
          const row = btn('', () => { dlg.close(); c.fn(); }, 'ac-cmd-row');
          row.append(el('span', '', c.name), el('em', '', c.tag));
          list.append(row);
        });
      };
      inp.oninput = render;
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { const first = list.querySelector('.ac-cmd-row'); if (first) { e.preventDefault(); first.click(); } }
      });
      dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
      render();
    }
    if (!dlg.open) dlg.showModal();
    const inp = $('acCmdInput');
    if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input')); inp.focus(); }
  }

  /* ---- [11] ShortcutCheatSheet ---- */
  function openShortcutsModal() {
    let dlg = $('acKeyDialog');
    if (!dlg) {
      dlg = el('dialog', 'ac-modal');
      dlg.id = 'acKeyDialog';
      dlg.setAttribute('aria-label', '键盘快捷键速查');
      const head = el('div', 'ac-modal-head');
      head.append(el('b', '', '键盘快捷键速查'), btn('关闭', () => dlg.close(), 'ac-mini-close'));
      const body = el('div', 'ac-key-grid');
      [
        ['Ctrl + K', '打开全局快捷指令盘'],
        ['Ctrl + Enter', '在正文编辑区直接开始评阅'],
        ['Esc', '退出新手教程 / 关闭当前弹窗'],
        ['@ + 名字', '在评审讨论中定向追问某位评审'],
        ['鼠标划词', '在意见书或讨论中呼出悬浮标注工具栏']
      ].forEach(([k, d]) => {
        const r = el('div', 'ac-key-row');
        r.append(el('kbd', '', k), el('span', '', d));
        body.append(r);
      });
      dlg.append(head, body);
      dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
      document.body.append(dlg);
    }
    if (!dlg.open) dlg.showModal();
  }

  /* ---- [12–19] Card 01 稿笺智能仪表盘 & 清洗工具套件 ---- */
  function mountManuscriptTools() {
    const ta = $('paperInput');
    const help = document.querySelector('.manuscript .field-help');
    if (!ta || !help) return;

    // [12] WordCountLiveRing + [13] ReadingTimeEstimator + [18] ParagraphCounterChip
    const meter = el('div', 'ac-manuscript-meter');
    meter.innerHTML = '<div class="ac-ring-wrap"><svg class="ac-ring" viewBox="0 0 36 36"><circle class="ac-ring-bg" cx="18" cy="18" r="15"/><circle id="acRingFill" class="ac-ring-fg" cx="18" cy="18" r="15"/></svg><span id="acRingText">0%</span></div>';
    const est = el('div', 'ac-meter-stats');
    const timeEl = el('span', 'ac-meter-chip', '通读约 0 分钟 · 评阅约 35 秒');
    const paraEl = el('span', 'ac-meter-chip', '0 段 · 均 0 字/段');
    est.append(timeEl, paraEl);
    meter.append(est);

    // [14] ManuscriptStructureRadar（5 维结构指示灯）
    const radar = el('div', 'ac-structure-radar');
    radar.setAttribute('aria-label', '论文结构速览');
    const dims = [
      ['title', '标题'],
      ['abstract', '摘要/问题'],
      ['method', '方法/样本'],
      ['result', '结果/结论'],
      ['cite', '引文/文献']
    ];
    const dimNodes = {};
    dims.forEach(([k, lbl]) => {
      const pill = el('span', 'ac-radar-dot', lbl);
      radar.append(pill);
      dimNodes[k] = pill;
    });

    // [15][16][17][19] 稿笺清洗与草稿暂存工具条
    const tools = el('div', 'ac-paper-tools');
    // [16] PaperFormatCleaner
    tools.append(btn('去除多余空行', () => {
      if (!ta.value.trim()) { say('正文为空'); return; }
      ta.value = ta.value.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+\n/g, '\n').trim();
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      say('已清理多余空行与行尾空格');
    }, 'ac-tool-pill'));
    // [17] PunctuationNormalizer
    tools.append(btn('规整标点排版', () => {
      if (!ta.value.trim()) { say('正文为空'); return; }
      ta.value = ta.value.replace(/([\u4e00-\u9fff]),/g, '$1，').replace(/([\u4e00-\u9fff])\./g, '$1。').replace(/ {2,}/g, ' ');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      say('已规整中英文混排标点');
    }, 'ac-tool-pill'));
    // [19] DraftSnapshotChip
    tools.append(btn('暂存草稿', () => {
      if (!ta.value.trim()) { say('暂无正文可暂存'); return; }
      try { localStorage.setItem('gj_draft_backup', ta.value); say('已暂存草稿到本机浏览器'); } catch (e) { say('暂存失败'); }
    }, 'ac-tool-pill'));
    tools.append(btn('恢复草稿', () => {
      try {
        const d = localStorage.getItem('gj_draft_backup') || '';
        if (!d) { say('暂无已暂存的草稿'); return; }
        ta.value = d; ta.dispatchEvent(new Event('input', { bubbles: true }));
        say('已恢复上次暂存的草稿（' + d.length + ' 字）');
      } catch (e) {}
    }, 'ac-tool-pill'));

    help.after(meter, radar, tools);

    const refresh = () => {
      const txt = ta.value.trim();
      const len = txt.length;
      const pct = Math.min(100, Math.round((len / 50) * 100));
      const ring = $('acRingFill'), rtxt = $('acRingText');
      if (ring) ring.style.strokeDashoffset = String(94.25 - (94.25 * pct) / 100);
      if (rtxt) rtxt.textContent = len >= 50 ? '✓' : pct + '%';
      const mins = Math.max(1, Math.ceil(len / 450));
      const secs = Math.min(110, 28 + Math.round(len / 260));
      timeEl.textContent = len ? ('通读约 ' + mins + ' 分钟 · 评阅约 ' + secs + ' 秒') : '待导入稿件 · 至少 50 字';
      const paras = txt ? txt.split(/\n+/).map(s => s.trim()).filter(Boolean) : [];
      const avg = paras.length ? Math.round(len / paras.length) : 0;
      paraEl.textContent = paras.length + ' 段 · 均 ' + avg + ' 字/段';

      dimNodes.title.classList.toggle('hit', paras.length > 0 && paras[0].length <= 65);
      dimNodes.abstract.classList.toggle('hit', /摘要|研究问题|本文|探讨|旨在|abstract/i.test(txt));
      dimNodes.method.classList.toggle('hit', /方法|样本|问卷|实验|访谈|对照|数据|模型|method/i.test(txt));
      dimNodes.result.classList.toggle('hit', /结果|发现|表明|结论|由此可见|讨论|conclusion/i.test(txt));
      dimNodes.cite.classList.toggle('hit', /（\d{4}）|\(\d{4}\)|等人|et al|参考文献|\[\d+\]/i.test(txt));
    };
    ta.addEventListener('input', refresh);
    ta.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); $('startBtn')?.click(); }
    });
    refresh();
  }

  /* ---- [20][21][22][32] Card 02 学科风向标、评阅节奏、学术核查清单 & 本地 Agent 快捷入口 ---- */
  function mountConfigEnhancements() {
    const cfg = document.querySelector('.config-panel');
    const preflight = document.querySelector('.config-panel .preflight');
    if (!cfg || !preflight) return;

    // [22] CitationRuleChecklist（支持双向勾选/取消，且与文本框内容实时同步）
    const clWrap = el('div', 'ac-rule-checklist');
    clWrap.append(el('span', 'ac-mini-label', '常用治学尺规（点击追加或再次点击取消）'));
    const clRow = el('div', 'ac-check-pills');
    const rules = [
      ['因果边界', '请重点核查结论是否超出研究设计所能支持的因果推论边界。'],
      ['样本披露', '凡报告问卷或实验结果，须核查是否说明样本量、有效答卷数与回收率。'],
      ['文献核对', '凡涉及既有文献或数据，须区分稿内依据与待核实的稿外材料。'],
      ['术语一致', '核查全文核心概念与学术术语表述是否前后一致。']
    ];
    const ci = $('criteriaInput');
    const ruleBtns = rules.map(([lbl, sentence]) => {
      const b = btn('+ ' + lbl, () => {
        if (!ci) return;
        const lines = ci.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const idx = lines.indexOf(sentence);
        if (idx >= 0) {
          lines.splice(idx, 1);
          ci.value = lines.join('\n');
          ci.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          lines.push(sentence);
          ci.value = lines.join('\n');
          ci.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, 'ac-rule-pill');
      b.setAttribute('aria-pressed', 'false');
      clRow.append(b);
      return [b, lbl, sentence];
    });
    const syncRulePills = () => {
      const val = ci ? ci.value : '';
      ruleBtns.forEach(([b, lbl, sentence]) => {
        const on = val.includes(sentence);
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
        b.textContent = (on ? '✓ ' : '+ ') + lbl;
      });
    };
    if (ci) ci.addEventListener('input', syncRulePills);
    syncRulePills();
    clWrap.append(clRow);

    // [21] ReviewModeToggle + [32] LocalCorpusQuickLaunch（与评审工坊 #cfgDyn 双向实时同步）
    const modeRow = el('div', 'ac-mode-strip');
    const readDyn = () => {
      try { return !!JSON.parse(localStorage.getItem('gj_cfg') || '{}').dyn; } catch (e) { return false; }
    };
    const dynBtn = btn('', () => {
      const next = !readDyn();
      const chk = $('cfgDyn');
      if (chk) chk.checked = next;
      try {
        const c = JSON.parse(localStorage.getItem('gj_cfg') || '{}');
        c.dyn = next;
        localStorage.setItem('gj_cfg', JSON.stringify(c));
      } catch (e) {}
      syncDynBtn();
      say(next ? '已开启「主编点将」：评阅时由主编逐位点名并给出审稿提示' : '已切回「两轮会审」：五席按标准顺序交叉复核');
    }, 'ac-tool-pill');
    const syncDynBtn = () => {
      const on = readDyn();
      const chk = $('cfgDyn');
      if (chk) chk.checked = on;
      dynBtn.textContent = on ? '✓ 评阅仪程：主编点将' : '评阅仪程：两轮会审';
      dynBtn.setAttribute('aria-pressed', String(on));
    };
    syncDynBtn();
    const saveCfgBtn = $('saveCfg');
    if (saveCfgBtn) saveCfgBtn.addEventListener('click', () => setTimeout(syncDynBtn, 40));
    const agentBtn = btn('书僮批量理卷 →', () => {
      $('libBtn1')?.click();
      setTimeout(() => $('libLocalBtn')?.click(), 120);
    }, 'ac-tool-pill ac-tool-accent');
    modeRow.append(dynBtn, agentBtn);

    preflight.before(clWrap, modeRow);
  }

  /* ---- [23] EvidenceFlowInteractive（让首屏 FIG.01 变成可交互 3 学科案例） ---- */
  function mountInteractiveHeroFig() {
    const artIndex = document.querySelector('.hero-art .art-index');
    const graphic = document.querySelector('.hero-art .evidence-graphic');
    if (!artIndex || !graphic) return;
    const cases = [
      { key: 'edu', label: '教育学', para: '¶ 03', q: '“课堂互评是写作成绩提高的唯一原因”', ref: '单组前后测不能作排他性因果推论', verdict: '✓ 有据可查' },
      { key: 'soc', label: 'AI 社会学', para: '¶ 05', q: '“语言模型话语直接反映群体真实行动”', ref: '硅基采样存在群体内部方差坍缩', verdict: '✓ 核验原段' },
      { key: 'stat', label: '问卷统计', para: '¶ 04', q: '“学生在期末问卷中普遍认可该方案”', ref: '匿名问卷须披露有效答卷数与比例', verdict: '⚠ 待核实' }
    ];
    const tabs = el('div', 'ac-fig-tabs');
    cases.forEach((c, idx) => {
      const tb = btn(c.label, () => {
        tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === tb)));
        const papers = graphic.querySelectorAll('.graphic-paper');
        if (papers[0]) {
          const em = papers[0].querySelector('em'), b = papers[0].querySelector('b');
          if (em) em.textContent = c.para;
          if (b) b.textContent = c.q;
        }
        if (papers[1]) {
          const b = papers[1].querySelector('b');
          if (b) b.textContent = c.ref;
        }
        const vb = graphic.querySelector('.graphic-verdict b');
        if (vb) vb.textContent = c.verdict;
      }, 'ac-fig-tab');
      tb.setAttribute('aria-pressed', String(idx === 0));
      tabs.append(tb);
    });
    artIndex.after(tabs);
  }

  /* ---- [20] DisciplineShowcaseBar + [24] ReviewerMatrixCompare + [25] QuoteOfTheDayCard ---- */
  function mountShowcaseSection() {
    const exStrip = document.querySelector('.ex-libris-strip');
    if (!exStrip) return;

    const grid = el('section', 'ac-showcase-grid');
    grid.setAttribute('aria-label', '学科风向、评审矩阵与治学格言');

    // [20] DisciplineShowcaseBar
    const discCard = el('div', 'ac-sc-card fx-spotlight');
    discCard.append(el('span', 'ac-sc-eyebrow', 'DISCIPLINES / 典藏参考书目'), el('h3', '', '预置学科书目'));
    const dList = el('div', 'ac-disc-cards');
    [
      ['教育学与教学研究', '因果推论边界 · 准实验对照组 · 问卷有效回收率 · 评分信度'],
      ['AI 与社会学', '硅基采样方差坍缩 · 模型拟态与真实行动切割 · 提示词敏感性']
    ].forEach(([name, desc]) => {
      const item = btn('', () => {
        const sel = $('startDiscipline');
        if (sel && [...sel.options].some(o => o.value === name)) {
          sel.value = name; sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        say('已切换参考库学科为「' + name + '」');
      }, 'ac-disc-item');
      item.append(el('b', '', name), el('span', '', desc));
      dList.append(item);
    });
    discCard.append(dList);

    // [24] ReviewerMatrixCompare
    const matCard = el('div', 'ac-sc-card fx-spotlight');
    matCard.append(el('span', 'ac-sc-eyebrow', 'WEIGHT MATRIX / 五席侧重'), el('h3', '', '五位评审维度覆盖'));
    const bars = el('div', 'ac-matrix-bars');
    [
      ['主编 · 全局收敛', 92],
      ['审稿人 · 证据边界', 95],
      ['方法论 · 逻辑严谨', 98],
      ['语言编辑 · 表达润色', 88],
      ['辩护人 · 反证平衡', 90]
    ].forEach(([lbl, val]) => {
      const row = el('div', 'ac-bar-row');
      row.append(el('span', '', lbl));
      const track = el('div', 'ac-bar-track');
      const fill = el('i', 'ac-bar-fill'); fill.style.width = val + '%';
      track.append(fill); row.append(track, el('em', '', val + '%'));
      bars.append(row);
    });
    matCard.append(bars);

    // [25] QuoteOfTheDayCard
    const quotes = [
      ['大胆假设，小心求证。', '胡适 · 治学方法'],
      ['古今之成大事业、大学问者，必经过三种之境界。', '王国维 ·《人间词话》'],
      ['科学不是真理的占有，而是对真理不懈的批判性探索。', '卡尔·波普尔 ·《科学发现的逻辑》'],
      ['各美其美，美人之美，美美与共，天下大同。', '费孝通 · 社会学田野反思'],
      ['无征不信，不信民弗从。', '《礼记·中庸》· 学术考据准则']
    ];
    let qIdx = new Date().getDate() % quotes.length;
    const qCard = el('div', 'ac-sc-card ac-quote-card fx-spotlight');
    qCard.append(el('span', 'ac-sc-eyebrow', 'MAXIM / 书案治学签'));
    const qText = el('blockquote', 'ac-quote-txt', '“' + quotes[qIdx][0] + '”');
    const qBy = el('div', 'ac-quote-by', '—— ' + quotes[qIdx][1]);
    const qNext = btn('换一签 ↻', () => {
      qIdx = (qIdx + 1) % quotes.length;
      qText.textContent = '“' + quotes[qIdx][0] + '”';
      qBy.textContent = '—— ' + quotes[qIdx][1];
    }, 'ac-tool-pill');
    qCard.append(qText, qBy, qNext);

    grid.append(discCard, matCard, qCard);
    exStrip.before(grid);
  }

  /* ---- [26][27][28][29][30] 意见书与评审讨论动态增强组件 ---- */
  function enhanceReportUI(container) {
    const rp = container && container.querySelector('.report');
    if (!rp || rp.dataset.acReportDone) return;
    rp.dataset.acReportDone = '1';
    const toolbar = rp.querySelector('.rp-toolbar');
    const issues = [...rp.querySelectorAll('.issue')];
    if (!toolbar || !issues.length) return;

    // [26] ReportDecisionSummaryBar + [30] PrintPreviewBanner
    const summaryBar = el('div', 'ac-rp-summary-bar');
    const updateSummary = () => {
      let adopt = 0, hold = 0, pending = 0, withRef = 0;
      issues.forEach(card => {
        const sel = card.querySelector('.review-decision select');
        const v = sel ? sel.value : '待审定';
        if (v === '采纳建议') adopt++;
        else if (v === '保留意见') hold++;
        else pending++;
        if (card.querySelector('.ref-cite-line')) withRef++;
      });
      summaryBar.replaceChildren(
        el('span', 'ac-stat-pill ok', '已采纳 ' + adopt),
        el('span', 'ac-stat-pill', '待审定 ' + pending),
        el('span', 'ac-stat-pill warn', '保留意见 ' + hold),
        el('span', 'ac-stat-pill accent', '含参考依据 ' + withRef),
        el('span', 'ac-export-hint', '交付支持：打印存档 · 学生版 Markdown · 学生版 DOCX')
      );
    };
    issues.forEach(c => { const s = c.querySelector('.review-decision select'); if (s) s.addEventListener('change', updateSummary); });
    updateSummary();

    // [27] ReportPriorityFilterBar
    const filterBar = el('div', 'ac-rp-filter-bar');
    filterBar.append(el('span', 'ac-mini-label', '筛选意见：'));
    [
      ['all', '全部 (' + issues.length + ')'],
      ['high', '高优先'],
      ['pending', '待核实'],
      ['ref', '含参考依据']
    ].forEach(([mode, lbl], idx) => {
      const fb = btn(lbl, () => {
        filterBar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === fb)));
        issues.forEach(card => {
          let show = true;
          if (mode === 'high') show = (card.querySelector('.priority')?.textContent || '').includes('高');
          else if (mode === 'pending') show = card.classList.contains('pending');
          else if (mode === 'ref') show = !!card.querySelector('.ref-cite-line');
          card.classList.toggle('hidden', !show);
        });
      }, 'ac-tool-pill');
      fb.setAttribute('aria-pressed', String(idx === 0));
      filterBar.append(fb);
    });
    toolbar.after(summaryBar, filterBar);
  }

  function mountDiscussionEnhancements() {
    const tools = $('discussionTools');
    const chatFlow = $('chatFlow');
    if (tools && !$('acQuickPrompts')) {
      // [29] QuickPromptChips
      const bar = el('div', 'ac-quick-prompts');
      bar.id = 'acQuickPrompts';
      ['请给出更温和的措辞建议', '这条批评是否存在反例？', '如何补充对照组设计？', '帮我提炼发给学生的 3 条重点'].forEach(q => {
        bar.append(btn(q, () => {
          const inp = $('userInput');
          if (inp) { inp.value = q; inp.focus(); }
        }, 'ac-tool-pill'));
      });
      tools.prepend(bar);
    }
    if (chatFlow && !$('acRoleFilter')) {
      // [28] DiscussionRoleFilterBar
      const rf = el('div', 'ac-role-filter hidden');
      rf.id = 'acRoleFilter';
      rf.append(el('span', 'ac-mini-label', '按评审视角筛选：'));
      [['all', '全部发言'], ['chair', '主编'], ['reviewer', '审稿人'], ['methodologist', '方法论'], ['linguist', '语言编辑'], ['defender', '辩护人']].forEach(([k, lbl], idx) => {
        const b = btn(lbl, () => {
          rf.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
          chatFlow.querySelectorAll('.msg').forEach(m => {
            m.classList.toggle('hidden', k !== 'all' && !m.classList.contains('role-' + k) && !m.classList.contains('me'));
          });
        }, 'ac-tool-pill');
        b.setAttribute('aria-pressed', String(idx === 0));
        rf.append(b);
      });
      chatFlow.before(rf);
      const syncVis = () => rf.classList.toggle('hidden', chatFlow.classList.contains('hidden'));
      new MutationObserver(syncVis).observe(chatFlow, { attributes: true, attributeFilter: ['class'] });
      syncVis();
    }
  }

  /* ---- 评审工坊：TokenDance 实时模型直选器 & 备选模型胶囊池 ---- */
  function mountWorkshopModelPicker() {
    const drawer = $('drawer');
    const fbInput = $('cfgFallback');
    const grid = document.querySelector('.ws-models-grid');
    if (!drawer || !fbInput || !grid) return;

    const DEFAULT_MODELS = [
      'deepseek-v4-pro', 'deepseek-v4.1-flash', 'deepseek-flash-latest',
      'glm-5', 'glm-5.1', 'glm-5.2', 'glm-5.3', 'glm-5.3-flash', 'glm-5.4', 'glm-4.7',
      'kimi-k2.6', 'kimi-k2.5', 'kimi-k3', 'kimi-k3.1-pro',
      'qwen3.5-flash', 'qwen3.5-plus', 'qwen3.7-max', 'qwen3.8-flash', 'qwen3.8-max', 'qwen4-max',
      'minimax-m2.5', 'minimax-m2.7', 'minimax-m3', 'minimax-m3.1-flash',
      'seed-2.1-pro', 'seed-2.1-turbo', 'step-3.7-flash', 'mimo-v2.6-pro', 'ernie-5.5-flash-preview', 'hy4'
    ];
    const QUICK_FALLBACKS = [
      'glm-5', 'qwen3.5-flash', 'deepseek-v4.1-flash', 'kimi-k2.6',
      'minimax-m2.5', 'glm-5.3-flash', 'qwen3.8-flash', 'seed-2.1-turbo'
    ];
    const NON_CHAT_RE = /image|video|t2v|i2v|r2v|tts|asr|audio|speech|song|3d|ocr|embedding|rerank|seedream|seedance|kling|happyhorse|wan3\.|web-search|web-reader|fetch|slide|effects|avatar|voicedesign|voiceclone|unifuncs|bocha|ateve|cogevol|spark-x|dots-3-note|longcat/i;

    let modelList = [...DEFAULT_MODELS];
    let loadedLive = false;

    const groupModels = list => {
      const groups = [
        ['DeepSeek', []],
        ['GLM 智谱', []],
        ['Kimi 月之暗面', []],
        ['Qwen 通义', []],
        ['MiniMax', []],
        ['Seed 豆包', []],
        ['其他对话模型', []]
      ];
      const uniq = [...new Set(list)].sort((a, b) => a.localeCompare(b));
      uniq.forEach(id => {
        const s = id.toLowerCase();
        if (s.startsWith('deepseek')) groups[0][1].push(id);
        else if (s.startsWith('glm')) groups[1][1].push(id);
        else if (s.startsWith('kimi')) groups[2][1].push(id);
        else if (s.startsWith('qwen')) groups[3][1].push(id);
        else if (s.startsWith('minimax')) groups[4][1].push(id);
        else if (s.startsWith('seed')) groups[5][1].push(id);
        else groups[6][1].push(id);
      });
      return groups.filter(([, arr]) => arr.length > 0);
    };

    const fillSelect = (sel, currentVal, includeCustom = true, placeholder = '') => {
      sel.replaceChildren();
      if (placeholder) {
        const ph = el('option', '', placeholder);
        ph.value = '';
        sel.append(ph);
      }
      const grouped = groupModels(modelList);
      const exists = modelList.includes(currentVal);
      if (currentVal && !exists && includeCustom) {
        const curOpt = el('option', '', currentVal + '（当前自定义）');
        curOpt.value = currentVal;
        sel.append(curOpt);
      }
      grouped.forEach(([label, arr]) => {
        const og = el('optgroup');
        og.label = label;
        arr.forEach(id => {
          const op = el('option', '', id);
          op.value = id;
          og.append(op);
        });
        sel.append(og);
      });
      if (includeCustom) {
        const customOpt = el('option', '', '✎ 手动输入其他模型名…');
        customOpt.value = '__custom__';
        sel.append(customOpt);
      }
      if (currentVal) sel.value = currentVal;
    };

    // 备选模型双向点选池
    const fbWrap = el('div', 'ws-fallback-picker');
    const fbBar = el('div', 'ws-fb-bar');
    const fbStatus = el('span', 'ws-fb-status', 'TokenDance 对话模型（点击勾选或取消备选）');
    const fbMore = el('select', 'ws-fb-more');
    fbMore.setAttribute('aria-label', '添加更多 TokenDance 备选模型');
    fbBar.append(fbStatus, fbMore);
    const fbPills = el('div', 'ws-fb-pills');
    fbWrap.append(fbBar, fbPills);
    fbInput.after(fbWrap);

    const getFbList = () => fbInput.value.split(/[,，\s]+/).map(s => s.trim()).filter(Boolean);
    const setFbList = arr => {
      fbInput.value = [...new Set(arr)].join(',');
      fbInput.dispatchEvent(new Event('input', { bubbles: true }));
    };

    const renderFbPills = () => {
      const selected = getFbList();
      const pool = [...new Set([...QUICK_FALLBACKS.filter(m => modelList.includes(m) || DEFAULT_MODELS.includes(m)), ...selected])];
      fbPills.replaceChildren();
      pool.forEach(m => {
        const on = selected.includes(m);
        const p = btn((on ? '✓ ' : '+ ') + m, () => {
          const cur = getFbList();
          const idx = cur.indexOf(m);
          if (idx >= 0) cur.splice(idx, 1);
          else cur.push(m);
          setFbList(cur);
        }, 'ws-fb-pill' + (on ? ' active' : ''));
        p.setAttribute('aria-pressed', String(on));
        fbPills.append(p);
      });
      fillSelect(fbMore, '', false, '+ 更多模型…');
    };

    fbMore.onchange = () => {
      const v = fbMore.value;
      fbMore.value = '';
      if (!v) return;
      const cur = getFbList();
      if (!cur.includes(v)) {
        cur.push(v);
        setFbList(cur);
        say('已将 ' + v + ' 加入备选模型');
      }
    };
    fbInput.addEventListener('input', renderFbPills);

    // 五席 & 自定义角色模型行升级为直选下拉
    const bindRow = row => {
      const inp = row.querySelector('input[type="text"]');
      if (!inp || row.dataset.wsBound) return;
      row.dataset.wsBound = '1';
      const box = el('div', 'ws-model-box');
      const sel = el('select', 'ws-model-select');
      sel.setAttribute('aria-label', inp.getAttribute('aria-label') || '选择模型');
      inp.after(box);
      box.append(sel, inp);
      inp.classList.add('ws-model-custom-input', 'hidden');

      sel.onchange = () => {
        if (sel.value === '__custom__') {
          inp.classList.remove('hidden');
          inp.focus();
          inp.select();
        } else {
          inp.value = sel.value;
          inp.classList.add('hidden');
          inp.dispatchEvent(new Event('input', { bubbles: true }));
        }
      };
      inp.addEventListener('blur', () => {
        const v = inp.value.trim();
        if (v) {
          fillSelect(sel, v, true);
          inp.classList.add('hidden');
        }
      });
      fillSelect(sel, inp.value.trim(), true);
    };

    const syncAllRows = () => {
      grid.querySelectorAll('.mrow').forEach(row => {
        bindRow(row);
        const inp = row.querySelector('input[type="text"]');
        const sel = row.querySelector('.ws-model-select');
        if (inp && sel) {
          fillSelect(sel, inp.value.trim(), true);
          inp.classList.add('hidden');
        }
      });
      renderFbPills();
    };

    const loadLiveModels = async () => {
      if (loadedLive) { syncAllRows(); return; }
      try {
        const base = typeof window.API_BASE === 'string' ? window.API_BASE : '';
        const r = await fetch(base + '/api/models');
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        const raw = Array.isArray(j?.data) ? j.data.map(x => x && x.id).filter(Boolean) : [];
        const chats = raw.filter(id => !NON_CHAT_RE.test(id));
        if (chats.length >= 5) {
          modelList = chats;
          loadedLive = true;
          fbStatus.textContent = '已同步 TokenDance ' + chats.length + ' 款对话模型（点击勾选备选）';
        }
      } catch (e) {
        fbStatus.textContent = '已加载 TokenDance 常用对话模型（点击勾选备选）';
      }
      syncAllRows();
    };

    const customRows = $('customModelRows');
    if (customRows) {
      new MutationObserver(() => syncAllRows()).observe(customRows, { childList: true });
    }
    new MutationObserver(() => {
      if (drawer.open) loadLiveModels();
    }).observe(drawer, { attributes: true, attributeFilter: ['open'] });
    syncAllRows();
  }

  function bootComponents() {
    mountReadingProgress();
    mountAmbientGrid();
    mountClickSpark();
    mountTopRibbon();
    mountBackToTop();
    mountFloatingDock();
    mountManuscriptTools();
    mountConfigEnhancements();
    mountInteractiveHeroFig();
    mountShowcaseSection();
    mountDiscussionEnhancements();
    mountWorkshopModelPicker();

    // 监听意见书渲染（正式意见书 & 示例意见书）自动挂载 [26][27][30]
    ['reportContent', 'sampleReport'].forEach(id => {
      const elNode = $(id);
      if (!elNode) return;
      new MutationObserver(() => enhanceReportUI(elNode)).observe(elNode, { childList: true });
      enhanceReportUI(elNode);
    });

    // 全局 Ctrl+K 快捷键
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCommandPalette();
      }
    });
  }

  window.GJ_COMPONENTS = REGISTRY;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootComponents);
  else bootComponents();
})();
