/* ================= GAOJIAN ATELIER · 现代东方雅致微交互引擎（零依赖 React Bits 复刻） ================= */
'use strict';
(function () {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;

  /* 1. SpotlightCard：鼠标跟随温润鎏金聚光灯（节流 rAF，无主线程抖动） */
  function bindSpotlight(selector) {
    if (!canHover || reduced) return;
    document.querySelectorAll(selector).forEach(card => {
      if (card.dataset.spotBound) return;
      card.dataset.spotBound = '1';
      card.classList.add('fx-spotlight');
      let raf = 0, mx = 0, my = 0;
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        mx = e.clientX - r.left;
        my = e.clientY - r.top;
        if (!raf) {
          raf = requestAnimationFrame(() => {
            card.style.setProperty('--mx', mx.toFixed(1) + 'px');
            card.style.setProperty('--my', my.toFixed(1) + 'px');
            raf = 0;
          });
        }
      });
    });
  }

  /* 2. Magnet：克制磁吸微动效（阻尼 0.12，高雅不轻浮） */
  function bindMagnet(selector) {
    if (!canHover || reduced) return;
    document.querySelectorAll(selector).forEach(el => {
      if (el.dataset.magBound) return;
      el.dataset.magBound = '1';
      el.addEventListener('pointermove', e => {
        if (el.disabled) return;
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.12;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.12;
        el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.transform = '';
      });
    });
  }

  /* 3. CountUp：数字柔和滚动递增（监听文本变化自动触发一次） */
  function watchCountUp(id) {
    const el = document.getElementById(id);
    if (!el || reduced) return;
    let animated = false;
    const obs = new MutationObserver(() => {
      if (animated) return;
      const target = parseInt((el.textContent || '').trim(), 10);
      if (!Number.isFinite(target) || target <= 0) return;
      animated = true;
      obs.disconnect();
      const start = performance.now(), dur = 760;
      const step = now => {
        const t = Math.min(1, (now - start) / dur);
        const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
        el.textContent = String(Math.round(target * eased));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    obs.observe(el, { childList: true, characterData: true, subtree: true });
  }

  /* 4. 快捷填入 AI × 社会学实战试评稿 */
  const AI_SOC_SAMPLE = [
    '硅基小镇与合成受访者：大语言模型能否取代社会学田野调查？',
    '',
    '近年来，大语言模型在社会科学研究中展现出前所未有的模拟能力。一方面，Argyle 等人（2023）在“硅基采样”实验中向语言模型输入人口学背景，使其在民意测验中复现了与美国全国选举调查高度一致的统计分布；另一方面，Park 等人（2023）在“斯坦福小镇”中让 25 个具备记忆与反思模块的生成式智能体自由互动，成功观察到了自发的情人节派对组织、信息扩散与社交关系演化。',
    '',
    '基于这两项突破性实验，本文认为大语言模型已经具备高度的“算法保真度”，在多数民意调查与社区互动场景中可以低成本、大规模地替代传统人类样本与田野访谈。我们对 30 位高校社会学研究生发放了匿名问卷，受访者普遍认同大模型模拟能够显著提高研究效率。',
    '',
    '在后续模拟中，我们仅使用单一商业模型在默认温度下生成了 200 份不同阶层的“数字受访者”回答，发现各阶层对算法管理的态度分布十分清晰且高度一致。由此可见，语言模型生成的话语规律直接反映了当代社会不同群体的真实行动逻辑，未来社会学研究应全面转向以合成样本为核心的计算范式。'
  ].join('\n');

  function initAtelierFx() {
    bindSpotlight('.roster-card, .sticker-card, .manuscript, .config-panel');
    bindMagnet('#startBtn, #demoHint');
    ['metricLibCount', 'metricHistCount', 'metricCollCount'].forEach(watchCountUp);

    const socBtn = document.getElementById('loadAiSocPaper');
    if (socBtn) {
      socBtn.onclick = () => {
        const ta = document.getElementById('paperInput');
        if (!ta) return;
        ta.value = AI_SOC_SAMPLE;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        const disc = document.getElementById('startDiscipline');
        if (disc && [...disc.options].some(o => o.value === 'AI 与社会学')) {
          disc.value = 'AI 与社会学';
          disc.dispatchEvent(new Event('change', { bubbles: true }));
        }
        ta.focus();
      };
    }

    // 底部书院牌记快捷入口联动
    const bindClick = (id, targetId) => {
      const a = document.getElementById(id), b = document.getElementById(targetId);
      if (a && b) a.onclick = () => b.click();
    };
    bindClick('ftDemo', 'demoHint');
    bindClick('ftLib', 'libBtn1');
    bindClick('ftHist', 'histBtn');
    bindClick('ftTour', 'tourBtn1');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAtelierFx);
  else initAtelierFx();
})();
