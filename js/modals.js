/* 衣匣 Wardrobe v3.1 — 模块 5/7：弹窗物理动效、下滑关闭手势与单品/搭配/愿望单表单 */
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

      function syncModalShellDepth() {
        const shell = document.querySelector('.app-shell');
        if (!shell) return;
        const hasOpen = Boolean(document.querySelector('.modal-backdrop.open'));
        shell.classList.toggle('modal-depth', hasOpen);
      }

      function openModal(id, originEl = null) {
        const el = document.getElementById(id);
        if (!el) return;
        const sheet = el.querySelector('.modal-sheet');
        const isMobileTopSheet = Boolean(sheet && sheet.classList.contains('top-sheet') && window.innerWidth < 768);
        el._originEl = (!isMobileTopSheet && originEl && originEl.getBoundingClientRect) ? originEl : null;

        if (sheet) {
          if (el._closeTimer) { clearTimeout(el._closeTimer); el._closeTimer = null; }
          sheet.style.transition = '';
          sheet.style.transform = '';
          sheet.style.opacity = '';
          const bodyEl = sheet.querySelector('.modal-body');
          if (bodyEl) bodyEl.scrollTop = 0;
        }

        const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (sheet && el._originEl && !reduceMotion) {
          const origRect = el._originEl.getBoundingClientRect();
          if (origRect.width > 0 && origRect.height > 0) {
            el.classList.add('open');
            document.body.style.overflow = 'hidden';
            syncModalShellDepth();

            const targetRect = sheet.getBoundingClientRect();
            if (targetRect.width > 0 && targetRect.height > 0) {
              const dx = (origRect.left + origRect.width / 2) - (targetRect.left + targetRect.width / 2);
              const dy = (origRect.top + origRect.height / 2) - (targetRect.top + targetRect.height / 2);
              const sx = Math.max(0.32, Math.min(0.86, origRect.width / targetRect.width));
              const sy = Math.max(0.26, Math.min(0.86, origRect.height / targetRect.height));
              sheet.style.transition = 'none';
              sheet.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
              sheet.style.opacity = '0.3';
              void sheet.offsetWidth;
              sheet.style.transition = 'transform 0.44s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s cubic-bezier(0.22, 1, 0.36, 1)';
              sheet.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
              sheet.style.opacity = '1';
              el._closeTimer = setTimeout(() => {
                sheet.style.transition = '';
                sheet.style.transform = '';
                sheet.style.opacity = '';
              }, 460);
              return;
            }
          }
        }

        el.classList.add('open');
        document.body.style.overflow = 'hidden';
        syncModalShellDepth();
      }

      function closeModal(id) {
        const el = document.getElementById(id);
        if (!el) return;
        const sheet = el.querySelector('.modal-sheet');
        const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (sheet && el._originEl && document.body.contains(el._originEl) && !reduceMotion && el.classList.contains('open')) {
          const origRect = el._originEl.getBoundingClientRect();
          const targetRect = sheet.getBoundingClientRect();
          if (origRect.width > 0 && origRect.height > 0 && targetRect.width > 0 && targetRect.height > 0) {
            const dx = (origRect.left + origRect.width / 2) - (targetRect.left + targetRect.width / 2);
            const dy = (origRect.top + origRect.height / 2) - (targetRect.top + targetRect.height / 2);
            const sx = Math.max(0.32, Math.min(0.86, origRect.width / targetRect.width));
            const sy = Math.max(0.26, Math.min(0.86, origRect.height / targetRect.height));
            sheet.style.transition = 'transform 0.32s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.26s ease';
            sheet.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
            sheet.style.opacity = '0';
            if (el._closeTimer) clearTimeout(el._closeTimer);
            el._closeTimer = setTimeout(() => {
              sheet.style.transition = '';
              sheet.style.transform = '';
              sheet.style.opacity = '';
            }, 340);
          }
        }

        el.classList.remove('open');
        el._originEl = null;
        if (id === 'itemFormModal' || id === 'wishFormModal' || id === 'outfitFormModal') {
          clearPersistedFormDraft();
        }
        if (!document.querySelector('.modal-backdrop.open')) {
          document.body.style.overflow = '';
        }
        syncModalShellDepth();
      }

      let activeSheetDrag = null;

      function initModalSwipeGestures() {
        // Single global pointer listener shared across all modal sheets (replaces 14x3 per-modal listeners)
        window.addEventListener('pointermove', (e) => {
          if (activeSheetDrag) activeSheetDrag.moveDrag(e.clientY);
        }, { passive: true });
        window.addEventListener('pointerup', () => {
          if (activeSheetDrag) activeSheetDrag.endDrag();
        }, { passive: true });
        window.addEventListener('pointercancel', () => {
          if (activeSheetDrag) activeSheetDrag.endDrag();
        }, { passive: true });

        document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
          const sheet = backdrop.querySelector('.modal-sheet');
          const header = sheet ? sheet.querySelector('.modal-header') : null;
          const bodyEl = sheet ? sheet.querySelector('.modal-body') : null;
          const footerEl = sheet ? sheet.querySelector('.modal-footer') : null;
          if (!sheet || !header) return;

          const isTopSheet = () => sheet.classList.contains('top-sheet') && window.innerWidth < 768;
          const isCanvasModal = backdrop.id === 'sketchStudioModal' || backdrop.id === 'eyedropperModal';

          if (!sheet.querySelector('.sheet-grabber')) {
            const grabber = document.createElement('div');
            grabber.className = 'sheet-grabber';
            sheet.insertBefore(grabber, sheet.firstChild);
          }

          let bottomZone = sheet.querySelector('.sheet-grabber-bottom-zone');
          if (sheet.classList.contains('top-sheet') && !bottomZone) {
            bottomZone = document.createElement('div');
            bottomZone.className = 'sheet-grabber-bottom-zone';
            bottomZone.innerHTML = '<div class="sheet-grabber-bottom"></div>';
            sheet.appendChild(bottomZone);
          }

          let startY = 0;
          let startTime = 0;
          let deltaY = 0;
          let dragging = false;

          const moveDrag = (clientY) => {
            if (!dragging) return;
            const raw = clientY - startY;
            if (isTopSheet()) {
              deltaY = raw < 0 ? raw : raw * 0.14;
              sheet.style.transform = `translate3d(0, ${deltaY.toFixed(1)}px, 0)`;
              if (deltaY < 0) {
                const fade = Math.max(0.22, 1 - Math.abs(deltaY) / 340);
                backdrop.style.background = `rgba(24, 24, 22, ${(0.40 * fade).toFixed(3)})`;
              }
            } else {
              deltaY = raw > 0 ? raw : raw * 0.16;
              sheet.style.transform = `translate3d(0, ${deltaY.toFixed(1)}px, 0)`;
              if (deltaY > 0) {
                const fade = Math.max(0.25, 1 - deltaY / 380);
                backdrop.style.background = `rgba(24, 24, 22, ${(0.40 * fade).toFixed(3)})`;
              }
            }
          };

          const endDrag = () => {
            if (!dragging) return;
            dragging = false;
            if (activeSheetDrag && activeSheetDrag.backdrop === backdrop) {
              activeSheetDrag = null;
            }
            sheet.classList.remove('dragging');
            backdrop.style.background = '';
            const elapsed = Math.max(16, performance.now() - startTime);
            const velocity = deltaY / elapsed;

            const shouldDismiss = isTopSheet()
              ? (deltaY < -64 || (deltaY < -28 && velocity < -0.42))
              : (deltaY > 82 || (deltaY > 36 && velocity > 0.5));

            if (shouldDismiss) {
              sheet.style.transform = '';
              closeModal(backdrop.id);
            } else {
              sheet.style.transition = 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1)';
              sheet.style.transform = 'translate3d(0, 0, 0)';
              setTimeout(() => {
                sheet.style.transition = '';
                sheet.style.transform = '';
              }, 380);
            }
          };

          const startDrag = (clientY, target) => {
            if (target && target.closest('button, input, select, textarea, a, label')) return;
            startY = clientY;
            startTime = performance.now();
            deltaY = 0;
            dragging = true;
            activeSheetDrag = { backdrop, moveDrag, endDrag };
            sheet.classList.add('dragging');
          };

          const topGrab = sheet.querySelector('.sheet-grabber');
          const handles = sheet.classList.contains('top-sheet')
            ? [bottomZone, footerEl, header, topGrab].filter(Boolean)
            : [header, topGrab].filter(Boolean);

          handles.forEach(handle => {
            if (handle === bottomZone || handle === topGrab || handle === header) {
              handle.style.touchAction = 'none';
            }
            handle.addEventListener('pointerdown', (e) => {
              if (e.button && e.button !== 0) return;
              if (window.innerWidth >= 768) return;
              startDrag(e.clientY, e.target);
            });
          });

          if (bodyEl && !isCanvasModal) {
            let touchStartY = 0;
            let bodyDragging = false;
            bodyEl.addEventListener('touchstart', (e) => {
              if (e.touches.length !== 1 || window.innerWidth >= 768) return;
              touchStartY = e.touches[0].clientY;
              bodyDragging = false;
            }, { passive: true });
            bodyEl.addEventListener('touchmove', (e) => {
              if (e.touches.length !== 1 || window.innerWidth >= 768) return;
              const dy = e.touches[0].clientY - touchStartY;
              if (isTopSheet()) {
                const atBottom = bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 3;
                if (!bodyDragging && atBottom && dy < -10) {
                  bodyDragging = true;
                  startDrag(e.touches[0].clientY, null);
                } else if (bodyDragging) {
                  moveDrag(e.touches[0].clientY);
                }
              } else {
                if (!bodyDragging && bodyEl.scrollTop <= 0 && dy > 10) {
                  bodyDragging = true;
                  startDrag(e.touches[0].clientY, null);
                } else if (bodyDragging) {
                  moveDrag(e.touches[0].clientY);
                }
              }
            }, { passive: true });
            bodyEl.addEventListener('touchend', () => {
              if (bodyDragging) { bodyDragging = false; endDrag(); }
            }, { passive: true });
            bodyEl.addEventListener('touchcancel', () => {
              if (bodyDragging) { bodyDragging = false; endDrag(); }
            }, { passive: true });
          }
        });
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
          wearsSinceWash: existing ? (Number(existing.wearsSinceWash) || 0) : 0,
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

      /* ---------- Auto Color Extraction & 13-Family Classification (v24 Flood-Fill) ---------- */
      function classifyRgbToColorFamily(r, g, b) {
        const { h, s, l, chroma } = rgbToHsl(r, g, b);
        // Dark tones (preserve deep navy & forest green before collapsing to black)
        if (l < 0.16) {
          if (h >= 190 && h <= 258 && (s > 0.22 || b - r > 10) && chroma >= 10) return '蓝色';
          if (h >= 85 && h <= 175 && (s > 0.22 || g - r > 8) && chroma >= 10) return '绿色';
          if (h >= 15 && h <= 45 && s > 0.25 && r - b > 10) return '棕/咖';
          return '黑色';
        }
        // Achromatic / near-neutral tones
        if (chroma < 14 || s < 0.095) {
          if (l < 0.25) return '黑色';
          if (l > 0.85) return '白色';
          if (r > b + 6 && l > 0.62) return '米/卡其';
          return '灰色';
        }
        // Warm low-saturation neutrals (beige / khaki / brown)
        if (h >= 15 && h <= 56 && s < 0.34) {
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
              const totalPx = size * size;

              // Step 1: Collect outer 2px border pixels and find dominant border cluster (ignores corner logos)
              const borderBins = new Map();
              const borderIdxList = [];
              for (let y = 0; y < size; y++) {
                for (let x = 0; x < size; x++) {
                  if (x >= 2 && x < size - 2 && y >= 2 && y < size - 2) continue;
                  const p = y * size + x;
                  const idx = p * 4;
                  if (data[idx + 3] < 128) continue;
                  borderIdxList.push(p);
                  const r = data[idx], g = data[idx + 1], b = data[idx + 2];
                  const key = `${r >> 5}_${g >> 5}_${b >> 5}`;
                  const cur = borderBins.get(key) || { cnt: 0, r: 0, g: 0, b: 0 };
                  cur.cnt++; cur.r += r; cur.g += g; cur.b += b;
                  borderBins.set(key, cur);
                }
              }

              // Step 2: Border-connected BFS flood-fill to cleanly peel studio white/gray/gradient backgrounds
              const bgMask = new Uint8Array(totalPx);
              const sortedBorder = Array.from(borderBins.values()).sort((a, b) => b.cnt - a.cnt);
              if (sortedBorder.length > 0 && borderIdxList.length > 0 && sortedBorder[0].cnt / borderIdxList.length >= 0.28) {
                const bgRefs = sortedBorder.slice(0, 2)
                  .filter(b => b.cnt / borderIdxList.length >= 0.16)
                  .map(b => [b.r / b.cnt, b.g / b.cnt, b.b / b.cnt]);

                const nearBgRef = (r, g, b, tol) => bgRefs.some(ref =>
                  Math.hypot(r - ref[0], g - ref[1], b - ref[2]) < tol
                );

                const queue = new Int32Array(totalPx);
                let qHead = 0, qTail = 0;
                for (const p of borderIdxList) {
                  const idx = p * 4;
                  if (nearBgRef(data[idx], data[idx + 1], data[idx + 2], 42)) {
                    bgMask[p] = 1;
                    queue[qTail++] = p;
                  }
                }

                const dirs = [-1, 1, -size, size];
                while (qHead < qTail) {
                  const cur = queue[qHead++];
                  const cx = cur % size;
                  const cy = (cur - cx) / size;
                  const cIdx = cur * 4;
                  const cr = data[cIdx], cg = data[cIdx + 1], cb = data[cIdx + 2];

                  for (let d = 0; d < 4; d++) {
                    const nxt = cur + dirs[d];
                    if (nxt < 0 || nxt >= totalPx || bgMask[nxt]) continue;
                    const nx = nxt % size;
                    const ny = (nxt - nx) / size;
                    if (Math.abs(nx - cx) + Math.abs(ny - cy) !== 1) continue;
                    const nIdx = nxt * 4;
                    if (data[nIdx + 3] < 128) {
                      bgMask[nxt] = 1;
                      queue[qTail++] = nxt;
                      continue;
                    }
                    const nr = data[nIdx], ng = data[nIdx + 1], nb = data[nIdx + 2];
                    const stepDist = Math.hypot(nr - cr, ng - cg, nb - cb);
                    if (stepDist < 22 && nearBgRef(nr, ng, nb, 54)) {
                      bgMask[nxt] = 1;
                      queue[qTail++] = nxt;
                    }
                  }
                }
              }

              // Step 3: Sample foreground garment pixels with center weighting + chromatic foreground salience
              const bins = new Map();
              let totalWeight = 0;
              let chromaticWeight = 0;

              const collect = (useMask) => {
                bins.clear();
                totalWeight = 0;
                chromaticWeight = 0;
                for (let y = 6; y < size - 6; y++) {
                  for (let x = 6; x < size - 6; x++) {
                    const p = y * size + x;
                    if (useMask && bgMask[p]) continue;
                    const idx = p * 4;
                    if (data[idx + 3] < 180) continue;
                    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
                    const distCenter = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
                    const weight = 1.8 - Math.min(1, distCenter) * 0.9;
                    const maxC = Math.max(r, g, b);
                    const minC = Math.min(r, g, b);
                    const chroma = maxC - minC;
                    const isChromatic = chroma >= 16;
                    totalWeight += weight;
                    if (isChromatic) chromaticWeight += weight;

                    const key = `${r >> 4}_${g >> 4}_${b >> 4}`;
                    const cur = bins.get(key) || { w: 0, r: 0, g: 0, b: 0, chromaSum: 0 };
                    cur.w += weight;
                    cur.r += r * weight;
                    cur.g += g * weight;
                    cur.b += b * weight;
                    cur.chromaSum += chroma * weight;
                    bins.set(key, cur);
                  }
                }
              };

              collect(true);
              // If flood-fill ate >92% of pixels (e.g. pure white shirt on pure white background), fallback to inner core
              if (bins.size === 0 || totalWeight < 140) collect(false);
              if (bins.size === 0) { resolve(null); return; }

              // If a substantial chromatic garment exists (>=16% of foreground), suppress leftover white/light-gray backdrop glare
              const hasChromaticGarment = totalWeight > 0 && (chromaticWeight / totalWeight) >= 0.16;
              const scored = Array.from(bins.values()).map(b => {
                const br = b.r / b.w, bg2 = b.g / b.w, bb = b.b / b.w;
                const avgChroma = b.chromaSum / b.w;
                const lum = (br * 0.299 + bg2 * 0.587 + bb * 0.114) / 255;
                let score = b.w;
                if (hasChromaticGarment) {
                  if (avgChroma < 15 && lum > 0.72) {
                    score *= 0.22; // Demote residual white/light-gray studio glare
                  } else if (avgChroma >= 16) {
                    score *= (1.25 + Math.min(1.1, avgChroma / 65)); // Boost true garment hue
                  }
                }
                return { ...b, br, bg2, bb, score };
              }).sort((a, b) => b.score - a.score);

              // Merge winning bin with immediate neighboring bins for smooth natural average
              const top = scored[0];
              let wSum = 0, rSum = 0, gSum = 0, bSum = 0;
              for (const b of scored) {
                if (Math.hypot(b.br - top.br, b.bg2 - top.bg2, b.bb - top.bb) < 34) {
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
         17. Compact One-Hand Top-Sheet Drawers (Item Detail & Wishlist Detail)
         ====================================================================== */
      function renderDetailModal(itemId, originEl = null) {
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
        const wearsSinceWash = Number(item.wearsSinceWash) || 0;
        const cpwColor = !hasPrice(item)
          ? 'var(--accent-earth)'
          : (Number(item.price) === 0 ? 'var(--ink-secondary)' : (item.wearCount > 0 ? 'var(--accent-olive)' : 'var(--accent-earth)'));

        document.getElementById('detailItemName').textContent = item.name;
        document.getElementById('detailModalBody').innerHTML = `
          <div id="detailHeroBox" class="detail-hero compact-hero ${state.detailFitCover ? 'cover' : ''}" style="cursor:pointer;">
            ${item.image
              ? `<img src="${item.image}" alt="${escapeHtml(item.name)}" /><span class="detail-fit-hint">点图切比例</span>`
              : renderNoPhotoCard(item)
            }
          </div>

          <div class="detail-tags-line">
            <span class="mini-tag" style="color:var(--ink); font-weight:600;">${escapeHtml(item.category)}</span>
            <span class="detail-color-inline">
              <span class="${dDot.cls}" style="${dDot.style}"></span>${escapeHtml(formatColorFull(item))}
            </span>
            ${item.size ? `<span class="mini-tag">${escapeHtml(item.size)}</span>` : ''}
            ${fitStr ? `<span class="mini-tag">${escapeHtml(fitStr)}</span>` : ''}
            ${seasonStr ? `<span class="mini-tag olive">${escapeHtml(seasonStr)}</span>` : ''}
            ${isRemote ? `<span class="mini-tag earth">异地存放</span>` : ''}
            ${item.inLaundry ? `<span class="mini-tag olive">清洗中</span>` : ''}
            ${item.muteAlerts ? `<span class="mini-tag">已封存</span>` : ''}
            ${idle.isIdle ? `<span class="pill-alert tabular">${idle.label}</span>` : ''}
          </div>

          <!-- Primary 1-Row 3-KPI Grid (总价 / 次数 / CPW — 一屏直达，单手友好) -->
          <div class="detail-stat-grid compact-stat-row">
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
              <div class="detail-stat-v tabular" style="color:${cpwColor};">${formatCpwLabel(item)}</div>
            </div>
          </div>

          <!-- Scrollable Secondary Details (below the primary fold, keeps sheet height fixed & compact) -->
          <div class="detail-more-divider"><span>下拉查看更多档案与管理</span></div>

          <div class="detail-secondary-meta tabular">
            <div><span>购入日期</span><strong>${escapeHtml(item.purchaseDate || '未填')}</strong></div>
            <div><span>已持有</span><strong>${ownedDays !== null ? `${ownedDays} 天` : '—'}</strong></div>
            <div><span>最近穿着</span><strong>${escapeHtml(item.lastWornDate || ((Number(item.wearCount) || 0) > 0 ? '历史已穿' : '未穿'))}</strong></div>
          </div>

          ${(item.material || item.warmth || wearsSinceWash > 0 || item.wishOrigin) ? `
            <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px; font-size:12px; color:var(--ink-secondary);">
              ${item.material ? `<span class="mini-tag">材质 ${escapeHtml(item.material)}</span>` : ''}
              ${item.warmth ? `<span class="mini-tag">保暖 ${item.warmth}档</span>` : ''}
              ${wearsSinceWash > 0 ? `<span class="mini-tag ${wearsSinceWash >= 5 ? 'earth' : ''}">洗后已穿 ${wearsSinceWash} 次</span>` : ''}
              ${item.wishOrigin ? `<span class="mini-tag earth">经冷静期购入</span>` : ''}
            </div>
          ` : ''}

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
            <div class="detail-note-box">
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
              <div class="ui-verbose-hint" style="font-size:11px; color:var(--ink-muted);">标记后暂不参与随机搭配，洗净归位自动清零洗后穿次</div>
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

        const decDisabled = (item.wearCount || 0) <= 0;
        document.getElementById('detailModalFooter').innerHTML = `
          <button id="detailDecBtn" class="btn-outline btn-block ${decDisabled ? 'is-disabled' : ''}" type="button" style="flex:1;" ${decDisabled ? 'disabled' : ''}>-1 次</button>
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
          if (typeof switchToTab === 'function') {
            switchToTab('outfits', true, true);
          } else {
            activateTabUI('outfits', true);
            renderOutfits();
          }
          generateWeatherRecommendation(false);
          renderOutfits();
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
            if (typeof switchToTab === 'function') {
              switchToTab('outfits', true, true);
            } else {
              activateTabUI('outfits', true);
            }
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

        openModal('itemDetailModal', originEl);
      }

      /* ---------- Wishlist Compact Top-Sheet Detail Drawer (大图 + 价格 + 购买理由重点提示) ---------- */
      function renderWishDetailModal(wishId, originEl = null) {
        const wish = state.wishlist.find(w => w.id === wishId);
        if (!wish) return;
        state.detailWishId = wishId;

        const info = getWishCoolingInfo(wish);
        const hex = resolveVisualHex(wish);
        const wDot = getColorDotAttrs(wish.color, wish.color === '多色/印花' && !wish.visualHex ? '' : hex);
        const seasonStr = formatSeasonsCompact(wish.seasons);
        const sameCatColor = state.items.filter(i => i.category === wish.category && i.color === wish.color);
        const sameCatAll = state.items.filter(i => i.category === wish.category);

        const coolingLabel = wish.status === 'dropped'
          ? '已理性拔草'
          : (info.isReady ? '冷静已满' : `剩 ${info.remaining} 天`);
        const coolingColor = wish.status === 'dropped'
          ? 'var(--ink-secondary)'
          : (info.isReady ? 'var(--accent-olive)' : 'var(--accent-earth)');

        const overlapText = sameCatColor.length > 0 ? `已有 ${sameCatColor.length} 件` : '衣橱缺口';
        const overlapColor = sameCatColor.length > 0 ? 'var(--danger)' : 'var(--accent-olive)';

        document.getElementById('wishDetailName').textContent = wish.name;
        document.getElementById('wishDetailBody').innerHTML = `
          <div id="wishDetailHeroBox" class="detail-hero compact-hero wish-hero ${state.detailWishFitCover ? 'cover' : ''}" style="cursor:pointer;">
            ${wish.image
              ? `<img src="${wish.image}" alt="${escapeHtml(wish.name)}" /><span class="detail-fit-hint">点图切比例</span>`
              : renderNoPhotoCard({ ...wish, fit: '', iconType: 'auto' })
            }
          </div>

          <div class="detail-tags-line">
            <span class="mini-tag" style="color:var(--ink); font-weight:600;">${escapeHtml(wish.category)}</span>
            <span class="detail-color-inline">
              <span class="${wDot.cls}" style="${wDot.style}"></span>${escapeHtml(formatColorFull(wish))}
            </span>
            ${seasonStr ? `<span class="mini-tag olive">${escapeHtml(seasonStr)}</span>` : ''}
            ${wish.material ? `<span class="mini-tag">${escapeHtml(wish.material)}</span>` : ''}
          </div>

          <!-- Primary 1-Row 3-KPI Grid (重点突出预估价格 / 冷静状态 / 衣橱同款) -->
          <div class="detail-stat-grid compact-stat-row">
            <div class="detail-stat-box wish-price-kpi">
              <div class="detail-stat-k">预估价格</div>
              <div class="detail-stat-v tabular" style="color:var(--accent-earth); font-size:16px;">${formatMoney(wish.price)}</div>
            </div>
            <div class="detail-stat-box">
              <div class="detail-stat-k">冷静状态</div>
              <div class="detail-stat-v tabular" style="color:${coolingColor};">${coolingLabel}</div>
            </div>
            <div class="detail-stat-box">
              <div class="detail-stat-k">同色同品类</div>
              <div class="detail-stat-v tabular" style="color:${overlapColor};">${overlapText}</div>
            </div>
          </div>

          <!-- Highlighted Purchase Reason Box (重点提示购买理由，辅助理性决策) -->
          <div class="wish-detail-reason-hero">
            <div class="wish-detail-reason-head">
              <span>购买理由 · 买前自问</span>
              <span class="tabular" style="font-size:11px; color:var(--ink-muted); font-weight:500;">${escapeHtml(wish.addedDate || '')} 加入</span>
            </div>
            <div class="wish-detail-reason-text">
              ${wish.reason ? escapeHtml(wish.reason) : '<span style="color:var(--ink-muted);">暂未写下购买理由 — 建议点下方编辑写清真实穿着场景，冷静后再决定。</span>'}
            </div>
          </div>

          <!-- Scrollable Secondary Info -->
          <div class="detail-more-divider"><span>下拉查看冷静进度与衣橱对比</span></div>

          ${wish.status === 'cooling' ? `
            <div style="margin-bottom:12px;">
              <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--ink-secondary); margin-bottom:4px;" class="tabular">
                <span>冷静期进度（共 ${info.coolDays} 天）</span>
                <span>已冷静 ${info.elapsed} 天 · ${info.pct}%</span>
              </div>
              <div class="progress-track" style="height:6px; margin-top:0;">
                <div class="progress-fill ${info.isReady ? 'olive' : ''}" style="width:${info.pct}%;"></div>
              </div>
            </div>
          ` : ''}

          <div class="wish-overlap-box ${sameCatColor.length > 0 ? 'warn' : ''}" style="margin-bottom:12px;">
            ${sameCatColor.length > 0
              ? `<strong>重复预警：</strong>衣橱中已有 <strong>${sameCatColor.length} 件</strong>「${escapeHtml(wish.category)} · ${escapeHtml(wish.color)}」（同品类共 ${sameCatAll.length} 件）：<div style="margin-top:4px;">${sameCatColor.slice(0, 4).map(i => `「${escapeHtml(i.name)}」`).join('、')}${sameCatColor.length > 4 ? '…' : ''}</div>`
              : `<strong>缺口核查：</strong>衣橱暂无「${escapeHtml(wish.category)} · ${escapeHtml(wish.color)}」（同品类共 ${sameCatAll.length} 件），属于较干净的补充色。`
            }
          </div>

          <div style="display:flex; gap:8px; padding-top:8px; border-top:1px solid var(--bg-subtle);">
            <button id="wishDetailEditBtn" class="btn-outline btn-block" style="height:36px; font-size:12px;" type="button">编辑愿望</button>
            <button id="wishDetailDelBtn" class="btn-danger-outline btn-block" style="height:36px; font-size:12px;" type="button">删除记录</button>
          </div>
        `;

        const footerEl = document.getElementById('wishDetailFooter');
        if (wish.status === 'cooling') {
          footerEl.innerHTML = `
            <button id="wishDetailPairBtn" class="btn-outline btn-block" style="flex:1; color:var(--accent-olive); border-color:var(--accent-olive-border); background:var(--accent-olive-soft);" type="button">试穿</button>
            <button id="wishDetailDropBtn" class="btn-outline btn-block" style="flex:1;" type="button">拔草</button>
            <button id="wishDetailBuyBtn" class="btn-olive btn-block" style="flex:1.4;" type="button">入橱</button>
          `;
        } else {
          footerEl.innerHTML = `
            <button id="wishDetailPairBtn" class="btn-outline btn-block" style="flex:1; color:var(--accent-olive); border-color:var(--accent-olive-border); background:var(--accent-olive-soft);" type="button">试穿</button>
            <button id="wishDetailReopenBtn" class="btn-dark btn-block" style="flex:1.8;" type="button">放回冷静期</button>
          `;
        }

        if (wish.image) {
          document.getElementById('wishDetailHeroBox')?.addEventListener('click', () => {
            state.detailWishFitCover = !state.detailWishFitCover;
            document.getElementById('wishDetailHeroBox').classList.toggle('cover', state.detailWishFitCover);
          });
        }
        document.getElementById('wishDetailPairBtn')?.addEventListener('click', () => {
          closeModal('wishDetailModal');
          generateWishPairing(wishId, false);
        });
        document.getElementById('wishDetailEditBtn')?.addEventListener('click', () => {
          closeModal('wishDetailModal');
          openWishForm(wishId);
        });
        document.getElementById('wishDetailDelBtn')?.addEventListener('click', () => {
          showDialog({
            title: '删除愿望单记录',
            message: `确定删除「${wish.name}」吗？`,
            buttons: [
              {
                label: '确认删除',
                variant: 'btn-danger-outline',
                onClick: async () => {
                  await db.delete('wishlist', wishId);
                  await recordTombstone('wishlist', wishId);
                  state.wishlist = state.wishlist.filter(w => w.id !== wishId);
                  markLocalDirty();
                  closeModal('wishDetailModal');
                  renderActiveTab();
                  showToast('已删除该愿望');
                }
              },
              { label: '取消', variant: 'btn-outline' }
            ]
          });
        });
        document.getElementById('wishDetailDropBtn')?.addEventListener('click', async () => {
          const idx = state.wishlist.findIndex(w => w.id === wishId);
          if (idx === -1) return;
          const orig = deepClone(state.wishlist[idx]);
          const next = { ...orig, status: 'dropped', updatedAt: Date.now() };
          await db.put('wishlist', next);
          state.wishlist[idx] = next;
          markLocalDirty();
          closeModal('wishDetailModal');
          renderActiveTab();
          showToast(`理性拔草「${next.name}」，省下 ${formatMoney(next.price)}`, async () => {
            await db.put('wishlist', orig);
            const cur = state.wishlist.findIndex(w => w.id === wishId);
            if (cur !== -1) state.wishlist[cur] = orig;
            markLocalDirty();
            renderActiveTab();
            showToast('已恢复到冷静期');
          });
        });
        document.getElementById('wishDetailBuyBtn')?.addEventListener('click', () => {
          showDialog({
            title: '确认转入衣橱',
            message: info.isReady
              ? `「${wish.name}」已满冷静期，确认购入并按 ${formatMoney(wish.price)} 录入衣橱吗？`
              : `「${wish.name}」距离冷静期满还有 ${info.remaining} 天，确认现在就购入并转入衣橱吗？`,
            buttons: [
              {
                label: '确认转入衣橱',
                variant: 'btn-olive',
                onClick: async () => {
                  closeModal('wishDetailModal');
                  await convertWishToWardrobe(wishId);
                }
              },
              { label: '再冷静一下', variant: 'btn-outline' }
            ]
          });
        });
        document.getElementById('wishDetailReopenBtn')?.addEventListener('click', async () => {
          const idx = state.wishlist.findIndex(w => w.id === wishId);
          if (idx === -1) return;
          state.wishlist[idx] = { ...state.wishlist[idx], status: 'cooling', updatedAt: Date.now() };
          await db.put('wishlist', state.wishlist[idx]);
          markLocalDirty();
          closeModal('wishDetailModal');
          renderActiveTab();
          showToast('已放回冷静期');
        });

        openModal('wishDetailModal', originEl);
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

      function syncOutfitFormHeaderTitle(baseMode = null) {
        const titleEl = document.getElementById('outfitFormTitle');
        if (!titleEl) return;
        if (baseMode) titleEl.dataset.baseMode = baseMode;
        const base = titleEl.dataset.baseMode || '保存当前造型';
        const val = (document.getElementById('outfitNameInput')?.value || '').trim();
        titleEl.textContent = val ? `模板 · ${val}` : base;
      }

      function openOutfitForm(editOutfitId = null, prefill = null) {
        const outfit = editOutfitId ? state.outfits.find(o => o.id === editOutfitId) : null;
        const baseMode = outfit ? '编辑搭配' : (prefill ? '保存当前造型为固定搭配' : '新建组合搭配');
        document.getElementById('outfitIdField').value = outfit ? outfit.id : '';
        document.getElementById('outfitNameInput').value = outfit ? outfit.name : (prefill?.name || '');
        syncOutfitFormHeaderTitle(baseMode);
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
