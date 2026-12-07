/* 衣匣 Wardrobe v3.1 — 模块 6/7：首次打开友好气泡引导（Spotlight Bubble Tour） */
'use strict';

(function initOnboardingModule() {
  const TOUR_STEPS = [
    {
      tab: 'outfits',
      subTab: 'calendar',
      selector: '#todayAvatarStage',
      title: '轻点人偶，即刻换装',
      body: '点人偶头部可换发型发色；点上身、裤腿、鞋履或包袋可直接单换该部位单品。点左侧「清单」切卡片视图，大图下长按缩略图可锁定单品。'
    },
    {
      tab: 'outfits',
      subTab: 'calendar',
      selector: '.today-top-grid',
      title: '16 日天气 & 体感自校准',
      body: '点左上角设置常驻城市获取预报，按气温与场景点「换一套」智能配衣；打卡后反馈「偏冷 / 刚好 / 偏热」，算法会自动贴合你的体感。'
    },
    {
      tab: 'outfits',
      subTab: 'calendar',
      selector: '.bottom-nav-inner',
      title: 'CPW 记账 · 冷静期 · 环形滑页',
      body: 'CPW = 单次穿着成本（购入价 ÷ 穿着次数）。衣橱与冷静期卡片均可轻点看大图，买前先上人偶试穿；左右滑动页面可顺滑切换视图。'
    },
    {
      tab: 'outfits',
      subTab: 'calendar',
      selector: '#fabBtn',
      title: '一键极速录入，随时清空示例',
      body: '点右下角 + 快速录入单品（电脑支持拖拽或 Ctrl+V 粘贴截图自动识色）。已内置 6 件示例衣物供体验，随时可在「我的 → 数据管理」一键清除。'
    }
  ];

  let activeIdx = -1;
  let resizeHandler = null;

  function isOnboardingCompleted() {
    try {
      if (state.config && state.config.onboardingDone) return true;
      if (localStorage.getItem(ONBOARDING_DONE_KEY) === '1') return true;
    } catch {}
    return false;
  }

  function markOnboardingDone() {
    try {
      localStorage.setItem(ONBOARDING_DONE_KEY, '1');
    } catch {}
    if (state.config && !state.config.onboardingDone) {
      state.config.onboardingDone = true;
      db.put('settings', state.config).catch(() => {});
    }
  }

  function positionBubble() {
    const overlay = document.getElementById('onboardingOverlay');
    const spot = document.getElementById('onboardingSpotlight');
    const card = document.getElementById('onboardingBubble');
    const caret = document.getElementById('onboardingCaret');
    if (!overlay || !spot || !card || !caret || activeIdx < 0) return;

    const step = TOUR_STEPS[activeIdx];
    const target = document.querySelector(step.selector);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.min(312, vw - 28);
    card.style.width = `${cardW}px`;

    if (!target) {
      spot.style.opacity = '0';
      caret.style.display = 'none';
      card.style.left = `${Math.round((vw - cardW) / 2)}px`;
      card.style.top = `${Math.round(vh * 0.32)}px`;
      return;
    }

    const r = target.getBoundingClientRect();
    const pad = 6;
    const sx = Math.max(4, r.left - pad);
    const sy = Math.max(4, r.top - pad);
    const sw = Math.min(vw - 8, r.width + pad * 2);
    const sh = Math.min(vh - 8, r.height + pad * 2);

    spot.style.opacity = '1';
    spot.style.left = `${sx}px`;
    spot.style.top = `${sy}px`;
    spot.style.width = `${sw}px`;
    spot.style.height = `${sh}px`;
    const isRound = target.id === 'fabBtn';
    spot.style.borderRadius = isRound ? '999px' : '14px';

    // Measure bubble height after setting width
    const ch = card.offsetHeight || 168;
    const spaceBelow = vh - (sy + sh) - 16;
    const spaceAbove = sy - 16;
    const placeBelow = spaceBelow >= ch + 14 || spaceBelow >= spaceAbove;

    const targetCenterX = sx + sw / 2;
    let left = Math.round(targetCenterX - cardW / 2);
    left = Math.max(14, Math.min(vw - cardW - 14, left));

    let top = placeBelow
      ? Math.min(vh - ch - 14, sy + sh + 14)
      : Math.max(14, sy - ch - 14);

    card.style.left = `${left}px`;
    card.style.top = `${Math.round(top)}px`;

    caret.style.display = 'block';
    caret.classList.toggle('caret-top', placeBelow);
    caret.classList.toggle('caret-bottom', !placeBelow);
    const caretLeft = Math.max(20, Math.min(cardW - 20, Math.round(targetCenterX - left)));
    caret.style.left = `${caretLeft}px`;
  }

  function renderStep(idx) {
    const overlay = document.getElementById('onboardingOverlay');
    const titleEl = document.getElementById('onboardingTitle');
    const bodyEl = document.getElementById('onboardingBody');
    const dotsEl = document.getElementById('onboardingDots');
    const nextBtn = document.getElementById('onboardingNextBtn');
    const prevBtn = document.getElementById('onboardingPrevBtn');
    const stepBadge = document.getElementById('onboardingStepNum');
    if (!overlay || !titleEl || !bodyEl) return;

    activeIdx = idx;
    const step = TOUR_STEPS[idx];
    if (step.tab && state.activeTab !== step.tab) {
      if (step.subTab && step.tab === 'outfits') state.outfitsSubTab = step.subTab;
      if (typeof switchToTab === 'function') switchToTab(step.tab, true, false);
    }

    titleEl.textContent = step.title;
    bodyEl.textContent = step.body;
    if (stepBadge) stepBadge.textContent = `${idx + 1} / ${TOUR_STEPS.length}`;
    if (dotsEl) {
      dotsEl.innerHTML = TOUR_STEPS.map((_, i) =>
        `<span class="onboarding-dot ${i === idx ? 'active' : ''}"></span>`
      ).join('');
    }
    if (prevBtn) prevBtn.style.display = idx > 0 ? 'inline-flex' : 'none';
    if (nextBtn) nextBtn.textContent = idx === TOUR_STEPS.length - 1 ? '开始体验' : '下一步';

    const target = document.querySelector(step.selector);
    if (target && typeof target.scrollIntoView === 'function') {
      const rect = target.getBoundingClientRect();
      if (rect.top < 56 || rect.bottom > window.innerHeight - 80) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    overlay.classList.add('open');
    requestAnimationFrame(() => {
      positionBubble();
      setTimeout(positionBubble, 260);
    });
  }

  function finishOnboardingTour(silent = false) {
    const overlay = document.getElementById('onboardingOverlay');
    if (overlay) overlay.classList.remove('open');
    activeIdx = -1;
    markOnboardingDone();
    if (resizeHandler) {
      window.removeEventListener('resize', resizeHandler);
      window.removeEventListener('scroll', resizeHandler, true);
      resizeHandler = null;
    }
    if (!silent) showToast('引导完成，随时可在「我的 → 界面与外观」重温');
  }

  function startOnboardingTour(force = false) {
    if (!force && isOnboardingCompleted()) return;
    if (document.querySelector('.modal-backdrop.open')) return;
    if (resizeHandler) {
      window.removeEventListener('resize', resizeHandler);
      window.removeEventListener('scroll', resizeHandler, true);
    }
    resizeHandler = () => {
      if (activeIdx >= 0) positionBubble();
    };
    window.addEventListener('resize', resizeHandler, { passive: true });
    window.addEventListener('scroll', resizeHandler, { passive: true, capture: true });
    renderStep(0);
  }

  function bindOnboardingEvents() {
    document.getElementById('onboardingSkipBtn')?.addEventListener('click', () => finishOnboardingTour(false));
    document.getElementById('onboardingPrevBtn')?.addEventListener('click', () => {
      if (activeIdx > 0) renderStep(activeIdx - 1);
    });
    document.getElementById('onboardingNextBtn')?.addEventListener('click', () => {
      if (activeIdx < TOUR_STEPS.length - 1) renderStep(activeIdx + 1);
      else finishOnboardingTour(false);
    });
    document.getElementById('onboardingOverlay')?.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'onboardingOverlay') {
        if (activeIdx < TOUR_STEPS.length - 1) renderStep(activeIdx + 1);
        else finishOnboardingTour(false);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (activeIdx < 0) return;
      if (e.key === 'Escape') { e.preventDefault(); finishOnboardingTour(true); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (activeIdx < TOUR_STEPS.length - 1) renderStep(activeIdx + 1);
        else finishOnboardingTour(false);
      }
    });
  }

  window.startOnboardingTour = startOnboardingTour;
  window.bindOnboardingEvents = bindOnboardingEvents;
  window.isOnboardingCompleted = isOnboardingCompleted;
})();
