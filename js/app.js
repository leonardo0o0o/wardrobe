/* 衣匣 Wardrobe v3.1 — 模块 7/7：主页面渲染、液态动效、事件绑定、状态保活与启动入口 */
'use strict';

/* ======================================================================
         10. Core Actions: Wear Increment, Calendar Log, Undo, CRUD
         ====================================================================== */
      function applyWearOnDate(rec, targetDate, delta = 1) {
        const nowTs = Date.now();
        const hist = Array.isArray(rec.wearHistory) ? [...rec.wearHistory] : [];
        if (delta > 0) {
          rec.wearCount = (Number(rec.wearCount) || 0) + delta;
          rec.wearsSinceWash = (Number(rec.wearsSinceWash) || 0) + delta;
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
          rec.wearsSinceWash = Math.max(0, (Number(rec.wearsSinceWash) || 0) + delta);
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

        const origDailyLooks = deepClone(state.config.dailyLooks || {});
        const origActiveLookIdx = state.dailyDraft.activeLookIdx || 0;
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
          state.config.dailyLooks = origDailyLooks;
          state.dailyDraft.activeLookIdx = origActiveLookIdx;
          await db.put('settings', state.config);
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
        if (!next.inLaundry) next.wearsSinceWash = 0;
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

        const origDailyLooks = deepClone(state.config.dailyLooks || {});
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
          state.config.dailyLooks = origDailyLooks;
          await db.put('settings', state.config);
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
          { key: 'local', label: `手边 (${localCount})` },
          { key: 'all', label: '全部' },
          { key: 'remote', label: '异地' }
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
        if (incBtn) {
          incBtn.style.display = (incompleteCount > 0 || state.filters.incompleteOnly) ? 'inline-flex' : 'none';
          incBtn.textContent = `待补全 (${incompleteCount})`;
          incBtn.classList.toggle('earth-active', state.filters.incompleteOnly);
        }

        const statusRow = document.getElementById('extraStatusRow');
        if (statusRow) {
          const hasStatus = incompleteCount > 0 || cooledCount > 0 || state.filters.incompleteOnly || state.filters.cooledOnly;
          statusRow.style.display = hasStatus ? 'flex' : 'none';
        }

        const extraCount = (state.filters.color !== '全部' ? 1 : 0)
          + (state.filters.season !== '全部' ? 1 : 0)
          + (state.filters.incompleteOnly ? 1 : 0)
          + (state.filters.cooledOnly ? 1 : 0);
        const extraBtn = document.getElementById('toggleExtraFiltersBtn');
        const extraWrap = document.getElementById('extraFiltersWrap');
        if (extraBtn) {
          extraBtn.textContent = extraCount > 0 ? `色/季 · ${extraCount}` : '色/季';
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

      let lastWardrobeRenderKey = '';

      function computeWardrobeRenderKey() {
        const f = state.filters;
        const sel = state.batchMode ? Array.from(state.batchSelectedIds).sort().join(',') : '';
        const itemSig = state.items.map(i =>
          `${i.id}:${i.updatedAt || 0}:${i.wearCount || 0}:${i.inLaundry ? 1 : 0}:${i.location || ''}:${i.muteAlerts ? 1 : 0}:${i.image ? i.image.length : 0}`
        ).join('|');
        return [
          itemSig,
          f.location, f.category, f.silhouette, f.color, f.season,
          f.incompleteOnly ? 1 : 0, f.laundryOnly ? 1 : 0, f.cooledOnly ? 1 : 0,
          f.search, f.sort,
          state.batchMode ? 1 : 0, sel,
          state.extraFiltersOpen ? 1 : 0,
          state.config.imageFitMode || 'cover',
          state.config.idleDays || 60,
          state.config.zeroWearDays || 30
        ].join('§');
      }

      function renderWardrobe(allowCascade = true, force = false) {
        const nextKey = computeWardrobeRenderKey();
        const gridElCheck = document.getElementById('wardrobeGrid');
        if (!force && nextKey === lastWardrobeRenderKey && gridElCheck && gridElCheck.childElementCount > 0) {
          return;
        }
        lastWardrobeRenderKey = nextKey;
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
        const animateCascade = allowCascade && !state.batchMode;
        grid.innerHTML = filtered.map((item, idx) => {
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
            <article class="item-card ${state.batchMode ? 'batch-selectable' : ''} ${isSelected ? 'batch-selected' : ''} ${animateCascade && idx < 10 ? 'cascade-in' : ''}" ${animateCascade && idx < 10 ? `style="--stagger:${idx * 24}ms;"` : ''} data-open-detail="${escapeHtml(item.id)}">
              <div class="item-photo-wrap">
                ${item.image
                  ? `<img class="item-photo" src="${item.image}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" />`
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
      let lastRenderedOutfitsSubTab = null;

      function renderOutfits() {
        const isTemplates = state.outfitsSubTab === 'templates';
        const subChanged = lastRenderedOutfitsSubTab !== null && lastRenderedOutfitsSubTab !== state.outfitsSubTab;
        lastRenderedOutfitsSubTab = state.outfitsSubTab;

        document.getElementById('subOutfitsBtn').classList.toggle('active', isTemplates);
        document.getElementById('subCalendarBtn').classList.toggle('active', !isTemplates);
        syncSegmentedControl(document.getElementById('subCalendarBtn')?.parentElement, true);

        const tplView = document.getElementById('outfitsSubView');
        const calView = document.getElementById('calendarSubView');
        const enterEl = isTemplates ? tplView : calView;
        const exitEl = isTemplates ? calView : tplView;

        [tplView, calView].forEach(v => {
          if (!v) return;
          if (v._subExitTimer) { clearTimeout(v._subExitTimer); v._subExitTimer = null; }
          v.classList.remove('subview-enter-right', 'subview-enter-left', 'subview-exit-left', 'subview-exit-right');
        });

        if (enterEl) enterEl.style.display = 'block';
        if (subChanged && enterEl && exitEl) {
          exitEl.classList.add(isTemplates ? 'subview-exit-left' : 'subview-exit-right');
          void enterEl.offsetWidth;
          enterEl.classList.add(isTemplates ? 'subview-enter-right' : 'subview-enter-left');
          exitEl._subExitTimer = setTimeout(() => {
            exitEl.classList.remove('subview-exit-left', 'subview-exit-right');
            exitEl.style.display = 'none';
            exitEl._subExitTimer = null;
          }, 270);
        } else if (exitEl) {
          exitEl.style.display = 'none';
        }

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

        const adjTemp = getAdjustedTemp(selectedDate);
        const tempOffset = Number(state.config.tempOffset) || 0;
        const warmthEl = document.getElementById('todayWarmthText');
        if (warmthEl) {
          const feel = adjTemp < 8 ? '寒冷 · 羽绒/厚大衣叠穿'
            : (adjTemp < 16 ? '偏冷 · 针织/卫衣 + 外套'
            : (adjTemp < 23 ? '舒适 · 长袖或薄外套'
            : '偏热 · 短袖轻薄单穿'));
          const rainHint = isRainyWeather(dayWeather.weatherCode) ? ' · 有雨避浅色鞋' : '';
          const offHint = tempOffset !== 0 ? ` · 体感校准 ${tempOffset > 0 ? '+' : ''}${tempOffset}°C` : '';
          warmthEl.textContent = feel + rainHint + offHint;
        }
        applyWeatherAtmosphere(dayWeather.weatherCode, effTemp);

        // 2. Zero-Flicker 7-Day Week Strip (Monday-first containing selectedDate)
        const weekDayNames = ['一', '二', '三', '四', '五', '六', '日'];
        const selDow = (selD.getDay() + 6) % 7;
        const monday = new Date(selD.getFullYear(), selD.getMonth(), selD.getDate() - selDow);
        const weekRow = document.getElementById('weekDaysRow');
        if (weekRow) {
          const weekDates = [];
          const wearFlags = [];
          for (let i = 0; i < 7; i++) {
            const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
            const dStr = getLocalDateStr(d);
            const rec = wearMap.get(dStr);
            weekDates.push({ d, dStr });
            wearFlags.push(Boolean(rec && rec.items.length > 0));
          }
          const mondayKey = `${weekDates[0].dStr}|${todayStr}`;
          if (weekRow.dataset.weekKey === mondayKey && weekRow.querySelectorAll('.week-day-btn').length === 7) {
            weekRow.querySelectorAll('.week-day-btn').forEach((btn, idx) => {
              const ds = weekDates[idx].dStr;
              btn.classList.toggle('selected', ds === selectedDate);
              btn.classList.toggle('has-wear', wearFlags[idx]);
              btn.classList.toggle('today', ds === todayStr);
            });
          } else {
            const existingRing = weekRow.querySelector(':scope > .week-flow-ring');
            weekRow.innerHTML = weekDates.map(({ d, dStr }, i) => `
              <button type="button" class="week-day-btn ${dStr === todayStr ? 'today' : ''} ${dStr === selectedDate ? 'selected' : ''} ${wearFlags[i] ? 'has-wear' : ''}" data-cal-date="${dStr}">
                <span class="week-day-lbl">${weekDayNames[i]}</span>
                <span class="week-day-num tabular">${d.getDate()}</span>
                <span class="week-day-dot"></span>
              </button>
            `).join('');
            if (existingRing) weekRow.insertBefore(existingRing, weekRow.firstChild);
            weekRow.dataset.weekKey = mondayKey;
          }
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
            state.dailyDraft.itemIds = buildSmartOutfitIds([], adjTemp, activeScene, isRainyWeather(dayWeather.weatherCode));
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

        const comfortRow = document.getElementById('todayComfortRow');
        if (comfortRow) {
          if (isShowingLogged) {
            const curComfort = state.config.dailyMeta?.[selectedDate]?.comfort || '';
            comfortRow.style.display = 'flex';
            comfortRow.querySelectorAll('[data-comfort]').forEach(b => {
              b.classList.toggle('active', b.dataset.comfort === curComfort);
            });
          } else {
            comfortRow.style.display = 'none';
          }
        }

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
          const nextSvg = buildMinimalistAvatarSvg(activeItems);
          const svgKey = activeItems.map(i => `${i.id}:${i.visualHex || i.color || ''}`).join('|');
          const changedSvg = avatarWrap.dataset.svgKey !== svgKey;
          avatarWrap.dataset.svgKey = svgKey;
          avatarWrap.innerHTML = nextSvg;
          if (changedSvg) {
            avatarWrap.classList.remove('avatar-settle');
            void avatarWrap.offsetWidth;
            avatarWrap.classList.add('avatar-settle');
          }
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
      let lastRenderedWishlistFilter = null;

      function renderWishlist() {
        const wishSubChanged = lastRenderedWishlistFilter !== null && lastRenderedWishlistFilter !== state.wishlistFilter;
        const wishGoingRight = state.wishlistFilter === 'done';
        lastRenderedWishlistFilter = state.wishlistFilter;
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
        if (container) {
          container.classList.remove('subview-enter-right', 'subview-enter-left');
          if (wishSubChanged) {
            void container.offsetWidth;
            container.classList.add(wishGoingRight ? 'subview-enter-right' : 'subview-enter-left');
          }
        }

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
              ? `<span class="pill-ready">冷静已满 · 可决策</span>`
              : `<span class="pill-cool tabular">剩 ${info.remaining} 天</span>`;
          } else if (wish.status === 'dropped') {
            statusBadge = `<span class="pill-dropped">已拔草 · 省 ${formatMoney(wish.price)}</span>`;
          } else {
            statusBadge = `<span class="pill-ready">已入橱</span>`;
          }

          const wishVis = getItemVisualSrc({ ...wish, fit: '', iconType: 'auto' });
          return `
            <article class="wish-card" data-open-wish-detail="${escapeHtml(wish.id)}" style="cursor:pointer;">
              <div class="wish-top">
                <div class="wish-thumb-box">
                  ${wish.image
                    ? `<img src="${wish.image}" alt="${escapeHtml(wish.name)}" loading="lazy" decoding="async" />`
                    : (wishVis.src
                      ? `<img src="${wishVis.src}" alt="${escapeHtml(wish.name)}" style="object-fit:contain; padding:4px;" />`
                      : `<span class="${wDot.cls}" style="width:24px;height:24px;${wDot.style}margin-bottom:4px;"></span><span style="font-size:10px;color:var(--ink-secondary);padding:0 4px;">${escapeHtml(wish.subColor || wish.color)}</span>`)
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
                    <span class="tabular" style="color:var(--ink-muted);">${(wish.addedDate || '').startsWith(new Date().getFullYear() + '-') ? wish.addedDate.slice(5) : wish.addedDate} 加入</span>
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
                  <button class="btn-ghost-sm" data-pair-wish="${escapeHtml(wish.id)}" type="button" style="color:var(--accent-olive); border-color:var(--accent-olive-border); background:var(--accent-olive-soft); font-weight:600;">试穿</button>
                  <button class="btn-ghost-sm" data-edit-wish="${escapeHtml(wish.id)}" type="button">编辑</button>
                  <button class="btn-ghost-sm" data-delete-wish="${escapeHtml(wish.id)}" type="button" style="color:var(--danger);">删除</button>
                </div>
                <div class="outfit-btn-group">
                  ${wish.status === 'cooling' ? `
                    <button class="btn-ghost-sm" data-drop-wish="${escapeHtml(wish.id)}" type="button">拔草</button>
                    <button class="btn-primary-sm" data-buy-wish="${escapeHtml(wish.id)}" type="button">入橱</button>
                  ` : `
                    <button class="btn-ghost-sm" data-reopen-wish="${escapeHtml(wish.id)}" type="button">再种草</button>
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
            const keepAlpha = /^data:image\/(png|webp)/i.test(String(dataUrl || ''));
            if (keepAlpha) {
              ctx.drawImage(img, 0, 0, width, height);
              const webpOut = canvas.toDataURL('image/webp', Math.min(0.82, quality + 0.06));
              if (webpOut.startsWith('data:image/webp')) {
                resolve(webpOut);
                return;
              }
            }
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
        renderWardrobe(false, true);
        renderOutfits();
        renderWishlist();
        renderInsights();
        renderBackupTab();
        updateHeaderControls();
        requestAnimationFrame(() => syncAllSegmentedControls(true));
      }

/* ======================================================================
         21. Event Bindings
         ====================================================================== */
      const SWIPE_TAB_ORDER = ['wardrobe', 'wishlist', 'outfits', 'insights', 'backup'];
      const SWIPE_RING = [
        { tab: 'wardrobe' },
        { tab: 'wishlist', sub: 'cooling' },
        { tab: 'wishlist', sub: 'done' },
        { tab: 'outfits', sub: 'calendar' },
        { tab: 'outfits', sub: 'templates' },
        { tab: 'insights' },
        { tab: 'backup' }
      ];

      function getCurrentSwipeRingIdx() {
        if (state.activeTab === 'wardrobe') return 0;
        if (state.activeTab === 'wishlist') return state.wishlistFilter === 'done' ? 2 : 1;
        if (state.activeTab === 'outfits') return state.outfitsSubTab === 'templates' ? 4 : 3;
        if (state.activeTab === 'insights') return 5;
        return 6;
      }

      function switchToTab(tab, scrollTop = true, animateFlow = true, explicitDir = 0) {
        if (!SWIPE_TAB_ORDER.includes(tab)) return;
        if (tab === state.activeTab) {
          if (scrollTop && window.scrollY > 12) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          return;
        }
        // Reset subview trackers when entering from another tab to avoid double-animation
        if (tab === 'outfits') lastRenderedOutfitsSubTab = state.outfitsSubTab;
        if (tab === 'wishlist') lastRenderedWishlistFilter = state.wishlistFilter;

        activateTabUI(tab, scrollTop, animateFlow, explicitDir);
        if (tab === 'wardrobe') {
          const gridNow = document.getElementById('wardrobeGrid');
          if (gridNow && gridNow.childElementCount > 0 && computeWardrobeRenderKey() !== lastWardrobeRenderKey) {
            setTimeout(() => renderWardrobe(false), 180);
          } else {
            renderWardrobe(false);
          }
        }
        else if (tab === 'backup') renderBackupTab();
        else if (tab === 'insights') renderInsights();
        else if (tab === 'outfits') renderOutfits();
        else if (tab === 'wishlist') renderWishlist();
        scheduleUiStateSave();
      }

      function navigateSwipeRing(step) {
        const curIdx = getCurrentSwipeRingIdx();
        const nextIdx = (curIdx + step + SWIPE_RING.length) % SWIPE_RING.length;
        const curStop = SWIPE_RING[curIdx];
        const nextStop = SWIPE_RING[nextIdx];

        if (nextStop.tab === curStop.tab) {
          if (nextStop.tab === 'wishlist') {
            state.wishlistFilter = nextStop.sub;
            renderWishlist();
            scheduleUiStateSave();
          } else if (nextStop.tab === 'outfits') {
            state.outfitsSubTab = nextStop.sub;
            renderOutfits();
            scheduleUiStateSave();
          }
          return;
        }

        if (nextStop.tab === 'wishlist' && nextStop.sub) {
          state.wishlistFilter = nextStop.sub;
        } else if (nextStop.tab === 'outfits' && nextStop.sub) {
          state.outfitsSubTab = nextStop.sub;
        }
        switchToTab(nextStop.tab, false, true, step);
      }

      function initTabSwipeNavigation() {
        const mainEl = document.querySelector('.main-content');
        if (!mainEl) return;

        const isInsideHorizontalScroller = (node) => {
          let cur = node;
          while (cur && cur !== mainEl && cur !== document.body) {
            if (cur.matches && cur.matches('input, textarea, select, canvas, .filter-scroll, .quick-bar-scroll, .week-days-row, .dna-wall, .temp-timeline, .modal-backdrop')) {
              return true;
            }
            if (cur.scrollWidth > cur.clientWidth + 6) {
              const style = window.getComputedStyle(cur);
              if (style.overflowX === 'auto' || style.overflowX === 'scroll') return true;
            }
            cur = cur.parentElement;
          }
          return false;
        };

        let startX = 0;
        let startY = 0;
        let startTime = 0;
        let dx = 0;
        let lockState = null; // null | 'horizontal' | 'vertical'
        let activePanel = null;

        mainEl.addEventListener('touchstart', (e) => {
          if (e.touches.length !== 1) return;
          if (document.querySelector('.modal-backdrop.open')) return;
          const t = e.touches[0];
          if (t.clientX < 22 || t.clientX > window.innerWidth - 22) {
            lockState = 'vertical';
            return;
          }
          if (isInsideHorizontalScroller(e.target)) {
            lockState = 'vertical';
            return;
          }
          startX = t.clientX;
          startY = t.clientY;
          startTime = performance.now();
          dx = 0;
          lockState = null;
          activePanel = document.getElementById(`tab-${state.activeTab}`);
        }, { passive: true });

        mainEl.addEventListener('touchmove', (e) => {
          if (e.touches.length !== 1 || lockState === 'vertical' || !activePanel) return;
          const t = e.touches[0];
          const curDx = t.clientX - startX;
          const curDy = t.clientY - startY;

          if (lockState === null) {
            if (Math.abs(curDy) > 12 && Math.abs(curDy) >= Math.abs(curDx)) {
              lockState = 'vertical';
              return;
            }
            if (Math.abs(curDx) > 16 && Math.abs(curDx) > Math.abs(curDy) * 1.35) {
              lockState = 'horizontal';
            } else {
              return;
            }
          }

          if (lockState === 'horizontal') {
            if (e.cancelable) e.preventDefault();
            dx = curDx;
            const offset = curDx * 0.22;
            activePanel.style.transition = 'none';
            activePanel.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0)`;
          }
        }, { passive: false });

        const finishSwipe = () => {
          if (lockState !== 'horizontal' || !activePanel) {
            lockState = null;
            activePanel = null;
            return;
          }
          const panel = activePanel;
          const elapsed = Math.max(16, performance.now() - startTime);
          const velocity = dx / elapsed;
          let step = 0;

          if (dx < -54 || (dx < -28 && velocity < -0.35)) {
            step = 1; // Swipe left -> advance right along ring (including 我的 -> 衣橱)
          } else if (dx > 54 || (dx > 28 && velocity > 0.35)) {
            step = -1; // Swipe right -> move left along ring (including 衣橱 -> 我的)
          }

          panel.style.transition = '';
          panel.style.transform = '';
          lockState = null;
          activePanel = null;

          if (step !== 0) {
            navigateSwipeRing(step);
          } else {
            panel.style.transition = 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)';
            panel.style.transform = 'translate3d(0, 0, 0)';
            setTimeout(() => {
              panel.style.transition = '';
              panel.style.transform = '';
            }, 340);
          }
        };

        mainEl.addEventListener('touchend', finishSwipe, { passive: true });
        mainEl.addEventListener('touchcancel', finishSwipe, { passive: true });
      }

      function bindNavAndHeaderEvents() {
        document.querySelectorAll('.nav-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            if (tab === 'wishlist') {
              const needResetSub = state.wishlistFilter !== 'cooling';
              state.wishlistFilter = 'cooling';
              if (tab === state.activeTab) {
                if (needResetSub) { renderWishlist(); scheduleUiStateSave(); }
                if (window.scrollY > 12) window.scrollTo({ top: 0, behavior: 'smooth' });
                return;
              }
            } else if (tab === 'outfits') {
              const needResetSub = state.outfitsSubTab !== 'calendar';
              state.outfitsSubTab = 'calendar';
              if (tab === state.activeTab) {
                if (needResetSub) { renderOutfits(); scheduleUiStateSave(); }
                if (window.scrollY > 12) window.scrollTo({ top: 0, behavior: 'smooth' });
                return;
              }
            }
            switchToTab(tab, true, true);
          });
        });

        document.getElementById('headerSyncBtn').addEventListener('click', () => {
          if (!isGithubSyncConfigured(state.syncConfig)) {
            switchToTab('backup', true, true);
            const ghDetails = document.getElementById('cloudSyncDetails');
            if (ghDetails) ghDetails.open = true;
            setTimeout(() => document.getElementById('cloudSyncCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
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

        document.getElementById('themeCycleBtn').addEventListener('click', async (e) => {
          const order = ['system', 'light', 'dark'];
          const next = order[(order.indexOf(state.config.theme || 'system') + 1) % order.length];
          state.config.theme = next;
          const iconWrap = document.getElementById('themeCycleIcon');
          if (iconWrap) {
            iconWrap.classList.remove('theme-icon-spin');
            void iconWrap.offsetWidth;
            iconWrap.classList.add('theme-icon-spin');
          }
          transitionThemeChange(() => {
            applyTheme();
            requestAnimationFrame(() => syncAllSegmentedControls(false));
          }, e);
          await db.put('settings', state.config);
          markLocalDirty();
          const labels = { system: '外观已设为跟随系统', light: '已切换为浅色纸感模式', dark: '已切换为深色暖炭模式' };
          showToast(labels[next]);
        });

        const appDetEl = document.getElementById('appearanceDetails');
        if (appDetEl) {
          appDetEl.addEventListener('toggle', () => {
            if (appDetEl.open) requestAnimationFrame(() => syncAllSegmentedControls(false));
          });
        }
        document.querySelectorAll('[data-set-theme]').forEach(btn => {
          btn.addEventListener('click', async (e) => {
            state.config.theme = btn.dataset.setTheme;
            transitionThemeChange(() => {
              applyTheme();
              requestAnimationFrame(() => syncAllSegmentedControls(false));
            }, e);
            await db.put('settings', state.config);
            markLocalDirty();
          });
        });
        const palGridEl = document.getElementById('palettePickerGrid');
        if (palGridEl) {
          palGridEl.addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-set-palette]');
            if (!btn) return;
            state.config.palette = btn.dataset.setPalette;
            transitionThemeChange(() => {
              applyTheme();
            }, e);
            await db.put('settings', state.config);
            markLocalDirty();
            const palMeta = PALETTES.find(x => x.key === state.config.palette);
            showToast(`已切换配色：${palMeta ? palMeta.label : state.config.palette}`);
          });
        }
        const atmChkEl = document.getElementById('settingWeatherAtmosphere');
        if (atmChkEl) {
          atmChkEl.addEventListener('change', async (e) => {
            state.config.weatherAtmosphere = Boolean(e.target.checked);
            await db.put('settings', state.config);
            markLocalDirty();
            applyTheme();
            if (state.config.weatherAtmosphere) {
              const dw = getWeatherForDate(state.calendar.selectedDate);
              applyWeatherAtmosphere(dw.weatherCode, getEffectiveTemp(state.calendar.selectedDate));
            } else {
              document.documentElement.removeAttribute('data-atmosphere');
            }
            showToast(state.config.weatherAtmosphere ? '已开启天气微光氛围渲染' : '已关闭天气微光氛围渲染');
          });
        }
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
        document.getElementById('replayOnboardingBtn')?.addEventListener('click', () => {
          if (typeof startOnboardingTour === 'function') startOnboardingTour(true);
        });
        document.getElementById('cpwHelpBtn')?.addEventListener('click', () => {
          showDialog({
            title: '什么是 CPW？',
            message: 'CPW（Cost Per Wear）= 单次穿着成本，计算公式为「购入价 ÷ 穿着次数」。一件衣服穿得越频繁，CPW 越低，帮你分辨真正高频耐穿的长期主义好衣，而不是只看买时的低价。',
            buttons: [{ label: '明白了', variant: 'btn-olive' }]
          });
        });
        document.getElementById('todayComfortRow')?.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-comfort]');
          if (!btn) return;
          recordDailyThermalFeedback(btn.dataset.comfort);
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
          renderDetailModal(id, card);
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
          syncTripPackHeaderTitle();
          const resBox = document.getElementById('tripCityResults');
          if (resBox) { resBox.style.display = 'none'; resBox.innerHTML = ''; }
          generateTripCapsule(false);
          openModal('tripPackModal');
        });
        document.getElementById('tripCitySearchBtn').addEventListener('click', () => {
          searchTripCities(document.getElementById('tripCityInput').value);
        });
        document.getElementById('tripCityInput').addEventListener('input', (e) => {
          syncTripPackHeaderTitle(e.target.value);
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
        document.getElementById('downloadPosterBtn').addEventListener('click', async () => {
          const canvas = document.getElementById('ootdPosterCanvas');
          if (!canvas) return;
          if (typeof posterRenderPromise !== 'undefined') await posterRenderPromise;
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
          if (row) renderDetailModal(row.dataset.openDetail, row);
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
        document.getElementById('outfitNameInput').addEventListener('input', () => syncOutfitFormHeaderTitle());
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
            return;
          }
          const card = e.target.closest('[data-open-wish-detail]');
          if (card) {
            renderWishDetailModal(card.dataset.openWishDetail, card);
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
          if (row) renderDetailModal(row.dataset.openDetail, row);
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

      function animateLiquidIndicator(indicatorEl, targetLeft, targetWidth, animate = true, isCircle = false) {
        if (!indicatorEl || !isFinite(targetLeft) || !isFinite(targetWidth) || targetWidth <= 0) return;
        const prev = flowStateMap.get(indicatorEl);

        // Read live GPU transform X without forcing layout if an animation is in flight
        let startLeft = prev ? prev.left : targetLeft;
        if (prev && prev.anim && prev.anim.playState === 'running') {
          try {
            const mat = new DOMMatrixReadOnly(window.getComputedStyle(indicatorEl).transform);
            if (isFinite(mat.m41)) startLeft = mat.m41;
          } catch {}
          prev.anim.cancel();
        }

        indicatorEl.style.left = '0px';
        indicatorEl.style.width = `${targetWidth}px`;
        const moved = Math.abs(targetLeft - startLeft) > 1.5;

        if (!animate || !prev || !moved || typeof indicatorEl.animate !== 'function') {
          indicatorEl.style.transform = `translate3d(${targetLeft.toFixed(1)}px, 0, 0) scale(1, 1)`;
          flowStateMap.set(indicatorEl, { left: targetLeft, width: targetWidth, anim: null });
          return;
        }

        const goingRight = targetLeft >= startLeft;
        const dist = Math.abs(targetLeft - startLeft);
        // Pure GPU liquid stretch-and-settle (zero Layout/Paint reflows!)
        const stretchX = isCircle
          ? Math.min(1.36, 1 + dist * 0.0024)
          : Math.min(1.72, 1 + Math.min(dist / Math.max(24, targetWidth), 1.8) * 0.38);
        const squashY = isCircle ? 0.90 : 1;
        const midX = startLeft + (targetLeft - startLeft) * 0.44;
        const overshoot = goingRight ? Math.min(3.5, dist * 0.032) : -Math.min(3.5, dist * 0.032);
        const settleX = Math.max(0, targetLeft + overshoot);
        const duration = Math.min(400, Math.max(250, 220 + dist * 0.40));

        const anim = indicatorEl.animate([
          { transform: `translate3d(${startLeft.toFixed(1)}px, 0, 0) scale(1, 1)`, offset: 0 },
          { transform: `translate3d(${midX.toFixed(1)}px, 0, 0) scale(${stretchX.toFixed(3)}, ${squashY})`, offset: 0.36, easing: 'cubic-bezier(0.32, 0, 0.2, 1)' },
          { transform: `translate3d(${settleX.toFixed(1)}px, 0, 0) scale(0.96, ${isCircle ? 1.03 : 1})`, offset: 0.78, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          { transform: `translate3d(${targetLeft.toFixed(1)}px, 0, 0) scale(1, 1)`, offset: 1 }
        ], {
          duration,
          easing: 'ease-out',
          fill: 'forwards'
        });

        anim.onfinish = () => {
          indicatorEl.style.transform = `translate3d(${targetLeft.toFixed(1)}px, 0, 0) scale(1, 1)`;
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
        animateLiquidIndicator(bar, targetLeft, barW, animate, false);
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
        animateLiquidIndicator(thumb, activeBtn.offsetLeft, activeBtn.offsetWidth, animate && !isFirstCreate, false);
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
        animateLiquidIndicator(ring, targetLeft, ringW, animate && !isFirstCreate, true);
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

      function activateTabUI(tab, scrollTop = false, animateFlow = true, explicitDir = 0) {
        const validTabs = ['wardrobe', 'wishlist', 'outfits', 'insights', 'backup'];
        const target = validTabs.includes(tab) ? tab : 'outfits';
        const prevTab = state.activeTab;
        const prevIdx = TAB_ORDER_MAP[prevTab] ?? 2;
        const nextIdx = TAB_ORDER_MAP[target] ?? 2;
        const goingForward = explicitDir !== 0 ? (explicitDir > 0) : (nextIdx > prevIdx);
        const changed = prevTab !== target;
        state.activeTab = target;

        document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === target));
        const prevScrollY = window.scrollY || 0;
        const prevPanel = changed ? document.getElementById(`tab-${prevTab}`) : null;
        document.querySelectorAll('.tab-panel').forEach(p => {
          const isTarget = p.id === `tab-${target}`;
          p.classList.remove('slide-from-right', 'slide-from-left', 'exiting-left', 'exiting-right');
          p.style.top = '';
          if (p._exitTimer) { clearTimeout(p._exitTimer); p._exitTimer = null; }
          p.classList.toggle('active', isTarget);
          if (isTarget && changed && animateFlow) {
            void p.offsetWidth;
            p.classList.add(goingForward ? 'slide-from-right' : 'slide-from-left');
          }
        });
        if (prevPanel && changed && animateFlow) {
          const exitCls = goingForward ? 'exiting-left' : 'exiting-right';
          prevPanel.style.top = scrollTop ? `${14 - prevScrollY}px` : '14px';
          prevPanel.classList.add(exitCls);
          prevPanel._exitTimer = setTimeout(() => {
            prevPanel.classList.remove('exiting-left', 'exiting-right');
            prevPanel.style.top = '';
            prevPanel._exitTimer = null;
          }, 270);
        }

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
        initModalSwipeGestures();
        initTabSwipeNavigation();
        bindEvents();
        if (typeof bindOnboardingEvents === 'function') bindOnboardingEvents();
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
        setTimeout(() => {
          if (typeof startOnboardingTour === 'function') startOnboardingTour(false);
        }, 560);
      }

      boot();
