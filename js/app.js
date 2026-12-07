/* 衣匣 Wardrobe v17 — 模块 5/5：UI 渲染、弹窗交互、液态动效、状态保活与启动入口 */
'use strict';

/* ======================================================================
         9. Toast & In-App Dialogs
         ====================================================================== */
      function showToast(message, undoFn = null) {
        const toast = document.getElementById('toast');
        const textEl = document.getElementById('toastText');
        const undoBtn = document.getElementById('toastUndoBtn');

        if (state.toastTimer) clearTimeout(state.toastTimer);
        state.undoCallback = undoFn;
        textEl.textContent = message;
        undoBtn.style.display = undoFn ? 'inline-block' : 'none';
        toast.classList.add('show');

        state.toastTimer = setTimeout(() => {
          toast.classList.remove('show');
          state.undoCallback = null;
        }, undoFn ? 4200 : 2600);
      }

      document.getElementById('toastUndoBtn').addEventListener('click', async () => {
        if (state.undoCallback) {
          const fn = state.undoCallback;
          state.undoCallback = null;
          document.getElementById('toast').classList.remove('show');
          await fn();
        }
      });

      function openModal(id) {
        const el = document.getElementById(id);
        if (el) {
          el.classList.add('open');
          document.body.style.overflow = 'hidden';
        }
      }

      function closeModal(id) {
        const el = document.getElementById(id);
        if (el) {
          el.classList.remove('open');
          if (id === 'itemFormModal' || id === 'wishFormModal' || id === 'outfitFormModal') {
            clearPersistedFormDraft();
          }
          if (!document.querySelector('.modal-backdrop.open')) {
            document.body.style.overflow = '';
          }
        }
      }

      function showDialog({ title, message, buttons }) {
        document.getElementById('confirmTitle').textContent = title;
        document.getElementById('confirmMessage').textContent = message;
        const actionsEl = document.getElementById('confirmActions');
        actionsEl.innerHTML = '';

        buttons.forEach(btn => {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = `btn-block ${btn.variant || 'btn-outline'}`;
          el.textContent = btn.label;
          el.addEventListener('click', async () => {
            closeModal('confirmModal');
            if (btn.onClick) await btn.onClick();
          });
          actionsEl.appendChild(el);
        });

        openModal('confirmModal');
      }

      /* ======================================================================
         10. Core Actions: Wear Increment, Calendar Log, Undo, CRUD
         ====================================================================== */
      function applyWearOnDate(rec, targetDate, delta = 1) {
        const nowTs = Date.now();
        const hist = Array.isArray(rec.wearHistory) ? [...rec.wearHistory] : [];
        if (delta > 0) {
          rec.wearCount = (Number(rec.wearCount) || 0) + delta;
          if (!rec.lastWornDate || targetDate >= rec.lastWornDate) {
            rec.lastWornDate = targetDate;
          }
          hist.unshift(targetDate);
          hist.sort((a, b) => b.localeCompare(a));
          rec.wearHistory = hist.slice(0, 120);
          if (rec.wearDateTombstones && rec.wearDateTombstones[targetDate]) {
            delete rec.wearDateTombstones[targetDate];
          }
        } else if (delta < 0) {
          if ((Number(rec.wearCount) || 0) <= 0) return false;
          rec.wearCount = Math.max(0, (Number(rec.wearCount) || 0) + delta);
          const removeIdx = hist.indexOf(targetDate);
          const removedDate = removeIdx !== -1 ? hist.splice(removeIdx, 1)[0] : (hist.shift() || '');
          rec.wearHistory = hist;
          if (removedDate && !hist.includes(removedDate)) {
            rec.wearDateTombstones = { ...(rec.wearDateTombstones || {}), [removedDate]: nowTs };
          }
          rec.lastWornDate = rec.wearCount === 0 ? '' : (hist[0] || '');
        }
        rec.updatedAt = nowTs;
        return true;
      }

      async function incrementItemWear(itemId, delta = 1, customToast = null, targetDate = getLocalDateStr()) {
        const idx = state.items.findIndex(i => i.id === itemId);
        if (idx === -1) return;
        const original = deepClone(state.items[idx]);
        const item = deepClone(original);
        if (!applyWearOnDate(item, targetDate, delta)) return;

        await db.put('items', item);
        state.items[idx] = item;
        markLocalDirty();
        renderActiveTab();
        if (state.detailItemId === itemId) renderDetailModal(itemId);

        if (delta > 0) {
          showToast(customToast || `已记录「${item.name}」穿着`, async () => {
            await db.put('items', original);
            const curIdx = state.items.findIndex(i => i.id === itemId);
            if (curIdx !== -1) state.items[curIdx] = original;
            markLocalDirty();
            renderActiveTab();
            if (state.detailItemId === itemId) renderDetailModal(itemId);
            showToast('已撤销本次穿着记录');
          });
        } else {
          showToast('已减少 1 次穿着记录');
        }
      }

      async function wearOutfitToday(outfitId, targetDate = getLocalDateStr()) {
        const oIdx = state.outfits.findIndex(o => o.id === outfitId);
        if (oIdx === -1) return;
        const origOutfit = deepClone(state.outfits[oIdx]);
        const outfit = deepClone(origOutfit);

        const validItemIds = outfit.itemIds.filter(id => state.items.some(i => i.id === id));
        if (validItemIds.length === 0) {
          showToast('该搭配内暂无有效单品');
          return;
        }

        const wearMapBefore = buildDateWearMap();
        const prevLoggedIds = wearMapBefore.get(targetDate)?.items
          ? Array.from(new Set(wearMapBefore.get(targetDate).items.map(i => i.id))).filter(id => state.items.some(x => x.id === id))
          : [];
        const origItemsMap = new Map();
        const updatedItems = [];

        for (const id of validItemIds) {
          const iIdx = state.items.findIndex(i => i.id === id);
          if (iIdx !== -1) {
            const orig = deepClone(state.items[iIdx]);
            if (Array.isArray(orig.wearHistory) && orig.wearHistory.includes(targetDate)) continue;
            origItemsMap.set(id, orig);
            const next = deepClone(orig);
            applyWearOnDate(next, targetDate, 1);
            state.items[iIdx] = next;
            updatedItems.push(next);
          }
        }

        applyWearOnDate(outfit, targetDate, 1);
        state.outfits[oIdx] = outfit;

        if (!state.config.dailyLooks || typeof state.config.dailyLooks !== 'object') state.config.dailyLooks = {};
        let looks = Array.isArray(state.config.dailyLooks[targetDate])
          ? deepClone(state.config.dailyLooks[targetDate])
          : (prevLoggedIds.length > 0 ? [{ id: genId('look'), label: getActiveSceneForDate(targetDate), itemIds: prevLoggedIds }] : []);
        looks.push({ id: genId('look'), label: outfit.name || getActiveSceneForDate(targetDate), itemIds: [...validItemIds] });
        state.config.dailyLooks[targetDate] = looks;
        state.dailyDraft.activeLookIdx = looks.length - 1;
        state.dailyDraft.previewingNew = false;
        state.dailyDraft.creatingNewLook = false;

        if (updatedItems.length > 0) await db.putMany('items', updatedItems);
        await db.put('outfits', outfit);
        await db.put('settings', state.config);
        markLocalDirty();
        renderActiveTab();

        showToast(`已穿「${outfit.name}」，${updatedItems.length} 件单品同步 +1`, async () => {
          const restoreItems = Array.from(origItemsMap.values());
          await db.putMany('items', restoreItems);
          await db.put('outfits', origOutfit);
          restoreItems.forEach(orig => {
            const idx = state.items.findIndex(i => i.id === orig.id);
            if (idx !== -1) state.items[idx] = orig;
          });
          const idxO = state.outfits.findIndex(o => o.id === outfitId);
          if (idxO !== -1) state.outfits[idxO] = origOutfit;
          markLocalDirty();
          renderActiveTab();
          showToast('已撤销本次套装穿着');
        });
      }

      async function deleteItemById(itemId) {
        await db.delete('items', itemId);
        await recordTombstone('items', itemId);
        state.items = state.items.filter(i => i.id !== itemId);

        const touchedOutfits = [];
        state.outfits = state.outfits.map(o => {
          if (o.itemIds.includes(itemId)) {
            const next = { ...o, itemIds: o.itemIds.filter(id => id !== itemId), updatedAt: Date.now() };
            touchedOutfits.push(next);
            return next;
          }
          return o;
        });
        if (touchedOutfits.length > 0) {
          await db.putMany('outfits', touchedOutfits);
        }
        markLocalDirty();
        closeModal('itemDetailModal');
        renderActiveTab();
        showToast('已删除该单品');
      }

      async function toggleItemMuteAlerts(itemId, forceValue = null) {
        const idx = state.items.findIndex(i => i.id === itemId);
        if (idx === -1) return;
        const next = deepClone(state.items[idx]);
        next.muteAlerts = forceValue === null ? !next.muteAlerts : Boolean(forceValue);
        next.updatedAt = Date.now();
        await db.put('items', next);
        state.items[idx] = next;
        markLocalDirty();
        renderActiveTab();
        if (state.detailItemId === itemId && document.getElementById('itemDetailModal').classList.contains('open')) {
          renderDetailModal(itemId);
        }
        showToast(next.muteAlerts ? `已将「${next.name}」设为封存/免预警` : `已恢复「${next.name}」的正常预警与搭配`);
      }

      async function toggleItemLaundry(itemId) {
        const idx = state.items.findIndex(i => i.id === itemId);
        if (idx === -1) return;
        const next = deepClone(state.items[idx]);
        next.inLaundry = !next.inLaundry;
        next.updatedAt = Date.now();
        await db.put('items', next);
        state.items[idx] = next;
        markLocalDirty();
        renderActiveTab();
        if (state.detailItemId === itemId && document.getElementById('itemDetailModal').classList.contains('open')) {
          renderDetailModal(itemId);
        }
        showToast(next.inLaundry ? `已标记「${next.name}」为清洗中（暂不进随机搭配）` : `「${next.name}」已洗净归位`);
      }

      async function removeCalendarDateOnly(itemId, targetDate) {
        const idx = state.items.findIndex(i => i.id === itemId);
        if (idx === -1) return;
        const original = deepClone(state.items[idx]);
        const item = deepClone(original);
        const hist = Array.isArray(item.wearHistory) ? [...item.wearHistory] : [];
        const nextHist = hist.filter(d => d !== targetDate);
        if (nextHist.length === hist.length) return;

        item.wearHistory = nextHist;
        item.wearDateTombstones = { ...(item.wearDateTombstones || {}), [targetDate]: Date.now() };
        item.lastWornDate = nextHist[0] || '';
        item.updatedAt = Date.now();

        if (state.config.dailyLooks && Array.isArray(state.config.dailyLooks[targetDate])) {
          const curIdx = Math.max(0, Math.min(state.dailyDraft.activeLookIdx || 0, state.config.dailyLooks[targetDate].length - 1));
          const looks = state.config.dailyLooks[targetDate]
            .map((l, i) => i === curIdx ? { ...l, itemIds: (l.itemIds || []).filter(id => id !== itemId) } : l)
            .filter(l => l.itemIds.length > 0);
          if (looks.length > 0) state.config.dailyLooks[targetDate] = looks;
          else delete state.config.dailyLooks[targetDate];
          await db.put('settings', state.config);
        }

        await db.put('items', item);
        state.items[idx] = item;
        markLocalDirty();
        renderActiveTab();
        if (state.detailItemId === itemId) renderDetailModal(itemId);

        showToast(`已将「${item.name}」移出 ${targetDate} 日历（保留 ${item.wearCount || 0} 次记录）`, async () => {
          await db.put('items', original);
          const curIdx = state.items.findIndex(i => i.id === itemId);
          if (curIdx !== -1) state.items[curIdx] = original;
          markLocalDirty();
          renderAll();
          if (state.detailItemId === itemId) renderDetailModal(itemId);
          showToast('已撤销移出操作');
        });
      }

      /* ======================================================================
         11. Rendering: Tab 1 (Wardrobe)
         ====================================================================== */
      async function submitBatchWear() {
        const ids = Array.from(state.batchSelectedIds);
        if (ids.length === 0) {
          showToast('请先点选今天穿过的单品');
          return;
        }
        const targetDate = getLocalDateStr();
        const origItems = [];
        const updatedItems = [];

        for (const id of ids) {
          const idx = state.items.findIndex(i => i.id === id);
          if (idx !== -1) {
            const orig = deepClone(state.items[idx]);
            origItems.push(orig);
            const next = deepClone(orig);
            applyWearOnDate(next, targetDate, 1);
            state.items[idx] = next;
            updatedItems.push(next);
          }
        }

        await db.putMany('items', updatedItems);
        state.batchMode = false;
        state.batchSelectedIds.clear();
        markLocalDirty();
        renderActiveTab();

        showToast(`已记录今日 ${updatedItems.length} 件单品穿着 (+1)`, async () => {
          await db.putMany('items', origItems);
          origItems.forEach(orig => {
            const idx = state.items.findIndex(i => i.id === orig.id);
            if (idx !== -1) state.items[idx] = orig;
          });
          markLocalDirty();
          renderActiveTab();
          showToast('已撤销本次批量穿着记录');
        });
      }

      async function batchMoveSelectedLocation() {
        const ids = Array.from(state.batchSelectedIds);
        if (ids.length === 0) {
          showToast('请先点选需要批量搬家的单品');
          return;
        }
        const targetLoc = state.filters.location === 'remote' ? 'local' : 'remote';
        const targetLabel = targetLoc === 'remote' ? '异地存放' : '手边可穿';
        const updated = [];
        const origs = [];
        for (const id of ids) {
          const idx = state.items.findIndex(i => i.id === id);
          if (idx !== -1) {
            const orig = deepClone(state.items[idx]);
            origs.push(orig);
            const next = { ...orig, location: targetLoc, updatedAt: Date.now() };
            state.items[idx] = next;
            updated.push(next);
          }
        }
        await db.putMany('items', updated);
        state.batchMode = false;
        state.batchSelectedIds.clear();
        markLocalDirty();
        renderActiveTab();
        showToast(`已将 ${updated.length} 件单品批量切换为「${targetLabel}」`, async () => {
          await db.putMany('items', origs);
          origs.forEach(o => {
            const idx = state.items.findIndex(i => i.id === o.id);
            if (idx !== -1) state.items[idx] = o;
          });
          markLocalDirty();
          renderActiveTab();
          showToast('已撤销批量位置切换');
        });
      }

      function renderFilterChips() {
        const localCount = state.items.filter(i => getItemLocation(i) === 'local').length;
        const remoteCount = state.items.length - localCount;
        const locRow = document.getElementById('locationFilterRow');
        const locs = [
          { key: 'local', label: `手边可穿 (${localCount})` },
          { key: 'remote', label: `异地 (${remoteCount})` },
          { key: 'all', label: `全部 (${state.items.length})` }
        ];
        locRow.innerHTML = locs.map(l => `
          <button class="chip chip-sm ${state.filters.location === l.key ? 'active' : ''}" data-loc="${l.key}" type="button">${l.label}</button>
        `).join('');

        const scopeItems = state.items.filter(i => state.filters.location === 'all' || getItemLocation(i) === state.filters.location);
        const incompleteCount = scopeItems.filter(isIncompleteItem).length;
        const laundryCount = scopeItems.filter(i => i.inLaundry).length;
        const laundryBtn = document.getElementById('laundryFilterBtn');
        if (laundryBtn) {
          if (laundryCount === 0 && state.filters.laundryOnly) state.filters.laundryOnly = false;
          laundryBtn.style.display = (laundryCount > 0 || state.filters.laundryOnly) ? 'inline-flex' : 'none';
          laundryBtn.textContent = `清洗中 (${laundryCount})`;
          laundryBtn.classList.toggle('active', state.filters.laundryOnly);
        }

        const cooledCount = scopeItems.filter(i => Boolean(i.wishOrigin)).length;
        const cooledBtn = document.getElementById('cooledFilterBtn');
        if (cooledBtn) {
          if (cooledCount === 0 && state.filters.cooledOnly) state.filters.cooledOnly = false;
          cooledBtn.style.display = (cooledCount > 0 || state.filters.cooledOnly) ? 'inline-flex' : 'none';
          cooledBtn.textContent = `经冷静期 (${cooledCount})`;
          cooledBtn.classList.toggle('earth-active', state.filters.cooledOnly);
        }

        const incBtn = document.getElementById('incompleteFilterBtn');
        incBtn.textContent = `待补全 (${incompleteCount})`;
        incBtn.classList.toggle('earth-active', state.filters.incompleteOnly);

        const extraCount = (state.filters.color !== '全部' ? 1 : 0) + (state.filters.season !== '全部' ? 1 : 0);
        const extraBtn = document.getElementById('toggleExtraFiltersBtn');
        const extraWrap = document.getElementById('extraFiltersWrap');
        if (extraBtn) {
          extraBtn.textContent = extraCount > 0 ? `色系/季节 · ${extraCount}` : '色系/季节';
          extraBtn.classList.toggle('earth-active', state.extraFiltersOpen || extraCount > 0);
        }
        if (extraWrap) {
          extraWrap.classList.toggle('open', state.extraFiltersOpen || extraCount > 0);
        }

        const catRow = document.getElementById('categoryFilterRow');
        const cats = ['全部', ...CATEGORIES];
        catRow.innerHTML = cats.map(c => `
          <button class="chip ${state.filters.category === c ? 'active' : ''}" data-cat="${escapeHtml(c)}" type="button">${escapeHtml(c)}</button>
        `).join('');

        // Level-2 Sub-Silhouette Chips: appear cleanly only when a specific category has >= 2 styles
        const subSilRow = document.getElementById('subSilFilterRow');
        if (state.filters.category === '全部') {
          state.filters.silhouette = '全部';
          subSilRow.style.display = 'none';
          subSilRow.innerHTML = '';
        } else {
          const catItems = scopeItems.filter(i => i.category === state.filters.category);
          const silCounts = new Map();
          catItems.forEach(i => {
            const k = inferSilhouetteType(i);
            if (k && k !== 'none' && SILHOUETTE_MAP[k]) {
              silCounts.set(k, (silCounts.get(k) || 0) + 1);
            }
          });
          const availSils = SILHOUETTES.filter(s => silCounts.has(s.key));
          if (state.filters.silhouette !== '全部' && !silCounts.has(state.filters.silhouette)) {
            state.filters.silhouette = '全部';
          }
          if (availSils.length >= 2) {
            subSilRow.style.display = 'flex';
            const allSilChip = `<button class="chip chip-sm ${state.filters.silhouette === '全部' ? 'active' : ''}" data-sil="全部" type="button">全部款式 (${catItems.length})</button>`;
            const silChips = availSils.map(s => `
              <button class="chip chip-sm ${state.filters.silhouette === s.key ? 'active' : ''}" data-sil="${s.key}" type="button">${escapeHtml(s.label)} (${silCounts.get(s.key)})</button>
            `).join('');
            subSilRow.innerHTML = allSilChip + silChips;
          } else {
            subSilRow.style.display = 'none';
            subSilRow.innerHTML = '';
          }
        }

        // Dynamic Color Filter: only display color families present in current wardrobe
        const ownedColors = new Set(state.items.map(i => i.color));
        const colorRow = document.getElementById('colorFilterRow');
        const allChip = `<button class="chip ${state.filters.color === '全部' ? 'active' : ''}" data-color="全部" type="button">全部色系</button>`;
        const visibleColors = COLORS.filter(c => ownedColors.has(c.name) || state.filters.color === c.name);
        const colorChips = visibleColors.map(c => {
          const dot = getColorDotAttrs(c.name);
          return `
            <button class="chip ${state.filters.color === c.name ? 'active' : ''}" data-color="${escapeHtml(c.name)}" type="button">
              <span class="${dot.cls}" style="${dot.style}"></span>
              ${escapeHtml(c.name)}
            </button>
          `;
        }).join('');
        colorRow.innerHTML = allChip + colorChips;

        const seasonRow = document.getElementById('seasonFilterRow');
        const seasons = ['全部', ...SEASONS];
        seasonRow.innerHTML = seasons.map(s => `
          <button class="chip chip-sm ${state.filters.season === s ? 'active' : ''}" data-season="${escapeHtml(s)}" type="button">${s === '全部' ? '全部季节' : `${s}季`}</button>
        `).join('');
      }

      function getFilteredItems() {
        const q = state.filters.search.trim().toLowerCase();
        let list = state.items.filter(item => {
          if (state.filters.location !== 'all' && getItemLocation(item) !== state.filters.location) return false;
          if (state.filters.incompleteOnly && !isIncompleteItem(item)) return false;
          if (state.filters.laundryOnly && !item.inLaundry) return false;
          if (state.filters.cooledOnly && !item.wishOrigin) return false;
          if (state.filters.category !== '全部' && item.category !== state.filters.category) return false;
          if (state.filters.category !== '全部' && state.filters.silhouette !== '全部' && inferSilhouetteType(item) !== state.filters.silhouette) return false;
          if (state.filters.color !== '全部' && item.color !== state.filters.color) return false;
          if (state.filters.season !== '全部') {
            const sArr = Array.isArray(item.seasons) ? item.seasons : [];
            if (!sArr.includes(state.filters.season)) return false;
          }
          if (q) {
            const silLabel = SILHOUETTE_MAP[inferSilhouetteType(item)]?.label || '';
            const hay = `${item.name} ${silLabel} ${item.fit || ''} ${item.subColor || ''} ${item.material || ''} ${item.size || ''} ${item.notes || ''} ${item.category} ${item.color} ${(item.seasons || []).join('')}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        const sort = state.filters.sort;
        list = [...list].sort((a, b) => {
          if (sort === 'grouped') {
            const catDiff = (CATEGORY_ORDER[a.category] ?? 99) - (CATEGORY_ORDER[b.category] ?? 99);
            if (catDiff !== 0) return catDiff;
            const silDiff = (SILHOUETTE_ORDER[inferSilhouetteType(a)] ?? 99) - (SILHOUETTE_ORDER[inferSilhouetteType(b)] ?? 99);
            if (silDiff !== 0) return silDiff;
            return (b.createdAt || 0) - (a.createdAt || 0);
          }
          if (sort === 'cpw_desc') return getEffectiveCpw(b) - getEffectiveCpw(a);
          if (sort === 'cpw_asc') {
            const ca = hasPaidPrice(a) ? getEffectiveCpw(a) : Infinity;
            const cb = hasPaidPrice(b) ? getEffectiveCpw(b) : Infinity;
            return ca - cb;
          }
          if (sort === 'wear_asc') return (a.wearCount || 0) - (b.wearCount || 0) || (Number(b.price) || 0) - (Number(a.price) || 0);
          if (sort === 'price_desc') return (hasPrice(b) ? Number(b.price) : -1) - (hasPrice(a) ? Number(a.price) : -1);
          return (b.createdAt || 0) - (a.createdAt || 0);
        });
        return list;
      }

      function renderBatchBar() {
        const bar = document.getElementById('batchBar');
        const show = state.batchMode && state.activeTab === 'wardrobe';
        bar.classList.toggle('show', show);
        document.getElementById('batchCountText').textContent = `已选 ${state.batchSelectedIds.size} 件`;
        const fab = document.getElementById('fabBtn');
        if (state.activeTab === 'wardrobe') {
          fab.classList.toggle('hidden', state.batchMode);
        }
      }

      function renderWardrobe() {
        const totalCount = state.items.length;
        const paidItems = state.items.filter(hasPaidPrice);
        const totalValue = paidItems.reduce((sum, i) => sum + (Number(i.price) || 0), 0);
        const paidWears = paidItems.reduce((sum, i) => sum + (Number(i.wearCount) || 0), 0);
        document.getElementById('metricCount').textContent = `${totalCount} 件`;
        document.getElementById('metricValue').textContent = formatMoney(Math.round(totalValue));
        document.getElementById('metricCpw').textContent = paidWears > 0
          ? `¥${(totalValue / paidWears).toFixed(1)}/次`
          : (paidItems.length > 0 ? '暂无穿着' : '—');

        renderFilterChips();
        renderBatchBar();

        const filtered = getFilteredItems();
        const isFiltered = state.filters.category !== '全部'
          || state.filters.silhouette !== '全部'
          || state.filters.color !== '全部'
          || state.filters.season !== '全部'
          || state.filters.incompleteOnly
          || state.filters.laundryOnly
          || state.filters.cooledOnly
          || state.filters.search.trim() !== '';
        const summaryEl = document.getElementById('filterSummary');
        if (isFiltered) {
          summaryEl.style.display = 'flex';
          document.getElementById('filterSummaryText').textContent = `当前显示：${filtered.length} 件`;
        } else {
          summaryEl.style.display = 'none';
        }

        const grid = document.getElementById('wardrobeGrid');
        grid.classList.toggle('fit-contain', state.config.imageFitMode === 'contain');

        if (filtered.length === 0) {
          grid.style.display = 'block';
          grid.innerHTML = `
            <div class="empty-state">
              <div style="font-weight:600; color:var(--ink);">${totalCount === 0 ? '衣匣还是空的' : '没有符合条件的单品'}</div>
              <p>${totalCount === 0 ? '点击右下角 + 录入你的第一件高频常穿衣物' : '尝试切换存放位置、品类、色系、季节或清空搜索关键词'}</p>
            </div>
          `;
          return;
        }

        grid.style.display = 'grid';
        grid.innerHTML = filtered.map(item => {
          const idle = getIdleInfo(item, state.config);
          const isRemote = getItemLocation(item) === 'remote';
          const colorHex = resolveVisualHex(item);
          const dotAttrs = getColorDotAttrs(item.color, item.color === '多色/印花' && !item.visualHex ? '' : colorHex);
          const isFreeItem = hasPrice(item) && Number(item.price) === 0;
          const isUnworn = !hasPrice(item) || (!isFreeItem && (Number(item.wearCount) || 0) === 0);
          const seasonStr = formatSeasonsCompact(item.seasons);
          const colorTagText = item.subColor ? `${item.category} · ${item.subColor}` : item.category;
          const isSelected = state.batchMode && state.batchSelectedIds.has(item.id);
          const fitStr = FIT_CATEGORIES.has(item.category) ? (item.fit || '') : '';
          const sizeFitBadge = [item.size, fitStr].filter(Boolean).join(' · ');

          return `
            <article class="item-card ${state.batchMode ? 'batch-selectable' : ''} ${isSelected ? 'batch-selected' : ''}" data-open-detail="${escapeHtml(item.id)}">
              <div class="item-photo-wrap">
                ${item.image
                  ? `<img class="item-photo" src="${item.image}" alt="${escapeHtml(item.name)}" loading="lazy" />`
                  : renderNoPhotoCard(item)
                }
                ${sizeFitBadge ? `<span class="badge-size">${escapeHtml(sizeFitBadge)}</span>` : ''}
                ${state.batchMode
                  ? `<span class="batch-check-overlay"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>`
                  : (item.inLaundry ? `<span class="badge-laundry">清洗中</span>` : (idle.isIdle ? `<span class="badge-idle-dot">吃灰</span>` : (isRemote ? `<span class="badge-remote">异地</span>` : '')))
                }
                ${seasonStr ? `<span class="badge-season-float">${escapeHtml(seasonStr)}</span>` : ''}
                <span class="badge-wear tabular">${item.wearCount || 0}次</span>
              </div>
              <div class="item-body">
                <div class="item-name">${escapeHtml(item.name)}</div>
                <div class="item-meta-line">
                  <span class="item-cat-tag">
                    <span class="${dotAttrs.cls}" style="${dotAttrs.style}"></span>
                    <span>${escapeHtml(colorTagText)}</span>
                  </span>
                  <span class="tabular" style="flex-shrink:0; ${!hasPrice(item) ? 'color:var(--accent-earth);' : ''}">${formatPriceDisplay(item)}</span>
                </div>
                ${item.material ? `<div class="item-material-line">${escapeHtml(item.material)}</div>` : ''}
                <div class="item-footer">
                  <span class="cpw-text tabular ${isFreeItem ? 'muted' : (isUnworn ? 'unworn' : '')}">${formatCpwLabel(item)}</span>
                  ${state.batchMode ? '' : `<button class="quick-wear-btn" data-quick-wear="${escapeHtml(item.id)}" type="button">+1 穿</button>`}
                </div>
              </div>
            </article>
          `;
        }).join('');
      }

      /* ======================================================================
         12. Rendering: Tab 2 (Outfits & Calendar View)
         ====================================================================== */
      function renderOutfits() {
        const isTemplates = state.outfitsSubTab === 'templates';
        document.getElementById('subOutfitsBtn').classList.toggle('active', isTemplates);
        document.getElementById('subCalendarBtn').classList.toggle('active', !isTemplates);
        syncSegmentedControl(document.getElementById('subCalendarBtn')?.parentElement, true);
        document.getElementById('outfitsSubView').style.display = isTemplates ? 'block' : 'none';
        document.getElementById('calendarSubView').style.display = isTemplates ? 'none' : 'block';

        const listEl = document.getElementById('outfitList');
        const sceneRow = document.getElementById('outfitSceneFilterRow');
        const allScenes = getUserScenes();
        if (state.outfitSceneFilter !== '全部' && !allScenes.includes(state.outfitSceneFilter)) {
          state.outfitSceneFilter = '全部';
        }
        if (sceneRow) {
          sceneRow.innerHTML = ['全部', ...allScenes].map(sc => `
            <button class="chip chip-sm ${state.outfitSceneFilter === sc ? 'active' : ''}" data-outfit-scene-filter="${escapeHtml(sc)}" type="button">${sc === '全部' ? '全部主题' : escapeHtml(sc)}</button>
          `).join('');
        }

        const oq = (state.outfitSearch || '').trim().toLowerCase();
        const itemLookup = new Map(state.items.map(i => [i.id, i]));
        const filteredOutfits = state.outfits.filter(o => {
          if (state.outfitSceneFilter !== '全部' && !(Array.isArray(o.scenes) && o.scenes.includes(state.outfitSceneFilter))) return false;
          if (oq) {
            const names = (o.itemIds || []).map(id => itemLookup.get(id)?.name || '').join(' ');
            const hay = `${o.name || ''} ${o.notes || ''} ${(o.scenes || []).join(' ')} ${names}`.toLowerCase();
            if (!hay.includes(oq)) return false;
          }
          return true;
        });

        document.getElementById('outfitCountBadge').textContent = `${filteredOutfits.length} 套`;

        if (filteredOutfits.length === 0) {
          listEl.innerHTML = `
            <div class="empty-state">
              <div style="font-weight:600; color:var(--ink);">${state.outfits.length === 0 ? '还没有保存的固定搭配' : `「${escapeHtml(state.outfitSceneFilter)}」主题下暂无搭配`}</div>
              <p>点右下角 + 新建搭配，或在「今日穿搭」DIY 好造型后一键「存为模板」，即可在这里按主题陈列小人偶</p>
            </div>
          `;
        } else {
          const itemMap = new Map(state.items.map(i => [i.id, i]));
          const renderDollCard = (outfit) => {
            const included = outfit.itemIds.map(id => itemMap.get(id)).filter(Boolean);
            const totalPrice = included.reduce((s, i) => s + (Number(i.price) || 0), 0);
            const previewTags = included.slice(0, 3);
            const moreCount = included.length > 3 ? included.length - 3 : 0;

            return `
              <article class="doll-card">
                <div class="doll-stage" data-try-outfit="${escapeHtml(outfit.id)}" title="点击载入到今日穿搭试穿或 DIY">
                  <span class="doll-try-badge">载入DIY</span>
                  <span class="doll-wear-badge tabular">${outfit.wearCount || 0}次</span>
                  ${buildMinimalistAvatarSvg(included)}
                </div>
                <div class="doll-card-body">
                  <h3 class="doll-card-name" title="${escapeHtml(outfit.name)}">${escapeHtml(outfit.name)}</h3>
                  <div class="doll-card-meta tabular">${included.length} 件 · ${formatMoney(Math.round(totalPrice))}</div>
                  ${outfit.notes ? `<div class="doll-card-meta">${escapeHtml(outfit.notes)}</div>` : ''}
                  <div class="doll-card-tags">
                    ${previewTags.map(i => `<span class="mini-tag" style="font-size:10px; max-width:96px;">${escapeHtml(i.name)}</span>`).join('')}
                    ${moreCount > 0 ? `<span class="mini-tag" style="font-size:10px;">+${moreCount}</span>` : ''}
                  </div>
                  <div class="doll-card-actions">
                    <button class="doll-wear-btn" data-wear-outfit="${escapeHtml(outfit.id)}" type="button">穿上 +1</button>
                    <button class="doll-icon-btn" data-edit-outfit="${escapeHtml(outfit.id)}" type="button" title="编辑搭配">编</button>
                    <button class="doll-icon-btn" data-delete-outfit="${escapeHtml(outfit.id)}" type="button" title="删除搭配" style="color:var(--danger);">×</button>
                  </div>
                </div>
              </article>
            `;
          };

          if (state.outfitSceneFilter !== '全部') {
            listEl.innerHTML = `
              <div class="lookbook-group">
                <div class="lookbook-group-header">
                  <span class="lookbook-group-title">${escapeHtml(state.outfitSceneFilter)}</span>
                  <span class="tabular" style="font-size:11px; color:var(--ink-muted);">${filteredOutfits.length} 套</span>
                </div>
                <div class="lookbook-grid">${filteredOutfits.map(renderDollCard).join('')}</div>
              </div>
            `;
          } else {
            // Group neatly by Theme / Scene
            const groups = [];
            const assignedIds = new Set();
            for (const sc of allScenes) {
              const matched = filteredOutfits.filter(o => Array.isArray(o.scenes) && o.scenes.includes(sc));
              if (matched.length > 0) {
                matched.forEach(o => assignedIds.add(o.id));
                groups.push({ title: sc, list: matched });
              }
            }
            const uncategorized = filteredOutfits.filter(o => !assignedIds.has(o.id));
            if (uncategorized.length > 0) {
              groups.push({ title: '通用 / 未分主题', list: uncategorized });
            }
            listEl.innerHTML = groups.map(g => `
              <div class="lookbook-group">
                <div class="lookbook-group-header">
                  <span class="lookbook-group-title">${escapeHtml(g.title)}</span>
                  <span class="tabular" style="font-size:11px; color:var(--ink-muted);">${g.list.length} 套</span>
                </div>
                <div class="lookbook-grid">${g.list.map(renderDollCard).join('')}</div>
              </div>
            `).join('');
          }
        }

        if (!isTemplates) renderCalendar();
      }

      function buildDateWearMap() {
        // Map 'YYYY-MM-DD' -> { items: Item[], outfits: Outfit[] }
        const map = new Map();
        const ensure = (d) => {
          if (!map.has(d)) map.set(d, { items: [], outfits: [] });
          return map.get(d);
        };
        for (const item of state.items) {
          const hist = Array.isArray(item.wearHistory) ? item.wearHistory : [];
          for (const d of hist) {
            if (d) ensure(d).items.push(item);
          }
        }
        for (const outfit of state.outfits) {
          const hist = Array.isArray(outfit.wearHistory) ? outfit.wearHistory : [];
          for (const d of hist) {
            if (d) ensure(d).outfits.push(outfit);
          }
        }
        return map;
      }

      function renderCalendar() {
        const { year, month, selectedDate } = state.calendar;
        const todayStr = getLocalDateStr();
        const wearMap = buildDateWearMap();

        // 1. Weather Header & Temperature Timeline
        const selD = parseLocalDate(selectedDate) || new Date();
        const dateShort = `${selD.getMonth() + 1}月${selD.getDate()}日`;
        const city = state.config.weatherCity;
        const locText = document.getElementById('weatherDateCityText');
        if (locText) locText.textContent = city ? `${dateShort} · ${city.name}` : `${dateShort} · 点击设置城市`;

        const tempMain = document.getElementById('weatherTempBtn');
        const wDesc = document.getElementById('weatherDescText');
        const dayWeather = getWeatherForDate(selectedDate);
        const effTemp = dayWeather.temp;
        if (state.weather.loading) {
          if (tempMain) tempMain.textContent = '...';
          if (wDesc) wDesc.textContent = '获取16日预报中';
        } else {
          if (tempMain) tempMain.textContent = `${effTemp}°C`;
          if (wDesc) wDesc.textContent = dayWeather.desc;
        }

        const nowHour = selectedDate === todayStr ? new Date().getHours() : 12;
        const dotEl = document.getElementById('tempTimelineDot');
        if (dotEl) {
          const pct = Math.max(6, Math.min(94, Math.round((nowHour / 23) * 100)));
          dotEl.style.left = `${pct}%`;
        }
        const tlLbls = document.getElementById('tempTimelineLabels');
        if (tlLbls) {
          const fmtT = (v) => v !== null && v !== undefined ? `${v}°` : '—';
          tlLbls.innerHTML = `<span>早 ${fmtT(dayWeather.morningTemp)}</span><span>午 ${fmtT(dayWeather.noonTemp)}</span><span>晚 ${fmtT(dayWeather.eveningTemp)}</span>`;
        }

        let activeScene = getActiveSceneForDate(selectedDate);
        const rawLooksForScene = state.config.dailyLooks && Array.isArray(state.config.dailyLooks[selectedDate])
          ? state.config.dailyLooks[selectedDate] : [];
        if (rawLooksForScene.length > 0 && !state.dailyDraft.previewingNew) {
          const curLk = rawLooksForScene[Math.max(0, Math.min(state.dailyDraft.activeLookIdx || 0, rawLooksForScene.length - 1))];
          if (curLk && curLk.label) activeScene = curLk.label;
        }
        const sceneLbl = document.getElementById('todaySceneLabel');
        if (sceneLbl) sceneLbl.textContent = activeScene;

        const warmthEl = document.getElementById('todayWarmthText');
        if (warmthEl) {
          const feel = effTemp < 8 ? '寒冷 · 羽绒/厚大衣叠穿'
            : (effTemp < 16 ? '偏冷 · 针织/卫衣 + 外套'
            : (effTemp < 23 ? '舒适 · 长袖或薄外套'
            : '偏热 · 短袖轻薄单穿'));
          const rainHint = isRainyWeather(dayWeather.weatherCode) ? ' · 有雨避浅色鞋' : '';
          warmthEl.textContent = feel + rainHint;
        }

        // 2. Compact 7-Day Week Strip (Monday-first containing selectedDate)
        const weekDayNames = ['一', '二', '三', '四', '五', '六', '日'];
        const selDow = (selD.getDay() + 6) % 7;
        const monday = new Date(selD.getFullYear(), selD.getMonth(), selD.getDate() - selDow);
        const weekRow = document.getElementById('weekDaysRow');
        if (weekRow) {
          const weekBtns = [];
          for (let i = 0; i < 7; i++) {
            const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
            const dStr = getLocalDateStr(d);
            const rec = wearMap.get(dStr);
            const hasWear = Boolean(rec && rec.items.length > 0);
            weekBtns.push(`
              <button type="button" class="week-day-btn ${dStr === todayStr ? 'today' : ''} ${dStr === selectedDate ? 'selected' : ''} ${hasWear ? 'has-wear' : ''}" data-cal-date="${dStr}">
                <span class="week-day-lbl">${weekDayNames[i]}</span>
                <span class="week-day-num tabular">${d.getDate()}</span>
                <span class="week-day-dot"></span>
              </button>
            `);
          }
          const existingRing = weekRow.querySelector(':scope > .week-flow-ring');
          weekRow.innerHTML = weekBtns.join('');
          if (existingRing) weekRow.insertBefore(existingRing, weekRow.firstChild);
          requestAnimationFrame(() => syncWeekFlowRing(true));
        }

        // 3. Collapsible Full Month Calendar
        const monthWrap = document.getElementById('monthCalCollapse');
        const toggleCalBtn = document.getElementById('toggleMonthCalBtn');
        if (monthWrap) monthWrap.style.display = state.monthCalExpanded ? 'block' : 'none';
        if (toggleCalBtn) {
          toggleCalBtn.classList.toggle('active', state.monthCalExpanded);
          toggleCalBtn.textContent = state.monthCalExpanded ? '收起 ▴' : '月历 ▾';
        }

        if (state.monthCalExpanded) {
          document.getElementById('calMonthTitle').textContent = `${year}年${month + 1}月`;
          const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
          let activeDays = 0;
          let monthWearEvents = 0;
          const itemFreq = new Map();
          for (const [dateStr, rec] of wearMap.entries()) {
            if (dateStr.startsWith(monthPrefix) && (rec.items.length > 0 || rec.outfits.length > 0)) {
              activeDays++;
              monthWearEvents += rec.items.length;
              rec.items.forEach(i => itemFreq.set(i.id, (itemFreq.get(i.id) || 0) + 1));
            }
          }
          let topName = '—', topCount = 0;
          for (const [id, cnt] of itemFreq.entries()) {
            if (cnt > topCount) {
              topCount = cnt;
              const found = state.items.find(i => i.id === id);
              if (found) topName = found.name;
            }
          }
          document.getElementById('calMetricDays').textContent = `${activeDays} 天`;
          document.getElementById('calMetricWears').textContent = `${monthWearEvents} 件次`;
          document.getElementById('calMetricTop').textContent = topCount > 0 ? topName : '—';

          const firstDay = new Date(year, month, 1);
          const startOffset = (firstDay.getDay() + 6) % 7;
          const daysInMonth = new Date(year, month + 1, 0).getDate();
          const cells = [];
          for (let i = 0; i < startOffset; i++) cells.push(`<div class="cal-cell empty"></div>`);
          for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const rec = wearMap.get(dateStr);
            const count = rec ? rec.items.length : 0;
            const dotsHtml = count > 0 ? `<div class="cal-dots">${'<span class="cal-dot"></span>'.repeat(Math.min(3, count))}</div>` : `<div class="cal-dots"></div>`;
            cells.push(`
              <button type="button" class="cal-cell tabular ${count > 0 ? 'has-wear' : ''} ${dateStr === todayStr ? 'today' : ''} ${dateStr === selectedDate ? 'selected' : ''}" data-cal-date="${dateStr}">
                <span>${d}</span>
                ${dotsHtml}
              </button>
            `);
          }
          document.getElementById('calGrid').innerHTML = cells.join('');
        }

        // 4. Determine Saved Looks & Active Outfit Items for Selected Date
        const savedLooks = getDateLooks(selectedDate, activeScene);

        if (state.dailyDraft.activeLookIdx >= savedLooks.length) {
          state.dailyDraft.activeLookIdx = Math.max(0, savedLooks.length - 1);
        }
        const isShowingLogged = savedLooks.length > 0 && !state.dailyDraft.previewingNew;

        // Render Multi-Look Switcher Bar (hidden when <= 1 look and not creating a new look)
        const looksBar = document.getElementById('dailyLooksBar');
        if (looksBar) {
          const showBar = savedLooks.length >= 2 || (savedLooks.length >= 1 && state.dailyDraft.creatingNewLook);
          looksBar.classList.toggle('show', showBar);
          if (showBar) {
            const numIcons = ['①', '②', '③', '④', '⑤'];
            const pills = savedLooks.map((lk, idx) => {
              const isAct = isShowingLogged && state.dailyDraft.activeLookIdx === idx;
              return `<button type="button" class="chip chip-sm ${isAct ? 'active' : ''}" data-select-look="${idx}">${numIcons[idx] || (idx + 1)} ${escapeHtml(lk.label || `第${idx + 1}套`)}</button>`;
            }).join('');
            const creatingPill = state.dailyDraft.creatingNewLook
              ? `<button type="button" class="chip chip-sm earth-active" data-select-look="new">+ 第${savedLooks.length + 1}套（搭配中）</button>`
              : `<button type="button" class="chip chip-sm" data-start-new-look="1">+ 记第${savedLooks.length + 1}套</button>`;
            looksBar.innerHTML = pills + creatingPill;
          } else {
            looksBar.innerHTML = '';
          }
        }

        let activeItems = [];
        if (isShowingLogged) {
          const curLook = savedLooks[state.dailyDraft.activeLookIdx] || savedLooks[0];
          activeItems = curLook.itemIds.map(id => state.items.find(i => i.id === id)).filter(Boolean)
            .sort((a, b) => (DAILY_DISPLAY_ORDER[a.category] ?? 9) - (DAILY_DISPLAY_ORDER[b.category] ?? 9));
        } else {
          if (state.dailyDraft.initializedDate !== selectedDate) {
            state.dailyDraft.date = selectedDate;
            state.dailyDraft.initializedDate = selectedDate;
            state.dailyDraft.lockedIds.clear();
            state.dailyDraft.itemIds = buildSmartOutfitIds([], effTemp, activeScene, isRainyWeather(dayWeather.weatherCode));
          }
          activeItems = state.dailyDraft.itemIds.map(id => state.items.find(i => i.id === id)).filter(Boolean)
            .sort((a, b) => (DAILY_DISPLAY_ORDER[a.category] ?? 9) - (DAILY_DISPLAY_ORDER[b.category] ?? 9));
        }

        // Labels & Badges (clean single source of truth — zero duplicate date/mode clutter)
        const avatarTag = document.getElementById('avatarModeTag');
        const wearBtn = document.getElementById('wearPreviewBtn');
        const avatarStage = document.getElementById('todayAvatarStage');
        if (avatarStage) avatarStage.classList.toggle('interactive', !isShowingLogged);
        const studioSplit = document.getElementById('todayStudioSplit');
        if (studioSplit) studioSplit.classList.toggle('avatar-focus', Boolean(state.avatarFocusMode));
        const focusTxt = document.getElementById('avatarFocusToggleText');
        if (focusTxt) focusTxt.textContent = state.avatarFocusMode ? '清单' : '收起看大图';

        const rerollBtn = document.getElementById('rerollOutfitBtn');
        if (isShowingLogged) {
          const lookTagPrefix = savedLooks.length >= 2 ? `第${state.dailyDraft.activeLookIdx + 1}套 · ` : '实穿 · ';
          if (avatarTag) avatarTag.textContent = `${lookTagPrefix}${activeItems.length}件`;
          if (wearBtn) {
            wearBtn.textContent = '已打卡 · 补记当前套';
            wearBtn.classList.add('logged');
          }
          if (rerollBtn) {
            rerollBtn.dataset.mode = 'new-look';
            rerollBtn.innerHTML = `+ 记第${savedLooks.length + 1}套`;
          }
        } else {
          if (avatarTag) avatarTag.textContent = activeItems.length > 0 ? (state.dailyDraft.creatingNewLook ? `第${savedLooks.length + 1}套预览 · ${activeItems.length}件` : `预览 · ${activeItems.length}件`) : '空造型';
          if (wearBtn) {
            wearBtn.textContent = state.dailyDraft.creatingNewLook
              ? `存为第 ${savedLooks.length + 1} 套`
              : (selectedDate === todayStr ? '穿上并记录' : `记入 ${dateShort}`);
            wearBtn.classList.remove('logged');
          }
          if (rerollBtn) {
            rerollBtn.dataset.mode = 'reroll';
            rerollBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>换一套`;
          }
        }

        // 5. Render Left Item Cards (Detailed Mode) OR Compact Thumbnail Rail (Big Avatar Mode)
        const dayContainer = document.getElementById('calDayRecords');
        if (state.avatarFocusMode) {
          const tilesHtml = activeItems.map(item => {
            const vis = getItemVisualSrc(item);
            const isLocked = !isShowingLogged && state.dailyDraft.lockedIds.has(item.id);
            return `
              <button type="button" class="focus-thumb-tile ${isLocked ? 'locked' : ''}" data-open-detail="${escapeHtml(item.id)}" title="${escapeHtml(item.name)}（点击查看详情）">
                ${vis.src
                  ? `<img class="${vis.isSvg ? 'svg-fit' : ''}" src="${vis.src}" alt="${escapeHtml(item.name)}" />`
                  : `<span class="color-dot" style="width:22px;height:22px;background:${resolveVisualHex(item)};"></span>`
                }
                ${isLocked ? `<span class="focus-thumb-lock-dot" aria-label="已锁定"></span>` : ''}
              </button>
            `;
          }).join('');
          const addTileHtml = isShowingLogged
            ? `<button type="button" class="focus-thumb-add" data-daily-remix-logged="1" title="自由 DIY 调整">✎</button>`
            : `<button type="button" class="focus-thumb-add" data-daily-add-item="1" title="增添或删减单品">+</button>`;
          dayContainer.innerHTML = `<div class="focus-thumb-rail">${tilesHtml}${addTileHtml}</div>`;
        } else if (activeItems.length === 0) {
          dayContainer.innerHTML = `
            <div style="text-align:center; padding:22px 8px; font-size:12px; color:var(--ink-muted); background:var(--bg-page); border-radius:var(--radius-md); border:1px dashed var(--border-strong); margin-bottom:8px;">
              当前造型为空，点击下方增添单品自由 DIY，或点「换一套」重新生成灵感
            </div>
            <button type="button" class="diy-add-btn" data-daily-add-item="1">+ 增添单品到当前搭配</button>
          `;
        } else {
          const cardsHtml = activeItems.map(item => {
            const vis = getItemVisualSrc(item);
            const isLocked = !isShowingLogged && state.dailyDraft.lockedIds.has(item.id);
            const subLine = [item.subColor || item.color, item.material ? item.material.slice(0, 14) : item.category].filter(Boolean).join(' · ');
            const sizeHint = item.size ? ` · ${item.size}` : '';
            return `
              <div class="today-item-card ${isLocked ? 'locked' : ''}">
                <div class="today-item-main">
                  ${vis.src
                    ? `<img class="today-item-thumb ${vis.isSvg ? 'svg-fit' : ''}" src="${vis.src}" alt="${escapeHtml(item.name)}" data-open-detail="${escapeHtml(item.id)}" style="cursor:pointer;" />`
                    : `<div class="today-item-thumb" style="display:flex;align-items:center;justify-content:center;cursor:pointer;" data-open-detail="${escapeHtml(item.id)}"><span class="color-dot" style="width:18px;height:18px;background:${resolveVisualHex(item)};"></span></div>`
                  }
                  <div class="today-item-info" data-open-detail="${escapeHtml(item.id)}">
                    <div class="today-item-name">${escapeHtml(item.name)}</div>
                    <div class="today-item-sub">${escapeHtml(subLine + sizeHint)}</div>
                  </div>
                </div>
                <div class="today-item-foot">
                  ${isShowingLogged ? `
                    <span class="tabular" style="font-size:10px; color:var(--accent-olive); font-weight:600;">穿着 · 共${item.wearCount || 0}次</span>
                    <button class="mini-pill-act danger" style="flex:0 0 auto; padding:0 8px;" data-cal-remove-item="${escapeHtml(item.id)}" type="button">移出</button>
                  ` : `
                    <button class="mini-pill-act ${isLocked ? 'active' : ''}" data-daily-lock="${escapeHtml(item.id)}" type="button">${isLocked ? '已锁' : '锁定'}</button>
                    <button class="mini-pill-act" data-daily-reroll="${escapeHtml(item.id)}" type="button">↻ 换</button>
                    <button class="mini-pill-act danger" data-daily-remove="${escapeHtml(item.id)}" type="button">移除</button>
                  `}
                </div>
              </div>
            `;
          }).join('');

          const footerBtn = isShowingLogged
            ? `<button type="button" class="diy-add-btn" data-daily-remix-logged="1">以此套为基础自由 DIY 调整</button>`
            : `<button type="button" class="diy-add-btn" data-daily-add-item="1">+ 增添单品（自由 DIY）</button>`;

          dayContainer.innerHTML = `<div style="display:flex; flex-direction:column; gap:7px;">${cardsHtml}${footerBtn}</div>`;
        }

        // 6. Render Right Minimalist Layered Avatar + Outfit Color Palette Strip
        const avatarWrap = document.getElementById('todayAvatarWrap');
        if (avatarWrap) {
          avatarWrap.innerHTML = buildMinimalistAvatarSvg(activeItems);
        }
        const paletteBar = document.getElementById('todayPaletteBar');
        if (paletteBar) {
          const uniqueHexes = [];
          for (const it of activeItems) {
            const hx = resolveVisualHex(it).toLowerCase();
            if (!uniqueHexes.includes(hx)) uniqueHexes.push(hx);
          }
          const pTagEl = document.getElementById('avatarPaletteTag');
          if (uniqueHexes.length > 0) {
            const pTag = getOutfitPaletteTag(activeItems);
            paletteBar.style.display = 'flex';
            paletteBar.innerHTML = uniqueHexes.slice(0, 6).map(hx =>
              `<span class="avatar-palette-dot" style="background:${hx};"></span>`
            ).join('');
            if (pTagEl) {
              pTagEl.style.display = pTag ? 'inline-block' : 'none';
              pTagEl.textContent = pTag || '';
            }
          } else {
            paletteBar.style.display = 'none';
            paletteBar.innerHTML = '';
            if (pTagEl) { pTagEl.style.display = 'none'; pTagEl.textContent = ''; }
          }
        }
      }

      
/* ======================================================================
         13. Rendering: Tab 3 (Cooling-Off Wishlist)
         ====================================================================== */
      function renderWishlist() {
        const coolingList = state.wishlist.filter(w => w.status === 'cooling');
        const droppedList = state.wishlist.filter(w => w.status === 'dropped');
        const readyCount = coolingList.filter(w => getWishCoolingInfo(w).isReady).length;

        const budget = coolingList.reduce((s, w) => s + (Number(w.price) || 0), 0);
        const saved = droppedList.reduce((s, w) => s + (Number(w.price) || 0), 0);

        document.getElementById('wishMetricActive').textContent = `${coolingList.length} 件`;
        document.getElementById('wishMetricBudget').textContent = formatMoney(Math.round(budget));
        document.getElementById('wishMetricSaved').textContent = formatMoney(Math.round(saved));

        const coolingBtn = document.getElementById('wishFilterCoolingBtn');
        const doneBtn = document.getElementById('wishFilterDoneBtn');
        coolingBtn.textContent = `冷静中 (${coolingList.length})`;
        doneBtn.textContent = `已拔草 (${droppedList.length})`;
        coolingBtn.classList.toggle('active', state.wishlistFilter === 'cooling');
        doneBtn.classList.toggle('active', state.wishlistFilter === 'done');
        syncSegmentedControl(coolingBtn.parentElement, true);

        const navBadge = document.getElementById('navWishBadge');
        if (readyCount > 0) {
          navBadge.style.display = 'flex';
          navBadge.textContent = String(readyCount);
        } else {
          navBadge.style.display = 'none';
        }

        const list = state.wishlistFilter === 'cooling' ? coolingList : droppedList;
        const container = document.getElementById('wishlistContainer');

        if (list.length === 0) {
          container.innerHTML = `
            <div class="empty-state">
              <div style="font-weight:600; color:var(--ink);">${state.wishlistFilter === 'cooling' ? '暂无待冷静的想买单品' : '还没有已拔草的记录'}</div>
              <p>${state.wishlistFilter === 'cooling' ? '遇到心动的衣服先别下单，点右下角 + 放入冷静期观察 7~14 天' : '冷静期结束后点「理性拔草」会记在这里并累计省下金额；已购入的单品会直接移入衣橱'}</p>
            </div>
          `;
          return;
        }

        const droppedBanner = state.wishlistFilter === 'done'
          ? `<div style="grid-column:1/-1; padding:10px 12px; border-radius:var(--radius-sm); background:var(--accent-olive-soft); border:1px solid var(--accent-olive-border); color:var(--accent-olive); font-size:12px; font-weight:600; display:flex; align-items:center; justify-content:space-between;" class="tabular"><span>共理性拔草 ${droppedList.length} 件</span><span>累计省下 ${formatMoney(Math.round(saved))}</span></div>`
          : '';

        container.innerHTML = droppedBanner + list.map(wish => {
          const info = getWishCoolingInfo(wish);
          const hex = resolveVisualHex(wish);
          const wDot = getColorDotAttrs(wish.color, wish.color === '多色/印花' && !wish.visualHex ? '' : hex);
          const seasonStr = formatSeasonsCompact(wish.seasons);
          let statusBadge = '';
          if (wish.status === 'cooling') {
            statusBadge = info.isReady
              ? `<span class="pill-ready">冷静期已满 · 可理性决策</span>`
              : `<span class="pill-cool tabular">冷静中 · 还剩 ${info.remaining} 天</span>`;
          } else if (wish.status === 'dropped') {
            statusBadge = `<span class="pill-dropped">已理性拔草 · 省下 ${formatMoney(wish.price)}</span>`;
          } else {
            statusBadge = `<span class="pill-ready">已确认购入并转入衣橱</span>`;
          }

          return `
            <article class="wish-card">
              <div class="wish-top">
                <div class="wish-thumb-box">
                  ${wish.image
                    ? `<img src="${wish.image}" alt="${escapeHtml(wish.name)}" loading="lazy" />`
                    : `<span class="${wDot.cls}" style="width:24px;height:24px;${wDot.style}margin-bottom:4px;"></span><span style="font-size:10px;color:var(--ink-secondary);padding:0 4px;">${escapeHtml(wish.subColor || wish.color)}</span>`
                  }
                </div>
                <div class="wish-info">
                  <div class="wish-title-row">
                    <h3 class="wish-name">${escapeHtml(wish.name)}</h3>
                    <span class="wish-price tabular">${formatMoney(wish.price)}</span>
                  </div>
                  <div class="rank-meta" style="margin-top:4px;">
                    <span>${escapeHtml(wish.category)}</span>
                    <span>·</span>
                    <span style="display:inline-flex;align-items:center;gap:4px;"><span class="${wDot.cls}" style="${wDot.style}"></span>${escapeHtml(formatColorFull(wish))}</span>
                    ${seasonStr ? `<span>· ${escapeHtml(seasonStr)}</span>` : ''}
                  </div>
                  ${wish.material ? `<div class="item-material-line" style="margin-top:2px;">材质：${escapeHtml(wish.material)}</div>` : ''}
                  <div class="wish-status-row" style="margin-top:6px;">
                    ${statusBadge}
                    <span class="tabular" style="color:var(--ink-muted);">${wish.addedDate} 加入</span>
                  </div>
                  ${wish.status === 'cooling' ? `
                    <div class="progress-track">
                      <div class="progress-fill ${info.isReady ? 'olive' : ''}" style="width:${info.pct}%;"></div>
                    </div>
                  ` : ''}
                </div>
              </div>
              ${wish.reason ? `<div class="wish-reason">${escapeHtml(wish.reason)}</div>` : ''}
              <div class="wish-actions">
                <div class="outfit-btn-group">
                  <button class="btn-ghost-sm" data-pair-wish="${escapeHtml(wish.id)}" type="button" style="color:var(--accent-olive); border-color:var(--accent-olive-border); background:var(--accent-olive-soft); font-weight:600;">搭配试穿</button>
                  <button class="btn-ghost-sm" data-edit-wish="${escapeHtml(wish.id)}" type="button">编辑</button>
                  <button class="btn-ghost-sm" data-delete-wish="${escapeHtml(wish.id)}" type="button" style="color:var(--danger);">删除</button>
                </div>
                <div class="outfit-btn-group">
                  ${wish.status === 'cooling' ? `
                    <button class="btn-ghost-sm" data-drop-wish="${escapeHtml(wish.id)}" type="button">理性拔草</button>
                    <button class="btn-primary-sm" data-buy-wish="${escapeHtml(wish.id)}" type="button">转入衣橱</button>
                  ` : `
                    <button class="btn-ghost-sm" data-reopen-wish="${escapeHtml(wish.id)}" type="button">放回冷静期</button>
                  `}
                </div>
              </div>
            </article>
          `;
        }).join('');
      }



/* ======================================================================
         14. Rendering: Tab 4 (Insights)
         ====================================================================== */
      function renderMonthlyRecapCard() {
        const body = document.getElementById('monthlyRecapBody');
        const lbl = document.getElementById('recapMonthLabel');
        if (!body || !lbl) return;
        const ym = state.insights.recapMonth || getLocalDateStr().slice(0, 7);
        const [yy, mm] = ym.split('-').map(Number);
        lbl.textContent = `${yy}年${mm}月`;
        const prefix = `${ym}-`;

        const wearMap = buildDateWearMap();
        let activeDays = 0;
        let wearEvents = 0;
        const freq = new Map();
        for (const [dStr, rec] of wearMap.entries()) {
          if (dStr.startsWith(prefix) && rec.items.length > 0) {
            activeDays++;
            wearEvents += rec.items.length;
            rec.items.forEach(i => freq.set(i.id, (freq.get(i.id) || 0) + 1));
          }
        }
        const paid = state.items.filter(hasPaidPrice);
        const totalVal = paid.reduce((s, i) => s + (Number(i.price) || 0), 0);
        const paidWears = paid.reduce((s, i) => s + (Number(i.wearCount) || 0), 0);
        const avgCpwStr = paidWears > 0 ? `¥${(totalVal / paidWears).toFixed(1)}` : '—';
        const savedVal = state.wishlist.filter(w => w.status === 'dropped').reduce((s, w) => s + (Number(w.price) || 0), 0);

        const top3 = Array.from(freq.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([id, cnt]) => ({ item: state.items.find(x => x.id === id), cnt }))
          .filter(x => x.item);

        body.innerHTML = `
          <div class="recap-kpi-grid tabular">
            <div class="recap-kpi-box">
              <div class="recap-kpi-k">打卡天数</div>
              <div class="recap-kpi-v">${activeDays} 天</div>
            </div>
            <div class="recap-kpi-box">
              <div class="recap-kpi-k">穿着件次</div>
              <div class="recap-kpi-v olive">${wearEvents} 次</div>
            </div>
            <div class="recap-kpi-box">
              <div class="recap-kpi-k">全橱 CPW</div>
              <div class="recap-kpi-v">${avgCpwStr}</div>
            </div>
            <div class="recap-kpi-box">
              <div class="recap-kpi-k">拔草省下</div>
              <div class="recap-kpi-v earth">${formatMoney(Math.round(savedVal))}</div>
            </div>
          </div>
          ${top3.length > 0 ? `
            <div class="recap-top-row">
              ${top3.map(({ item, cnt }) => {
                const vis = getItemVisualSrc(item);
                return `
                  <div class="recap-top-chip" data-open-detail="${escapeHtml(item.id)}">
                    ${vis.src
                      ? `<img src="${vis.src}" alt="${escapeHtml(item.name)}" style="${vis.isSvg ? 'object-fit:contain;padding:2px;' : ''}" />`
                      : `<span class="color-dot" style="width:18px;height:18px;background:${resolveVisualHex(item)};"></span>`
                    }
                    <div class="recap-top-info">
                      <div class="recap-top-name">${escapeHtml(item.name)}</div>
                      <div class="recap-top-sub tabular">本月 ${cnt} 次</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `<div style="font-size:11.5px; color:var(--ink-muted); text-align:center; padding:4px 0;">${yy}年${mm}月暂无打卡记录，去「搭配」记下今天穿了什么吧</div>`}
        `;
      }

      function renderColorDnaWall() {
        const body = document.getElementById('colorDnaBody');
        const sumEl = document.getElementById('colorDnaSummary');
        if (!body || !sumEl) return;

        const ownedFamilies = new Set(state.items.map(i => i.color));
        const missingFamilies = COLORS.filter(c => !c.isMulti && !ownedFamilies.has(c.name));
        sumEl.textContent = `已覆盖 ${ownedFamilies.size} / ${COLORS.length} 色系`;

        if (state.items.length === 0) {
          body.innerHTML = `<div style="font-size:12px; color:var(--ink-muted); text-align:center; padding:12px 0;">录入衣物后将自动生成你的衣橱色彩光谱墙</div>`;
          return;
        }

        const sortedItems = [...state.items].sort((a, b) => {
          const ha = hexToHsl(resolveVisualHex(a));
          const hb = hexToHsl(resolveVisualHex(b));
          const groupOf = (it, h) => {
            if (isAchromaticHsl(h)) return 0;
            if (it.color === '米/卡其' || it.color === '棕/咖') return 1;
            return 2;
          };
          const ga = groupOf(a, ha), gb = groupOf(b, hb);
          if (ga !== gb) return ga - gb;
          if (ga === 0) return ha.l - hb.l;
          if (ga === 1) return ha.l - hb.l;
          return ha.h - hb.h || ha.l - hb.l;
        });

        const tilesHtml = sortedItems.map(item => {
          const hx = resolveVisualHex(item);
          return `<button type="button" class="dna-tile" data-open-detail="${escapeHtml(item.id)}" style="background:${hx};" title="${escapeHtml(item.name)}（${escapeHtml(formatColorFull(item))}）"></button>`;
        }).join('');

        const missingHtml = missingFamilies.length > 0
          ? `
            <div class="dna-missing-wrap">
              <div class="dna-missing-label">衣橱留白（尚未购入的 ${missingFamilies.length} 个色系）</div>
              <div class="dna-missing-row">
                ${missingFamilies.map(c => `
                  <span class="dna-empty-slot">
                    <span class="dna-empty-ring" style="color:${c.hex};"></span>
                    ${escapeHtml(c.name)}
                  </span>
                `).join('')}
              </div>
            </div>
          `
          : `<div class="dna-missing-wrap"><div class="dna-missing-label" style="margin:0; color:var(--accent-olive);">全色系已覆盖</div></div>`;

        body.innerHTML = `<div class="dna-wall">${tilesHtml}</div>${missingHtml}`;
      }

      function renderInsights() {
        renderMonthlyRecapCard();
        renderColorDnaWall();
        document.getElementById('dustThresholdHint').textContent = `${state.config.idleDays}天未穿 / ${state.config.zeroWearDays}天零穿`;
        const dustSelect = document.getElementById('dustSeasonSelect');
        if (dustSelect) {
          const curSeason = getCurrentSeason();
          dustSelect.options[0].textContent = `自动 (当前${curSeason}季)`;
          dustSelect.value = getEffectiveDustMode(state.config);
        }

        const dustItems = state.items
          .map(item => ({ item, idle: getIdleInfo(item, state.config) }))
          .filter(x => x.idle.isIdle)
          .sort((a, b) => b.idle.days - a.idle.days || (b.item.price || 0) - (a.item.price || 0));

        const navBadge = document.getElementById('navDustBadge');
        if (dustItems.length > 0) {
          navBadge.style.display = 'flex';
          navBadge.textContent = dustItems.length > 99 ? '99+' : String(dustItems.length);
        } else {
          navBadge.style.display = 'none';
        }

        const blindBtn = document.getElementById('dustBlindBoxBtn');
        if (blindBtn) blindBtn.style.display = dustItems.length > 0 ? 'inline-flex' : 'none';

        const dustContainer = document.getElementById('dustListContainer');
        if (dustItems.length === 0) {
          dustContainer.innerHTML = `
            <div style="text-align:center; padding:18px 10px; color:var(--accent-olive); background:var(--accent-olive-soft); border-radius:var(--radius-sm); font-size:12px;">
              衣橱周转健康，目前没有触发阈值的吃灰单品
            </div>
          `;
        } else {
          const sunkCost = dustItems.reduce((s, x) => s + (Number(x.item.price) || 0), 0);
          dustContainer.innerHTML = `
            <div class="dust-summary tabular">
              <span>共 ${dustItems.length} 件长期未穿</span>
              <span>沉没资金 ${formatMoney(Math.round(sunkCost))}</span>
            </div>
            <div class="rank-list">
              ${dustItems.map(({ item, idle }) => `
                <div class="rank-row" data-open-detail="${escapeHtml(item.id)}">
                  ${renderRowThumb(item)}
                  <div class="rank-info">
                    <div class="rank-name">${escapeHtml(item.name)}</div>
                    <div class="rank-meta">
                      <span class="pill-alert tabular">${idle.label}</span>
                      <span class="tabular">${hasPrice(item) ? `沉没 ${formatMoney(item.price)}` : '待填价'}</span>
                      <span class="tabular">${item.wearCount || 0}次</span>
                    </div>
                  </div>
                  <button class="activate-btn" data-activate-item="${escapeHtml(item.id)}" type="button">+1 激活</button>
                </div>
              `).join('')}
            </div>
          `;
        }

        // Muted Items Collapsible Manager (under Dust List)
        const mutedItems = state.items.filter(i => i.muteAlerts);
        const dustMutedWrap = document.getElementById('dustMutedWrap');
        if (dustMutedWrap) {
          if (mutedItems.length === 0) {
            dustMutedWrap.innerHTML = '';
          } else {
            dustMutedWrap.innerHTML = `
              <details class="sync-guide" style="margin-top:10px;">
                <summary class="tabular">已屏蔽提醒：${mutedItems.length} 件 · 点击管理</summary>
                <div class="rank-list" style="margin-top:8px;">
                  ${mutedItems.map(item => {
                    return `
                      <div class="rank-row" data-open-detail="${escapeHtml(item.id)}">
                        ${renderRowThumb(item)}
                        <div class="rank-info">
                          <div class="rank-name">${escapeHtml(item.name)}</div>
                          <div class="rank-meta tabular">
                            <span>${escapeHtml(item.category)}</span>
                            <span>·</span>
                            <span>${formatPriceDisplay(item)}</span>
                            <span>·</span>
                            <span>${item.wearCount || 0}次</span>
                          </div>
                        </div>
                        <button class="btn-ghost-sm" data-unmute-item="${escapeHtml(item.id)}" type="button" style="height:28px; font-size:11px; flex-shrink:0;">恢复提醒</button>
                      </div>
                    `;
                  }).join('')}
                </div>
              </details>
            `;
          }
        }

        // 3-Tab Value & Frequency Ranking + Dynamic Category Switcher Bar
        const rankMode = state.insights.cpwMode || 'high';
        document.getElementById('cpwHighBtn').classList.toggle('active', rankMode === 'high');
        document.getElementById('cpwLowBtn').classList.toggle('active', rankMode === 'low');
        document.getElementById('cpwFreqBtn').classList.toggle('active', rankMode === 'freq');
        syncSegmentedControl(document.getElementById('cpwHighBtn')?.parentElement, true);

        const paidPool = state.items.filter(hasPaidPrice);
        const highBasePool = paidPool.filter(i => !i.muteAlerts);
        const lowPrimaryPool = paidPool.filter(i => (Number(i.wearCount) || 0) >= 3);
        const lowAnyWornPool = paidPool.filter(i => (Number(i.wearCount) || 0) >= 1);
        const freqBasePool = state.items.filter(i => (Number(i.wearCount) || 0) > 0);

        const catPoolRef = rankMode === 'high' ? highBasePool : (rankMode === 'low' ? lowAnyWornPool : freqBasePool);
        const availRankCats = CATEGORIES.filter(c => catPoolRef.some(i => i.category === c));
        if (state.insights.rankCategory !== '全部' && !availRankCats.includes(state.insights.rankCategory)) {
          state.insights.rankCategory = '全部';
        }
        const activeCat = state.insights.rankCategory;

        const cpwCatRow = document.getElementById('cpwCatFilterRow');
        if (availRankCats.length > 0) {
          cpwCatRow.style.display = 'flex';
          const catChips = ['全部', ...availRankCats].map(c => `
            <button class="chip chip-sm ${activeCat === c ? 'active' : ''}" data-rank-cat="${escapeHtml(c)}" type="button">${escapeHtml(c)}</button>
          `).join('');
          cpwCatRow.innerHTML = catChips;
        } else {
          cpwCatRow.style.display = 'none';
          cpwCatRow.innerHTML = '';
        }

        const matchCat = (i) => activeCat === '全部' || i.category === activeCat;
        let ranked = [];
        let hintText = '';

        if (rankMode === 'high') {
          ranked = highBasePool.filter(matchCat)
            .sort((a, b) => getEffectiveCpw(b) - getEffectiveCpw(a))
            .slice(0, 8);
          hintText = '统计购入价 > ¥0 且未屏蔽的单品（按 CPW 从高到低）';
        } else if (rankMode === 'low') {
          const strictCat = lowPrimaryPool.filter(matchCat);
          if (strictCat.length > 0) {
            ranked = [...strictCat]
              .sort((a, b) => getEffectiveCpw(a) - getEffectiveCpw(b) || (b.wearCount || 0) - (a.wearCount || 0))
              .slice(0, 8);
            hintText = '仅统计购入价 > ¥0 且穿着 ≥ 3 次的常用付费单品（已排除 ¥0 旧衣与赠品）';
          } else {
            const relaxedCat = lowAnyWornPool.filter(matchCat);
            ranked = [...relaxedCat]
              .sort((a, b) => getEffectiveCpw(a) - getEffectiveCpw(b) || (b.wearCount || 0) - (a.wearCount || 0))
              .slice(0, 8);
            if (ranked.length > 0) {
              hintText = `${activeCat === '全部' ? '当前' : activeCat}尚无穿满 3 次的付费单品，已自动放宽至 ≥ 1 次`;
            }
          }
        } else {
          ranked = freqBasePool.filter(matchCat)
            .sort((a, b) => (b.wearCount || 0) - (a.wearCount || 0) || (Number(b.price) || 0) - (Number(a.price) || 0))
            .slice(0, 8);
          hintText = '不限价格（含 ¥0 旧衣与免费单品），纯按累计穿着次数排行';
        }

        // Dynamic contextual subtitle for selected tab + category
        const subEl = document.getElementById('cpwRankSubtitle');
        if (subEl) {
          const scopeLabel = activeCat === '全部' ? '全品类' : activeCat;
          if (rankMode === 'freq') {
            const scopeWears = freqBasePool.filter(matchCat).reduce((s, i) => s + (Number(i.wearCount) || 0), 0);
            subEl.textContent = scopeWears > 0 ? `${scopeLabel} · 累计 ${scopeWears} 次` : '累计穿着次数';
          } else {
            const catPaid = paidPool.filter(matchCat);
            const catSpend = catPaid.reduce((s, i) => s + (Number(i.price) || 0), 0);
            const catWears = catPaid.reduce((s, i) => s + (Number(i.wearCount) || 0), 0);
            subEl.textContent = catWears > 0
              ? `${scopeLabel} · 平均 CPW ¥${(catSpend / catWears).toFixed(1)}/次`
              : `${scopeLabel} · 单次穿着成本`;
          }
        }

        const hintEl = document.getElementById('cpwRankHint');
        if (hintEl) {
          hintEl.style.display = hintText && ranked.length > 0 ? 'block' : 'none';
          hintEl.textContent = hintText;
        }

        const cpwContainer = document.getElementById('cpwRankContainer');
        if (ranked.length === 0) {
          const emptyMsg = rankMode === 'high'
            ? '暂无需要回本预警的付费单品'
            : (rankMode === 'low' ? '暂无已穿的付费单品（¥0 旧衣可在「高频常穿」查看）' : '暂无穿着记录，去衣橱点一次 +1 穿吧');
          cpwContainer.innerHTML = `<div style="text-align:center; padding:18px; color:var(--ink-muted); font-size:12px;">${emptyMsg}</div>`;
        } else {
          const maxCpw = Math.max(...ranked.map(getEffectiveCpw), 1);
          const maxWears = Math.max(...ranked.map(i => Number(i.wearCount) || 1), 1);
          cpwContainer.innerHTML = ranked.map((item, idx) => {
            const cpw = getEffectiveCpw(item);
            const isHighMode = rankMode === 'high';
            const isFreqMode = rankMode === 'freq';
            const pct = isHighMode
              ? Math.max(8, Math.round((cpw / maxCpw) * 100))
              : Math.max(12, Math.round(((Number(item.wearCount) || 0) / maxWears) * 100));
            const vis = getItemVisualSrc(item);
            const rightValue = isFreqMode ? `${item.wearCount || 0} 次` : formatCpwLabel(item);
            const rightColor = isHighMode ? 'var(--accent-earth)' : 'var(--accent-olive)';

            return `
              <div class="rank-row" data-open-detail="${escapeHtml(item.id)}">
                <div class="rank-num tabular ${idx < 3 ? 'top' : ''}">${idx + 1}</div>
                ${renderRowThumb(item)}
                <div class="rank-info">
                  <div class="rank-name-row">
                    <span class="rank-name">${escapeHtml(item.name)}</span>
                    <span class="rank-value tabular" style="color:${rightColor};">${rightValue}</span>
                  </div>
                  <div class="rank-meta tabular">
                    <span>${escapeHtml(item.category)}</span>
                    <span>·</span>
                    ${isFreqMode
                      ? `<span>${formatCpwLabel(item)}</span>`
                      : `<span>购入 ${formatPriceDisplay(item)}</span><span>·</span><span>已穿 ${item.wearCount || 0} 次</span>`
                    }
                    ${item.size ? `<span>· ${escapeHtml(item.size)}</span>` : ''}
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill ${isHighMode ? '' : 'olive'}" style="width:${pct}%;"></div>
                  </div>
                </div>
              </div>
            `;
          }).join('');
        }

        // Distribution (Category / Color / Season)
        const mode = state.insights.distMode;
        document.getElementById('distCatBtn').classList.toggle('active', mode === 'category');
        document.getElementById('distColorBtn').classList.toggle('active', mode === 'color');
        document.getElementById('distSeasonBtn').classList.toggle('active', mode === 'season');
        syncSegmentedControl(document.getElementById('distCatBtn')?.parentElement, true);

        const distContainer = document.getElementById('distContainer');
        const totalSpend = state.items.reduce((s, i) => s + (Number(i.price) || 0), 0);
        let keys = CATEGORIES;
        if (mode === 'color') keys = COLORS.map(c => c.name);
        if (mode === 'season') keys = SEASONS;

        const groups = keys.map(key => {
          const matched = state.items.filter(i => {
            if (mode === 'category') return i.category === key;
            if (mode === 'color') return i.color === key;
            return Array.isArray(i.seasons) && i.seasons.includes(key);
          });
          const spend = matched.reduce((s, i) => s + (Number(i.price) || 0), 0);
          return { key, label: mode === 'season' ? `${key}季可穿` : key, count: matched.length, spend };
        }).filter(g => mode !== 'color' || g.count > 0)
          .sort((a, b) => b.spend - a.spend || b.count - a.count);

        const maxSpend = Math.max(...groups.map(g => g.spend), 1);
        distContainer.innerHTML = groups.map(g => {
          const share = totalSpend > 0 ? Math.round((g.spend / totalSpend) * 100) : 0;
          const barW = g.spend > 0 ? Math.max(4, Math.round((g.spend / maxSpend) * 100)) : 0;
          const dAttr = mode === 'color' ? getColorDotAttrs(g.key) : null;
          const dot = dAttr ? `<span class="${dAttr.cls}" style="${dAttr.style}"></span>` : '';
          const barColor = mode === 'color' && g.spend > 0
            ? (COLOR_MAP[g.key] === '#FAF9F5' ? '#BDB8AE' : COLOR_MAP[g.key])
            : '';
          return `
            <div class="dist-row">
              <div class="dist-head">
                <span class="dist-label">${dot}${escapeHtml(g.label)}</span>
                <span class="dist-stats tabular">${g.count} 件 · ${formatMoney(Math.round(g.spend))}${mode !== 'season' ? ` (${share}%)` : ''}</span>
              </div>
              <div class="progress-track" style="margin-top:2px;">
                <div class="progress-fill ${mode !== 'color' ? 'olive' : ''}" style="width:${barW}%; ${barColor ? `background:${barColor};` : ''}"></div>
              </div>
            </div>
          `;
        }).join('');
      }

      /* ======================================================================
         15. Rendering: Tab 5 (Backup, Settings & Markdown Review)
         ====================================================================== */
      function estimateStorageBytes() {
        try {
          const payload = JSON.stringify({
            items: state.items,
            outfits: state.outfits,
            wishlist: state.wishlist,
            settings: state.config
          });
          return new Blob([payload]).size;
        } catch {
          return 0;
        }
      }

      function formatBytes(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
      }

      function generateMarkdownReport(targetMonth = getLocalDateStr().slice(0, 7)) {
        const today = getLocalDateStr();
        const monthPrefix = `${targetMonth}-`;
        const totalCount = state.items.length;
        const paidItems = state.items.filter(hasPaidPrice);
        const totalValue = paidItems.reduce((s, i) => s + (Number(i.price) || 0), 0);
        const totalWears = state.items.reduce((s, i) => s + (Number(i.wearCount) || 0), 0);
        const paidWears = paidItems.reduce((s, i) => s + (Number(i.wearCount) || 0), 0);
        const avgCpw = paidWears > 0 ? `¥${(totalValue / paidWears).toFixed(1)}/次` : '暂无付费穿着记录';

        // Monthly activity stats (calendar wears + new purchases in targetMonth)
        const wearMap = buildDateWearMap();
        let activeDays = 0;
        let monthWearEvents = 0;
        const monthFreq = new Map();
        for (const [dateStr, rec] of wearMap.entries()) {
          if (dateStr.startsWith(monthPrefix) && (rec.items.length > 0 || rec.outfits.length > 0)) {
            activeDays++;
            monthWearEvents += rec.items.length;
            rec.items.forEach(i => monthFreq.set(i.id, (monthFreq.get(i.id) || 0) + 1));
          }
        }
        const topMonthItems = Array.from(monthFreq.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([id, cnt]) => {
            const it = state.items.find(x => x.id === id);
            return it ? `${it.name}（${cnt}次，${formatCpwLabel(it)}）` : null;
          }).filter(Boolean);
        const monthBought = state.items.filter(i => (i.purchaseDate || '').startsWith(monthPrefix));
        const monthSpend = monthBought.reduce((s, i) => s + (Number(i.price) || 0), 0);
        const monthBoughtText = monthBought.length > 0
          ? monthBought.map(i => `${i.name}(${formatPriceDisplay(i)})`).join('、')
          : '本月无新增购入记录';

        const catLines = CATEGORIES.map(cat => {
          const list = state.items.filter(i => i.category === cat);
          const sum = list.reduce((s, i) => s + (Number(i.price) || 0), 0);
          return `- **${cat}**：${list.length} 件，合计 ${formatMoney(Math.round(sum))}`;
        }).join('\n');

        const colorLines = COLORS.map(c => {
          const list = state.items.filter(i => i.color === c.name);
          if (list.length === 0) return null;
          return `${c.name}(${list.length}件)`;
        }).filter(Boolean).join('、') || '暂无';

        const dustItems = state.items
          .map(item => ({ item, idle: getIdleInfo(item, state.config) }))
          .filter(x => x.idle.isIdle)
          .sort((a, b) => b.idle.days - a.idle.days);

        const dustBlock = dustItems.length > 0
          ? dustItems.map(({ item, idle }) => `- ${item.name}（${item.category} / ${formatColorFull(item)} / ${item.size || '未填尺码'}）：${formatPriceDisplay(item)}，${idle.label}`).join('\n')
          : '- 暂无触发吃灰阈值的单品';

        const wishCooling = state.wishlist.filter(w => w.status === 'cooling');
        const wishSaved = state.wishlist.filter(w => w.status === 'dropped').reduce((s, w) => s + (Number(w.price) || 0), 0);
        const wishBlock = wishCooling.length > 0
          ? wishCooling.map(w => {
            const info = getWishCoolingInfo(w);
            return `- ${w.name}（${w.category} / ${formatColorFull(w)} / ${w.material || '未填材质'} / ${formatSeasonsCompact(w.seasons) || '未填季节'}）：预估 ${formatMoney(w.price)}，${info.isReady ? '冷静期已满' : `还剩${info.remaining}天`} — ${w.reason || '无备注'}`;
          }).join('\n')
          : '- 暂无冷静期愿望单品';

        const allTable = state.items.map(i =>
          `| ${i.name}${getItemLocation(i) === 'remote' ? '（异地）' : ''} | ${i.category} | ${FIT_CATEGORIES.has(i.category) ? (i.fit || '-') : '-'} | ${formatColorFull(i)} | ${i.material || '-'} | ${formatSeasonsCompact(i.seasons) || '-'} | ${i.size || '-'} | ${formatPriceDisplay(i)} | ${i.wearCount || 0} | ${formatCpwLabel(i)} |`
        ).join('\n');

        return `# 衣橱月度复盘与长期主义台账（${targetMonth} · 生成于 ${today}）

## 1. 本月实绩（${targetMonth}）
- 穿搭打卡：${activeDays} 天，共记录 ${monthWearEvents} 件次
- 本月高频 Top 5：${topMonthItems.length > 0 ? topMonthItems.join('；') : '本月暂无日历打卡记录'}
- 本月新入库：${monthBought.length} 件，新增支出 ${formatMoney(Math.round(monthSpend))}（${monthBoughtText}）

## 2. 资产总览
- 总件数：${totalCount} 件（含 ${state.outfits.length} 套搭配）
- 衣橱总值：${formatMoney(Math.round(totalValue))}
- 累计穿着：${totalWears} 次
- 综合平均 CPW：${avgCpw}
- 色系分布：${colorLines}
- 冷静期理性拔草累计省下：${formatMoney(Math.round(wishSaved))}

## 3. 品类结构
${catLines}

## 4. 吃灰榜预警（${state.config.idleDays}天未穿 / ${state.config.zeroWearDays}天零穿${getActiveDustSeason(state.config) ? ` · 仅看${getActiveDustSeason(state.config)}季 · 已排除异地` : ' · 已排除异地'}）
${dustBlock}

## 5. 买前冷静期愿望单（待审查）
${wishBlock}

${(() => {
          const cooledItems = state.items.filter(i => Boolean(i.wishOrigin));
          if (cooledItems.length === 0) return '';
          const lines = cooledItems.map(i => {
            const wo = i.wishOrigin;
            const status = wo.waitedDays >= wo.coolDays ? `冷静满 ${wo.waitedDays} 天购入` : `原定 ${wo.coolDays} 天、第 ${wo.waitedDays} 天提前购入`;
            return `- ${i.name}（${formatPriceDisplay(i)}，现已穿 ${i.wearCount || 0} 次 / ${formatCpwLabel(i)}）：${status}${wo.reason ? ` — 当初理由：「${wo.reason}」` : ''}`;
          }).join('\n');
          return `## 5B. 经冷静期购入复盘（${cooledItems.length} 件）\n${lines}\n\n`;
        })()}## 6. 全量单品台账
| 名称 | 品类 | 版型 | 颜色 | 材质 | 季节 | 尺码 | 购入价 | 次数 | CPW |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: |
${allTable || '| 暂无 | - | - | - | - | - | - | - | - | - |'}

> 请基于以上数据，帮我分析：1) 哪些品类、季节或色系存在重复购入或明显缺口；2) 吃灰榜里的单品如何与现有高频单品重新搭配盘活；3) 冷静期愿望单中的单品哪些值得买、哪些建议拔草。`;
      }

      function getRealPhotoByteSize(dataUrl) {
        if (!dataUrl || !String(dataUrl).startsWith('data:image/') || String(dataUrl).startsWith('data:image/svg+xml')) return 0;
        const comma = dataUrl.indexOf(',');
        const b64Len = comma >= 0 ? dataUrl.length - comma - 1 : dataUrl.length;
        return Math.round((b64Len * 3) / 4);
      }

      function renderPhotoAuditCard() {
        const sumEl = document.getElementById('photoAuditSummary');
        const listEl = document.getElementById('photoAuditList');
        const btnEl = document.getElementById('compressLargePhotosBtn');
        if (!sumEl || !listEl || !btnEl) return;

        const photoItems = state.items
          .map(item => ({ item, bytes: getRealPhotoByteSize(item.image) }))
          .filter(x => x.bytes > 0)
          .sort((a, b) => b.bytes - a.bytes);

        const totalBytes = photoItems.reduce((s, x) => s + x.bytes, 0);
        const largeOnes = photoItems.filter(x => x.bytes > 150 * 1024);
        sumEl.textContent = `${photoItems.length} 张实拍 · ${formatBytes(totalBytes)}`;

        if (photoItems.length === 0) {
          listEl.innerHTML = `<div style="font-size:12px; color:var(--ink-muted); padding:6px 0;">当前均使用轻量矢量廓形，未占用实拍图空间</div>`;
          btnEl.style.display = 'none';
          return;
        }

        listEl.innerHTML = photoItems.slice(0, 4).map(({ item, bytes }) => `
          <div class="photo-audit-row">
            <img class="rank-thumb" src="${item.image}" alt="${escapeHtml(item.name)}" style="width:36px;height:44px;" />
            <div class="rank-info">
              <div class="rank-name">${escapeHtml(item.name)}</div>
              <div class="rank-meta tabular">${escapeHtml(item.category)} · ${bytes > 150 * 1024 ? '<span style="color:var(--accent-earth);font-weight:600;">偏大</span>' : '轻量'}</div>
            </div>
            <span class="tabular" style="font-size:12px; font-weight:600; color:${bytes > 150 * 1024 ? 'var(--accent-earth)' : 'var(--ink-secondary)'};">${formatBytes(bytes)}</span>
          </div>
        `).join('');

        if (largeOnes.length > 0) {
          btnEl.style.display = 'inline-flex';
          btnEl.textContent = `一键瘦身 ${largeOnes.length} 张大图（>150 KB 自动重压缩）`;
        } else {
          btnEl.style.display = 'none';
        }
      }

      async function recompressDataUrl(dataUrl, maxDim = 720, quality = 0.72) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onerror = () => reject(new Error('图片解析失败'));
          img.onload = () => {
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              if (width >= height) { height = Math.round((height * maxDim) / width); width = maxDim; }
              else { width = Math.round((width * maxDim) / height); height = maxDim; }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#F0EDE7';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', quality));
          };
          img.src = dataUrl;
        });
      }

      async function compressLargePhotosInPlace() {
        const targets = state.items.filter(i => getRealPhotoByteSize(i.image) > 150 * 1024);
        if (targets.length === 0) {
          showToast('没有超过 150 KB 的实拍图');
          return;
        }
        let savedBytes = 0;
        const updated = [];
        for (const item of targets) {
          const before = getRealPhotoByteSize(item.image);
          try {
            const nextUrl = await recompressDataUrl(item.image, 720, 0.72);
            const after = getRealPhotoByteSize(nextUrl);
            if (after > 0 && after < before) {
              savedBytes += (before - after);
              const nextRec = { ...item, image: nextUrl, updatedAt: Date.now() };
              const idx = state.items.findIndex(x => x.id === item.id);
              if (idx !== -1) state.items[idx] = nextRec;
              updated.push(nextRec);
            }
          } catch {}
        }
        if (updated.length > 0) {
          await db.putMany('items', updated);
          markLocalDirty();
          renderBackupTab();
          showToast(`已瘦身 ${updated.length} 张大图，释放 ${formatBytes(savedBytes)}`);
        } else {
          showToast('图片均已接近最优体积');
        }
      }

      function renderBackupTab() {
        updateSyncUI();
        document.getElementById('storageItems').textContent = `${state.items.length} / ${state.wishlist.length}`;
        document.getElementById('storageOutfits').textContent = `${state.outfits.length} 套`;
        document.getElementById('storageSize').textContent = formatBytes(estimateStorageBytes());
        document.getElementById('settingIdleDays').value = state.config.idleDays;
        document.getElementById('settingZeroWearDays').value = state.config.zeroWearDays;
        renderPhotoAuditCard();

        const preview = document.getElementById('mdPreviewBox');
        if (preview.classList.contains('open')) {
          preview.textContent = generateMarkdownReport();
        }
      }

      function updateNavBadges() {
        const readyCount = state.wishlist.filter(w => w.status === 'cooling' && getWishCoolingInfo(w).isReady).length;
        const wishBadge = document.getElementById('navWishBadge');
        if (wishBadge) {
          wishBadge.style.display = readyCount > 0 ? 'flex' : 'none';
          if (readyCount > 0) wishBadge.textContent = String(readyCount);
        }
        const dustCount = state.items.filter(item => getIdleInfo(item, state.config).isIdle).length;
        const dustBadge = document.getElementById('navDustBadge');
        if (dustBadge) {
          dustBadge.style.display = dustCount > 0 ? 'flex' : 'none';
          if (dustCount > 0) dustBadge.textContent = dustCount > 99 ? '99+' : String(dustCount);
        }
      }

      function updateHeaderControls() {
        const btn = document.getElementById('fitToggleBtn');
        const label = document.getElementById('fitToggleLabel');
        const isContain = state.config.imageFitMode === 'contain';
        btn.classList.toggle('active', isContain);
        label.textContent = isContain ? '完整图' : '填满图';
        btn.style.display = state.activeTab === 'wardrobe' ? 'inline-flex' : 'none';

        const batchBtn = document.getElementById('batchWearToggleBtn');
        const batchLbl = document.getElementById('batchWearLabel');
        batchBtn.style.display = state.activeTab === 'wardrobe' ? 'inline-flex' : 'none';
        batchBtn.classList.toggle('active', state.batchMode);
        batchLbl.textContent = state.batchMode ? '退出多选' : '多选记次';
      }

      function renderActiveTab() {
        updateNavBadges();
        updateHeaderControls();
        if (state.activeTab === 'wardrobe') renderWardrobe();
        else if (state.activeTab === 'outfits') renderOutfits();
        else if (state.activeTab === 'wishlist') renderWishlist();
        else if (state.activeTab === 'insights') renderInsights();
        else if (state.activeTab === 'backup') renderBackupTab();
      }

      function renderAll() {
        applyTheme();
        renderWardrobe();
        renderOutfits();
        renderWishlist();
        renderInsights();
        renderBackupTab();
        updateHeaderControls();
        requestAnimationFrame(() => syncAllSegmentedControls(true));
      }

      /* ======================================================================
         16. Item Form Modal (Add / Edit)
         ====================================================================== */
      function initFormOptions() {
        const optionsHtml = CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('');
        document.getElementById('itemCategoryInput').innerHTML = optionsHtml;
        document.getElementById('wishCategoryInput').innerHTML = optionsHtml;
      }

      function renderShadeRow(containerId, colorName, currentHex, inputId) {
        const el = document.getElementById(containerId);
        if (!el) return;
        const cObj = COLOR_OBJ_MAP[colorName] || COLORS[0];
        const shades = cObj.shades || [cObj.hex];
        const normCur = String(currentHex || cObj.hex).toLowerCase();
        const isCustom = !shades.some(sh => sh.toLowerCase() === normCur);

        const shadeBtns = shades.map(sh => `
          <button type="button" class="shade-dot ${sh.toLowerCase() === normCur ? 'selected' : ''}" data-pick-shade="${sh}" style="background:${sh};" aria-label="选择颜色 ${sh}"></button>
        `).join('');

        const customBtn = `
          <label class="custom-color-trigger ${isCustom ? 'selected' : ''}" title="唤起系统色盘自由微调">
            <span class="custom-color-inner" style="${isCustom ? `background:${normCur}; color:transparent;` : ''}">+</span>
            <input id="${inputId}" type="color" value="${/^#[0-9a-f]{6}$/i.test(normCur) ? normCur : cObj.hex}" />
          </label>
        `;
        el.innerHTML = shadeBtns + customBtn;
      }

      function renderFormFitPicker() {
        const cat = document.getElementById('itemCategoryInput').value;
        const group = document.getElementById('formFitGroup');
        const picker = document.getElementById('formFitPicker');
        if (!group || !picker) return;
        const show = FIT_CATEGORIES.has(cat);
        group.style.display = show ? 'block' : 'none';
        if (!show) return;
        picker.innerHTML = FITS.map(f => `
          <button type="button" class="season-option ${state.formDraft.fit === f ? 'selected' : ''}" data-pick-fit="${f}">${f}</button>
        `).join('');
      }

      function renderFormColorPicker() {
        const container = document.getElementById('formColorPicker');
        container.innerHTML = COLORS.map(c => {
          const dot = getColorDotAttrs(c.name);
          return `
            <button type="button" class="color-option ${state.formDraft.color === c.name ? 'selected' : ''}" data-pick-color="${c.name}">
              <span class="${dot.cls}" style="${dot.style}"></span>
              ${c.name}
            </button>
          `;
        }).join('');
        renderShadeRow('formShadeRow', state.formDraft.color, state.formDraft.visualHex, 'itemCustomHexInput');
        const badge = document.getElementById('itemVisualHexBadge');
        if (badge) badge.textContent = (state.formDraft.visualHex || '').toUpperCase();
        renderFormSilhouettePicker();
      }

      function renderFormSilhouettePicker() {
        const el = document.getElementById('formSilhouettePicker');
        if (!el) return;
        const cat = document.getElementById('itemCategoryInput').value;
        const fit = FIT_CATEGORIES.has(cat) ? (state.formDraft.fit || '') : '';
        const previewItem = {
          name: document.getElementById('itemNameInput').value.trim(),
          category: cat,
          color: state.formDraft.color,
          visualHex: state.formDraft.visualHex,
          fit
        };
        const hex = resolveVisualHex(previewItem);
        const autoType = inferSilhouetteType({ ...previewItem, iconType: 'auto' });
        const cur = state.formDraft.iconType || 'auto';

        const toggleBtn = document.getElementById('toggleAllSilBtn');
        if (toggleBtn) {
          toggleBtn.textContent = state.formDraft.showAllSil ? '仅看当前品类' : `展开全部(${SILHOUETTES.length})`;
        }

        let keysToShow = state.formDraft.showAllSil
          ? SILHOUETTES.map(s => s.key)
          : [...(CATEGORY_SILHOUETTES[cat] || SILHOUETTES.map(s => s.key))];
        if (cur !== 'auto' && cur !== 'none' && VALID_SILHOUETTE_KEYS.has(cur) && !keysToShow.includes(cur)) {
          keysToShow.push(cur);
        }

        const autoTile = `
          <button type="button" class="sil-opt ${cur === 'auto' ? 'selected' : ''}" data-pick-sil="auto">
            <img src="${buildDemoSvgUri(autoType, hex, fit)}" alt="自动" />
            <span>自动匹配</span>
          </button>
        `;
        const customList = getCustomSilhouettes().filter(cs =>
          state.formDraft.showAllSil || cs.category === cat || cs.id === cur
        );
        const customTiles = customList.map(cs => `
          <div class="sil-opt-wrap">
            <button type="button" class="sil-opt ${cur === cs.id ? 'selected' : ''}" data-pick-sil="${escapeHtml(cs.id)}">
              <img src="${buildCustomSilhouetteSvgUri(cs, hex)}" alt="${escapeHtml(cs.name)}" />
              <span style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(cs.name)}</span>
            </button>
            <button type="button" class="sil-opt-del" data-del-csil="${escapeHtml(cs.id)}" title="删除此手绘廓形">×</button>
          </div>
        `).join('');

        const silTiles = keysToShow.map(k => {
          const s = SILHOUETTE_MAP[k];
          return `
            <button type="button" class="sil-opt ${cur === s.key ? 'selected' : ''}" data-pick-sil="${s.key}">
              <img src="${buildDemoSvgUri(s.key, hex, fit)}" alt="${s.label}" />
              <span>${s.label}</span>
            </button>
          `;
        }).join('');
        const noneTile = `
          <button type="button" class="sil-opt ${cur === 'none' ? 'selected' : ''}" data-pick-sil="none">
            <span class="color-dot" style="width:26px;height:26px;margin:7px 0;background:${hex};"></span>
            <span>仅色卡</span>
          </button>
        `;
        el.innerHTML = autoTile + customTiles + silTiles + noneTile;
      }

      function renderFormLocationPicker() {
        document.querySelectorAll('#formLocationPicker [data-pick-loc]').forEach(btn => {
          btn.classList.toggle('selected', btn.dataset.pickLoc === state.formDraft.location);
        });
      }

      function renderFormWarmthPicker() {
        const picker = document.getElementById('formWarmthPicker');
        const hintEl = document.getElementById('formWarmthAutoHint');
        if (!picker) return;
        const preview = {
          name: document.getElementById('itemNameInput')?.value.trim() || '',
          category: document.getElementById('itemCategoryInput')?.value || '',
          material: document.getElementById('itemMaterialInput')?.value.trim() || '',
          notes: document.getElementById('itemNotesInput')?.value.trim() || '',
          seasons: state.formDraft.seasons,
          iconType: state.formDraft.iconType
        };
        const autoW = estimateAutoWarmth(preview);
        const cur = Number(state.formDraft.warmth) || 0;
        if (hintEl) {
          hintEl.textContent = cur > 0 ? `（已手动设为 ${cur} 档，自动估算为 ${autoW} 档）` : `（当前自动估为 ${autoW} 档，可手动微调）`;
        }
        picker.innerHTML = WARMTH_LABELS.map(w => `
          <button type="button" class="season-option ${cur === w.val ? 'selected' : ''}" data-pick-warmth="${w.val}">${w.label}</button>
        `).join('');
      }

      function renderFormMutePicker() {
        const val = state.formDraft.muteAlerts ? 'true' : 'false';
        document.querySelectorAll('#formMutePicker [data-pick-mute]').forEach(btn => {
          btn.classList.toggle('selected', btn.dataset.pickMute === val);
        });
      }

      function renderFormSeasonPicker(containerId, selectedSeasons) {
        const el = document.getElementById(containerId);
        const allSelected = SEASONS.every(s => selectedSeasons.includes(s));
        el.innerHTML = SEASONS.map(s => `
          <button type="button" class="season-option ${selectedSeasons.includes(s) ? 'selected' : ''}" data-pick-season="${s}">${s}季</button>
        `).join('') + `
          <button type="button" class="season-option ${allSelected ? 'selected' : ''}" data-pick-season="四季">四季通用</button>
        `;
      }

      function updateFormPhotoPreview(dataUrl, hintText = '') {
        const box = document.getElementById('photoPreviewBox');
        const removeBtn = document.getElementById('removePhotoBtn');
        const pickBtn = document.getElementById('itemPickFromPhotoBtn');
        const autoBtn = document.getElementById('itemAutoColorBtn');
        const hintEl = document.getElementById('photoSizeHint');
        if (dataUrl) {
          box.innerHTML = `<img src="${dataUrl}" alt="预览" />`;
          removeBtn.style.display = 'inline-block';
          if (pickBtn) pickBtn.style.display = 'inline-flex';
          if (autoBtn) autoBtn.style.display = 'inline-flex';
          hintEl.textContent = hintText || '已准备就绪，保存后写入本地数据库';
        } else {
          box.textContent = '暂无实拍';
          removeBtn.style.display = 'none';
          if (pickBtn) pickBtn.style.display = 'none';
          if (autoBtn) autoBtn.style.display = 'none';
          hintEl.textContent = '无图时将自动显示下方选中的线稿插画';
        }
      }

      function openItemForm(editItemId = null, keepQueue = false, duplicateFrom = null) {
        const item = editItemId ? state.items.find(i => i.id === editItemId) : null;
        const src = item || duplicateFrom || null;
        if (item && !keepQueue) {
          state.editQueueIds = getFilteredItems().map(i => i.id);
        } else if (!item) {
          state.editQueueIds = [];
        }

        const qIdx = item ? state.editQueueIds.indexOf(item.id) : -1;
        const hasNext = item && qIdx !== -1 && qIdx < state.editQueueIds.length - 1;
        const titleSuffix = item && qIdx !== -1 ? ` (${qIdx + 1}/${state.editQueueIds.length})` : '';

        document.getElementById('itemFormTitle').textContent = item ? `编辑单品${titleSuffix}` : (duplicateFrom ? '复制为新单品' : '录入新单品');
        document.getElementById('itemIdField').value = item ? item.id : '';
        document.getElementById('itemNameInput').value = item ? item.name : (duplicateFrom ? `${duplicateFrom.name}（副本）` : '');
        document.getElementById('itemCategoryInput').value = src ? src.category : CATEGORIES[0];
        document.getElementById('itemSizeInput').value = src ? (src.size || '') : '';
        document.getElementById('itemSubColorInput').value = src ? (src.subColor || '') : '';
        document.getElementById('itemMaterialInput').value = src ? (src.material || '') : '';
        document.getElementById('itemPriceInput').value = src && hasPrice(src) ? src.price : '';
        document.getElementById('itemWearInput').value = item ? (item.wearCount || 0) : 0;
        document.getElementById('itemDateInput').value = item ? (item.purchaseDate || '') : getLocalDateStr();
        document.getElementById('itemNotesInput').value = src ? (src.notes || '') : '';
        document.getElementById('photoFileInput').value = '';

        const resolvedColor = src ? migrateLegacyColor(src) : '黑色';
        state.formDraft.color = resolvedColor;
        state.formDraft.visualHex = src ? resolveVisualHex(src) : (COLOR_MAP[resolvedColor] || '#232322');
        state.formDraft.fit = src ? inferFitFromItem(src) : '';
        state.formDraft.warmth = src && Number.isInteger(Number(src.warmth)) && Number(src.warmth) >= 1 && Number(src.warmth) <= 5 ? Number(src.warmth) : 0;
        state.formDraft.seasons = src && Array.isArray(src.seasons) ? [...src.seasons] : ['春', '秋'];
        state.formDraft.location = src ? getItemLocation(src) : (state.filters.location === 'remote' ? 'remote' : 'local');
        state.formDraft.muteAlerts = Boolean(item && item.muteAlerts);
        state.formDraft.iconType = src && src.iconType === 'none'
          ? 'none'
          : (src && findCustomSilhouette(src.iconType)
            ? src.iconType
            : (src && src.v4IconLocked && VALID_SILHOUETTE_KEYS.has(src.iconType) ? src.iconType : 'auto'));
        state.formDraft.showAllSil = false;
        state.formDraft.image = item ? (item.image || '') : '';

        const logTodayWrap = document.getElementById('itemLogTodayWrap');
        const logTodayCheck = document.getElementById('itemLogTodayCheck');
        if (logTodayWrap && logTodayCheck) {
          logTodayCheck.checked = false;
          logTodayWrap.style.display = !item ? 'inline-flex' : 'none';
        }

        const nextBtn = document.getElementById('saveAndNextBtn');
        nextBtn.style.display = hasNext ? 'inline-flex' : 'none';

        renderFormFitPicker();
        renderFormColorPicker();
        renderFormSeasonPicker('formSeasonPicker', state.formDraft.seasons);
        renderFormLocationPicker();
        renderFormWarmthPicker();
        renderFormMutePicker();
        updateFormPhotoPreview(state.formDraft.image);
        const moreDetails = document.getElementById('itemFormMoreDetails');
        if (moreDetails) moreDetails.open = Boolean(item);
        const formEl = document.getElementById('itemForm');
        if (formEl) formEl.scrollTop = 0;
        openModal('itemFormModal');
      }

      async function saveItemForm(andNext = false) {
        const name = document.getElementById('itemNameInput').value.trim();
        const priceRaw = document.getElementById('itemPriceInput').value.trim();
        let price = '';
        if (priceRaw !== '') {
          const num = Number(priceRaw);
          if (isNaN(num) || num < 0) {
            showToast('请填写正确的购入价格，或留空待填');
            document.getElementById('itemPriceInput').focus();
            return;
          }
          price = num;
        }
        const wearCount = Math.max(0, parseInt(document.getElementById('itemWearInput').value, 10) || 0);
        const purchaseDate = document.getElementById('itemDateInput').value || '';

        if (!name) {
          showToast('请填写单品名称');
          document.getElementById('itemNameInput').focus();
          return;
        }

        const editId = document.getElementById('itemIdField').value;
        const existing = editId ? state.items.find(i => i.id === editId) : null;
        const now = Date.now();

        const pickedCategory = document.getElementById('itemCategoryInput').value;
        const pickedIcon = state.formDraft.iconType || 'auto';
        const record = {
          id: existing ? existing.id : genId('item'),
          name,
          category: pickedCategory,
          color: state.formDraft.color,
          visualHex: state.formDraft.visualHex || COLOR_MAP[state.formDraft.color] || '#94938E',
          subColor: document.getElementById('itemSubColorInput').value.trim(),
          fit: FIT_CATEGORIES.has(pickedCategory) ? (state.formDraft.fit || '') : '',
          warmth: Number(state.formDraft.warmth) >= 1 && Number(state.formDraft.warmth) <= 5 ? Number(state.formDraft.warmth) : null,
          material: document.getElementById('itemMaterialInput').value.trim(),
          seasons: [...state.formDraft.seasons],
          location: state.formDraft.location,
          inLaundry: existing ? Boolean(existing.inLaundry) : false,
          muteAlerts: Boolean(state.formDraft.muteAlerts),
          wishOrigin: existing && existing.wishOrigin ? existing.wishOrigin : null,
          iconType: pickedIcon,
          v4IconLocked: pickedIcon !== 'auto',
          size: document.getElementById('itemSizeInput').value.trim(),
          price,
          purchaseDate,
          wearCount,
          lastWornDate: existing
            ? (wearCount === 0 ? '' : (existing.lastWornDate || ''))
            : (wearCount > 0 && document.getElementById('itemLogTodayCheck')?.checked ? getLocalDateStr() : ''),
          wearHistory: existing
            ? (wearCount === 0 ? [] : (existing.wearHistory || []))
            : (wearCount > 0 && document.getElementById('itemLogTodayCheck')?.checked ? [getLocalDateStr()] : []),
          wearDateTombstones: existing ? (existing.wearDateTombstones || {}) : {},
          notes: document.getElementById('itemNotesInput').value.trim(),
          image: state.formDraft.image,
          isDemo: existing ? Boolean(existing.isDemo) : false,
          createdAt: existing ? existing.createdAt : now,
          updatedAt: now
        };

        await db.put('items', record);
        clearTombstone('items', record.id);
        if (existing) {
          const idx = state.items.findIndex(i => i.id === record.id);
          if (idx !== -1) state.items[idx] = record;
        } else {
          state.items.unshift(record);
        }

        markLocalDirty();
        renderActiveTab();

        if (andNext && existing) {
          const curIdx = state.editQueueIds.indexOf(existing.id);
          if (curIdx !== -1 && curIdx < state.editQueueIds.length - 1) {
            const nextId = state.editQueueIds[curIdx + 1];
            openItemForm(nextId, true);
            showToast(`已保存，切换至下一件 (${curIdx + 2}/${state.editQueueIds.length})`);
            return;
          }
        }

        closeModal('itemFormModal');
        if (state.detailItemId === record.id) renderDetailModal(record.id);
        showToast(existing ? '单品信息已更新' : '新单品已加入衣匣');
      }

      /* ---------- Auto Color Extraction & 13-Family Classification ---------- */
      function classifyRgbToColorFamily(r, g, b) {
        const { h, s, l, chroma } = rgbToHsl(r, g, b);
        // Dark tones
        if (l < 0.16) {
          if (h >= 195 && h <= 255 && s > 0.28 && b - r > 10) return '蓝色';
          if (h >= 15 && h <= 45 && s > 0.28 && r - b > 12) return '棕/咖';
          return '黑色';
        }
        // Achromatic / near-neutral tones
        if (chroma < 16 || s < 0.11) {
          if (l < 0.25) return '黑色';
          if (l > 0.85) return '白色';
          if (r > b + 6 && l > 0.62) return '米/卡其';
          return '灰色';
        }
        // Warm low-saturation neutrals (beige / khaki / brown)
        if (h >= 15 && h <= 56 && s < 0.36) {
          if (l > 0.86) return '白色';
          if (l >= 0.56) return '米/卡其';
          if (l >= 0.20) return '棕/咖';
          return '黑色';
        }
        // Chromatic hues
        if (h < 14 || h >= 342) {
          if (l > 0.60 && s < 0.72) return '粉色';
          if (l < 0.30 && s < 0.35) return '棕/咖';
          return '红色';
        }
        if (h < 40) {
          if (l < 0.44) return '棕/咖';
          if (l > 0.72 && s < 0.48) return '米/卡其';
          return '橙色';
        }
        if (h < 66) {
          if (s < 0.42 && l > 0.56) return '米/卡其';
          if (l < 0.40) return '棕/咖';
          return '黄色';
        }
        if (h < 174) return '绿色';
        if (h < 258) return '蓝色';
        if (h < 312) return '紫色';
        return l > 0.50 ? '粉色' : (h > 332 && l < 0.42 ? '红色' : '紫色');
      }

      function analyzePhotoColor(dataUrl) {
        return new Promise((resolve) => {
          if (!dataUrl) { resolve(null); return; }
          const img = new Image();
          img.onerror = () => resolve(null);
          img.onload = () => {
            try {
              const size = 64;
              const canvas = document.createElement('canvas');
              canvas.width = size;
              canvas.height = size;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              ctx.drawImage(img, 0, 0, size, size);
              const data = ctx.getImageData(0, 0, size, size).data;

              // Estimate background RGB from 4 corner patches (4x4 each)
              const cornerPts = [];
              for (const [cx, cy] of [[0, 0], [size - 4, 0], [0, size - 4], [size - 4, size - 4]]) {
                for (let y = cy; y < cy + 4; y++) {
                  for (let x = cx; x < cx + 4; x++) {
                    const idx = (y * size + x) * 4;
                    if (data[idx + 3] >= 128) {
                      cornerPts.push([data[idx], data[idx + 1], data[idx + 2]]);
                    }
                  }
                }
              }
              let bg = null;
              if (cornerPts.length >= 16) {
                const bgR = cornerPts.reduce((s, p) => s + p[0], 0) / cornerPts.length;
                const bgG = cornerPts.reduce((s, p) => s + p[1], 0) / cornerPts.length;
                const bgB = cornerPts.reduce((s, p) => s + p[2], 0) / cornerPts.length;
                // Only treat corners as uniform background if low variance
                const avgDist = cornerPts.reduce((s, p) => s + Math.hypot(p[0] - bgR, p[1] - bgG, p[2] - bgB), 0) / cornerPts.length;
                if (avgDist < 28) bg = [bgR, bgG, bgB];
              }

              // Sample central 64% garment focus zone
              const bins = new Map();
              const collect = (skipBg) => {
                bins.clear();
                for (let y = 10; y < size - 10; y++) {
                  for (let x = 12; x < size - 12; x++) {
                    const idx = (y * size + x) * 4;
                    if (data[idx + 3] < 180) continue;
                    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
                    if (skipBg && bg && Math.hypot(r - bg[0], g - bg[1], b - bg[2]) < 32) continue;
                    // Center weight: garment core counts slightly more than edges
                    const distCenter = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
                    const weight = 1.6 - Math.min(1, distCenter) * 0.7;
                    const key = `${r >> 4}_${g >> 4}_${b >> 4}`;
                    const cur = bins.get(key) || { w: 0, r: 0, g: 0, b: 0 };
                    cur.w += weight;
                    cur.r += r * weight;
                    cur.g += g * weight;
                    cur.b += b * weight;
                    bins.set(key, cur);
                  }
                }
              };

              collect(true);
              if (bins.size === 0) collect(false);
              if (bins.size === 0) { resolve(null); return; }

              // Merge winning bin with immediate neighboring bins for smooth natural average
              const sorted = Array.from(bins.values()).sort((a, b) => b.w - a.w);
              const top = sorted[0];
              const tr = top.r / top.w, tg = top.g / top.w, tb = top.b / top.w;
              let wSum = 0, rSum = 0, gSum = 0, bSum = 0;
              for (const b of sorted) {
                const br = b.r / b.w, bg2 = b.g / b.w, bb = b.b / b.w;
                if (Math.hypot(br - tr, bg2 - tg, bb - tb) < 34) {
                  wSum += b.w; rSum += b.r; gSum += b.g; bSum += b.b;
                }
              }
              const fr = Math.round(rSum / wSum);
              const fg = Math.round(gSum / wSum);
              const fb = Math.round(bSum / wSum);
              const toHex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
              const hex = `#${toHex(fr)}${toHex(fg)}${toHex(fb)}`;
              const colorFamily = classifyRgbToColorFamily(fr, fg, fb);
              resolve({ hex, colorFamily });
            } catch {
              resolve(null);
            }
          };
          img.src = dataUrl;
        });
      }

      async function applyAutoColorFromPhoto(target, silent = false) {
        const imgSrc = target === 'wish' ? state.wishDraft.image : state.formDraft.image;
        if (!imgSrc) {
          if (!silent) showToast('请先上传或粘贴商品图');
          return;
        }
        const res = await analyzePhotoColor(imgSrc);
        if (!res) {
          if (!silent) showToast('未能识别主体颜色，请点「从图取色」手动吸色');
          return;
        }
        if (target === 'wish') {
          state.wishDraft.color = res.colorFamily;
          state.wishDraft.visualHex = res.hex;
          renderWishColorPicker();
        } else {
          state.formDraft.color = res.colorFamily;
          state.formDraft.visualHex = res.hex;
          renderFormColorPicker();
        }
        scheduleFormDraftSave();
        showToast(`已自动识别并归类：${res.colorFamily} (${res.hex.toUpperCase()})`);
      }

      /* ---------- Canvas Image Eyedropper (5x5 Average Sampling) ---------- */
      function updateEyedropperPreview(hex) {
        state.eyedropper.hex = hex;
        const swatch = document.getElementById('eyedropSwatch');
        const hexText = document.getElementById('eyedropHexText');
        const reticle = document.getElementById('eyedropReticle');
        if (swatch) swatch.style.background = hex;
        if (hexText) hexText.textContent = hex.toUpperCase();
        if (reticle) reticle.style.background = hex;
      }

      function openEyedropper(target) {
        const imgSrc = target === 'wish' ? state.wishDraft.image : state.formDraft.image;
        if (!imgSrc) {
          showToast('请先上传或粘贴商品图');
          return;
        }
        state.eyedropper.target = target;
        state.eyedropper.dragging = false;
        const initHex = target === 'wish'
          ? (state.wishDraft.visualHex || COLOR_MAP[state.wishDraft.color] || '#94938E')
          : (state.formDraft.visualHex || COLOR_MAP[state.formDraft.color] || '#94938E');
        updateEyedropperPreview(initHex);

        const reticle = document.getElementById('eyedropReticle');
        if (reticle) reticle.style.display = 'none';

        const canvas = document.getElementById('eyedropCanvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const img = new Image();
        img.onload = () => {
          const maxDim = 640;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          canvas.width = Math.max(1, w);
          canvas.height = Math.max(1, h);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          openModal('eyedropperModal');
        };
        img.onerror = () => showToast('加载商品图失败，无法取色');
        img.src = imgSrc;
      }

      function sampleEyedropperAtEvent(e) {
        const canvas = document.getElementById('eyedropCanvas');
        const stage = document.getElementById('eyedropStage');
        const reticle = document.getElementById('eyedropReticle');
        if (!canvas || !canvas.width || !canvas.height) return;

        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const relX = Math.max(0, Math.min(rect.width - 1, e.clientX - rect.left));
        const relY = Math.max(0, Math.min(rect.height - 1, e.clientY - rect.top));
        const px = Math.floor((relX / rect.width) * canvas.width);
        const py = Math.floor((relY / rect.height) * canvas.height);

        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const radius = 2;
        const x0 = Math.max(0, px - radius);
        const y0 = Math.max(0, py - radius);
        const sw = Math.min(canvas.width - x0, radius * 2 + 1);
        const sh = Math.min(canvas.height - y0, radius * 2 + 1);
        const data = ctx.getImageData(x0, y0, sw, sh).data;

        let rSum = 0, gSum = 0, bSum = 0, count = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] >= 128) {
            rSum += data[i];
            gSum += data[i + 1];
            bSum += data[i + 2];
            count++;
          }
        }
        if (count > 0) {
          const toHex = (n) => Math.round(n / count).toString(16).padStart(2, '0');
          const hex = `#${toHex(rSum)}${toHex(gSum)}${toHex(bSum)}`;
          updateEyedropperPreview(hex);
        }

        if (reticle && stage) {
          const stageRect = stage.getBoundingClientRect();
          reticle.style.display = 'block';
          reticle.style.left = `${(rect.left - stageRect.left) + relX}px`;
          reticle.style.top = `${(rect.top - stageRect.top) + relY}px`;
        }
      }

      /* ======================================================================
         17. Item Detail Drawer
         ====================================================================== */
      function renderDetailModal(itemId) {
        const item = state.items.find(i => i.id === itemId);
        if (!item) return;
        state.detailItemId = itemId;

        const ownedDays = item.purchaseDate ? daysBetween(item.purchaseDate) : null;
        const idle = getIdleInfo(item, state.config);
        const isRemote = getItemLocation(item) === 'remote';
        const colorHex = resolveVisualHex(item);
        const dDot = getColorDotAttrs(item.color, item.color === '多色/印花' && !item.visualHex ? '' : colorHex);
        const fitStr = FIT_CATEGORIES.has(item.category) ? (item.fit || '') : '';
        const recentHistory = Array.isArray(item.wearHistory) ? item.wearHistory.slice(0, 12) : [];
        const seasonStr = formatSeasonsCompact(item.seasons);

        document.getElementById('detailItemName').textContent = item.name;
        document.getElementById('detailModalBody').innerHTML = `
          <div id="detailHeroBox" class="detail-hero ${state.detailFitCover ? 'cover' : ''}" style="cursor:pointer;">
            ${item.image
              ? `<img src="${item.image}" alt="${escapeHtml(item.name)}" /><span class="detail-fit-hint">点击切换比例</span>`
              : renderNoPhotoCard(item)
            }
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div style="display:flex; align-items:center; flex-wrap:wrap; gap:6px; font-size:12px; color:var(--ink-secondary);">
              <span class="mini-tag" style="color:var(--ink); font-weight:600;">${escapeHtml(item.category)}</span>
              <span style="display:inline-flex; align-items:center; gap:5px;">
                <span class="${dDot.cls}" style="${dDot.style}"></span>${escapeHtml(formatColorFull(item))}
              </span>
              ${item.size ? `<span class="mini-tag">尺码 ${escapeHtml(item.size)}</span>` : ''}
              ${fitStr ? `<span class="mini-tag">版型 ${escapeHtml(fitStr)}</span>` : ''}
              ${item.warmth ? `<span class="mini-tag">保暖 ${item.warmth}档</span>` : ''}
              ${seasonStr ? `<span class="mini-tag olive">${escapeHtml(seasonStr)}</span>` : ''}
              ${isRemote ? `<span class="mini-tag earth">异地存放</span>` : ''}
              ${item.wishOrigin ? `<span class="mini-tag earth">经冷静期购入</span>` : ''}
              ${item.inLaundry ? `<span class="mini-tag olive">清洗中</span>` : ''}
              ${item.muteAlerts ? `<span class="mini-tag" style="background:var(--bg-muted); color:var(--ink-secondary);">已封存</span>` : ''}
            </div>
            ${idle.isIdle ? `<span class="pill-alert tabular">${idle.label}</span>` : ''}
          </div>

          ${item.material ? `
            <div style="margin-top:8px; font-size:12px; color:var(--ink-secondary);">
              <strong style="color:var(--ink);">材质：</strong>${escapeHtml(item.material)}
            </div>
          ` : ''}

          <div class="detail-stat-grid">
            <div class="detail-stat-box">
              <div class="detail-stat-k">购入价格</div>
              <div class="detail-stat-v tabular" style="${!hasPrice(item) ? 'color:var(--accent-earth);' : ''}">${formatPriceDisplay(item)}</div>
            </div>
            <div class="detail-stat-box">
              <div class="detail-stat-k">累计穿着</div>
              <div class="detail-stat-v tabular">${item.wearCount || 0} 次</div>
            </div>
            <div class="detail-stat-box">
              <div class="detail-stat-k">当前 CPW</div>
              <div class="detail-stat-v tabular" style="color:${!hasPrice(item) ? 'var(--accent-earth)' : (Number(item.price) === 0 ? 'var(--ink-secondary)' : (item.wearCount > 0 ? 'var(--accent-olive)' : 'var(--accent-earth)'))};">${formatCpwLabel(item)}</div>
            </div>
            <div class="detail-stat-box">
              <div class="detail-stat-k">购入日期</div>
              <div class="detail-stat-v tabular" style="font-size:12px;">${escapeHtml(item.purchaseDate || '未填')}</div>
            </div>
            <div class="detail-stat-box">
              <div class="detail-stat-k">已持有</div>
              <div class="detail-stat-v tabular">${ownedDays !== null ? `${ownedDays} 天` : '—'}</div>
            </div>
            <div class="detail-stat-box">
              <div class="detail-stat-k">最近穿着</div>
              <div class="detail-stat-v tabular" style="font-size:12px;">${escapeHtml(item.lastWornDate || ((Number(item.wearCount) || 0) > 0 ? '历史已穿（未记日期）' : '尚未穿过'))}</div>
            </div>
          </div>

          ${item.wishOrigin ? (() => {
            const wo = item.wishOrigin;
            const met = (Number(wo.waitedDays) || 0) >= (Number(wo.coolDays) || 1);
            const pillHtml = met
              ? `<span class="pill-ready tabular">冷静 ${wo.waitedDays} 天后理性购入</span>`
              : `<span class="pill-cool tabular">原定 ${wo.coolDays} 天 · 第 ${wo.waitedDays} 天提前购入</span>`;
            return `
              <div class="wish-origin-card">
                <div class="wish-origin-head">
                  <span class="wish-origin-title">买前冷静档案</span>
                  ${pillHtml}
                </div>
                <div class="wish-origin-dates tabular">${escapeHtml(wo.addedDate || '')} 加入冷静期 → ${escapeHtml(wo.boughtDate || item.purchaseDate || '')} 转入衣橱</div>
                ${wo.reason ? `<div class="wish-origin-quote">「${escapeHtml(wo.reason)}」</div>` : `<div style="font-size:11px; color:var(--ink-muted);">当时未填写买前自问备注</div>`}
              </div>
            `;
          })() : ''}

          ${item.notes ? `
            <div style="padding:10px 12px; border-radius:var(--radius-sm); background:var(--bg-page); border:1px solid var(--border); font-size:13px; color:var(--ink-secondary); margin-bottom:12px;">
              ${escapeHtml(item.notes)}
            </div>
          ` : ''}

          <div>
            <div style="font-size:12px; font-weight:600; color:var(--ink-secondary);">近期穿着日期</div>
            ${recentHistory.length > 0
              ? `<div class="history-pills tabular">${recentHistory.map(d => `<span class="history-pill">${escapeHtml(d)}</span>`).join('')}</div>`
              : `<div style="font-size:12px; color:var(--ink-muted); margin-top:4px;">暂无穿着日期记录</div>`
            }
          </div>

          <div class="linked-outfits-wrap">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
              <span style="font-size:12px; font-weight:600; color:var(--ink-secondary);">关联搭配模板</span>
              <button id="detailBuildOutfitBtn" class="text-link" style="font-size:11px; color:var(--accent-olive);" type="button">围绕这件搭一套 →</button>
            </div>
            ${(() => {
              const linked = state.outfits.filter(o => Array.isArray(o.itemIds) && o.itemIds.includes(item.id));
              if (linked.length === 0) {
                return `<div style="font-size:12px; color:var(--ink-muted); margin-top:4px;">暂未加入固定搭配模板，可点右上角围绕它生成今日灵感</div>`;
              }
              return `<div class="linked-outfit-chips">${linked.map(o => `<button type="button" class="linked-outfit-chip" data-detail-try-outfit="${escapeHtml(o.id)}">${escapeHtml(o.name)} (${o.wearCount || 0}次)</button>`).join('')}</div>`;
            })()}
          </div>

          <div class="mute-toggle-row">
            <div>
              <div style="font-size:12px; font-weight:600; color:var(--ink);">清洗 / 护理中</div>
              <div class="ui-verbose-hint" style="font-size:11px; color:var(--ink-muted);">标记后暂不参与随机搭配，取回后一键恢复</div>
            </div>
            <button id="detailLaundryBtn" class="chip chip-sm ${item.inLaundry ? 'active' : ''}" type="button">${item.inLaundry ? '已洗净归位' : '标记清洗中'}</button>
          </div>

          <div class="mute-toggle-row" style="margin-top:8px;">
            <div>
              <div style="font-size:12px; font-weight:600; color:var(--ink);">免预警 / 封存</div>
              <div class="ui-verbose-hint" style="font-size:11px; color:var(--ink-muted);">屏蔽后不进吃灰榜、回本警报，且不参与随机搭配</div>
            </div>
            <button id="detailMuteBtn" class="chip chip-sm ${item.muteAlerts ? 'active' : ''}" type="button">${item.muteAlerts ? '已封存' : '开启封存'}</button>
          </div>

          <div style="display:flex; gap:8px; margin-top:12px; padding-top:12px; border-top:1px solid var(--bg-subtle);">
            <button id="detailEditBtn" class="btn-outline btn-block" style="height:36px; font-size:12px;" type="button">编辑资料</button>
            <button id="detailDuplicateBtn" class="btn-outline btn-block" style="height:36px; font-size:12px;" type="button">复制同款</button>
            <button id="detailDeleteBtn" class="btn-danger-outline btn-block" style="height:36px; font-size:12px;" type="button">删除</button>
          </div>
        `;

        document.getElementById('detailModalFooter').innerHTML = `
          <button id="detailDecBtn" class="btn-outline btn-block" type="button" style="flex:1;" ${(item.wearCount || 0) <= 0 ? 'disabled style="opacity:0.45;"' : ''}>-1 次</button>
          <button id="detailIncBtn" class="btn-olive btn-block" type="button" style="flex:2;">+1 今日穿着</button>
        `;

        if (item.image) {
          document.getElementById('detailHeroBox').addEventListener('click', () => {
            state.detailFitCover = !state.detailFitCover;
            document.getElementById('detailHeroBox').classList.toggle('cover', state.detailFitCover);
          });
        }
        document.getElementById('detailIncBtn').addEventListener('click', () => incrementItemWear(itemId, 1));
        document.getElementById('detailDecBtn').addEventListener('click', () => incrementItemWear(itemId, -1));
        document.getElementById('detailLaundryBtn')?.addEventListener('click', () => toggleItemLaundry(itemId));
        document.getElementById('detailMuteBtn').addEventListener('click', () => toggleItemMuteAlerts(itemId));
        document.getElementById('detailBuildOutfitBtn')?.addEventListener('click', () => {
          closeModal('itemDetailModal');
          state.dailyDraft.date = state.calendar.selectedDate;
          state.dailyDraft.initializedDate = state.calendar.selectedDate;
          state.dailyDraft.itemIds = [itemId];
          state.dailyDraft.lockedIds = new Set([itemId]);
          state.dailyDraft.previewingNew = true;
          state.outfitsSubTab = 'calendar';
          activateTabUI('outfits', true);
          generateWeatherRecommendation(false);
          showToast(`已锁定「${item.name}」并围绕它生成搭配`);
        });
        document.querySelectorAll('#detailModalBody [data-detail-try-outfit]').forEach(btn => {
          btn.addEventListener('click', () => {
            const o = state.outfits.find(x => x.id === btn.dataset.detailTryOutfit);
            if (!o) return;
            closeModal('itemDetailModal');
            const valid = o.itemIds.filter(id => state.items.some(i => i.id === id));
            state.dailyDraft.date = state.calendar.selectedDate;
            state.dailyDraft.initializedDate = state.calendar.selectedDate;
            state.dailyDraft.itemIds = valid;
            state.dailyDraft.lockedIds = new Set(valid);
            state.dailyDraft.previewingNew = true;
            state.outfitsSubTab = 'calendar';
            activateTabUI('outfits', true);
            renderOutfits();
            showToast(`已载入「${o.name}」到今日穿搭`);
          });
        });
        document.getElementById('detailDuplicateBtn')?.addEventListener('click', () => {
          closeModal('itemDetailModal');
          openItemForm(null, false, item);
        });
        document.getElementById('detailEditBtn').addEventListener('click', () => {
          closeModal('itemDetailModal');
          openItemForm(itemId);
        });
        document.getElementById('detailDeleteBtn').addEventListener('click', () => {
          showDialog({
            title: '删除单品',
            message: `确定要永久删除「${item.name}」吗？该单品也会从关联的搭配模板中移除。`,
            buttons: [
              { label: '确认删除', variant: 'btn-danger-outline', onClick: () => deleteItemById(itemId) },
              { label: '取消', variant: 'btn-outline' }
            ]
          });
        });

        openModal('itemDetailModal');
      }

      /* ======================================================================
         18. Outfit Form Modal & Calendar Log Modal
         ====================================================================== */
      function renderOutfitPicker() {
        const catRow = document.getElementById('outfitPickerCatRow');
        const cats = ['全部', ...CATEGORIES];
        catRow.innerHTML = cats.map(c => `
          <button class="chip ${state.outfitDraft.pickerCat === c ? 'active' : ''}" data-picker-cat="${c}" type="button">${c}</button>
        `).join('');

        const q = (state.outfitDraft.pickerSearch || '').trim().toLowerCase();
        const grid = document.getElementById('outfitPickerGrid');
        const filtered = state.items.filter(i => {
          if (state.outfitDraft.pickerCat !== '全部' && i.category !== state.outfitDraft.pickerCat) return false;
          if (q) {
            const hay = `${i.name} ${i.fit || ''} ${i.color} ${i.subColor || ''} ${i.material || ''} ${i.size || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        if (filtered.length === 0) {
          grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:20px; font-size:12px; color:var(--ink-muted);">该分类下暂无可选单品</div>`;
        } else {
          grid.innerHTML = filtered.map(item => {
            const selected = state.outfitDraft.selectedIds.has(item.id);
            return `
              <div class="picker-tile ${selected ? 'selected' : ''}" data-toggle-pick="${escapeHtml(item.id)}">
                ${item.image ? `<img src="${item.image}" alt="${escapeHtml(item.name)}" />` : renderNoPhotoCard(item, true)}
                <div class="picker-tile-name">${escapeHtml(item.name)}</div>
                <span class="picker-check">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
              </div>
            `;
          }).join('');
        }

        const selectedItems = state.items.filter(i => state.outfitDraft.selectedIds.has(i.id));
        const total = selectedItems.reduce((s, i) => s + (Number(i.price) || 0), 0);
        document.getElementById('outfitPickerSummary').textContent = `已选 ${selectedItems.length} 件 · ${formatMoney(Math.round(total))}`;
        const avWrap = document.getElementById('outfitModalAvatarWrap');
        if (avWrap) avWrap.innerHTML = buildMinimalistAvatarSvg(selectedItems);
        const metaEl = document.getElementById('outfitModalPreviewMeta');
        if (metaEl) {
          metaEl.textContent = selectedItems.length > 0
            ? `已搭配 ${selectedItems.length} 件单品（总值 ${formatMoney(Math.round(total))}）：${selectedItems.slice(0, 3).map(i => i.name).join('、')}${selectedItems.length > 3 ? '…' : ''}`
            : '勾选下方单品即可实时换装，保存后将以小人偶形式按主题陈列。';
        }
      }

      function openOutfitForm(editOutfitId = null, prefill = null) {
        const outfit = editOutfitId ? state.outfits.find(o => o.id === editOutfitId) : null;
        document.getElementById('outfitFormTitle').textContent = outfit ? '编辑组合搭配' : (prefill ? '保存当前造型为固定搭配' : '新建组合搭配');
        document.getElementById('outfitIdField').value = outfit ? outfit.id : '';
        document.getElementById('outfitNameInput').value = outfit ? outfit.name : (prefill?.name || '');
        document.getElementById('outfitNotesInput').value = outfit ? (outfit.notes || '') : (prefill?.notes || '');
        state.outfitDraft.selectedIds = new Set(outfit ? outfit.itemIds : (Array.isArray(prefill?.itemIds) ? prefill.itemIds : []));
        state.outfitDraft.scenes = outfit && Array.isArray(outfit.scenes) ? [...outfit.scenes] : (Array.isArray(prefill?.scenes) ? [...prefill.scenes] : []);
        state.outfitDraft.pickerCat = '全部';
        state.outfitDraft.pickerSearch = '';
        const oSearch = document.getElementById('outfitPickerSearch');
        if (oSearch) oSearch.value = '';
        renderOutfitScenePicker();
        renderOutfitPicker();
        openModal('outfitFormModal');
      }

      async function saveOutfitForm() {
        const name = document.getElementById('outfitNameInput').value.trim();
        const itemIds = Array.from(state.outfitDraft.selectedIds).filter(id => state.items.some(i => i.id === id));
        if (!name) {
          showToast('请填写搭配名称');
          document.getElementById('outfitNameInput').focus();
          return;
        }
        if (itemIds.length === 0) {
          showToast('请至少选择 1 件衣物');
          return;
        }

        const editId = document.getElementById('outfitIdField').value;
        const existing = editId ? state.outfits.find(o => o.id === editId) : null;
        const now = Date.now();

        const record = {
          id: existing ? existing.id : genId('outfit'),
          name,
          itemIds,
          scenes: [...state.outfitDraft.scenes],
          notes: document.getElementById('outfitNotesInput').value.trim(),
          wearCount: existing ? (existing.wearCount || 0) : 0,
          lastWornDate: existing ? (existing.lastWornDate || '') : '',
          wearHistory: existing ? (existing.wearHistory || []) : [],
          isDemo: existing ? Boolean(existing.isDemo) : false,
          createdAt: existing ? existing.createdAt : now,
          updatedAt: now
        };

        await db.put('outfits', record);
        clearTombstone('outfits', record.id);
        if (existing) {
          const idx = state.outfits.findIndex(o => o.id === record.id);
          if (idx !== -1) state.outfits[idx] = record;
        } else {
          state.outfits.unshift(record);
        }

        markLocalDirty();
        closeModal('outfitFormModal');
        renderActiveTab();
        showToast(existing ? '搭配已更新' : '搭配模板已保存');
      }

      function renderCalLogPicker() {
        const outfitsSec = document.getElementById('calLogOutfitsSection');
        if (state.outfits.length > 0) {
          outfitsSec.style.display = 'block';
          document.getElementById('calLogOutfitsList').innerHTML = state.outfits.map(o => `
            <button type="button" class="chip" data-cal-pick-outfit="${escapeHtml(o.id)}">${escapeHtml(o.name)} (${o.itemIds.length}件)</button>
          `).join('');
        } else {
          outfitsSec.style.display = 'none';
        }

        const calCatRow = document.getElementById('calLogCatRow');
        const cats = ['全部', ...CATEGORIES];
        calCatRow.innerHTML = cats.map(c => `
          <button class="chip chip-sm ${state.calendar.logPickerCat === c ? 'active' : ''}" data-cal-picker-cat="${c}" type="button">${c}</button>
        `).join('');

        const q = (state.calendar.logPickerSearch || '').trim().toLowerCase();
        const calFiltered = state.items.filter(item => {
          if (state.calendar.logPickerCat !== '全部' && item.category !== state.calendar.logPickerCat) return false;
          if (q) {
            const hay = `${item.name} ${item.fit || ''} ${item.color} ${item.subColor || ''} ${item.material || ''} ${item.size || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        const grid = document.getElementById('calLogGrid');
        if (calFiltered.length === 0) {
          grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:20px; font-size:12px; color:var(--ink-muted);">没有匹配的单品</div>`;
        } else {
          grid.innerHTML = calFiltered.map(item => {
            const selected = state.calendar.logSelectedIds.has(item.id);
            return `
              <div class="picker-tile ${selected ? 'selected' : ''}" data-cal-toggle-item="${escapeHtml(item.id)}">
                ${item.image ? `<img src="${item.image}" alt="${escapeHtml(item.name)}" />` : renderNoPhotoCard(item, true)}
                <div class="picker-tile-name">${escapeHtml(item.name)}</div>
                <span class="picker-check">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
              </div>
            `;
          }).join('');
        }
        document.getElementById('calLogSummary').textContent = `已选 ${state.calendar.logSelectedIds.size} 件`;
      }

      function openCalLogModal(mode = 'log') {
        const isDiy = mode === 'diy';
        state.calendar.modalMode = isDiy ? 'diy' : 'log';
        document.getElementById('calLogTitle').textContent = isDiy
          ? '增删当前造型单品（DIY）'
          : `记录 ${state.calendar.selectedDate} 穿搭`;
        const saveBtn = document.getElementById('saveCalLogBtn');
        if (saveBtn) saveBtn.textContent = isDiy ? '应用到造型预览' : '写入日历并记次';

        state.calendar.logSelectedIds = isDiy
          ? new Set(state.dailyDraft.itemIds.filter(id => state.items.some(i => i.id === id)))
          : new Set();
        state.calendar.logPickerCat = '全部';
        state.calendar.logPickerSearch = '';
        const cSearch = document.getElementById('calLogSearch');
        if (cSearch) cSearch.value = '';
        renderCalLogPicker();
        openModal('calLogModal');
      }

      async function saveCalLog() {
        const ids = Array.from(state.calendar.logSelectedIds).filter(id => state.items.some(i => i.id === id));
        if (state.calendar.modalMode === 'diy') {
          const sortedIds = ids.sort((a, b) => {
            const ia = state.items.find(x => x.id === a);
            const ib = state.items.find(x => x.id === b);
            return (CATEGORY_ORDER[ia?.category] ?? 9) - (CATEGORY_ORDER[ib?.category] ?? 9);
          });
          state.dailyDraft.date = state.calendar.selectedDate;
          state.dailyDraft.initializedDate = state.calendar.selectedDate;
          state.dailyDraft.itemIds = sortedIds;
          // Keep existing locks only for items still present
          state.dailyDraft.lockedIds = new Set(Array.from(state.dailyDraft.lockedIds).filter(id => sortedIds.includes(id)));
          state.dailyDraft.previewingNew = true;
          closeModal('calLogModal');
          renderCalendar();
          showToast(sortedIds.length > 0 ? `已更新 DIY 造型（共 ${sortedIds.length} 件）` : '已清空当前造型预览');
          return;
        }

        if (ids.length === 0) {
          showToast('请至少选择 1 件单品');
          return;
        }
        const targetDate = state.calendar.selectedDate;
        const wearMapBefore = buildDateWearMap();
        const prevIds = wearMapBefore.get(targetDate)?.items
          ? Array.from(new Set(wearMapBefore.get(targetDate).items.map(i => i.id))).filter(id => state.items.some(x => x.id === id))
          : [];
        const updated = [];
        for (const id of ids) {
          const idx = state.items.findIndex(i => i.id === id);
          if (idx !== -1) {
            const cur = state.items[idx];
            if (Array.isArray(cur.wearHistory) && cur.wearHistory.includes(targetDate)) continue;
            const next = deepClone(cur);
            applyWearOnDate(next, targetDate, 1);
            state.items[idx] = next;
            updated.push(next);
          }
        }
        // Merge newly logged items cleanly into the currently viewed look (stays same look!)
        if (!state.config.dailyLooks || typeof state.config.dailyLooks !== 'object') {
          state.config.dailyLooks = {};
        }
        let looks = Array.isArray(state.config.dailyLooks[targetDate])
          ? deepClone(state.config.dailyLooks[targetDate])
          : (prevIds.length > 0 ? [{ id: genId('look'), label: getActiveSceneForDate(targetDate), itemIds: prevIds }] : []);

        if (looks.length === 0) {
          looks.push({ id: genId('look'), label: getActiveSceneForDate(targetDate), itemIds: [...ids] });
          state.dailyDraft.activeLookIdx = 0;
        } else {
          const idxLook = Math.max(0, Math.min(state.dailyDraft.activeLookIdx || 0, looks.length - 1));
          const mergedIds = Array.from(new Set([...(looks[idxLook].itemIds || []), ...ids]));
          looks[idxLook] = { ...looks[idxLook], itemIds: mergedIds };
        }
        state.config.dailyLooks[targetDate] = looks;
        await db.put('settings', state.config);
        if (updated.length > 0) await db.putMany('items', updated);

        state.dailyDraft.previewingNew = false;
        state.dailyDraft.creatingNewLook = false;
        markLocalDirty();
        closeModal('calLogModal');
        renderActiveTab();
        showToast(updated.length > 0
          ? `已补记 ${updated.length} 件单品并入当前套`
          : '已更新当前套单品（当日已记过的未重复加次）');
      }

      /* ======================================================================
         19. Wishlist Form & Actions
         ====================================================================== */
      function renderWishColorPicker() {
        const container = document.getElementById('wishColorPicker');
        container.innerHTML = COLORS.map(c => {
          const dot = getColorDotAttrs(c.name);
          return `
            <button type="button" class="color-option ${state.wishDraft.color === c.name ? 'selected' : ''}" data-wish-color="${c.name}">
              <span class="${dot.cls}" style="${dot.style}"></span>
              ${c.name}
            </button>
          `;
        }).join('');
        renderShadeRow('wishShadeRow', state.wishDraft.color, state.wishDraft.visualHex, 'wishCustomHexInput');
      }

      function updateWishPhotoPreview(dataUrl, hintText = '') {
        const box = document.getElementById('wishPhotoPreviewBox');
        const removeBtn = document.getElementById('removeWishPhotoBtn');
        const pickBtn = document.getElementById('wishPickFromPhotoBtn');
        const autoBtn = document.getElementById('wishAutoColorBtn');
        const hintEl = document.getElementById('wishPhotoSizeHint');
        if (dataUrl) {
          box.innerHTML = `<img src="${dataUrl}" alt="预览" />`;
          removeBtn.style.display = 'inline-block';
          if (pickBtn) pickBtn.style.display = 'inline-flex';
          if (autoBtn) autoBtn.style.display = 'inline-flex';
          hintEl.textContent = hintText || '已准备就绪';
        } else {
          box.textContent = '暂无图片';
          removeBtn.style.display = 'none';
          if (pickBtn) pickBtn.style.display = 'none';
          if (autoBtn) autoBtn.style.display = 'none';
          hintEl.textContent = '无图时将以色系与细分色色卡展示';
        }
      }

      function openWishForm(editWishId = null) {
        const wish = editWishId ? state.wishlist.find(w => w.id === editWishId) : null;
        document.getElementById('wishFormTitle').textContent = wish ? '编辑冷静期愿望' : '加入买前冷静期';
        document.getElementById('wishIdField').value = wish ? wish.id : '';
        document.getElementById('wishNameInput').value = wish ? wish.name : '';
        document.getElementById('wishCategoryInput').value = wish ? wish.category : CATEGORIES[0];
        document.getElementById('wishPriceInput').value = wish ? wish.price : '';
        document.getElementById('wishSubColorInput').value = wish ? (wish.subColor || '') : '';
        document.getElementById('wishMaterialInput').value = wish ? (wish.material || '') : '';
        document.getElementById('wishCoolDaysInput').value = wish ? String(wish.coolDays || 7) : '7';
        document.getElementById('wishReasonInput').value = wish ? (wish.reason || '') : '';
        document.getElementById('wishPhotoFileInput').value = '';

        const wColor = wish ? migrateLegacyColor(wish) : '米/卡其';
        state.wishDraft.color = wColor;
        state.wishDraft.visualHex = wish ? resolveVisualHex(wish) : (COLOR_MAP[wColor] || '#D3C2A8');
        state.wishDraft.seasons = wish && Array.isArray(wish.seasons) ? [...wish.seasons] : ['秋', '冬'];
        state.wishDraft.image = wish ? (wish.image || '') : '';

        renderWishColorPicker();
        renderFormSeasonPicker('wishSeasonPicker', state.wishDraft.seasons);
        updateWishPhotoPreview(state.wishDraft.image);
        openModal('wishFormModal');
      }

      async function saveWishForm() {
        const name = document.getElementById('wishNameInput').value.trim();
        const priceRaw = document.getElementById('wishPriceInput').value;
        const price = Number(priceRaw);
        if (!name) {
          showToast('请填写想买的单品名称');
          document.getElementById('wishNameInput').focus();
          return;
        }
        if (priceRaw === '' || isNaN(price) || price < 0) {
          showToast('请填写预估价格');
          document.getElementById('wishPriceInput').focus();
          return;
        }

        const editId = document.getElementById('wishIdField').value;
        const existing = editId ? state.wishlist.find(w => w.id === editId) : null;
        const now = Date.now();

        const record = {
          id: existing ? existing.id : genId('wish'),
          name,
          category: document.getElementById('wishCategoryInput').value,
          color: state.wishDraft.color,
          visualHex: state.wishDraft.visualHex || COLOR_MAP[state.wishDraft.color] || '#94938E',
          subColor: document.getElementById('wishSubColorInput').value.trim(),
          material: document.getElementById('wishMaterialInput').value.trim(),
          seasons: [...state.wishDraft.seasons],
          price,
          coolDays: parseInt(document.getElementById('wishCoolDaysInput').value, 10) || 7,
          addedDate: existing ? existing.addedDate : getLocalDateStr(),
          reason: document.getElementById('wishReasonInput').value.trim(),
          status: existing ? existing.status : 'cooling',
          image: state.wishDraft.image,
          isDemo: existing ? Boolean(existing.isDemo) : false,
          createdAt: existing ? existing.createdAt : now,
          updatedAt: now
        };

        await db.put('wishlist', record);
        clearTombstone('wishlist', record.id);
        if (existing) {
          const idx = state.wishlist.findIndex(w => w.id === record.id);
          if (idx !== -1) state.wishlist[idx] = record;
        } else {
          state.wishlist.unshift(record);
        }

        markLocalDirty();
        closeModal('wishFormModal');
        renderActiveTab();
        showToast(existing ? '愿望单已更新' : `已加入 ${record.coolDays} 天冷静期`);
      }

      async function convertWishToWardrobe(wishId) {
        const idx = state.wishlist.findIndex(w => w.id === wishId);
        if (idx === -1) return;
        const wish = state.wishlist[idx];
        const now = Date.now();
        const boughtDate = getLocalDateStr();
        const addedDate = wish.addedDate || boughtDate;
        const coolDays = Math.max(1, Number(wish.coolDays) || 7);
        const waitedDays = daysBetween(addedDate, boughtDate);
        const newItem = {
          id: genId('item'),
          name: wish.name,
          category: wish.category,
          color: migrateLegacyColor(wish),
          visualHex: wish.visualHex || resolveVisualHex(wish),
          subColor: wish.subColor || '',
          material: wish.material || '',
          seasons: Array.isArray(wish.seasons) ? [...wish.seasons] : [],
          size: '',
          price: Number(wish.price) || 0,
          purchaseDate: boughtDate,
          wearCount: 0,
          lastWornDate: '',
          wearHistory: [],
          notes: '',
          wishOrigin: {
            addedDate,
            boughtDate,
            coolDays,
            waitedDays,
            reason: wish.reason || ''
          },
          image: wish.image || '',
          isDemo: false,
          createdAt: now,
          updatedAt: now
        };
        await db.put('items', newItem);
        clearTombstone('items', newItem.id);
        await db.delete('wishlist', wishId);
        await recordTombstone('wishlist', wishId);
        state.items.unshift(newItem);
        state.wishlist = state.wishlist.filter(w => w.id !== wishId);
        markLocalDirty();
        renderActiveTab();
        showToast(`「${wish.name}」已彻底转入衣橱并移出愿望单`);
      }

      
/* ======================================================================
         21. Event Bindings
         ====================================================================== */
      function bindNavAndHeaderEvents() {
        document.querySelectorAll('.nav-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            activateTabUI(tab, true);
            if (tab === 'wardrobe') renderWardrobe();
            if (tab === 'backup') renderBackupTab();
            if (tab === 'insights') renderInsights();
            if (tab === 'outfits') renderOutfits();
            if (tab === 'wishlist') renderWishlist();
            scheduleUiStateSave();
          });
        });

        document.getElementById('headerSyncBtn').addEventListener('click', () => {
          if (!isGithubSyncConfigured(state.syncConfig)) {
            const backupNav = document.querySelector('.nav-btn[data-tab="backup"]');
            if (backupNav) backupNav.click();
            setTimeout(() => document.getElementById('cloudSyncCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
            showToast('请先启用并填写 GitHub 私有库同步配置');
            return;
          }
          runCloudSync('smart');
        });

        document.getElementById('batchWearToggleBtn').addEventListener('click', () => {
          state.batchMode = !state.batchMode;
          if (!state.batchMode) state.batchSelectedIds.clear();
          updateHeaderControls();
          renderWardrobe();
        });
        document.getElementById('batchClearBtn').addEventListener('click', () => {
          state.batchSelectedIds.clear();
          renderWardrobe();
        });
        document.getElementById('batchCancelBtn').addEventListener('click', () => {
          state.batchMode = false;
          state.batchSelectedIds.clear();
          updateHeaderControls();
          renderWardrobe();
        });
        document.getElementById('batchMoveLocBtn').addEventListener('click', batchMoveSelectedLocation);
        document.getElementById('batchSubmitBtn').addEventListener('click', submitBatchWear);

        document.getElementById('fitToggleBtn').addEventListener('click', async () => {
          state.config.imageFitMode = state.config.imageFitMode === 'contain' ? 'cover' : 'contain';
          await db.put('settings', state.config);
          updateHeaderControls();
          renderWardrobe();
        });

        document.getElementById('themeCycleBtn').addEventListener('click', async () => {
          const order = ['system', 'light', 'dark'];
          const next = order[(order.indexOf(state.config.theme || 'system') + 1) % order.length];
          state.config.theme = next;
          await db.put('settings', state.config);
          renderAll();
          const labels = { system: '外观已设为跟随系统', light: '已切换为浅色纸感模式', dark: '已切换为深色暖炭模式' };
          showToast(labels[next]);
        });

        document.querySelectorAll('[data-set-theme]').forEach(btn => {
          btn.addEventListener('click', async () => {
            state.config.theme = btn.dataset.setTheme;
            await db.put('settings', state.config);
            renderAll();
          });
        });
        document.getElementById('settingHideNavLabels').addEventListener('change', async (e) => {
          state.config.hideNavLabels = Boolean(e.target.checked);
          await db.put('settings', state.config);
          markLocalDirty();
          applyTheme();
          requestAnimationFrame(() => syncBottomNavFlow(false));
          showToast(state.config.hideNavLabels ? '已开启纯图标底部栏' : '已恢复底部栏文字');
        });
        document.getElementById('settingMinimalUi').addEventListener('change', async (e) => {
          state.config.minimalUi = Boolean(e.target.checked);
          await db.put('settings', state.config);
          markLocalDirty();
          applyTheme();
          showToast(state.config.minimalUi ? '已开启极简无提示模式' : '已恢复界面说明提示');
        });

        document.getElementById('fabBtn').addEventListener('click', () => {
          if (state.activeTab === 'outfits') {
            if (state.outfitsSubTab === 'calendar') {
              const wearBtn = document.getElementById('wearPreviewBtn');
              openCalLogModal(wearBtn && wearBtn.classList.contains('logged') ? 'log' : 'diy');
            } else {
              openOutfitForm();
            }
          } else if (state.activeTab === 'wishlist') {
            openWishForm();
          } else {
            openItemForm();
          }
        });
      }

      function bindCloudSyncEvents() {
        // GitHub Daily Sync Events
        document.querySelectorAll('[data-sync-provider]').forEach(btn => {
          btn.addEventListener('click', async () => {
            readSyncFormIntoState();
            const nextProv = btn.dataset.syncProvider === 'github' ? 'github' : 'none';
            if (state.syncConfig.provider !== nextProv) {
              state.syncConfig.provider = nextProv;
              state.syncConfig.lastRemoteVersion = '';
              state.syncRuntime.lastError = '';
              await saveSyncConfig();
              showToast(nextProv === 'github' ? '已启用 GitHub 私有库同步' : '已停用 GitHub 同步');
            }
          });
        });

        document.getElementById('ghTokenToggleBtn').addEventListener('click', (e) => {
          const inp = document.getElementById('ghTokenInput');
          const show = inp.type === 'password';
          inp.type = show ? 'text' : 'password';
          e.target.textContent = show ? '隐藏' : '显示';
        });

        document.getElementById('ghAutoSyncCheck').addEventListener('change', async (e) => {
          state.syncConfig.github.autoSync = Boolean(e.target.checked);
          await saveSyncConfig();
          showToast(e.target.checked ? '已开启打开自动静默同步' : '已关闭打开自动同步（可随时手动点同步）');
        });

        document.getElementById('syncSaveCfgBtn').addEventListener('click', async () => {
          readSyncFormIntoState();
          state.syncRuntime.lastError = '';
          await saveSyncConfig();
          showToast('GitHub 同步配置已保存在本机浏览器');
        });
        document.getElementById('syncTestBtn').addEventListener('click', async () => {
          readSyncFormIntoState();
          await saveSyncConfig();
          await runCloudSync('test');
        });
        document.getElementById('syncNowBtn').addEventListener('click', async () => {
          readSyncFormIntoState();
          await saveSyncConfig();
          await runCloudSync('smart');
        });
        document.getElementById('syncForcePushBtn').addEventListener('click', () => {
          readSyncFormIntoState();
          if (!isGithubSyncConfigured(state.syncConfig)) { showToast('请先填写 GitHub 同步配置'); return; }
          showDialog({
            title: '确认强制推送覆盖云端',
            message: `将使用本机当前的 ${state.items.length} 件单品直接覆盖 GitHub 云端文件（不合并云端独有数据）。确定继续吗？`,
            buttons: [
              { label: '确认本地覆盖云端', variant: 'btn-dark', onClick: () => runCloudSync('forcePush') },
              { label: '取消', variant: 'btn-outline' }
            ]
          });
        });
        document.getElementById('syncForcePullBtn').addEventListener('click', () => {
          readSyncFormIntoState();
          if (!isGithubSyncConfigured(state.syncConfig)) { showToast('请先填写 GitHub 同步配置'); return; }
          runCloudSync('forcePull');
        });

        // Google Drive Monthly Archive Events (independent from GitHub)
        document.getElementById('copyOriginBtn').addEventListener('click', async () => {
          const origin = location.origin && location.origin !== 'null' ? location.origin : '';
          if (!origin) { showToast('请先通过 https:// 托管网址打开页面'); return; }
          const ok = await copyTextToClipboard(origin);
          showToast(ok ? `已复制来源地址：${origin}` : '复制失败，请手动复制');
        });
        document.getElementById('gdArchiveMonthInput').addEventListener('change', updateSyncUI);
        document.getElementById('gdSaveCfgBtn').addEventListener('click', async () => {
          readSyncFormIntoState();
          await saveSyncConfig();
          showToast('Google 云盘归档配置已保存');
        });
        document.getElementById('gdTestBtn').addEventListener('click', async () => {
          readSyncFormIntoState();
          await saveSyncConfig();
          await runGdriveMonthlyArchive('test');
        });
        document.getElementById('gdArchiveNowBtn').addEventListener('click', async () => {
          readSyncFormIntoState();
          await saveSyncConfig();
          await runGdriveMonthlyArchive('archive');
        });
        document.getElementById('gdRestoreMonthBtn').addEventListener('click', async () => {
          readSyncFormIntoState();
          await saveSyncConfig();
          await runGdriveMonthlyArchive('restore');
        });
        document.getElementById('gdSwitchAccountBtn').addEventListener('click', async () => {
          readSyncFormIntoState();
          if (!isGdriveConfigured(state.syncConfig)) { showToast('请先填写 Google Client ID'); return; }
          try {
            await getGdriveToken(state.syncConfig.gdrive.clientId, true);
            await saveSyncConfig();
            showToast('已重新授权 Google 账号');
          } catch (err) {
            showToast(err?.message || '重新授权失败');
          }
        });

        window.addEventListener('online', () => {
          updateSyncUI();
          maybeRunAutoGithubSync('online');
        });
        window.addEventListener('offline', updateSyncUI);
      }

      function bindWardrobeEvents() {
        const searchInput = document.getElementById('searchInput');
        const searchClear = document.getElementById('searchClearBtn');
        searchInput.addEventListener('input', () => {
          state.filters.search = searchInput.value;
          searchClear.style.display = searchInput.value ? 'flex' : 'none';
          renderWardrobe();
          scheduleUiStateSave();
        });
        searchClear.addEventListener('click', () => {
          searchInput.value = '';
          state.filters.search = '';
          searchClear.style.display = 'none';
          renderWardrobe();
        });
        document.getElementById('sortSelect').addEventListener('change', (e) => {
          state.filters.sort = e.target.value;
          renderWardrobe();
          scheduleUiStateSave();
        });
        document.getElementById('resetFiltersBtn').addEventListener('click', () => {
          state.filters.search = '';
          state.filters.incompleteOnly = false;
          state.filters.laundryOnly = false;
          state.filters.cooledOnly = false;
          state.filters.category = '全部';
          state.filters.silhouette = '全部';
          state.filters.color = '全部';
          state.filters.season = '全部';
          searchInput.value = '';
          searchClear.style.display = 'none';
          renderWardrobe();
          scheduleUiStateSave();
        });

        document.getElementById('locationFilterRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-loc]');
          if (!btn) return;
          state.filters.location = btn.dataset.loc;
          renderWardrobe();
          scheduleUiStateSave();
        });
        document.getElementById('laundryFilterBtn').addEventListener('click', () => {
          state.filters.laundryOnly = !state.filters.laundryOnly;
          renderWardrobe();
        });
        document.getElementById('cooledFilterBtn').addEventListener('click', () => {
          state.filters.cooledOnly = !state.filters.cooledOnly;
          renderWardrobe();
        });
        document.getElementById('incompleteFilterBtn').addEventListener('click', () => {
          state.filters.incompleteOnly = !state.filters.incompleteOnly;
          renderWardrobe();
          scheduleUiStateSave();
        });
        document.getElementById('toggleExtraFiltersBtn').addEventListener('click', () => {
          state.extraFiltersOpen = !state.extraFiltersOpen;
          renderFilterChips();
        });
        document.getElementById('categoryFilterRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-cat]');
          if (!btn) return;
          if (state.filters.category !== btn.dataset.cat) {
            state.filters.category = btn.dataset.cat;
            state.filters.silhouette = '全部';
          }
          renderWardrobe();
          scheduleUiStateSave();
        });
        document.getElementById('subSilFilterRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-sil]');
          if (!btn) return;
          state.filters.silhouette = btn.dataset.sil;
          renderWardrobe();
          scheduleUiStateSave();
        });
        document.getElementById('colorFilterRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-color]');
          if (!btn) return;
          state.filters.color = btn.dataset.color;
          renderWardrobe();
          scheduleUiStateSave();
        });
        document.getElementById('seasonFilterRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-season]');
          if (!btn) return;
          state.filters.season = btn.dataset.season;
          renderWardrobe();
          scheduleUiStateSave();
        });

        document.getElementById('wardrobeGrid').addEventListener('click', (e) => {
          const quickBtn = e.target.closest('[data-quick-wear]');
          if (quickBtn) {
            e.stopPropagation();
            incrementItemWear(quickBtn.dataset.quickWear, 1);
            return;
          }
          const card = e.target.closest('[data-open-detail]');
          if (!card) return;
          const id = card.dataset.openDetail;
          if (state.batchMode) {
            state.batchSelectedIds.has(id) ? state.batchSelectedIds.delete(id) : state.batchSelectedIds.add(id);
            renderWardrobe();
            return;
          }
          renderDetailModal(id);
        });
      }

      function bindOutfitsAndCalendarEvents() {
        document.getElementById('subOutfitsBtn').addEventListener('click', () => {
          state.outfitsSubTab = 'templates';
          renderOutfits();
          scheduleUiStateSave();
        });
        document.getElementById('subCalendarBtn').addEventListener('click', () => {
          state.outfitsSubTab = 'calendar';
          renderOutfits();
          scheduleUiStateSave();
        });

        document.getElementById('calPrevBtn').addEventListener('click', () => {
          if (--state.calendar.month < 0) { state.calendar.month = 11; state.calendar.year--; }
          renderCalendar();
        });
        document.getElementById('calNextBtn').addEventListener('click', () => {
          if (++state.calendar.month > 11) { state.calendar.month = 0; state.calendar.year++; }
          renderCalendar();
        });
        document.getElementById('calTodayBtn').addEventListener('click', () => {
          const now = new Date();
          state.calendar.year = now.getFullYear();
          state.calendar.month = now.getMonth();
          state.calendar.selectedDate = getLocalDateStr(now);
          renderCalendar();
        });
        // Weather City & Manual Temp Events
        const openWeatherModal = () => {
          const inp = document.getElementById('weatherCityInput');
          if (inp) inp.value = state.config.weatherCity?.name || '';
          const resBox = document.getElementById('weatherSearchResults');
          if (resBox) { resBox.style.display = 'none'; resBox.innerHTML = ''; }
          document.querySelectorAll('#manualTempPresets [data-manual-temp]').forEach(b => {
            b.classList.toggle('selected', state.weather.manualTemp !== null && Number(b.dataset.manualTemp) === Number(state.weather.manualTemp));
          });
          openModal('weatherModal');
        };
        document.getElementById('weatherCityBtn').addEventListener('click', openWeatherModal);
        document.getElementById('weatherTempBtn').addEventListener('click', () => {
          if (state.config.weatherCity && navigator.onLine !== false && state.weather.manualTemp === null) {
            fetchWeatherForSavedCity(true);
            showToast(`正在刷新 ${state.config.weatherCity.name} 实时天气...`);
          } else {
            openWeatherModal();
          }
        });
        document.getElementById('weatherSearchBtn').addEventListener('click', () => {
          searchWeatherCities(document.getElementById('weatherCityInput').value);
        });
        document.getElementById('weatherCityInput').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); searchWeatherCities(e.target.value); }
        });
        document.getElementById('weatherSearchResults').addEventListener('click', async (e) => {
          const btn = e.target.closest('[data-pick-city]');
          if (!btn) return;
          const list = document.getElementById('weatherSearchResults')._cityResults || [];
          const picked = list[Number(btn.dataset.pickCity)];
          if (!picked) return;
          state.config.weatherCity = { name: picked.name, admin: picked.admin1 || '', lat: picked.latitude, lon: picked.longitude };
          state.weather.manualTemp = null;
          await db.put('settings', state.config);
          markLocalDirty();
          closeModal('weatherModal');
          await fetchWeatherForSavedCity(true);
          showToast(`已切换城市为「${picked.name}」`);
        });
        document.getElementById('manualTempPresets').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-manual-temp]');
          if (!btn) return;
          state.weather.manualTemp = Number(btn.dataset.manualTemp);
          closeModal('weatherModal');
          if (hasLoggedLooks(state.calendar.selectedDate) && !state.dailyDraft.previewingNew) {
            renderCalendar();
            showToast(`已切换体感温度为 ${state.weather.manualTemp}°C（已打卡造型保持固定）`);
          } else {
            generateWeatherRecommendation(true);
          }
        });

        // Scene Switcher & Custom Scene Manager Events
        document.getElementById('todaySceneBtn').addEventListener('click', () => {
          renderSceneManageList();
          openModal('sceneModal');
        });
        document.getElementById('sceneManageList').addEventListener('click', async (e) => {
          const delBtn = e.target.closest('[data-del-scene]');
          if (delBtn) {
            e.stopPropagation();
            const sc = delBtn.dataset.delScene;
            const scenes = getUserScenes().filter(x => x !== sc);
            if (scenes.length === 0) return;
            state.config.scenes = scenes;
            if (state.config.activeScene === sc) state.config.activeScene = scenes[0];
            await db.put('settings', state.config);
            markLocalDirty();
            renderSceneManageList();
            renderOutfits();
            showToast(`已删除场景「${sc}」`);
            return;
          }
          const chip = e.target.closest('[data-select-scene]');
          if (!chip) return;
          const sc = chip.dataset.selectScene;
          const dStr = state.calendar.selectedDate;
          state.config.activeScene = sc;
          state.config.dailyMeta = { ...(state.config.dailyMeta || {}), [dStr]: { ...(state.config.dailyMeta?.[dStr] || {}), scene: sc } };
          if (!state.dailyDraft.previewingNew && state.config.dailyLooks && Array.isArray(state.config.dailyLooks[dStr]) && state.config.dailyLooks[dStr].length > 0) {
            const lkIdx = Math.max(0, Math.min(state.dailyDraft.activeLookIdx || 0, state.config.dailyLooks[dStr].length - 1));
            state.config.dailyLooks[dStr][lkIdx] = { ...state.config.dailyLooks[dStr][lkIdx], label: sc };
          }
          await db.put('settings', state.config);
          markLocalDirty();
          closeModal('sceneModal');
          renderOutfits();
          showToast(`场景已切至「${sc}」`);
        });
        document.getElementById('addSceneBtn').addEventListener('click', async () => {
          const inp = document.getElementById('newSceneInput');
          const val = (inp?.value || '').trim();
          if (!val) { showToast('请填写场景名称'); return; }
          const scenes = getUserScenes();
          if (!scenes.includes(val)) scenes.push(val);
          const dStr = state.calendar.selectedDate;
          state.config.scenes = scenes;
          state.config.activeScene = val;
          state.config.dailyMeta = { ...(state.config.dailyMeta || {}), [dStr]: { ...(state.config.dailyMeta?.[dStr] || {}), scene: val } };
          if (!state.dailyDraft.previewingNew && state.config.dailyLooks && Array.isArray(state.config.dailyLooks[dStr]) && state.config.dailyLooks[dStr].length > 0) {
            const lkIdx = Math.max(0, Math.min(state.dailyDraft.activeLookIdx || 0, state.config.dailyLooks[dStr].length - 1));
            state.config.dailyLooks[dStr][lkIdx] = { ...state.config.dailyLooks[dStr][lkIdx], label: val };
          }
          await db.put('settings', state.config);
          markLocalDirty();
          if (inp) inp.value = '';
          renderSceneManageList();
          renderOutfits();
          showToast(`已添加并切至场景「${val}」`);
        });

        // Week Strip & Collapsible Month Calendar Events
        const shiftSelectedDate = (daysDelta) => {
          const d = parseLocalDate(state.calendar.selectedDate) || new Date();
          d.setDate(d.getDate() + daysDelta);
          state.calendar.selectedDate = getLocalDateStr(d);
          state.calendar.year = d.getFullYear();
          state.calendar.month = d.getMonth();
          state.dailyDraft.previewingNew = false;
          renderCalendar();
          scheduleUiStateSave();
        };
        document.getElementById('weekPrevBtn').addEventListener('click', () => shiftSelectedDate(-7));
        document.getElementById('weekNextBtn').addEventListener('click', () => shiftSelectedDate(7));
        document.getElementById('weekTodayBtn').addEventListener('click', () => {
          const now = new Date();
          state.calendar.year = now.getFullYear();
          state.calendar.month = now.getMonth();
          state.calendar.selectedDate = getLocalDateStr(now);
          state.dailyDraft.previewingNew = false;
          renderCalendar();
          scheduleUiStateSave();
        });
        document.getElementById('toggleMonthCalBtn').addEventListener('click', () => {
          state.monthCalExpanded = !state.monthCalExpanded;
          renderCalendar();
        });
        document.getElementById('collapseMonthCalFootBtn').addEventListener('click', () => {
          state.monthCalExpanded = false;
          renderCalendar();
        });
        const selectDateFromEl = (e, autoCollapseMonth = false) => {
          const cell = e.target.closest('[data-cal-date]');
          if (!cell) return;
          state.calendar.selectedDate = cell.dataset.calDate;
          const d = parseLocalDate(cell.dataset.calDate);
          if (d) { state.calendar.year = d.getFullYear(); state.calendar.month = d.getMonth(); }
          state.dailyDraft.previewingNew = false;
          state.dailyDraft.creatingNewLook = false;
          state.dailyDraft.activeLookIdx = 0;
          if (autoCollapseMonth) state.monthCalExpanded = false;
          renderCalendar();
          scheduleUiStateSave();
        };
        document.getElementById('weekDaysRow').addEventListener('click', (e) => selectDateFromEl(e, false));
        document.getElementById('calGrid').addEventListener('click', (e) => selectDateFromEl(e, true));

        // Today Studio Actions (Reroll / Wear / Save as Template / Apply Template / Outfit Scene Filter)
        const startNewDailyLook = () => {
          state.dailyDraft.creatingNewLook = true;
          state.dailyDraft.previewingNew = true;
          state.dailyDraft.lockedIds.clear();
          state.dailyDraft.itemIds = [];
          generateWeatherRecommendation(false);
          showToast('已开启今日新一套，可切换场景或「换一套」搭配');
        };
        document.getElementById('rerollOutfitBtn').addEventListener('click', (e) => {
          if (e.currentTarget.dataset.mode === 'new-look') {
            startNewDailyLook();
          } else {
            generateWeatherRecommendation(true);
          }
        });
        document.getElementById('dailyLooksBar').addEventListener('click', (e) => {
          const newBtn = e.target.closest('[data-start-new-look]');
          if (newBtn) { startNewDailyLook(); return; }
          const selBtn = e.target.closest('[data-select-look]');
          if (!selBtn) return;
          const val = selBtn.dataset.selectLook;
          if (val === 'new') return;
          const nextIdx = Number(val) || 0;
          if (!state.dailyDraft.previewingNew && state.dailyDraft.activeLookIdx === nextIdx) {
            renderSceneManageList();
            openModal('sceneModal');
            return;
          }
          state.dailyDraft.activeLookIdx = nextIdx;
          state.dailyDraft.previewingNew = false;
          state.dailyDraft.creatingNewLook = false;
          renderCalendar();
        });
        document.getElementById('wearPreviewBtn').addEventListener('click', () => {
          const wearBtn = document.getElementById('wearPreviewBtn');
          if (wearBtn.classList.contains('logged')) {
            openCalLogModal('log');
          } else {
            wearCurrentDailyPreview();
          }
        });
        document.getElementById('saveDailyAsTemplateBtn').addEventListener('click', () => {
          const wearMap = buildDateWearMap();
          const dayRec = wearMap.get(state.calendar.selectedDate);
          const loggedIds = dayRec && dayRec.items.length > 0 ? Array.from(new Set(dayRec.items.map(i => i.id))) : [];
          const isShowingLogged = loggedIds.length > 0 && !state.dailyDraft.previewingNew;
          const currentIds = (isShowingLogged ? loggedIds : state.dailyDraft.itemIds).filter(id => state.items.some(i => i.id === id));
          if (currentIds.length === 0) {
            showToast('当前造型暂无单品，请先选衣或点「换一套」');
            return;
          }
          const sc = getActiveSceneForDate(state.calendar.selectedDate);
          openOutfitForm(null, {
            name: `${sc}搭配`,
            scenes: [sc],
            notes: `${getEffectiveTemp()}°C 体感适用`,
            itemIds: currentIds
          });
        });
        document.getElementById('pickTemplateForTodayBtn').addEventListener('click', openTemplateQuickPickForToday);
        document.getElementById('openTripPackBtn').addEventListener('click', () => {
          const startInp = document.getElementById('tripStartInput');
          if (startInp && !startInp.value) {
            const tmr = new Date();
            tmr.setDate(tmr.getDate() + 1);
            startInp.value = getLocalDateStr(tmr);
          }
          const cityInp = document.getElementById('tripCityInput');
          if (cityInp) cityInp.value = state.tripPack.destCity?.name || '';
          const resBox = document.getElementById('tripCityResults');
          if (resBox) { resBox.style.display = 'none'; resBox.innerHTML = ''; }
          generateTripCapsule(false);
          openModal('tripPackModal');
        });
        document.getElementById('tripCitySearchBtn').addEventListener('click', () => {
          searchTripCities(document.getElementById('tripCityInput').value);
        });
        document.getElementById('tripCityInput').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); searchTripCities(e.target.value); }
        });
        document.getElementById('tripCityResults').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-trip-city]');
          if (!btn) return;
          const box = document.getElementById('tripCityResults');
          const picked = (box._tripCities || [])[Number(btn.dataset.pickTripCity)];
          if (!picked) return;
          box.style.display = 'none';
          box.innerHTML = '';
          const inp = document.getElementById('tripCityInput');
          if (inp) inp.value = picked.name;
          fetchTripDestWeather({ name: picked.name, admin: picked.admin1 || '', lat: picked.latitude, lon: picked.longitude });
        });
        ['tripStartInput', 'tripDaysInput', 'tripTempSelect'].forEach(id => {
          document.getElementById(id)?.addEventListener('change', () => generateTripCapsule(false));
        });
        document.getElementById('tripPackRerollBtn').addEventListener('click', () => generateTripCapsule(true));
        document.getElementById('tripPackList').addEventListener('click', (e) => {
          const row = e.target.closest('[data-trip-toggle]');
          if (!row) return;
          const id = row.dataset.tripToggle;
          state.tripPack.checkedIds.has(id) ? state.tripPack.checkedIds.delete(id) : state.tripPack.checkedIds.add(id);
          renderTripPackModal();
        });
        document.getElementById('openPosterModalBtn').addEventListener('click', () => {
          openModal('posterModal');
          renderOotdPosterCanvas();
        });
        ['posterShowCityChk', 'posterShowTempChk', 'posterShowItemsChk'].forEach(id => {
          document.getElementById(id)?.addEventListener('change', renderOotdPosterCanvas);
        });
        document.getElementById('downloadPosterBtn').addEventListener('click', () => {
          const canvas = document.getElementById('ootdPosterCanvas');
          if (!canvas) return;
          try {
            const link = document.createElement('a');
            link.download = `衣匣-OOTD-${state.calendar.selectedDate || getLocalDateStr()}.png`;
            link.href = canvas.toDataURL('image/png');
            document.body.appendChild(link);
            link.click();
            link.remove();
            showToast('高清 OOTD 海报已开始下载');
          } catch {
            showToast('海报导出受限，可直接长按预览图保存');
          }
        });
        document.getElementById('tripPackCopyBtn').addEventListener('click', async () => {
          const items = state.tripPack.itemIds.map(id => state.items.find(i => i.id === id)).filter(Boolean);
          const lines = [
            `【衣匣 · 出行胶囊行李清单】${state.tripPack.tempLabel}`,
            ...items.map(i => `${state.tripPack.checkedIds.has(i.id) ? '[x]' : '[ ]'} ${i.name}（${i.category} / ${formatColorFull(i)}${i.size ? ' / ' + i.size : ''}）`)
          ];
          const ok = await copyTextToClipboard(lines.join('\n'));
          showToast(ok ? '已复制出行打包清单到剪贴板' : '复制受限，请手动核对');
        });
        document.getElementById('manageScenesFromOutfitsBtn').addEventListener('click', () => {
          renderSceneManageList();
          openModal('sceneModal');
        });
        const toggleAvatarFocus = () => {
          state.avatarFocusMode = !state.avatarFocusMode;
          renderCalendar();
          scheduleUiStateSave();
        };
        document.getElementById('avatarFocusToggleBtn').addEventListener('click', toggleAvatarFocus);
        document.getElementById('outfitSearchInput').addEventListener('input', (e) => {
          state.outfitSearch = e.target.value;
          renderOutfits();
        });
        document.getElementById('outfitSceneFilterRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-outfit-scene-filter]');
          if (!btn) return;
          state.outfitSceneFilter = btn.dataset.outfitSceneFilter;
          renderOutfits();
        });
        document.getElementById('outfitScenePicker').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-outfit-scene]');
          if (!btn) return;
          const sc = btn.dataset.pickOutfitScene;
          const idx = state.outfitDraft.scenes.indexOf(sc);
          idx >= 0 ? state.outfitDraft.scenes.splice(idx, 1) : state.outfitDraft.scenes.push(sc);
          renderOutfitScenePicker();
        });

        // Interactive Avatar Direct-Tap Dressing (Head -> Style, Torso -> Top/Outer, Legs -> Pants, Feet -> Shoes)
        document.getElementById('todayAvatarWrap').addEventListener('click', (e) => {
          const svg = e.currentTarget.querySelector('svg');
          if (!svg) return;
          const rect = svg.getBoundingClientRect();
          if (!rect.height) return;
          const relX = (e.clientX - rect.left) / rect.width;
          const relY = (e.clientY - rect.top) / rect.height;

          // Subtle tactile bounce
          const stage = document.getElementById('todayAvatarStage');
          if (stage) {
            stage.classList.add('tap-pop');
            setTimeout(() => stage.classList.remove('tap-pop'), 170);
          }

          // Head zone -> Avatar Style / Hair modal
          if (relY < 0.29) {
            renderAvatarModal();
            openModal('avatarModal');
            return;
          }

          const wearBtn = document.getElementById('wearPreviewBtn');
          if (wearBtn && wearBtn.classList.contains('logged')) {
            showToast('当日已打卡，点左侧「以此套为基础自由 DIY」即可换装');
            return;
          }

          const activeItems = state.dailyDraft.itemIds.map(id => state.items.find(i => i.id === id)).filter(Boolean);
          let targetCats = ['上装', '外套', '打底'];
          let zoneLabel = '上身';
          if (relX >= 0.68 && relY >= 0.50) {
            targetCats = ['包袋'];
            zoneLabel = '包袋';
          } else if (relY >= 0.85) {
            targetCats = ['鞋履'];
            zoneLabel = '鞋履';
          } else if (relY >= 0.58) {
            targetCats = ['裤装'];
            zoneLabel = '裤装';
          }

          const existingInZone = activeItems.find(i => targetCats.includes(i.category));
          if (existingInZone) {
            rerollSingleDailySlot(existingInZone.id);
          } else {
            // If that body zone is currently empty, pick a smart item for it automatically!
            const pool = state.items.filter(i =>
              isEligibleForRandomOutfit(i)
              && targetCats.includes(i.category)
              && !['underwear', 'long_johns'].includes(inferSilhouetteType(i))
              && (zoneLabel !== '鞋履' || getEffectiveTemp() >= 25 || inferSilhouetteType(i) !== 'slippers')
            );
            const picked = pickBestFromPool(pool, getEffectiveTemp(), getActiveSceneForDate(state.calendar.selectedDate), activeItems, isRainyWeather(getEffectiveWeatherCode(state.calendar.selectedDate)));
            if (picked) {
              state.dailyDraft.itemIds.push(picked.id);
              state.dailyDraft.itemIds.sort((a, b) => {
                const ia = state.items.find(x => x.id === a);
                const ib = state.items.find(x => x.id === b);
                return (CATEGORY_ORDER[ia?.category] ?? 9) - (CATEGORY_ORDER[ib?.category] ?? 9);
              });
              state.dailyDraft.initializedDate = state.calendar.selectedDate;
              state.dailyDraft.previewingNew = true;
              renderCalendar();
              showToast(`已为${zoneLabel}搭配「${picked.name}」`);
            } else {
              showToast(`手边暂无可搭配的${zoneLabel}单品`);
            }
          }
        });
        // Long-press on compact thumbnail tile in Big Avatar Mode toggles lock directly
        let thumbHoldTimer = null;
        let thumbLongPressed = false;
        const calDayEl = document.getElementById('calDayRecords');
        calDayEl.addEventListener('pointerdown', (e) => {
          const tile = e.target.closest('.focus-thumb-tile[data-open-detail]');
          if (!tile) return;
          thumbLongPressed = false;
          const id = tile.dataset.openDetail;
          thumbHoldTimer = setTimeout(() => {
            const wearBtn = document.getElementById('wearPreviewBtn');
            if (wearBtn && wearBtn.classList.contains('logged')) return;
            thumbLongPressed = true;
            const locked = state.dailyDraft.lockedIds.has(id);
            locked ? state.dailyDraft.lockedIds.delete(id) : state.dailyDraft.lockedIds.add(id);
            renderCalendar();
            showToast(locked ? '已解锁该单品' : '已锁定该单品，点「换一套」将保留它');
          }, 420);
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(evt => {
          calDayEl.addEventListener(evt, () => {
            if (thumbHoldTimer) { clearTimeout(thumbHoldTimer); thumbHoldTimer = null; }
          });
        });

        calDayEl.addEventListener('click', (e) => {
          if (thumbLongPressed) { thumbLongPressed = false; e.preventDefault(); e.stopPropagation(); return; }
          const addBtn = e.target.closest('[data-daily-add-item]');
          if (addBtn) {
            e.stopPropagation();
            openCalLogModal('diy');
            return;
          }
          const remixBtn = e.target.closest('[data-daily-remix-logged]');
          if (remixBtn) {
            e.stopPropagation();
            const dStr = state.calendar.selectedDate;
            const looksNow = getDateLooks(dStr);
            const curL = looksNow[Math.max(0, Math.min(state.dailyDraft.activeLookIdx || 0, looksNow.length - 1))];
            const loggedIds = curL ? [...curL.itemIds] : [];
            state.dailyDraft.date = dStr;
            state.dailyDraft.initializedDate = dStr;
            state.dailyDraft.itemIds = loggedIds;
            state.dailyDraft.lockedIds.clear();
            state.dailyDraft.previewingNew = true;
            state.dailyDraft.creatingNewLook = false;
            renderCalendar();
            showToast('已切入自由 DIY 模式，可增删或单换任意单品');
            return;
          }
          const lockBtn = e.target.closest('[data-daily-lock]');
          if (lockBtn) {
            e.stopPropagation();
            const id = lockBtn.dataset.dailyLock;
            state.dailyDraft.lockedIds.has(id) ? state.dailyDraft.lockedIds.delete(id) : state.dailyDraft.lockedIds.add(id);
            renderCalendar();
            return;
          }
          const rerollBtn = e.target.closest('[data-daily-reroll]');
          if (rerollBtn) {
            e.stopPropagation();
            rerollSingleDailySlot(rerollBtn.dataset.dailyReroll);
            return;
          }
          const delPreviewBtn = e.target.closest('[data-daily-remove]');
          if (delPreviewBtn) {
            e.stopPropagation();
            const id = delPreviewBtn.dataset.dailyRemove;
            state.dailyDraft.itemIds = state.dailyDraft.itemIds.filter(x => x !== id);
            state.dailyDraft.lockedIds.delete(id);
            state.dailyDraft.initializedDate = state.calendar.selectedDate;
            state.dailyDraft.previewingNew = true;
            renderCalendar();
            showToast('已从当前搭配移出该单品');
            return;
          }
          const remBtn = e.target.closest('[data-cal-remove-item]');
          if (remBtn) {
            e.stopPropagation();
            const itemId = remBtn.dataset.calRemoveItem;
            const targetDate = state.calendar.selectedDate;
            const item = state.items.find(i => i.id === itemId);
            if (!item) return;
            showDialog({
              title: `移出 ${targetDate} 日历`,
              message: `「${item.name}」当前累计 ${item.wearCount || 0} 次。如果是历史补录误写入今天的记录，可选仅移出日历以保留总次数：`,
              buttons: [
                { label: '仅移出当日日历（保留累计穿着次数）', variant: 'btn-olive', onClick: () => removeCalendarDateOnly(itemId, targetDate) },
                { label: '移出日历并总次数 -1', variant: 'btn-danger-outline', onClick: () => incrementItemWear(itemId, -1, null, targetDate) },
                { label: '取消', variant: 'btn-outline' }
              ]
            });
            return;
          }
          const row = e.target.closest('[data-open-detail]');
          if (row) renderDetailModal(row.dataset.openDetail);
        });

        document.getElementById('calLogOutfitsList').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-cal-pick-outfit]');
          if (!btn) return;
          const outfit = state.outfits.find(o => o.id === btn.dataset.calPickOutfit);
          if (!outfit) return;
          outfit.itemIds.forEach(id => { if (state.items.some(i => i.id === id)) state.calendar.logSelectedIds.add(id); });
          renderCalLogPicker();
        });
        document.getElementById('calLogSearch').addEventListener('input', (e) => {
          state.calendar.logPickerSearch = e.target.value;
          renderCalLogPicker();
        });
        document.getElementById('calLogCatRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-cal-picker-cat]');
          if (!btn) return;
          state.calendar.logPickerCat = btn.dataset.calPickerCat;
          renderCalLogPicker();
        });
        document.getElementById('calLogGrid').addEventListener('click', (e) => {
          const tile = e.target.closest('[data-cal-toggle-item]');
          if (!tile) return;
          const id = tile.dataset.calToggleItem;
          state.calendar.logSelectedIds.has(id) ? state.calendar.logSelectedIds.delete(id) : state.calendar.logSelectedIds.add(id);
          renderCalLogPicker();
        });
        document.getElementById('saveCalLogBtn').addEventListener('click', saveCalLog);

        document.getElementById('outfitList').addEventListener('click', (e) => {
          const tryStage = e.target.closest('[data-try-outfit]');
          if (tryStage) {
            const o = state.outfits.find(x => x.id === tryStage.dataset.tryOutfit);
            if (!o) return;
            const valid = o.itemIds.filter(id => state.items.some(i => i.id === id));
            state.dailyDraft.date = state.calendar.selectedDate;
            state.dailyDraft.initializedDate = state.calendar.selectedDate;
            state.dailyDraft.itemIds = valid;
            state.dailyDraft.lockedIds = new Set(valid);
            state.dailyDraft.previewingNew = true;
            if (Array.isArray(o.scenes) && o.scenes[0]) {
              state.config.activeScene = o.scenes[0];
            }
            state.outfitsSubTab = 'calendar';
            renderOutfits();
            scheduleUiStateSave();
            showToast(`已将「${o.name}」载入今日穿搭，可自由 DIY 或穿上打卡`);
            return;
          }
          const wearBtn = e.target.closest('[data-wear-outfit]');
          if (wearBtn) { wearOutfitToday(wearBtn.dataset.wearOutfit); return; }
          const editBtn = e.target.closest('[data-edit-outfit]');
          if (editBtn) { openOutfitForm(editBtn.dataset.editOutfit); return; }
          const delBtn = e.target.closest('[data-delete-outfit]');
          if (delBtn) {
            const id = delBtn.dataset.deleteOutfit;
            const outfit = state.outfits.find(o => o.id === id);
            showDialog({
              title: '删除搭配模板',
              message: `确定删除搭配「${outfit ? outfit.name : ''}」吗？不会删除其中的单品记录。`,
              buttons: [
                {
                  label: '确认删除',
                  variant: 'btn-danger-outline',
                  onClick: async () => {
                    await db.delete('outfits', id);
                    await recordTombstone('outfits', id);
                    state.outfits = state.outfits.filter(o => o.id !== id);
                    markLocalDirty();
                    renderActiveTab();
                    showToast('已删除该搭配');
                  }
                },
                { label: '取消', variant: 'btn-outline' }
              ]
            });
          }
        });

        document.getElementById('outfitPickerSearch').addEventListener('input', (e) => {
          state.outfitDraft.pickerSearch = e.target.value;
          renderOutfitPicker();
        });
        document.getElementById('outfitPickerCatRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-picker-cat]');
          if (!btn) return;
          state.outfitDraft.pickerCat = btn.dataset.pickerCat;
          renderOutfitPicker();
        });
        document.getElementById('outfitPickerGrid').addEventListener('click', (e) => {
          const tile = e.target.closest('[data-toggle-pick]');
          if (!tile) return;
          const id = tile.dataset.togglePick;
          state.outfitDraft.selectedIds.has(id) ? state.outfitDraft.selectedIds.delete(id) : state.outfitDraft.selectedIds.add(id);
          renderOutfitPicker();
        });
        document.getElementById('saveOutfitBtn').addEventListener('click', saveOutfitForm);
      }

      function bindWishlistAndInsightsEvents() {
        document.getElementById('wishFilterCoolingBtn').addEventListener('click', () => {
          state.wishlistFilter = 'cooling';
          renderWishlist();
          scheduleUiStateSave();
        });
        document.getElementById('wishFilterDoneBtn').addEventListener('click', () => {
          state.wishlistFilter = 'done';
          renderWishlist();
          scheduleUiStateSave();
        });
        document.getElementById('wishPairRerollBtn').addEventListener('click', () => {
          if (state.wishPair.wishId) generateWishPairing(state.wishPair.wishId, true);
        });
        document.getElementById('wishPairBody').addEventListener('click', (e) => {
          const swapBtn = e.target.closest('[data-wish-swap-slot]');
          if (!swapBtn || !state.wishPair.wishId) return;
          const curId = swapBtn.dataset.wishSwapSlot;
          const curItem = state.items.find(i => i.id === curId);
          const wish = state.wishlist.find(w => w.id === state.wishPair.wishId);
          if (!curItem || !wish) return;
          const temp = inferWishTemp(wish);
          const scene = state.config.activeScene || '日常上课';
          const others = state.wishPair.pairedIds
            .filter(id => id !== curId)
            .map(id => state.items.find(i => i.id === id))
            .filter(Boolean);
          const pool = state.items.filter(i =>
            isEligibleForRandomOutfit(i)
            && i.category === curItem.category
            && i.id !== curId
            && !['underwear', 'long_johns'].includes(inferSilhouetteType(i))
            && (curItem.category !== '鞋履' || temp >= 25 || inferSilhouetteType(i) !== 'slippers')
          );
          const next = pickBestFromPool(pool, temp, scene, [{ ...wish, id: '__wish_preview__' }, ...others], false, curId);
          if (!next) {
            showToast(`手边没有其他可替换的${curItem.category}单品`);
            return;
          }
          const idx = state.wishPair.pairedIds.indexOf(curId);
          if (idx !== -1) state.wishPair.pairedIds[idx] = next.id;
          renderWishPairModal();
        });
        document.getElementById('wishlistContainer').addEventListener('click', async (e) => {
          const pairBtn = e.target.closest('[data-pair-wish]');
          if (pairBtn) { generateWishPairing(pairBtn.dataset.pairWish, false); return; }
          const editBtn = e.target.closest('[data-edit-wish]');
          if (editBtn) { openWishForm(editBtn.dataset.editWish); return; }
          const delBtn = e.target.closest('[data-delete-wish]');
          if (delBtn) {
            const id = delBtn.dataset.deleteWish;
            const wish = state.wishlist.find(w => w.id === id);
            showDialog({
              title: '删除愿望单记录',
              message: `确定删除「${wish ? wish.name : ''}」吗？`,
              buttons: [
                {
                  label: '确认删除',
                  variant: 'btn-danger-outline',
                  onClick: async () => {
                    await db.delete('wishlist', id);
                    await recordTombstone('wishlist', id);
                    state.wishlist = state.wishlist.filter(w => w.id !== id);
                    markLocalDirty();
                    renderActiveTab();
                    showToast('已删除该愿望');
                  }
                },
                { label: '取消', variant: 'btn-outline' }
              ]
            });
            return;
          }
          const dropBtn = e.target.closest('[data-drop-wish]');
          if (dropBtn) {
            const id = dropBtn.dataset.dropWish;
            const idx = state.wishlist.findIndex(w => w.id === id);
            if (idx === -1) return;
            const orig = deepClone(state.wishlist[idx]);
            const next = { ...orig, status: 'dropped', updatedAt: Date.now() };
            await db.put('wishlist', next);
            state.wishlist[idx] = next;
            markLocalDirty();
            renderActiveTab();
            showToast(`理性拔草「${next.name}」，省下 ${formatMoney(next.price)}`, async () => {
              await db.put('wishlist', orig);
              const cur = state.wishlist.findIndex(w => w.id === id);
              if (cur !== -1) state.wishlist[cur] = orig;
              markLocalDirty();
              renderActiveTab();
              showToast('已恢复到冷静期');
            });
            return;
          }
          const buyBtn = e.target.closest('[data-buy-wish]');
          if (buyBtn) {
            const id = buyBtn.dataset.buyWish;
            const wish = state.wishlist.find(w => w.id === id);
            if (!wish) return;
            const info = getWishCoolingInfo(wish);
            showDialog({
              title: '确认转入衣橱',
              message: info.isReady
                ? `「${wish.name}」已满冷静期，确认购入并按 ${formatMoney(wish.price)} 录入衣橱吗？`
                : `「${wish.name}」距离冷静期满还有 ${info.remaining} 天，确认现在就购入并转入衣橱吗？`,
              buttons: [
                { label: '确认转入衣橱', variant: 'btn-olive', onClick: () => convertWishToWardrobe(id) },
                { label: '再冷静一下', variant: 'btn-outline' }
              ]
            });
            return;
          }
          const reopenBtn = e.target.closest('[data-reopen-wish]');
          if (reopenBtn) {
            const id = reopenBtn.dataset.reopenWish;
            const idx = state.wishlist.findIndex(w => w.id === id);
            if (idx === -1) return;
            state.wishlist[idx] = { ...state.wishlist[idx], status: 'cooling', updatedAt: Date.now() };
            await db.put('wishlist', state.wishlist[idx]);
            markLocalDirty();
            renderActiveTab();
            showToast('已放回冷静期');
          }
        });

        document.getElementById('tab-insights').addEventListener('click', (e) => {
          const actBtn = e.target.closest('[data-activate-item]');
          if (actBtn) { e.stopPropagation(); incrementItemWear(actBtn.dataset.activateItem, 1, '已激活单品并记录今日穿着'); return; }
          const unmuteBtn = e.target.closest('[data-unmute-item]');
          if (unmuteBtn) { e.stopPropagation(); toggleItemMuteAlerts(unmuteBtn.dataset.unmuteItem, false); return; }
          const rankCatBtn = e.target.closest('[data-rank-cat]');
          if (rankCatBtn) { state.insights.rankCategory = rankCatBtn.dataset.rankCat; renderInsights(); scheduleUiStateSave(); return; }
          const row = e.target.closest('[data-open-detail]');
          if (row) renderDetailModal(row.dataset.openDetail);
        });
        const shiftRecapMonth = (delta) => {
          const ym = state.insights.recapMonth || getLocalDateStr().slice(0, 7);
          let [y, m] = ym.split('-').map(Number);
          m += delta;
          if (m < 1) { m = 12; y--; }
          if (m > 12) { m = 1; y++; }
          state.insights.recapMonth = `${y}-${String(m).padStart(2, '0')}`;
          renderMonthlyRecapCard();
        };
        document.getElementById('recapPrevBtn').addEventListener('click', () => shiftRecapMonth(-1));
        document.getElementById('recapNextBtn').addEventListener('click', () => shiftRecapMonth(1));
        document.getElementById('dustBlindBoxBtn').addEventListener('click', runDustBlindBox);
        document.getElementById('dustSeasonSelect').addEventListener('change', async (e) => {
          const val = e.target.value;
          state.config.dustSeasonMode = val;
          state.config.excludeOffSeason = val !== 'all';
          await db.put('settings', state.config);
          renderAll();
          const msg = val === 'all'
            ? '吃灰榜已显示全部季节衣物（仍自动排除异地）'
            : (val === 'auto' ? `吃灰榜已设为自动匹配当前${getCurrentSeason()}季` : `吃灰榜已手动锁定仅看${val}季`);
          showToast(msg);
        });
        document.getElementById('cpwHighBtn').addEventListener('click', () => { state.insights.cpwMode = 'high'; renderInsights(); scheduleUiStateSave(); });
        document.getElementById('cpwLowBtn').addEventListener('click', () => { state.insights.cpwMode = 'low'; renderInsights(); scheduleUiStateSave(); });
        document.getElementById('cpwFreqBtn').addEventListener('click', () => { state.insights.cpwMode = 'freq'; renderInsights(); scheduleUiStateSave(); });
        document.getElementById('distCatBtn').addEventListener('click', () => { state.insights.distMode = 'category'; renderInsights(); });
        document.getElementById('distColorBtn').addEventListener('click', () => { state.insights.distMode = 'color'; renderInsights(); });
        document.getElementById('distSeasonBtn').addEventListener('click', () => { state.insights.distMode = 'season'; renderInsights(); });
      }

      function bindFormModalEvents() {
        const toggleSeason = (arr, val) => {
          if (val === '四季') return arr.length === 4 ? [] : [...SEASONS];
          const next = [...arr];
          const idx = next.indexOf(val);
          idx >= 0 ? next.splice(idx, 1) : next.push(val);
          return next;
        };

        // Item Form
        document.getElementById('formColorPicker').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-color]');
          if (!btn) return;
          state.formDraft.color = btn.dataset.pickColor;
          state.formDraft.visualHex = COLOR_MAP[state.formDraft.color] || '#94938E';
          renderFormColorPicker();
        });
        document.getElementById('formShadeRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-shade]');
          if (!btn) return;
          state.formDraft.visualHex = btn.dataset.pickShade;
          renderFormColorPicker();
        });
        document.getElementById('formShadeRow').addEventListener('input', (e) => {
          if (e.target?.id === 'itemCustomHexInput') {
            state.formDraft.visualHex = e.target.value;
            const badge = document.getElementById('itemVisualHexBadge');
            if (badge) badge.textContent = e.target.value.toUpperCase();
            document.querySelectorAll('#formShadeRow .shade-dot').forEach(d => d.classList.remove('selected'));
            const trig = e.target.closest('.custom-color-trigger');
            if (trig) {
              trig.classList.add('selected');
              const inner = trig.querySelector('.custom-color-inner');
              if (inner) { inner.style.background = e.target.value; inner.style.color = 'transparent'; }
            }
            renderFormSilhouettePicker();
          }
        });
        document.getElementById('formFitPicker').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-fit]');
          if (!btn) return;
          state.formDraft.fit = state.formDraft.fit === btn.dataset.pickFit ? '' : btn.dataset.pickFit;
          renderFormFitPicker();
          renderFormSilhouettePicker();
        });
        document.getElementById('itemNameInput').addEventListener('input', () => {
          if (state.formDraft.iconType === 'auto') renderFormSilhouettePicker();
        });
        document.getElementById('itemCategoryInput').addEventListener('change', () => {
          if (!FIT_CATEGORIES.has(document.getElementById('itemCategoryInput').value)) state.formDraft.fit = '';
          renderFormFitPicker();
          renderFormSilhouettePicker();
        });
        document.getElementById('toggleAllSilBtn').addEventListener('click', () => {
          state.formDraft.showAllSil = !state.formDraft.showAllSil;
          renderFormSilhouettePicker();
        });
        document.getElementById('openGarmentSketchBtn').addEventListener('click', () => openSketchStudio('garment'));
        document.getElementById('formSilhouettePicker').addEventListener('click', async (e) => {
          const delBtn = e.target.closest('[data-del-csil]');
          if (delBtn) {
            e.stopPropagation();
            const cid = delBtn.dataset.delCsil;
            const target = findCustomSilhouette(cid);
            if (!target) return;
            showDialog({
              title: '删除手绘廓形',
              message: `确定删除手绘廓形「${target.name}」吗？使用该廓形的单品将回退为自动匹配线稿。`,
              buttons: [
                {
                  label: '确认删除',
                  variant: 'btn-danger-outline',
                  onClick: async () => {
                    state.config.customSilhouettes = getCustomSilhouettes().filter(c => c.id !== cid);
                    if (state.formDraft.iconType === cid) state.formDraft.iconType = 'auto';
                    await recordTombstone('customSilhouettes', cid);
                    markLocalDirty();
                    renderFormSilhouettePicker();
                    renderAll();
                    showToast('已删除手绘廓形');
                  }
                },
                { label: '取消', variant: 'btn-outline' }
              ]
            });
            return;
          }
          const btn = e.target.closest('[data-pick-sil]');
          if (!btn) return;
          state.formDraft.iconType = btn.dataset.pickSil;
          renderFormSilhouettePicker();
        });
        document.getElementById('formLocationPicker').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-loc]');
          if (!btn) return;
          state.formDraft.location = btn.dataset.pickLoc;
          renderFormLocationPicker();
        });
        document.getElementById('formWarmthPicker').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-warmth]');
          if (!btn) return;
          state.formDraft.warmth = Number(btn.dataset.pickWarmth) || 0;
          renderFormWarmthPicker();
        });
        document.getElementById('itemMaterialInput').addEventListener('input', renderFormWarmthPicker);
        document.getElementById('formMutePicker').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-mute]');
          if (!btn) return;
          state.formDraft.muteAlerts = btn.dataset.pickMute === 'true';
          renderFormMutePicker();
        });
        document.getElementById('setZeroPriceBtn').addEventListener('click', () => { document.getElementById('itemPriceInput').value = '0'; });
        document.getElementById('setTodayDateBtn').addEventListener('click', () => { document.getElementById('itemDateInput').value = getLocalDateStr(); });
        document.getElementById('formSeasonPicker').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-season]');
          if (!btn) return;
          state.formDraft.seasons = toggleSeason(state.formDraft.seasons, btn.dataset.pickSeason);
          renderFormSeasonPicker('formSeasonPicker', state.formDraft.seasons);
        });
        const handleImageInput = async (target, file, sourceLabel = '本地压缩', toastOnKeep = false) => {
          if (!file) return;
          try {
            const { dataUrl, approxKb } = await compressImageFile(file, 720, 0.78);
            const isItem = target === 'item';
            const draft = isItem ? state.formDraft : state.wishDraft;
            const hadPhoto = Boolean(draft.image);
            draft.image = dataUrl;
            const hint = `已${sourceLabel}（约 ${approxKb} KB）`;
            isItem ? updateFormPhotoPreview(dataUrl, hint) : updateWishPhotoPreview(dataUrl, hint);
            const editId = document.getElementById(isItem ? 'itemIdField' : 'wishIdField')?.value;
            if (!editId || !hadPhoto) {
              await applyAutoColorFromPhoto(target, true);
            } else if (toastOnKeep) {
              showToast(hint);
            }
          } catch {
            showToast('图片处理失败，请重试');
          }
        };

        document.getElementById('choosePhotoBtn').addEventListener('click', () => document.getElementById('photoFileInput').click());
        document.getElementById('photoFileInput').addEventListener('change', (e) => handleImageInput('item', e.target.files?.[0], '本地压缩'));
        document.getElementById('removePhotoBtn').addEventListener('click', () => {
          state.formDraft.image = '';
          document.getElementById('photoFileInput').value = '';
          updateFormPhotoPreview('');
        });
        document.getElementById('saveItemBtn').addEventListener('click', () => saveItemForm(false));
        document.getElementById('saveAndNextBtn').addEventListener('click', () => saveItemForm(true));

        // Wish Form
        document.getElementById('wishColorPicker').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-wish-color]');
          if (!btn) return;
          state.wishDraft.color = btn.dataset.wishColor;
          state.wishDraft.visualHex = COLOR_MAP[state.wishDraft.color] || '#94938E';
          renderWishColorPicker();
        });
        document.getElementById('wishShadeRow').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-shade]');
          if (!btn) return;
          state.wishDraft.visualHex = btn.dataset.pickShade;
          renderWishColorPicker();
        });
        document.getElementById('wishShadeRow').addEventListener('input', (e) => {
          if (e.target?.id === 'wishCustomHexInput') {
            state.wishDraft.visualHex = e.target.value;
            document.querySelectorAll('#wishShadeRow .shade-dot').forEach(d => d.classList.remove('selected'));
            const trig = e.target.closest('.custom-color-trigger');
            if (trig) {
              trig.classList.add('selected');
              const inner = trig.querySelector('.custom-color-inner');
              if (inner) { inner.style.background = e.target.value; inner.style.color = 'transparent'; }
            }
          }
        });
        document.getElementById('wishSeasonPicker').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-pick-season]');
          if (!btn) return;
          state.wishDraft.seasons = toggleSeason(state.wishDraft.seasons, btn.dataset.pickSeason);
          renderFormSeasonPicker('wishSeasonPicker', state.wishDraft.seasons);
        });
        document.getElementById('chooseWishPhotoBtn').addEventListener('click', () => document.getElementById('wishPhotoFileInput').click());
        document.getElementById('wishPhotoFileInput').addEventListener('change', (e) => handleImageInput('wish', e.target.files?.[0], '本地压缩'));
        document.getElementById('removeWishPhotoBtn').addEventListener('click', () => {
          state.wishDraft.image = '';
          document.getElementById('wishPhotoFileInput').value = '';
          updateWishPhotoPreview('');
        });
        document.getElementById('saveWishBtn').addEventListener('click', saveWishForm);

        // Global Ctrl+V clipboard image paste
        document.addEventListener('paste', async (e) => {
          const itemOpen = document.getElementById('itemFormModal').classList.contains('open');
          const wishOpen = document.getElementById('wishFormModal').classList.contains('open');
          if (!itemOpen && !wishOpen) return;
          const entry = Array.from(e.clipboardData?.items || []).find(it => it.type?.startsWith('image/'));
          const file = entry?.getAsFile();
          if (!file) return;
          e.preventDefault();
          await handleImageInput(itemOpen ? 'item' : 'wish', file, '从剪贴板粘贴压缩', true);
        });

        // Canvas Eyedropper events
        document.getElementById('itemAutoColorBtn').addEventListener('click', () => applyAutoColorFromPhoto('item', false));
        document.getElementById('wishAutoColorBtn').addEventListener('click', () => applyAutoColorFromPhoto('wish', false));
        document.getElementById('itemPickFromPhotoBtn').addEventListener('click', () => openEyedropper('item'));
        document.getElementById('wishPickFromPhotoBtn').addEventListener('click', () => openEyedropper('wish'));
        const eyedropCanvas = document.getElementById('eyedropCanvas');
        eyedropCanvas.addEventListener('pointerdown', (e) => {
          state.eyedropper.dragging = true;
          eyedropCanvas.setPointerCapture?.(e.pointerId);
          sampleEyedropperAtEvent(e);
        });
        eyedropCanvas.addEventListener('pointermove', (e) => {
          if (state.eyedropper.dragging) sampleEyedropperAtEvent(e);
        });
        const stopEyedropDrag = () => { state.eyedropper.dragging = false; };
        eyedropCanvas.addEventListener('pointerup', stopEyedropDrag);
        eyedropCanvas.addEventListener('pointercancel', stopEyedropDrag);
        document.getElementById('eyedropConfirmBtn').addEventListener('click', () => {
          const pickedHex = state.eyedropper.hex;
          if (state.eyedropper.target === 'wish') {
            state.wishDraft.visualHex = pickedHex;
            renderWishColorPicker();
          } else {
            state.formDraft.visualHex = pickedHex;
            renderFormColorPicker();
          }
          scheduleFormDraftSave();
          closeModal('eyedropperModal');
          showToast(`已从商品图取色 ${pickedHex.toUpperCase()}`);
        });


        // Drag-and-drop image upload on item & wishlist photo uploaders
        const bindPhotoDrop = (modalId, target) => {
          const uploader = document.querySelector(`#${modalId} .photo-uploader`);
          if (!uploader) return;
          const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
          ['dragenter', 'dragover'].forEach(evt => uploader.addEventListener(evt, (e) => { stop(e); uploader.classList.add('drag-over'); }));
          ['dragleave', 'drop'].forEach(evt => uploader.addEventListener(evt, (e) => { stop(e); uploader.classList.remove('drag-over'); }));
          uploader.addEventListener('drop', async (e) => {
            const file = Array.from(e.dataTransfer?.files || []).find(f => f.type?.startsWith('image/'));
            if (!file) return;
            await handleImageInput(target, file, '拖拽压缩', true);
          });
        };
        bindPhotoDrop('itemFormModal', 'item');
        bindPhotoDrop('wishFormModal', 'wish');

        // Keyboard shortcuts: Esc closes topmost modal; Ctrl/Cmd + Enter submits active form
        document.addEventListener('keydown', (e) => {
          const openModals = Array.from(document.querySelectorAll('.modal-backdrop.open'));
          if (openModals.length === 0) return;
          const topModal = openModals[openModals.length - 1];
          if (e.key === 'Escape') {
            e.preventDefault();
            closeModal(topModal.id);
            return;
          }
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            if (topModal.id === 'itemFormModal') { e.preventDefault(); saveItemForm(false); }
            else if (topModal.id === 'wishFormModal') { e.preventDefault(); saveWishForm(); }
            else if (topModal.id === 'outfitFormModal') { e.preventDefault(); saveOutfitForm(); }
          }
        });

        // Modal close buttons & backdrop clicks
        document.querySelectorAll('[data-close]').forEach(btn => {
          btn.addEventListener('click', () => closeModal(btn.dataset.close));
        });
        document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
          backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(backdrop.id); });
        });
      }

      function bindBackupAndSettingsEvents() {
        document.getElementById('compressLargePhotosBtn').addEventListener('click', compressLargePhotosInPlace);
        document.getElementById('exportJsonBtn').addEventListener('click', exportBackupJson);
        document.getElementById('importJsonBtn').addEventListener('click', () => {
          const input = document.getElementById('importFileInput');
          input.value = '';
          input.click();
        });
        document.getElementById('importFileInput').addEventListener('change', (e) => {
          const file = e.target.files?.[0];
          if (file) handleImportFile(file);
        });

        document.getElementById('copyMarkdownBtn').addEventListener('click', async () => {
          const ok = await copyTextToClipboard(generateMarkdownReport());
          showToast(ok ? '已复制 Markdown 复盘清单，可直接粘贴给 AI' : '复制受限，请点“预览内容”手动复制');
        });
        document.getElementById('toggleMdPreviewBtn').addEventListener('click', (e) => {
          const box = document.getElementById('mdPreviewBox');
          const willOpen = !box.classList.contains('open');
          box.classList.toggle('open', willOpen);
          e.target.textContent = willOpen ? '收起预览' : '预览内容';
          if (willOpen) box.textContent = generateMarkdownReport();
        });

        const saveThresholdSettings = async () => {
          const idle = Math.min(365, Math.max(7, parseInt(document.getElementById('settingIdleDays').value, 10) || 60));
          const zero = Math.min(365, Math.max(1, parseInt(document.getElementById('settingZeroWearDays').value, 10) || 30));
          state.config.idleDays = idle;
          state.config.zeroWearDays = zero;
          await db.put('settings', state.config);
          markLocalDirty();
          renderAll();
          showToast(`已更新阈值：${idle}天未穿 / ${zero}天零穿`);
        };
        document.getElementById('settingIdleDays').addEventListener('change', saveThresholdSettings);
        document.getElementById('settingZeroWearDays').addEventListener('change', saveThresholdSettings);

        document.getElementById('clearDemoBtn').addEventListener('click', () => {
          const demoItemIds = state.items.filter(i => i.isDemo).map(i => i.id);
          const demoOutfitIds = state.outfits.filter(o => o.isDemo).map(o => o.id);
          const demoWishIds = state.wishlist.filter(w => w.isDemo).map(w => w.id);
          if (demoItemIds.length === 0 && demoOutfitIds.length === 0 && demoWishIds.length === 0) {
            showToast('当前没有示例数据');
            return;
          }
          showDialog({
            title: '清空示例数据',
            message: `将移除 ${demoItemIds.length} 件示例单品、${demoOutfitIds.length} 套示例搭配与 ${demoWishIds.length} 条示例愿望，你自行录入的数据会完整保留。`,
            buttons: [
              {
                label: '确认清除示例',
                variant: 'btn-dark',
                onClick: async () => {
                  for (const id of demoItemIds) { await db.delete('items', id); await recordTombstone('items', id); }
                  for (const id of demoOutfitIds) { await db.delete('outfits', id); await recordTombstone('outfits', id); }
                  for (const id of demoWishIds) { await db.delete('wishlist', id); await recordTombstone('wishlist', id); }
                  state.items = state.items.filter(i => !i.isDemo);
                  state.outfits = state.outfits.filter(o => !o.isDemo);
                  state.wishlist = state.wishlist.filter(w => !w.isDemo);
                  markLocalDirty();
                  renderAll();
                  showToast('已清除全部示例数据');
                }
              },
              { label: '取消', variant: 'btn-outline' }
            ]
          });
        });

        document.getElementById('resetAllBtn').addEventListener('click', () => {
          const ghActive = isGithubSyncConfigured(state.syncConfig) && state.syncConfig.github.autoSync !== false;
          showDialog({
            title: '清空全部本地数据',
            message: ghActive
              ? '此操作将永久清空本机所有单品、搭配与愿望单，并自动暂停 GitHub 自动同步（避免切回前台时云端旧数据被重新拉回）。建议先导出 JSON 备份。'
              : '此操作将永久清空当前浏览器中的所有单品、搭配、愿望单与图片记录（不可撤销）。建议先导出 JSON 备份。',
            buttons: [
              {
                label: '确认全部清空',
                variant: 'btn-danger-outline',
                onClick: async () => {
                  await db.clear('items');
                  await db.clear('outfits');
                  await db.clear('wishlist');
                  state.items = [];
                  state.outfits = [];
                  state.wishlist = [];
                  state.config.initialized = true;
                  state.config.v2Migrated = true;
                  await db.put('settings', state.config);
                  if (ghActive) {
                    state.syncConfig.github.autoSync = false;
                    await saveSyncConfig();
                    populateSyncFormFields();
                  }
                  renderAll();
                  showToast(ghActive ? '本地数据已清空，并已暂停自动同步' : '本地数据已清空');
                }
              },
              { label: '取消', variant: 'btn-outline' }
            ]
          });
        });

        document.getElementById('reseedDemoBtn').addEventListener('click', async () => {
          const { items, outfits, wishlist } = createDemoSeed();
          items.forEach(i => clearTombstone('items', i.id));
          outfits.forEach(o => clearTombstone('outfits', o.id));
          wishlist.forEach(w => clearTombstone('wishlist', w.id));
          await db.putMany('items', items);
          await db.putMany('outfits', outfits);
          await db.putMany('wishlist', wishlist);
          await reloadAllCollectionsFromDB();
          markLocalDirty();
          renderAll();
          showToast('已重新写入演示用示例数据');
        });
      }

      function bindAvatarAndSketchEvents() {
        // Avatar Modal Entry & Controls
        document.getElementById('openAvatarModalBtn').addEventListener('click', () => {
          renderAvatarModal();
          openModal('avatarModal');
        });
        document.getElementById('openHairSketchBtn').addEventListener('click', () => openSketchStudio('hair'));

        document.getElementById('hairColorRow').addEventListener('click', async (e) => {
          const btn = e.target.closest('[data-pick-hair-color]');
          if (!btn) return;
          const av = normalizeAvatarConfig(state.config.avatar);
          av.hairColor = btn.dataset.pickHairColor;
          av.updatedAt = Date.now();
          state.config.avatar = av;
          await db.put('settings', state.config);
          markLocalDirty();
          renderAvatarModal();
          renderCalendar();
        });
        document.getElementById('hairColorRow').addEventListener('input', async (e) => {
          if (e.target?.id === 'hairCustomHexInput') {
            const av = normalizeAvatarConfig(state.config.avatar);
            av.hairColor = e.target.value;
            av.updatedAt = Date.now();
            state.config.avatar = av;
            await db.put('settings', state.config);
            markLocalDirty();
            renderAvatarModal();
            renderCalendar();
          }
        });
        document.getElementById('hairPresetGrid').addEventListener('click', async (e) => {
          const card = e.target.closest('[data-pick-hair-style]');
          if (!card) return;
          const styleKey = card.dataset.pickHairStyle;
          const av = normalizeAvatarConfig(state.config.avatar);
          if (styleKey === 'custom' && av.customHair.back.length + av.customHair.front.length === 0) {
            openSketchStudio('hair');
            return;
          }
          av.hairStyle = styleKey;
          av.updatedAt = Date.now();
          state.config.avatar = av;
          await db.put('settings', state.config);
          markLocalDirty();
          renderAvatarModal();
          renderCalendar();
        });

        // Sketch Studio Toolbar Controls
        document.querySelectorAll('[data-sketch-tool]').forEach(btn => {
          btn.addEventListener('click', () => {
            state.sketch.tool = btn.dataset.sketchTool;
            updateSketchToolbarUI();
          });
        });
        document.querySelectorAll('[data-sketch-width]').forEach(btn => {
          btn.addEventListener('click', () => {
            state.sketch.strokeWidth = Number(btn.dataset.sketchWidth) || 2.3;
            updateSketchToolbarUI();
          });
        });
        document.getElementById('sketchMirrorBtn').addEventListener('click', () => {
          state.sketch.mirror = !state.sketch.mirror;
          updateSketchToolbarUI();
          renderSketchGridAndGuide();
        });
        document.getElementById('sketchGridBtn').addEventListener('click', () => {
          state.sketch.showGrid = !state.sketch.showGrid;
          updateSketchToolbarUI();
          renderSketchGridAndGuide();
        });
        document.getElementById('sketchPenOnlyBtn').addEventListener('click', () => {
          state.sketch.penOnly = !state.sketch.penOnly;
          updateSketchToolbarUI();
          showToast(state.sketch.penOnly ? '已开启仅笔绘防误触（忽略手掌与手指）' : '已允许手指、触控笔与鼠标绘制');
        });
        document.querySelectorAll('[data-hair-layer]').forEach(btn => {
          btn.addEventListener('click', () => {
            state.sketch.hairLayer = btn.dataset.hairLayer;
            state.sketch.redoStack = [];
            updateSketchToolbarUI();
            renderSketchStrokes();
          });
        });
        document.getElementById('sketchUndoBtn').addEventListener('click', () => {
          const list = getActiveSketchStrokeList();
          if (list.length === 0) return;
          const last = list.pop();
          const popped = [last];
          if (last && last.gid) {
            while (list.length > 0 && list[list.length - 1].gid === last.gid) {
              popped.unshift(list.pop());
            }
          }
          state.sketch.redoStack.push(popped);
          renderSketchStrokes();
        });
        document.getElementById('sketchRedoBtn').addEventListener('click', () => {
          if (!state.sketch.redoStack.length) return;
          const group = state.sketch.redoStack.pop();
          if (Array.isArray(group) && group.length > 0) {
            getActiveSketchStrokeList().push(...group);
            renderSketchStrokes();
          }
        });
        document.getElementById('sketchClearBtn').addEventListener('click', () => {
          const list = getActiveSketchStrokeList();
          if (list.length === 0) return;
          state.sketch.redoStack.push(deepClone(list));
          list.length = 0;
          renderSketchStrokes();
        });
        document.getElementById('sketchSaveBtn').addEventListener('click', saveSketchStudio);

        // Pointer Events + iPadOS Safari Touch Scroll Guard on Sketch SVG
        const svg = document.getElementById('sketchSvg');
        const preventTouchScroll = (e) => { if (e.cancelable) e.preventDefault(); };
        svg.addEventListener('touchstart', preventTouchScroll, { passive: false });
        svg.addEventListener('touchmove', preventTouchScroll, { passive: false });

        svg.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'pen') {
            const penBadge = document.getElementById('sketchPenBadge');
            if (penBadge) penBadge.style.display = 'inline-block';
          }
          if (state.sketch.penOnly && e.pointerType === 'touch') return;
          if (e.button !== 0 && e.pointerType === 'mouse') return;

          e.preventDefault();
          state.sketch.drawing = true;
          state.sketch.activePointerId = e.pointerId;
          svg.setPointerCapture?.(e.pointerId);
          state.sketch.currentPts = [clientToSketchSvgPoint(e)];
          renderSketchLivePreview();
        });

        svg.addEventListener('pointermove', (e) => {
          if (!state.sketch.drawing || e.pointerId !== state.sketch.activePointerId) return;
          e.preventDefault();
          const pt = clientToSketchSvgPoint(e);
          const pts = state.sketch.currentPts;
          const prev = pts[pts.length - 1];
          if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.5) {
            pts.push(pt);
            renderSketchLivePreview();
          }
        });

        const finishSketchStroke = (e) => {
          if (!state.sketch.drawing || e.pointerId !== state.sketch.activePointerId) return;
          state.sketch.drawing = false;
          state.sketch.activePointerId = null;
          const newStrokes = buildCommittedStrokesFromPoints(
            state.sketch.currentPts,
            state.sketch.tool,
            state.sketch.mirror,
            state.sketch.strokeWidth
          );
          state.sketch.currentPts = [];
          if (newStrokes.length > 0) {
            getActiveSketchStrokeList().push(...newStrokes);
            state.sketch.redoStack = [];
          }
          renderSketchLivePreview();
          renderSketchStrokes();
        };
        svg.addEventListener('pointerup', finishSketchStroke);
        svg.addEventListener('pointercancel', finishSketchStroke);
      }

      function bindEvents() {
        bindNavAndHeaderEvents();
        bindCloudSyncEvents();
        bindWardrobeEvents();
        bindOutfitsAndCalendarEvents();
        bindWishlistAndInsightsEvents();
        bindFormModalEvents();
        bindBackupAndSettingsEvents();
        bindAvatarAndSketchEvents();

        // Keep all flowing indicators pixel-exact on resize / orientation change
        window.addEventListener('resize', () => {
          syncBottomNavFlow(false);
          syncAllSegmentedControls(false);
          syncWeekFlowRing(false);
        });

        // Smoothly center clicked horizontal filter chips
        document.addEventListener('click', (e) => {
          const chip = e.target.closest('.filter-scroll .chip');
          if (chip && typeof chip.scrollIntoView === 'function') {
            chip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          }
        });
      }

      /* ======================================================================
         21A. Universal Liquid Flow Transition Engine (Nav, Segmented, Week Ring)
         ====================================================================== */
      const flowStateMap = new WeakMap();
      const TAB_ORDER_MAP = { wardrobe: 0, wishlist: 1, outfits: 2, insights: 3, backup: 4 };

      function animateLiquidIndicator(indicatorEl, targetLeft, targetWidth, animate = true) {
        if (!indicatorEl || !isFinite(targetLeft) || !isFinite(targetWidth) || targetWidth <= 0) return;
        const prev = flowStateMap.get(indicatorEl);

        // Cancel any in-flight Web Animation while capturing its real live position!
        let startLeft = prev ? prev.left : targetLeft;
        let startWidth = prev ? prev.width : targetWidth;
        if (prev && prev.anim && prev.anim.playState === 'running') {
          const parentRect = indicatorEl.offsetParent?.getBoundingClientRect();
          const curRect = indicatorEl.getBoundingClientRect();
          if (parentRect && curRect.width > 0) {
            startLeft = curRect.left - parentRect.left;
            startWidth = curRect.width;
          }
          prev.anim.cancel();
        }

        const moved = Math.abs(targetLeft - startLeft) > 1.5 || Math.abs(targetWidth - startWidth) > 1.5;

        if (!animate || !prev || !moved || typeof indicatorEl.animate !== 'function') {
          indicatorEl.style.left = `${targetLeft}px`;
          indicatorEl.style.width = `${targetWidth}px`;
          flowStateMap.set(indicatorEl, { left: targetLeft, width: targetWidth, anim: null });
          return;
        }

        const goingRight = targetLeft >= startLeft;
        const spanLeft = Math.min(startLeft, targetLeft);
        const spanRight = Math.max(startLeft + startWidth, targetLeft + targetWidth);
        const totalSpan = spanRight - spanLeft;
        const dist = Math.abs(targetLeft - startLeft);

        // Liquid stretch bridge proportional to jump distance (works smoothly for both adjacent & far jumps!)
        const bridgeWidth = Math.min(totalSpan, Math.max(targetWidth, startWidth) + Math.min(dist * 0.62, 118));
        const midLeft = goingRight
          ? startLeft + Math.max(0, (targetLeft + targetWidth) - (startLeft + bridgeWidth)) * 0.55
          : Math.max(targetLeft, (startLeft + startWidth) - bridgeWidth - (dist * 0.12));

        // Gentle spring overshoot at landing
        const overshoot = goingRight ? Math.min(4, dist * 0.04) : -Math.min(4, dist * 0.04);
        const settleLeft = Math.max(0, targetLeft + overshoot);
        const duration = Math.min(440, Math.max(270, 240 + dist * 0.45));

        const anim = indicatorEl.animate([
          { left: `${startLeft}px`, width: `${startWidth}px`, offset: 0 },
          { left: `${midLeft}px`, width: `${bridgeWidth}px`, offset: 0.36, easing: 'cubic-bezier(0.32, 0, 0.2, 1)' },
          { left: `${settleLeft}px`, width: `${Math.max(12, targetWidth * 0.94)}px`, offset: 0.78, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          { left: `${targetLeft}px`, width: `${targetWidth}px`, offset: 1 }
        ], {
          duration,
          easing: 'ease-out',
          fill: 'forwards'
        });

        anim.onfinish = () => {
          indicatorEl.style.left = `${targetLeft}px`;
          indicatorEl.style.width = `${targetWidth}px`;
          anim.cancel();
        };

        flowStateMap.set(indicatorEl, { left: targetLeft, width: targetWidth, anim });
      }

      function syncBottomNavFlow(animate = true) {
        const bar = document.getElementById('navFlowBar');
        const activeBtn = document.querySelector('.bottom-nav-inner .nav-btn.active');
        if (!bar || !activeBtn || activeBtn.offsetWidth <= 0) return;
        const barW = 24;
        const targetLeft = activeBtn.offsetLeft + (activeBtn.offsetWidth - barW) / 2;
        animateLiquidIndicator(bar, targetLeft, barW, animate);
      }

      function syncSegmentedControl(segEl, animate = true) {
        if (!segEl || segEl.offsetParent === null) return;
        const activeBtn = segEl.querySelector('.seg-btn.active');
        if (!activeBtn || activeBtn.offsetWidth <= 0) return;
        let thumb = segEl.querySelector(':scope > .seg-flow-thumb');
        const isFirstCreate = !thumb;
        if (!thumb) {
          thumb = document.createElement('div');
          thumb.className = 'seg-flow-thumb';
          thumb.setAttribute('aria-hidden', 'true');
          segEl.insertBefore(thumb, segEl.firstChild);
        }
        animateLiquidIndicator(thumb, activeBtn.offsetLeft, activeBtn.offsetWidth, animate && !isFirstCreate);
      }

      function syncAllSegmentedControls(animate = true) {
        document.querySelectorAll('.segmented').forEach(seg => syncSegmentedControl(seg, animate));
      }

      function syncWeekFlowRing(animate = true) {
        const row = document.getElementById('weekDaysRow');
        if (!row || row.offsetParent === null) return;
        const activeBtn = row.querySelector('.week-day-btn.selected');
        let ring = row.querySelector(':scope > .week-flow-ring');
        if (!activeBtn || activeBtn.offsetWidth <= 0) {
          if (ring) ring.style.display = 'none';
          return;
        }
        const isFirstCreate = !ring;
        if (!ring) {
          ring = document.createElement('div');
          ring.className = 'week-flow-ring';
          ring.setAttribute('aria-hidden', 'true');
          row.insertBefore(ring, row.firstChild);
        }
        ring.style.display = 'block';
        const numEl = activeBtn.querySelector('.week-day-num');
        const ringW = numEl ? numEl.offsetWidth : 26;
        const targetLeft = activeBtn.offsetLeft + (activeBtn.offsetWidth - ringW) / 2;
        if (numEl) ring.style.top = `${activeBtn.offsetTop + numEl.offsetTop}px`;
        animateLiquidIndicator(ring, targetLeft, ringW, animate && !isFirstCreate);
      }

      /* ======================================================================
         21B. Page Keep-Alive: UI Snapshot, Form Draft Auto-Resume & Day Rollover
         ====================================================================== */
      function persistUiStateNow() {
        try {
          const snap = {
            activeTab: state.activeTab,
            outfitsSubTab: state.outfitsSubTab,
            avatarFocusMode: Boolean(state.avatarFocusMode),
            calendar: {
              year: state.calendar.year,
              month: state.calendar.month,
              selectedDate: state.calendar.selectedDate
            },
            wishlistFilter: state.wishlistFilter,
            filters: { ...state.filters },
            insights: { ...state.insights },
            scrollY: Math.round(window.scrollY || 0),
            lastActiveDate: getLocalDateStr(),
            savedAt: Date.now()
          };
          localStorage.setItem(UI_STATE_KEY, JSON.stringify(snap));
        } catch {}
      }

      function scheduleUiStateSave() {
        if (state.uiStateTimer) clearTimeout(state.uiStateTimer);
        state.uiStateTimer = setTimeout(persistUiStateNow, 180);
      }

      function activateTabUI(tab, scrollTop = false, animateFlow = true) {
        const validTabs = ['wardrobe', 'wishlist', 'outfits', 'insights', 'backup'];
        const target = validTabs.includes(tab) ? tab : 'outfits';
        const prevTab = state.activeTab;
        const prevIdx = TAB_ORDER_MAP[prevTab] ?? 2;
        const nextIdx = TAB_ORDER_MAP[target] ?? 2;
        const changed = prevTab !== target;
        state.activeTab = target;

        document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === target));
        document.querySelectorAll('.tab-panel').forEach(p => {
          const isTarget = p.id === `tab-${target}`;
          p.classList.remove('slide-from-right', 'slide-from-left');
          p.classList.toggle('active', isTarget);
          if (isTarget && changed && animateFlow) {
            void p.offsetWidth;
            p.classList.add(nextIdx > prevIdx ? 'slide-from-right' : 'slide-from-left');
          }
        });

        syncBottomNavFlow(animateFlow && changed);
        requestAnimationFrame(() => {
          syncAllSegmentedControls(false);
          if (target === 'outfits') syncWeekFlowRing(false);
        });

        if (target !== 'wardrobe' && state.batchMode) {
          state.batchMode = false;
          state.batchSelectedIds.clear();
        }
        const fab = document.getElementById('fabBtn');
        fab.classList.toggle('hidden', target !== 'wardrobe' && target !== 'outfits' && target !== 'wishlist');
        renderBatchBar();
        updateHeaderControls();
        if (scrollTop) window.scrollTo({ top: 0, behavior: 'instant' });
      }

      function restoreUiStateSnapshot() {
        try {
          const raw = localStorage.getItem(UI_STATE_KEY);
          if (!raw) return 0;
          const snap = JSON.parse(raw);
          if (!snap || typeof snap !== 'object') return 0;

          if (snap.filters && typeof snap.filters === 'object') {
            state.filters = { ...state.filters, ...snap.filters };
            const sInp = document.getElementById('searchInput');
            const sClr = document.getElementById('searchClearBtn');
            const sortSel = document.getElementById('sortSelect');
            if (sInp) sInp.value = state.filters.search || '';
            if (sClr) sClr.style.display = state.filters.search ? 'flex' : 'none';
            if (sortSel) sortSel.value = state.filters.sort || 'grouped';
          }
          if (snap.insights && typeof snap.insights === 'object') {
            state.insights = { ...state.insights, ...snap.insights };
          }
          if (snap.wishlistFilter === 'cooling' || snap.wishlistFilter === 'done') {
            state.wishlistFilter = snap.wishlistFilter;
          }
          // Always land on 「搭配 → 今日穿搭」 in Big Avatar Mode on every fresh open
          state.activeTab = 'outfits';
          state.outfitsSubTab = 'calendar';
          state.avatarFocusMode = true;
          const nowD = new Date();
          state.calendar.year = nowD.getFullYear();
          state.calendar.month = nowD.getMonth();
          state.calendar.selectedDate = getLocalDateStr(nowD);
          activateTabUI('outfits', false, false);
          return 0;
        } catch {
          return 0;
        }
      }

      function captureOpenFormDraft() {
        const itemOpen = document.getElementById('itemFormModal').classList.contains('open');
        if (itemOpen) {
          const name = document.getElementById('itemNameInput').value;
          const editId = document.getElementById('itemIdField').value;
          const hasContent = Boolean(editId || name.trim() || state.formDraft.image || document.getElementById('itemNotesInput').value.trim() || document.getElementById('itemPriceInput').value.trim());
          if (!hasContent) return null;
          return {
            key: 'uiDraft',
            modal: 'itemFormModal',
            updatedAt: Date.now(),
            editId,
            fields: {
              name,
              category: document.getElementById('itemCategoryInput').value,
              size: document.getElementById('itemSizeInput').value,
              subColor: document.getElementById('itemSubColorInput').value,
              material: document.getElementById('itemMaterialInput').value,
              price: document.getElementById('itemPriceInput').value,
              wearCount: document.getElementById('itemWearInput').value,
              purchaseDate: document.getElementById('itemDateInput').value,
              notes: document.getElementById('itemNotesInput').value,
              logToday: Boolean(document.getElementById('itemLogTodayCheck')?.checked)
            },
            draft: {
              image: state.formDraft.image,
              color: state.formDraft.color,
              visualHex: state.formDraft.visualHex,
              fit: state.formDraft.fit,
              warmth: Number(state.formDraft.warmth) || 0,
              seasons: [...state.formDraft.seasons],
              location: state.formDraft.location,
              muteAlerts: Boolean(state.formDraft.muteAlerts),
              iconType: state.formDraft.iconType,
              showAllSil: Boolean(state.formDraft.showAllSil)
            }
          };
        }

        const wishOpen = document.getElementById('wishFormModal').classList.contains('open');
        if (wishOpen) {
          const name = document.getElementById('wishNameInput').value;
          const editId = document.getElementById('wishIdField').value;
          const hasContent = Boolean(editId || name.trim() || state.wishDraft.image || document.getElementById('wishReasonInput').value.trim());
          if (!hasContent) return null;
          return {
            key: 'uiDraft',
            modal: 'wishFormModal',
            updatedAt: Date.now(),
            editId,
            fields: {
              name,
              category: document.getElementById('wishCategoryInput').value,
              price: document.getElementById('wishPriceInput').value,
              subColor: document.getElementById('wishSubColorInput').value,
              material: document.getElementById('wishMaterialInput').value,
              coolDays: document.getElementById('wishCoolDaysInput').value,
              reason: document.getElementById('wishReasonInput').value
            },
            draft: {
              image: state.wishDraft.image,
              color: state.wishDraft.color,
              visualHex: state.wishDraft.visualHex,
              seasons: [...state.wishDraft.seasons]
            }
          };
        }

        const outfitOpen = document.getElementById('outfitFormModal').classList.contains('open');
        if (outfitOpen) {
          const name = document.getElementById('outfitNameInput').value;
          const editId = document.getElementById('outfitIdField').value;
          const hasContent = Boolean(editId || name.trim() || state.outfitDraft.selectedIds.size > 0);
          if (!hasContent) return null;
          return {
            key: 'uiDraft',
            modal: 'outfitFormModal',
            updatedAt: Date.now(),
            editId,
            fields: {
              name,
              notes: document.getElementById('outfitNotesInput').value
            },
            scenes: [...state.outfitDraft.scenes],
            selectedIds: Array.from(state.outfitDraft.selectedIds)
          };
        }

        return null;
      }

      function persistFormDraftNow() {
        const draft = captureOpenFormDraft();
        if (draft) {
          db.put('settings', draft).catch(() => {});
        }
      }

      function scheduleFormDraftSave() {
        if (state.draftSaveTimer) clearTimeout(state.draftSaveTimer);
        state.draftSaveTimer = setTimeout(persistFormDraftNow, 320);
      }

      function clearPersistedFormDraft() {
        if (state.draftSaveTimer) clearTimeout(state.draftSaveTimer);
        db.delete('settings', 'uiDraft').catch(() => {});
      }

      async function tryRestoreFormDraft() {
        try {
          const saved = await db.get('settings', 'uiDraft');
          if (!saved || !saved.modal) return;
          // Expire stale drafts older than 24 hours
          if (saved.updatedAt && Date.now() - saved.updatedAt > 86400000) {
            clearPersistedFormDraft();
            return;
          }

          if (saved.modal === 'itemFormModal') {
            openItemForm(saved.editId || null);
            const f = saved.fields || {};
            const d = saved.draft || {};
            document.getElementById('itemNameInput').value = f.name ?? '';
            if (f.category) document.getElementById('itemCategoryInput').value = f.category;
            document.getElementById('itemSizeInput').value = f.size ?? '';
            document.getElementById('itemSubColorInput').value = f.subColor ?? '';
            document.getElementById('itemMaterialInput').value = f.material ?? '';
            document.getElementById('itemPriceInput').value = f.price ?? '';
            document.getElementById('itemWearInput').value = f.wearCount ?? '0';
            document.getElementById('itemDateInput').value = f.purchaseDate ?? '';
            document.getElementById('itemNotesInput').value = f.notes ?? '';
            const logChk = document.getElementById('itemLogTodayCheck');
            if (logChk && !saved.editId) logChk.checked = Boolean(f.logToday);

            state.formDraft.image = d.image || '';
            state.formDraft.color = d.color || '黑色';
            state.formDraft.visualHex = d.visualHex || COLOR_MAP[state.formDraft.color] || '#232322';
            state.formDraft.fit = d.fit || '';
            state.formDraft.warmth = Number(d.warmth) || 0;
            state.formDraft.seasons = Array.isArray(d.seasons) ? [...d.seasons] : ['春', '秋'];
            state.formDraft.location = d.location || 'local';
            state.formDraft.muteAlerts = Boolean(d.muteAlerts);
            state.formDraft.iconType = d.iconType || 'auto';
            state.formDraft.showAllSil = Boolean(d.showAllSil);

            renderFormFitPicker();
            renderFormColorPicker();
            renderFormSeasonPicker('formSeasonPicker', state.formDraft.seasons);
            renderFormLocationPicker();
            renderFormWarmthPicker();
            renderFormMutePicker();
            updateFormPhotoPreview(state.formDraft.image, state.formDraft.image ? '已自动恢复上次暂存图片' : '');
            showToast('已自动恢复上次未保存的单品草稿');
          } else if (saved.modal === 'wishFormModal') {
            openWishForm(saved.editId || null);
            const f = saved.fields || {};
            const d = saved.draft || {};
            document.getElementById('wishNameInput').value = f.name ?? '';
            if (f.category) document.getElementById('wishCategoryInput').value = f.category;
            document.getElementById('wishPriceInput').value = f.price ?? '';
            document.getElementById('wishSubColorInput').value = f.subColor ?? '';
            document.getElementById('wishMaterialInput').value = f.material ?? '';
            if (f.coolDays) document.getElementById('wishCoolDaysInput').value = f.coolDays;
            document.getElementById('wishReasonInput').value = f.reason ?? '';

            state.wishDraft.image = d.image || '';
            state.wishDraft.color = d.color || '米/卡其';
            state.wishDraft.visualHex = d.visualHex || COLOR_MAP[state.wishDraft.color] || '#D3C2A8';
            state.wishDraft.seasons = Array.isArray(d.seasons) ? [...d.seasons] : ['秋', '冬'];

            renderWishColorPicker();
            renderFormSeasonPicker('wishSeasonPicker', state.wishDraft.seasons);
            updateWishPhotoPreview(state.wishDraft.image, state.wishDraft.image ? '已自动恢复暂存图片' : '');
            showToast('已自动恢复上次未保存的愿望单草稿');
          } else if (saved.modal === 'outfitFormModal') {
            openOutfitForm(saved.editId || null);
            const f = saved.fields || {};
            document.getElementById('outfitNameInput').value = f.name ?? '';
            document.getElementById('outfitNotesInput').value = f.notes ?? '';
            state.outfitDraft.scenes = Array.isArray(saved.scenes) ? [...saved.scenes] : [];
            state.outfitDraft.selectedIds = new Set(Array.isArray(saved.selectedIds) ? saved.selectedIds : []);
            renderOutfitScenePicker();
            renderOutfitPicker();
            showToast('已自动恢复上次未保存的搭配草稿');
          }
        } catch (err) {
          console.error(err);
        }
      }

      function handleDayRolloverCheck() {
        const nowStr = getLocalDateStr();
        if (nowStr !== state.lastKnownToday) {
          const prevToday = state.lastKnownToday;
          state.lastKnownToday = nowStr;
          if (state.calendar.selectedDate === prevToday) {
            const d = new Date();
            state.calendar.year = d.getFullYear();
            state.calendar.month = d.getMonth();
            state.calendar.selectedDate = nowStr;
          }
          const monthInp = document.getElementById('gdArchiveMonthInput');
          if (monthInp && monthInp.value === prevToday.slice(0, 7)) {
            monthInp.value = nowStr.slice(0, 7);
          }
          renderAll();
          persistUiStateNow();
        } else {
          updateSyncUI();
        }
        maybeRunAutoGithubSync('resume');
      }

      function bindKeepAliveLifecycle() {
        // Save scroll position & UI state smoothly
        window.addEventListener('scroll', scheduleUiStateSave, { passive: true });

        // Capture any edits inside forms automatically for draft recovery
        ['itemFormModal', 'wishFormModal', 'outfitFormModal'].forEach(mid => {
          const el = document.getElementById(mid);
          if (!el) return;
          el.addEventListener('input', scheduleFormDraftSave);
          el.addEventListener('change', scheduleFormDraftSave);
          el.addEventListener('click', (e) => {
            if (e.target.closest('button, label, .picker-tile')) {
              scheduleFormDraftSave();
            }
          });
        });

        // Flush immediately when switching app / backgrounding / closing tab
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) {
            persistUiStateNow();
            persistFormDraftNow();
          } else {
            handleDayRolloverCheck();
          }
        });
        window.addEventListener('pagehide', () => {
          persistUiStateNow();
          persistFormDraftNow();
        });
        window.addEventListener('pageshow', (e) => {
          if (e.persisted) handleDayRolloverCheck();
        });
        window.addEventListener('beforeunload', (e) => {
          persistUiStateNow();
          const draft = captureOpenFormDraft();
          if (draft) {
            persistFormDraftNow();
            e.preventDefault();
            e.returnValue = '';
          }
        });
      }

      /* ======================================================================
         22. Safe Offline PWA Registration (Manifest + Optional SW)
         ====================================================================== */
      function setupOfflinePwa() {
        try {
          const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" rx="40" fill="#1E1E1C"/><text x="96" y="120" font-size="84" text-anchor="middle" fill="#F7F6F2" font-family="sans-serif">衣</text></svg>`;
          const manifest = {
            name: '衣匣 · 极简离线衣橱',
            short_name: '衣匣',
            start_url: './',
            display: 'standalone',
            background_color: '#F7F6F2',
            theme_color: '#F7F6F2',
            icons: [{
              src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSvg),
              sizes: '192x192',
              type: 'image/svg+xml'
            }]
          };
          const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
          const link = document.createElement('link');
          link.rel = 'manifest';
          link.href = URL.createObjectURL(blob);
          document.head.appendChild(link);
        } catch {
          // Ignore silently in restricted preview environments
        }

        try {
          const isTopWindow = window.self === window.top;
          const isSecureOrigin = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
          if (isTopWindow && isSecureOrigin && 'serviceWorker' in navigator) {
            navigator.serviceWorker.register('./sw.js').catch(() => {});
          }
        } catch {
          // Skip silently in sandboxed iframes or file:// contexts
        }
      }

      /* ======================================================================
         23. Boot
         ====================================================================== */
      async function boot() {
        initFormOptions();
        bindEvents();
        bindKeepAliveLifecycle();
        setupOfflinePwa();
        await loadAllData();
        populateSyncFormFields();
        const savedScrollY = restoreUiStateSnapshot();
        activateTabUI(state.activeTab, false, false);
        renderAll();
        requestAnimationFrame(() => { syncBottomNavFlow(false); syncAllSegmentedControls(false); syncWeekFlowRing(false); });
        fetchWeatherForSavedCity(false);
        if (savedScrollY > 0) {
          requestAnimationFrame(() => window.scrollTo({ top: savedScrollY, behavior: 'instant' }));
        }
        await tryRestoreFormDraft();
        setTimeout(() => maybeRunAutoGithubSync('boot'), 350);
      }

      boot();
