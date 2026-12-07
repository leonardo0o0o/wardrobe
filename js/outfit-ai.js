/* 衣匣 Wardrobe v3.1 — 模块 4/7：Open-Meteo 天气、温度智能搭配引擎、每日打卡与愿望单试穿 */
'use strict';

/* ======================================================================
         12B. Weather (Open-Meteo), Smart Recommender & Minimalist Avatar Engine
         ====================================================================== */
      const WMO_LABELS = {
        0: '晴', 1: '晴间多云', 2: '多云', 3: '阴',
        45: '雾', 48: '冻雾',
        51: '毛毛雨', 53: '小雨', 55: '中雨',
        61: '小雨', 63: '中雨', 65: '大雨',
        71: '小雪', 73: '中雪', 75: '大雪',
        80: '阵雨', 81: '阵雨', 82: '强阵雨',
        95: '雷阵雨'
      };

      function getWeatherLabel(code) {
        if (code === null || code === undefined) return '离线模式';
        return WMO_LABELS[code] || (code >= 50 && code < 70 ? '有雨' : (code >= 70 && code < 80 ? '有雪' : '多云'));
      }

      function isRainyWeather(code) {
        return code !== null && code !== undefined && ((code >= 51 && code <= 67) || (code >= 80 && code <= 99));
      }

      function getWeatherForDate(dateStr = state.calendar.selectedDate) {
        const todayStr = getLocalDateStr();
        if (state.weather.manualTemp !== null && state.weather.manualTemp !== undefined) {
          const t = Number(state.weather.manualTemp);
          return {
            temp: t, minTemp: null, maxTemp: null, weatherCode: null,
            morningTemp: t - 3, noonTemp: t + 2, eveningTemp: t - 2,
            source: 'manual', desc: '手动体感温度'
          };
        }
        if (dateStr === todayStr && state.weather.currentTemp !== null && state.weather.currentTemp !== undefined) {
          const rangeStr = state.weather.minTemp !== null && state.weather.maxTemp !== null
            ? `${state.weather.minTemp}~${state.weather.maxTemp}°C ` : '';
          return {
            temp: Number(state.weather.currentTemp),
            minTemp: state.weather.minTemp, maxTemp: state.weather.maxTemp,
            weatherCode: state.weather.weatherCode,
            morningTemp: state.weather.morningTemp,
            noonTemp: state.weather.noonTemp,
            eveningTemp: state.weather.eveningTemp,
            source: 'live',
            desc: `${rangeStr}${getWeatherLabel(state.weather.weatherCode)}`
          };
        }
        const fc = state.weather.dailyMap && state.weather.dailyMap[dateStr];
        if (fc) {
          const rangeStr = fc.minTemp !== null && fc.maxTemp !== null ? `${fc.minTemp}~${fc.maxTemp}°C ` : '';
          return {
            temp: fc.avgTemp,
            minTemp: fc.minTemp, maxTemp: fc.maxTemp,
            weatherCode: fc.weatherCode,
            morningTemp: fc.morningTemp, noonTemp: fc.noonTemp, eveningTemp: fc.eveningTemp,
            source: 'forecast',
            desc: `预报 · ${rangeStr}${getWeatherLabel(fc.weatherCode)}`
          };
        }
        const histMeta = state.config.dailyMeta && state.config.dailyMeta[dateStr];
        if (histMeta && typeof histMeta.temp === 'number') {
          const t = Math.round(histMeta.temp);
          return {
            temp: t, minTemp: null, maxTemp: null, weatherCode: null,
            morningTemp: t - 3, noonTemp: t + 2, eveningTemp: t - 2,
            source: 'history', desc: '当日打卡气温'
          };
        }
        const dObj = parseLocalDate(dateStr) || new Date();
        const s = getCurrentSeason(dObj);
        const est = s === '冬' ? 7 : (s === '夏' ? 28 : 17);
        return {
          temp: est, minTemp: null, maxTemp: null, weatherCode: null,
          morningTemp: est - 3, noonTemp: est + 2, eveningTemp: est - 2,
          source: 'estimate',
          desc: state.config.weatherCity ? '超出16天预报 · 季节估算' : '季节估算 · 点此设城市'
        };
      }

      function getEffectiveTemp(dateStr = state.calendar.selectedDate) {
        return getWeatherForDate(dateStr).temp;
      }

      function getAdjustedTemp(dateStr = state.calendar.selectedDate) {
        const raw = getEffectiveTemp(dateStr);
        const offset = Math.max(-4, Math.min(4, Number(state.config.tempOffset) || 0));
        return raw + offset;
      }

      async function recordDailyThermalFeedback(level) {
        const dStr = state.calendar.selectedDate;
        const meta = state.config.dailyMeta?.[dStr] || {};
        const prev = meta.comfort || '';
        const prevDelta = prev === 'cold' ? -1 : (prev === 'hot' ? 1 : 0);
        const nextLevel = prev === level ? '' : level;
        const nextDelta = nextLevel === 'cold' ? -1 : (nextLevel === 'hot' ? 1 : 0);

        const curOffset = Number(state.config.tempOffset) || 0;
        state.config.tempOffset = Math.max(-4, Math.min(4, curOffset - prevDelta + nextDelta));
        state.config.dailyMeta = {
          ...(state.config.dailyMeta || {}),
          [dStr]: { ...meta, comfort: nextLevel }
        };
        await db.put('settings', state.config);
        markLocalDirty();
        renderCalendar();

        const labels = {
          cold: `已记录「偏冷」· 后续推荐将自动偏向保暖（校准 ${state.config.tempOffset > 0 ? '+' : ''}${state.config.tempOffset}°C）`,
          ok: '已记录「体感刚好」· 当前保暖推荐很契合你',
          hot: `已记录「偏热」· 后续推荐将自动偏向清爽（校准 ${state.config.tempOffset > 0 ? '+' : ''}${state.config.tempOffset}°C）`,
          '': '已取消今日体感反馈'
        };
        showToast(labels[nextLevel] || labels['']);
      }

      function getEffectiveWeatherCode(dateStr = state.calendar.selectedDate) {
        return getWeatherForDate(dateStr).weatherCode;
      }

      function getUserScenes() {
        const list = Array.isArray(state.config.scenes) && state.config.scenes.length > 0
          ? state.config.scenes
          : [...DEFAULT_SCENES];
        return list;
      }

      function getActiveSceneForDate(dateStr) {
        const meta = state.config.dailyMeta && state.config.dailyMeta[dateStr];
        if (meta && meta.scene) return meta.scene;
        return state.config.activeScene || getUserScenes()[0] || '日常上课';
      }

      function loadCachedWeather() {
        try {
          const raw = localStorage.getItem(WEATHER_CACHE_KEY);
          if (!raw) return false;
          const c = JSON.parse(raw);
          const city = state.config.weatherCity;
          if (!c || !city || c.cityName !== city.name || c.date !== getLocalDateStr()) return false;
          if (Date.now() - Number(c.fetchedAt || 0) > 3600000) return false;
          Object.assign(state.weather, c.data, { fetchedAt: c.fetchedAt, manualTemp: null });
          return true;
        } catch {
          return false;
        }
      }

      async function fetchWeatherForSavedCity(force = false) {
        const city = state.config.weatherCity;
        if (!city || city.lat === undefined || city.lon === undefined) return;
        if (!force && loadCachedWeather()) {
          renderCalendar();
          return;
        }
        if (navigator.onLine === false) return;

        state.weather.loading = true;
        renderCalendar();
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(city.lat)}&longitude=${encodeURIComponent(city.lon)}&current=temperature_2m,weather_code&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=16`;
          const resp = await fetchWithTimeout(url, { cache: 'no-store' });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const json = await resp.json();
          const curT = json.current?.temperature_2m;
          const code = json.current?.weather_code;
          const dTimes = Array.isArray(json.daily?.time) ? json.daily.time : [];
          const dMins = Array.isArray(json.daily?.temperature_2m_min) ? json.daily.temperature_2m_min : [];
          const dMaxs = Array.isArray(json.daily?.temperature_2m_max) ? json.daily.temperature_2m_max : [];
          const dCodes = Array.isArray(json.daily?.weather_code) ? json.daily.weather_code : [];
          const hourly = Array.isArray(json.hourly?.temperature_2m) ? json.hourly.temperature_2m : [];

          const dailyMap = {};
          for (let i = 0; i < dTimes.length; i++) {
            const ds = dTimes[i];
            const mn = typeof dMins[i] === 'number' ? Math.round(dMins[i]) : null;
            const mx = typeof dMaxs[i] === 'number' ? Math.round(dMaxs[i]) : null;
            const baseIdx = i * 24;
            const mT = typeof hourly[baseIdx + 8] === 'number' ? Math.round(hourly[baseIdx + 8]) : mn;
            const nT = typeof hourly[baseIdx + 14] === 'number' ? Math.round(hourly[baseIdx + 14]) : mx;
            const eT = typeof hourly[baseIdx + 20] === 'number' ? Math.round(hourly[baseIdx + 20]) : (mn !== null && mx !== null ? Math.round((mn + mx) / 2) : null);
            const avgT = mn !== null && mx !== null ? Math.round((mn + mx) / 2) : (nT ?? mT ?? 17);
            dailyMap[ds] = {
              minTemp: mn,
              maxTemp: mx,
              avgTemp: avgT,
              weatherCode: typeof dCodes[i] === 'number' ? dCodes[i] : null,
              morningTemp: mT,
              noonTemp: nT,
              eveningTemp: eT
            };
          }

          const minT = dMins[0];
          const maxT = dMaxs[0];
          const data = {
            currentTemp: typeof curT === 'number' ? Math.round(curT) : null,
            minTemp: typeof minT === 'number' ? Math.round(minT) : null,
            maxTemp: typeof maxT === 'number' ? Math.round(maxT) : null,
            weatherCode: typeof code === 'number' ? code : null,
            hourlyTemps: hourly.slice(0, 24),
            morningTemp: typeof hourly[8] === 'number' ? Math.round(hourly[8]) : null,
            noonTemp: typeof hourly[14] === 'number' ? Math.round(hourly[14]) : null,
            eveningTemp: typeof hourly[20] === 'number' ? Math.round(hourly[20]) : null,
            dailyMap
          };
          Object.assign(state.weather, data, { loading: false, manualTemp: null, fetchedAt: Date.now() });
          try {
            localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({
              cityName: city.name,
              date: getLocalDateStr(),
              fetchedAt: state.weather.fetchedAt,
              data
            }));
          } catch {}
          // Only refresh initial recommendation if selected date has NO logged outfits yet!
          if (!hasLoggedLooks(state.calendar.selectedDate) && state.dailyDraft.lockedIds.size === 0 && !state.dailyDraft.previewingNew) {
            state.dailyDraft.initializedDate = '';
          }
          renderCalendar();
        } catch (err) {
          console.error(err);
          state.weather.loading = false;
          renderCalendar();
          if (force) showToast('天气获取失败，可点温度手动选择体感档位');
        }
      }

      function getDateLooks(dateStr, fallbackScene = null) {
        const stored = (state.config.dailyLooks && Array.isArray(state.config.dailyLooks[dateStr]))
          ? state.config.dailyLooks[dateStr]
              .map(l => ({ ...l, itemIds: (l.itemIds || []).filter(id => state.items.some(x => x.id === id)) }))
              .filter(l => l.itemIds.length > 0)
          : [];
        if (stored.length > 0) return stored;
        const rec = buildDateWearMap().get(dateStr);
        const loggedIds = rec && rec.items.length > 0
          ? Array.from(new Set(rec.items.map(i => i.id))).filter(id => state.items.some(x => x.id === id))
          : [];
        if (loggedIds.length > 0) {
          return [{ id: 'default', label: fallbackScene || getActiveSceneForDate(dateStr), itemIds: loggedIds }];
        }
        return [];
      }

      function hasLoggedLooks(dateStr) {
        return getDateLooks(dateStr).length > 0;
      }

      async function fetchGeocodeCities(query, count = 5) {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=${count}&language=zh&format=json`;
        const resp = await fetchWithTimeout(url);
        if (!resp.ok) throw new Error('请求失败');
        const json = await resp.json();
        return Array.isArray(json.results) ? json.results : [];
      }

      async function searchWeatherCities(query) {
        const box = document.getElementById('weatherSearchResults');
        const q = String(query || '').trim();
        if (!q) { showToast('请输入城市名'); return; }
        box.style.display = 'block';
        box.innerHTML = `<div style="font-size:12px; color:var(--ink-muted); padding:6px 0;">正在查询「${escapeHtml(q)}」...</div>`;
        try {
          const list = await fetchGeocodeCities(q, 5);
          if (list.length === 0) {
            box.innerHTML = `<div style="font-size:12px; color:var(--danger); padding:6px 0;">未找到匹配城市，可尝试简短城市名（如“上海”“杭州”）</div>`;
            return;
          }
          box.innerHTML = `<div class="rank-list">` + list.map((c, idx) => `
            <button type="button" class="rank-row" data-pick-city="${idx}" style="text-align:left; width:100%;">
              <div class="rank-info">
                <div class="rank-name">${escapeHtml(c.name)}</div>
                <div class="rank-meta">${escapeHtml([c.admin1, c.country].filter(Boolean).join(' · '))}</div>
              </div>
              <span class="mini-tag olive">选择</span>
            </button>
          `).join('') + `</div>`;
          box._cityResults = list;
        } catch {
          box.innerHTML = `<div style="font-size:12px; color:var(--danger); padding:6px 0;">当前网络无法连接气象服务，可使用下方手动体感温度</div>`;
        }
      }

      /* ---------- Warmth Estimation & Smart Weather Recommendation ---------- */
      function estimateAutoWarmth(item) {
        const hay = `${item.name || ''} ${item.material || ''} ${item.notes || ''}`;
        const sil = inferSilhouetteType(item);
        const seasons = Array.isArray(item.seasons) ? item.seasons : [];

        if (sil === 'puffer' || /羽绒|鹅绒|鸭绒|面包服|棉服|派克|羊羔绒/.test(hay)) return 5;
        if (sil === 'coat' || /大衣|双面呢|羊绒|牦牛绒|重磅毛衣|高领毛衣|摇粒绒|加绒/.test(hay)) return 4;
        if (/短袖|背心|亚麻|真丝|冰丝|短裤|凉鞋|拖鞋/.test(hay) || sil === 'short_sleeve' || sil === 'tank' || sil === 'shorts' || sil === 'slippers') return 1;
        if (['jacket', 'blazer', 'safari_jacket', 'hoodie', 'sweater', 'cardigan', 'jeans', 'sweatpants', 'cargo_pants'].includes(sil) || /夹克|毛衣|针织|卫衣|牛仔|灯芯绒|法兰绒|羊毛|风衣|马甲/.test(hay)) return 3;
        if (seasons.length > 0) {
          if (seasons.includes('冬') && !seasons.includes('夏')) return 4;
          if (seasons.includes('夏') && !seasons.includes('冬') && !seasons.includes('秋')) return 1;
        }
        return 2;
      }

      function estimateItemWarmth(item) {
        const manual = Number(item && item.warmth);
        if (Number.isInteger(manual) && manual >= 1 && manual <= 5) return manual;
        return estimateAutoWarmth(item);
      }

      function isAchromaticHsl(hsl) {
        return hsl.s < 0.14 || hsl.l < 0.15 || hsl.l > 0.90;
      }

      function hueAngleDiff(h1, h2) {
        const d = Math.abs(h1 - h2) % 360;
        return d > 180 ? 360 - d : d;
      }

      function scoreColorWheelHarmony(candidate, chosenItems) {
        if (!chosenItems || chosenItems.length === 0) return 0;
        const cHsl = hexToHsl(resolveVisualHex(candidate));
        const cAchrom = isAchromaticHsl(cHsl);
        let delta = 0;

        // 1. Pairwise HSL color-wheel geometry against already chosen garments
        let chromaticCount = cAchrom ? 0 : 1;
        let highSatDistinct = (!cAchrom && cHsl.s > 0.42) ? [cHsl.h] : [];
        let lumaSum = 0;

        for (const other of chosenItems) {
          const oHsl = hexToHsl(resolveVisualHex(other));
          const oAchrom = isAchromaticHsl(oHsl);
          lumaSum += oHsl.l;
          if (!oAchrom) {
            chromaticCount++;
            if (oHsl.s > 0.42 && !highSatDistinct.some(h => hueAngleDiff(h, oHsl.h) < 35)) {
              highSatDistinct.push(oHsl.h);
            }
          }

          const lDiff = Math.abs(cHsl.l - oHsl.l);

          if (!cAchrom && !oAchrom) {
            const dh = hueAngleDiff(cHsl.h, oHsl.h);
            if (dh <= 25) {
              // Tonal / monochromatic layering: reward clear light-dark separation
              delta += lDiff >= 0.14 ? 4.5 : (lDiff < 0.06 ? -2.0 : 1.0);
            } else if (dh <= 65) {
              // Analogous (~30-60 deg): smooth natural transition
              delta += 4.0;
            } else if (dh >= 75 && dh <= 110) {
              // 90 deg triadic/accent contrast: stylish when saturation is controlled
              delta += (cHsl.s < 0.55 || oHsl.s < 0.55) ? 3.0 : 0.5;
            } else if (dh >= 155) {
              // ~180 deg complementary tension (e.g. indigo + camel/rust, olive + dusty pink/burgundy)
              delta += (cHsl.s < 0.58 || oHsl.s < 0.58 || lDiff >= 0.18) ? 4.8 : -3.0;
            } else {
              // Awkward mid-angle (~115-150 deg) with two high-sat colors
              if (cHsl.s > 0.45 && oHsl.s > 0.45) delta -= 2.5;
            }
          } else if (cAchrom !== oAchrom) {
            // Achromatic (black/white/grey) paired with chromatic color
            const chrom = cAchrom ? oHsl : cHsl;
            const neut = cAchrom ? cHsl : oHsl;
            const isPink = (chrom.h >= 315 || chrom.h <= 10) && chrom.l >= 0.46;
            const isRed = (chrom.h <= 18 || chrom.h >= 340) && chrom.l < 0.46;
            const isGrey = neut.l >= 0.24 && neut.l <= 0.78;
            const isBlack = neut.l < 0.24;

            if (isPink && isGrey) delta += 5.0;       // 粉 + 灰：高级低饱和松弛感
            else if (isRed && isBlack) delta += 5.0;  // 红 + 黑：高对比酷感经典
            else delta += lDiff >= 0.18 ? 2.5 : 1.0;  // 任意无彩色衬托彩色
          } else {
            // Both achromatic (black / white / grey): reward light-dark contrast
            delta += lDiff >= 0.22 ? 2.5 : (lDiff < 0.08 && cHsl.l < 0.22 ? -1.5 : 0.5);
          }
        }

        // Normalize pairwise contribution so 4-piece outfits don't overpower warmth/season
        delta = delta / Math.max(1, chosenItems.length);

        // 2. Brightness breathing room: if outfit is very dark so far, reward a lighter top/inner/shoe
        const avgL = lumaSum / chosenItems.length;
        if (avgL < 0.26 && cHsl.l >= 0.55 && ['上装', '打底', '鞋履', '配饰'].includes(candidate.category)) {
          delta += 3.5;
        }

        // 3. Shoe / Bag / Accessory echo with torso pieces
        if (['鞋履', '包袋', '配饰'].includes(candidate.category)) {
          const torso = chosenItems.filter(i => ['外套', '上装', '打底'].includes(i.category));
          const echoes = torso.some(t => {
            const tHsl = hexToHsl(resolveVisualHex(t));
            const bothA = isAchromaticHsl(tHsl) && cAchrom;
            const closeL = Math.abs(tHsl.l - cHsl.l) <= 0.18;
            return (bothA && closeL) || (!cAchrom && !isAchromaticHsl(tHsl) && hueAngleDiff(tHsl.h, cHsl.h) <= 22 && closeL);
          });
          if (echoes) delta += 3.2;
        }

        // 4. Gentle anti-clutter cap: only penalize when >= 3 distinct high-saturation hues stack up
        if (highSatDistinct.length >= 3) {
          delta -= 5.5;
        }

        return delta;
      }

      function getOutfitPaletteTag(items) {
        const core = (items || []).filter(i => !['配饰'].includes(i.category));
        if (core.length < 2) return '';
        const hsls = core.map(i => hexToHsl(resolveVisualHex(i)));
        const chroms = hsls.filter(x => !isAchromaticHsl(x));
        const achroms = hsls.filter(isAchromaticHsl);

        // Check special signature pairings first
        const hasPink = chroms.some(c => (c.h >= 315 || c.h <= 10) && c.l >= 0.46);
        const hasRed = chroms.some(c => (c.h <= 18 || c.h >= 340) && c.l < 0.46);
        const hasGrey = achroms.some(a => a.l >= 0.24 && a.l <= 0.78);
        const hasBlack = achroms.some(a => a.l < 0.24);
        const hasWhite = achroms.some(a => a.l > 0.78);

        if (hasPink && hasGrey) return '粉灰松弛';
        if (hasRed && hasBlack) return '红黑经典';

        if (chroms.length >= 2) {
          let maxDh = 0;
          for (let i = 0; i < chroms.length; i++) {
            for (let j = i + 1; j < chroms.length; j++) {
              maxDh = Math.max(maxDh, hueAngleDiff(chroms[i].h, chroms[j].h));
            }
          }
          if (maxDh <= 28) return '同色顺色';
          if (maxDh <= 68) return '邻近过渡';
          if (maxDh >= 150) return '互补撞色';
          if (maxDh >= 75 && maxDh <= 115) return '鲜明对比';
        }
        if (chroms.length === 1 && achroms.length >= 1) {
          return hasWhite ? '清爽提亮' : '单色点缀';
        }
        const lumas = hsls.map(x => x.l);
        if (Math.max(...lumas) - Math.min(...lumas) >= 0.35) return '深浅层次';
        return '极简无彩';
      }

      function getTargetSeasonByTemp(temp) {
        if (temp < 11) return '冬';
        if (temp >= 25) return '夏';
        return getCurrentSeason() === '春' ? '春' : '秋';
      }

      function scoreCandidateForSlot(item, temp, scene, chosenItems, isRainy) {
        let score = 10;
        const w = estimateItemWarmth(item);
        const sil = inferSilhouetteType(item);
        const seasons = Array.isArray(item.seasons) ? item.seasons : [];
        const hay = `${item.name || ''} ${item.material || ''} ${item.notes || ''}`;
        const targetSeason = getTargetSeasonByTemp(temp);

        // Season alignment
        if (seasons.length > 0) {
          if (seasons.includes(targetSeason)) score += 6;
          else if (temp >= 24 && !seasons.includes('夏')) score -= 14;
          else if (temp <= 8 && !seasons.includes('冬') && !seasons.includes('秋')) score -= 12;
        }

        // Warmth alignment
        if (temp < 8) {
          if (item.category === '外套') score += w >= 4 ? 10 : (w === 3 ? 2 : -14);
          else if (item.category === '上装' || item.category === '打底') score += w >= 3 ? 8 : (w === 2 ? 2 : -15);
          else if (item.category === '裤装') score += sil === 'shorts' ? -25 : (w >= 3 ? 6 : 2);
        } else if (temp < 16) {
          if (item.category === '外套') score += (w >= 2 && w <= 4) ? 8 : (w === 5 ? -6 : -4);
          else if (item.category === '上装' || item.category === '打底') score += (w >= 2 && w <= 3) ? 8 : (w === 1 ? -10 : 2);
          else if (item.category === '裤装') score += sil === 'shorts' ? -20 : 5;
        } else if (temp < 23) {
          if (item.category === '外套') score += w <= 3 ? 8 : -16;
          else if (item.category === '上装') score += w <= 2 ? 8 : -8;
          else if (item.category === '裤装') score += w <= 3 ? 6 : -6;
        } else {
          if (item.category === '外套') score -= 25;
          else if (item.category === '上装') score += w === 1 ? 12 : (w === 2 ? 2 : -18);
          else if (item.category === '裤装') score += (sil === 'shorts' || w <= 2) ? 9 : -10;
        }

        // Scene hint
        if (/运动|网球|跑|球|健身/.test(scene)) {
          if (item.category === '鞋履') score += (sil === 'sneaker' || /运动|网球|跑/.test(hay)) ? 10 : -4;
          if (/运动|卫裤|速干|网球/.test(hay)) score += 8;
        } else if (/正式|面试|答辩|汇报/.test(scene)) {
          if (/西装|衬衫|大衣|皮鞋|直筒/.test(hay)) score += 6;
          if (/卫裤|拖鞋|短裤/.test(hay)) score -= 8;
        }

        // Rainy day protection
        if (isRainy && item.category === '鞋履') {
          if (/反绒|麂皮/.test(hay) || item.color === '白色') score -= 6;
          if (sil === 'hiking_shoe' || sil === 'boot' || /登山|靴|黑/.test(hay)) score += 4;
        }

        // HSL Color-Wheel Harmony (tonal, analogous 60°, 90°, complementary 180°, pink+grey, red+black, luma contrast & echo)
        score += scoreColorWheelHarmony(item, chosenItems);

        // Wear recency rotation: deprioritize very recently worn tops/outerwear, surface neglected seasonal items
        const refDate = state.calendar.selectedDate || getLocalDateStr();
        if (item.lastWornDate) {
          const daysSince = daysBetween(item.lastWornDate, refDate);
          if (['外套', '上装', '打底'].includes(item.category)) {
            if (daysSince <= 1) score -= 10;
            else if (daysSince <= 3) score -= 5;
            else if (daysSince >= 14) score += 4.5;
          } else if (['裤装', '鞋履'].includes(item.category)) {
            if (daysSince <= 1) score -= 3;
            else if (daysSince >= 10) score += 2;
          }
        } else if ((Number(item.wearCount) || 0) === 0) {
          score += 3.5;
        }

        // Small randomness for fresh combinations
        score += Math.random() * 6.5;
        return score;
      }

      function pickBestFromPool(pool, temp, scene, chosenItems, isRainy, excludeId = '') {
        const candidates = pool.filter(i => i.id !== excludeId && !chosenItems.some(c => c.id === i.id));
        if (candidates.length === 0) return null;
        let best = candidates[0], bestScore = -Infinity;
        for (const item of candidates) {
          const sc = scoreCandidateForSlot(item, temp, scene, chosenItems, isRainy);
          if (sc > bestScore) { bestScore = sc; best = item; }
        }
        return best;
      }

      function buildSmartOutfitIds(seedItems, temp, scene, rainy, excludeIds = new Set()) {
        const localPool = state.items.filter(i => isEligibleForRandomOutfit(i) && !excludeIds.has(i.id));
        const chosen = [...(seedItems || [])];
        if (localPool.length === 0) {
          return chosen.map(i => i.id);
        }
        const hasCat = (cats) => chosen.some(i => cats.includes(i.category));

        // 1. Bottom (裤装, exclude underwear/long_johns as primary outer pants)
        if (!hasCat(['裤装'])) {
          const pantsPool = localPool.filter(i => i.category === '裤装' && !['underwear', 'long_johns'].includes(inferSilhouetteType(i)));
          const picked = pickBestFromPool(pantsPool, temp, scene, chosen, rainy);
          if (picked) chosen.push(picked);
        }

        // 2. Top (上装 / 打底)
        if (!hasCat(['上装', '打底'])) {
          const topPool = localPool.filter(i => i.category === '上装' || (temp < 15 && i.category === '打底' && !['underwear', 'long_johns'].includes(inferSilhouetteType(i))));
          const picked = pickBestFromPool(topPool, temp, scene, chosen, rainy);
          if (picked) chosen.push(picked);
        }

        // 3. Outerwear (外套) when temp < 20°C
        if (!hasCat(['外套']) && (temp < 17 || (temp < 21 && Math.random() < 0.6))) {
          const outerPool = localPool.filter(i => i.category === '外套');
          const picked = pickBestFromPool(outerPool, temp, scene, chosen, rainy);
          if (picked && scoreCandidateForSlot(picked, temp, scene, chosen, rainy) > 0) {
            chosen.push(picked);
          }
        }

        // 4. Footwear (鞋履)
        if (!hasCat(['鞋履'])) {
          const shoePool = localPool.filter(i => i.category === '鞋履' && (temp >= 25 || inferSilhouetteType(i) !== 'slippers'));
          const picked = pickBestFromPool(shoePool, temp, scene, chosen, rainy);
          if (picked) chosen.push(picked);
        }

        // 4B. Bag (包袋) for school / commute / daily outing scenes
        if (!hasCat(['包袋'])) {
          const bagPool = localPool.filter(i => i.category === '包袋');
          const needsBag = /上课|通勤|外出|办公|出差|旅行|学习/.test(scene) || (!/运动|健身|跑/.test(scene) && Math.random() < 0.65);
          if (bagPool.length > 0 && needsBag) {
            const picked = pickBestFromPool(bagPool, temp, scene, chosen, rainy);
            if (picked) chosen.push(picked);
          }
        }

        // 5. Optional Hat / Scarf when cold (< 10°C) or sunny hot (> 27°C)
        if (!hasCat(['配饰'])) {
          if (temp < 10) {
            const warmAcc = localPool.filter(i => i.category === '配饰' && ['neck_gaiter', 'neckwear', 'triangle_scarf', 'hat'].includes(inferSilhouetteType(i)));
            const picked = pickBestFromPool(warmAcc, temp, scene, chosen, rainy);
            if (picked && Math.random() < 0.7) chosen.push(picked);
          } else if (temp > 27) {
            const sunAcc = localPool.filter(i => i.category === '配饰' && ['cap', 'bucket_hat'].includes(inferSilhouetteType(i)));
            const picked = pickBestFromPool(sunAcc, temp, scene, chosen, rainy);
            if (picked && Math.random() < 0.5) chosen.push(picked);
          }
        }

        chosen.sort((a, b) => (DAILY_DISPLAY_ORDER[a.category] ?? 9) - (DAILY_DISPLAY_ORDER[b.category] ?? 9));
        return chosen.map(i => i.id);
      }

      function generateWeatherRecommendation(showFeedback = false) {
        const rawTemp = getEffectiveTemp();
        const temp = getAdjustedTemp();
        const scene = getActiveSceneForDate(state.calendar.selectedDate);
        const rainy = isRainyWeather(getEffectiveWeatherCode(state.calendar.selectedDate));

        const lockedItems = state.dailyDraft.itemIds
          .filter(id => state.dailyDraft.lockedIds.has(id))
          .map(id => state.items.find(i => i.id === id))
          .filter(Boolean);

        state.dailyDraft.date = state.calendar.selectedDate;
        state.dailyDraft.initializedDate = state.calendar.selectedDate;
        state.dailyDraft.itemIds = buildSmartOutfitIds(lockedItems, temp, scene, rainy);
        state.dailyDraft.previewingNew = true;
        renderCalendar();
        const off = Number(state.config.tempOffset) || 0;
        const calText = off !== 0 ? `（体感校准 ${off > 0 ? '+' : ''}${off}°C）` : '';
        if (showFeedback) showToast(`已按 ${rawTemp}°C「${scene}」刷新搭配${calText}`);
      }

      function rerollSingleDailySlot(itemId) {
        const curItem = state.items.find(i => i.id === itemId);
        if (!curItem) return;
        const temp = getAdjustedTemp();
        const scene = getActiveSceneForDate(state.calendar.selectedDate);
        const rainy = isRainyWeather(getEffectiveWeatherCode(state.calendar.selectedDate));
        const others = state.dailyDraft.itemIds
          .filter(id => id !== itemId)
          .map(id => state.items.find(i => i.id === id))
          .filter(Boolean);

        const pool = state.items.filter(i =>
          isEligibleForRandomOutfit(i)
          && i.category === curItem.category
          && i.id !== itemId
          && !['underwear', 'long_johns'].includes(inferSilhouetteType(i))
          && (curItem.category !== '鞋履' || temp >= 25 || inferSilhouetteType(i) !== 'slippers')
        );
        const replacement = pickBestFromPool(pool, temp, scene, others, rainy, itemId);
        if (!replacement) {
          showToast(`手边没有其他可替换的${curItem.category}单品`);
          return;
        }
        const idx = state.dailyDraft.itemIds.indexOf(itemId);
        if (idx !== -1) {
          state.dailyDraft.itemIds[idx] = replacement.id;
          state.dailyDraft.lockedIds.delete(itemId);
          state.dailyDraft.previewingNew = true;
          renderCalendar();
        }
      }

      
      function renderSceneManageList() {
        const scenes = getUserScenes();
        const active = getActiveSceneForDate(state.calendar.selectedDate);
        const listEl = document.getElementById('sceneManageList');
        if (!listEl) return;
        listEl.innerHTML = scenes.map(sc => `
          <div class="scene-manage-chip ${sc === active ? 'active' : ''}" data-select-scene="${escapeHtml(sc)}" style="cursor:pointer;">
            <span>${escapeHtml(sc)}</span>
            ${scenes.length > 1 ? `<button type="button" class="scene-del-x" data-del-scene="${escapeHtml(sc)}" aria-label="删除场景">×</button>` : ''}
          </div>
        `).join('');
      }

      function renderOutfitScenePicker() {
        const el = document.getElementById('outfitScenePicker');
        if (!el) return;
        const scenes = getUserScenes();
        el.innerHTML = scenes.map(sc => `
          <button type="button" class="season-option ${state.outfitDraft.scenes.includes(sc) ? 'selected' : ''}" data-pick-outfit-scene="${escapeHtml(sc)}">${escapeHtml(sc)}</button>
        `).join('');
      }

      function openTemplateQuickPickForToday() {
        if (state.outfits.length === 0) {
          showToast('暂无保存的搭配模板，可切换到「搭配模板」新建');
          return;
        }
        const activeScene = getActiveSceneForDate(state.calendar.selectedDate);
        const sorted = [...state.outfits].sort((a, b) => {
          const aMatch = Array.isArray(a.scenes) && a.scenes.includes(activeScene) ? 1 : 0;
          const bMatch = Array.isArray(b.scenes) && b.scenes.includes(activeScene) ? 1 : 0;
          return bMatch - aMatch || (b.wearCount || 0) - (a.wearCount || 0);
        });
        showDialog({
          title: '选择搭配模板试穿到人偶',
          message: `当前场景「${activeScene}」，点击任意模板即可加载到今日造型预览：`,
          buttons: [
            ...sorted.slice(0, 6).map(o => ({
              label: `${o.name}（${o.itemIds.length}件${Array.isArray(o.scenes) && o.scenes.length ? ' · ' + o.scenes.join('/') : ''}）`,
              variant: Array.isArray(o.scenes) && o.scenes.includes(activeScene) ? 'btn-olive' : 'btn-outline',
              onClick: () => {
                const valid = o.itemIds.filter(id => state.items.some(i => i.id === id));
                state.dailyDraft.date = state.calendar.selectedDate;
                state.dailyDraft.initializedDate = state.calendar.selectedDate;
                state.dailyDraft.itemIds = valid;
                state.dailyDraft.lockedIds = new Set(valid);
                state.dailyDraft.previewingNew = true;
                renderCalendar();
                showToast(`已载入「${o.name}」到预览，点「穿上并记录」即可打卡`);
              }
            })),
            { label: '取消', variant: 'btn-outline' }
          ]
        });
      }

      async function wearCurrentDailyPreview() {
        const targetDate = state.calendar.selectedDate;
        const ids = state.dailyDraft.itemIds.filter(id => state.items.some(i => i.id === id));
        if (ids.length === 0) {
          showToast('当前造型没有单品，请点「换一套」或点左侧 + 选衣');
          return;
        }
        // IMPORTANT: capture previously logged items & config snapshots BEFORE mutating!
        const origDailyLooks = deepClone(state.config.dailyLooks || {});
        const origDailyMeta = deepClone(state.config.dailyMeta || {});
        const origActiveLookIdx = state.dailyDraft.activeLookIdx || 0;
        const prevScene = (state.config.dailyMeta && state.config.dailyMeta[targetDate]?.scene) || getActiveSceneForDate(targetDate);
        const wearMapBefore = buildDateWearMap();
        const prevLoggedIds = wearMapBefore.get(targetDate)?.items
          ? Array.from(new Set(wearMapBefore.get(targetDate).items.map(i => i.id))).filter(id => state.items.some(x => x.id === id))
          : [];

        const updated = [];
        const origs = [];
        let skippedCount = 0;
        for (const id of ids) {
          const idx = state.items.findIndex(i => i.id === id);
          if (idx !== -1) {
            const orig = deepClone(state.items[idx]);
            const alreadyLoggedToday = Array.isArray(orig.wearHistory) && orig.wearHistory.includes(targetDate);
            if (alreadyLoggedToday) {
              skippedCount++;
              continue;
            }
            origs.push(orig);
            const next = deepClone(orig);
            applyWearOnDate(next, targetDate, 1);
            state.items[idx] = next;
            updated.push(next);
          }
        }
        const scene = getActiveSceneForDate(targetDate);
        state.config.dailyMeta = {
          ...(state.config.dailyMeta || {}),
          [targetDate]: { scene, temp: getEffectiveTemp(targetDate) }
        };

        // Persist look cleanly into dailyLooks[targetDate]
        if (!state.config.dailyLooks || typeof state.config.dailyLooks !== 'object') {
          state.config.dailyLooks = {};
        }
        let looks = Array.isArray(state.config.dailyLooks[targetDate])
          ? deepClone(state.config.dailyLooks[targetDate])
          : (prevLoggedIds.length > 0 ? [{ id: genId('look'), label: prevScene, itemIds: prevLoggedIds }] : []);

        if (state.dailyDraft.creatingNewLook || looks.length === 0) {
          looks.push({ id: genId('look'), label: scene, itemIds: [...ids] });
          state.dailyDraft.activeLookIdx = looks.length - 1;
        } else {
          const idxLook = Math.max(0, Math.min(state.dailyDraft.activeLookIdx || 0, looks.length - 1));
          looks[idxLook] = { ...looks[idxLook], label: looks[idxLook].label || scene, itemIds: [...ids] };
          state.dailyDraft.activeLookIdx = idxLook;
        }
        state.config.dailyLooks[targetDate] = looks;

        const wasCreatingNew = state.dailyDraft.creatingNewLook;
        await db.put('settings', state.config);
        state.dailyDraft.previewingNew = false;
        state.dailyDraft.creatingNewLook = false;

        if (updated.length === 0) {
          markLocalDirty();
          renderActiveTab();
          showToast(wasCreatingNew
            ? `已保存为今日第 ${looks.length} 套「${scene}」（共用单品未重复记次）`
            : `${targetDate} 造型已更新（当日已记过单品未重复记次）`);
          return;
        }

        await db.putMany('items', updated);
        markLocalDirty();
        renderActiveTab();

        const msg = wasCreatingNew
          ? `已保存今日第 ${looks.length} 套「${scene}」（新增 ${updated.length} 件 +1${skippedCount > 0 ? `，共用 ${skippedCount} 件不重复` : ''}）`
          : (skippedCount > 0
            ? `已补记新增的 ${updated.length} 件单品 +1（已跳过当日记过的 ${skippedCount} 件）`
            : `已穿上并记录 ${targetDate}（${updated.length} 件单品 +1）`);
        showToast(msg, async () => {
          await db.putMany('items', origs);
          origs.forEach(o => {
            const idx = state.items.findIndex(i => i.id === o.id);
            if (idx !== -1) state.items[idx] = o;
          });
          state.config.dailyLooks = origDailyLooks;
          state.config.dailyMeta = origDailyMeta;
          state.dailyDraft.activeLookIdx = origActiveLookIdx;
          await db.put('settings', state.config);
          markLocalDirty();
          renderActiveTab();
          showToast('已撤销本次打卡');
        });
      }

      
      function inferWishTemp(wish) {
        const seasons = Array.isArray(wish.seasons) ? wish.seasons : [];
        if (seasons.includes('冬') && !seasons.includes('夏')) return 6;
        if (seasons.includes('夏') && !seasons.includes('冬') && !seasons.includes('秋')) return 28;
        return 17;
      }

      function generateWishPairing(wishId, reroll = false) {
        const wish = state.wishlist.find(w => w.id === wishId);
        if (!wish) return;
        const virtualWish = {
          ...wish,
          id: '__wish_preview__',
          fit: '',
          iconType: 'auto'
        };
        const temp = inferWishTemp(wish);
        const scene = state.config.activeScene || '日常上课';
        const prevExclude = reroll && state.wishPair.pairedIds.length > 0
          ? new Set(state.wishPair.pairedIds.slice(0, 2))
          : new Set();

        let ids = buildSmartOutfitIds([virtualWish], temp, scene, false, prevExclude)
          .filter(id => id !== '__wish_preview__');
        if (ids.length === 0 && prevExclude.size > 0) {
          ids = buildSmartOutfitIds([virtualWish], temp, scene, false)
            .filter(id => id !== '__wish_preview__');
        }
        state.wishPair.wishId = wishId;
        state.wishPair.pairedIds = ids;
        renderWishPairModal();
      }

      function renderWishPairModal() {
        const wish = state.wishlist.find(w => w.id === state.wishPair.wishId);
        if (!wish) return;
        const virtualWish = { ...wish, id: '__wish_preview__', fit: '', iconType: 'auto' };
        const pairedItems = state.wishPair.pairedIds
          .map(id => state.items.find(i => i.id === id))
          .filter(Boolean);
        const outfitItems = [virtualWish, ...pairedItems]
          .sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9));

        // Redundancy & Wardrobe Gap Analysis
        const sameCatItems = state.items.filter(i => i.category === wish.category);
        const sameCatColorItems = sameCatItems.filter(i => i.color === wish.color);
        const isWarn = sameCatColorItems.length >= 1;
        const overlapHtml = sameCatColorItems.length > 0
          ? `<strong>衣橱重复度提醒：</strong>现有衣橱已有 <strong>${sameCatColorItems.length} 件</strong>同品类同色系（${escapeHtml(wish.category)} · ${escapeHtml(wish.color)}），同品类共 ${sameCatItems.length} 件：<div style="margin-top:4px; color:var(--ink-secondary);">${sameCatColorItems.slice(0, 4).map(i => `「${escapeHtml(i.name)}」`).join('、')}${sameCatColorItems.length > 4 ? '…' : ''}</div>`
          : `<strong>衣橱缺口检查：</strong>现有衣橱中暂无「${escapeHtml(wish.category)} · ${escapeHtml(wish.color)}」（同品类共 ${sameCatItems.length} 件），属于较干净的补充色。`;

        const uniqueHexes = [];
        for (const it of outfitItems) {
          const hx = resolveVisualHex(it).toLowerCase();
          if (!uniqueHexes.includes(hx)) uniqueHexes.push(hx);
        }

        document.getElementById('wishPairTitle').textContent = `搭配可能性 · ${wish.name}`;
        document.getElementById('wishPairBody').innerHTML = `
          <div class="wish-pair-hero">
            ${buildMinimalistAvatarSvg(outfitItems)}
            <div class="avatar-palette-bar" style="margin-top:8px;">
              ${uniqueHexes.slice(0, 6).map(hx => `<span class="avatar-palette-dot" style="background:${hx};"></span>`).join('')}
            </div>
            <div class="ui-verbose-hint" style="font-size:11px; color:var(--ink-muted); margin-top:6px;">
              虚拟上身效果 · 已自动避开异地与封存单品
            </div>
          </div>

          <div class="wish-overlap-box ${isWarn ? 'warn' : ''}">
            ${overlapHtml}
          </div>

          <div style="font-size:12px; font-weight:600; color:var(--ink-secondary); margin-bottom:8px;">
            本次配对的现有单品（共 ${pairedItems.length} 件，点击「换」可单换该件）
          </div>
          <div class="rank-list">
            <div class="rank-row" style="border-color:var(--accent-olive); background:var(--accent-olive-soft); cursor:default;">
              ${renderRowThumb(virtualWish)}
              <div class="rank-info">
                <div class="rank-name">${escapeHtml(wish.name)} <span class="mini-tag olive" style="margin-left:4px;">愿望单</span></div>
                <div class="rank-meta tabular">${escapeHtml(wish.category)} · ${escapeHtml(formatColorFull(wish))} · ${formatMoney(wish.price)}</div>
              </div>
            </div>
            ${pairedItems.length === 0
              ? `<div style="text-align:center; padding:12px; font-size:12px; color:var(--ink-muted);">手边衣橱暂无其他可配对的常穿单品</div>`
              : pairedItems.map(item => `
                <div class="rank-row" style="cursor:default;">
                  ${renderRowThumb(item)}
                  <div class="rank-info">
                    <div class="rank-name">${escapeHtml(item.name)}</div>
                    <div class="rank-meta tabular">${escapeHtml(item.category)} · ${escapeHtml(formatColorFull(item))} · 已穿 ${item.wearCount || 0} 次</div>
                  </div>
                  <button class="btn-ghost-sm" data-wish-swap-slot="${escapeHtml(item.id)}" type="button" style="height:28px; font-size:11px; flex-shrink:0;">↻ 换</button>
                </div>
              `).join('')
            }
          </div>
        `;
        openModal('wishPairModal');
      }

      /* ---------- Travel / Trip Capsule Packing Engine ---------- */
      async function searchTripCities(query) {
        const box = document.getElementById('tripCityResults');
        const q = String(query || '').trim();
        if (!q) { showToast('请输入目的地城市名'); return; }
        box.style.display = 'block';
        box.innerHTML = `<div style="font-size:12px; color:var(--ink-muted); padding:4px 0;">正在查询「${escapeHtml(q)}」...</div>`;
        try {
          const list = await fetchGeocodeCities(q, 4);
          if (list.length === 0) {
            box.innerHTML = `<div style="font-size:12px; color:var(--danger); padding:4px 0;">未找到该城市，可尝试简短城市名或使用下方手动温度</div>`;
            return;
          }
          box.innerHTML = `<div class="rank-list">` + list.map((c, idx) => `
            <button type="button" class="rank-row" data-pick-trip-city="${idx}" style="text-align:left; width:100%; padding:7px 9px;">
              <div class="rank-info">
                <div class="rank-name">${escapeHtml(c.name)}</div>
                <div class="rank-meta">${escapeHtml([c.admin1, c.country].filter(Boolean).join(' · '))}</div>
              </div>
              <span class="mini-tag olive">设为目的地</span>
            </button>
          `).join('') + `</div>`;
          box._tripCities = list;
        } catch {
          box.innerHTML = `<div style="font-size:12px; color:var(--danger); padding:4px 0;">网络受限，可直接在下方手动选择目的地体感温度</div>`;
        }
      }

      function syncTripPackHeaderTitle(cityOverride = '') {
        const titleEl = document.getElementById('tripPackTitle');
        if (!titleEl) return;
        const city = (cityOverride || state.tripPack.destCity?.name || '').trim();
        titleEl.textContent = city ? `行李 · ${city}` : '出行胶囊行李';
      }

      async function fetchTripDestWeather(city) {
        if (!city) return;
        state.tripPack.destCity = city;
        syncTripPackHeaderTitle(city.name);
        state.tripPack.loading = true;
        const sumEl = document.getElementById('tripPackSummary');
        if (sumEl) sumEl.innerHTML = `<strong>正在拉取「${escapeHtml(city.name)}」未来 16 日天气预报...</strong>`;
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(city.lat)}&longitude=${encodeURIComponent(city.lon)}&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=16`;
          const resp = await fetchWithTimeout(url, { cache: 'no-store' });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const json = await resp.json();
          const dTimes = Array.isArray(json.daily?.time) ? json.daily.time : [];
          const dMins = Array.isArray(json.daily?.temperature_2m_min) ? json.daily.temperature_2m_min : [];
          const dMaxs = Array.isArray(json.daily?.temperature_2m_max) ? json.daily.temperature_2m_max : [];
          const dCodes = Array.isArray(json.daily?.weather_code) ? json.daily.weather_code : [];
          const map = {};
          for (let i = 0; i < dTimes.length; i++) {
            const mn = typeof dMins[i] === 'number' ? Math.round(dMins[i]) : null;
            const mx = typeof dMaxs[i] === 'number' ? Math.round(dMaxs[i]) : null;
            map[dTimes[i]] = {
              minTemp: mn,
              maxTemp: mx,
              avgTemp: mn !== null && mx !== null ? Math.round((mn + mx) / 2) : 17,
              weatherCode: typeof dCodes[i] === 'number' ? dCodes[i] : null
            };
          }
          state.tripPack.destDailyMap = map;
          state.tripPack.loading = false;
          const tempSel = document.getElementById('tripTempSelect');
          if (tempSel) tempSel.value = 'auto';
          generateTripCapsule(false);
          showToast(`已获取「${city.name}」未来预报并刷新行李清单`);
        } catch {
          state.tripPack.loading = false;
          generateTripCapsule(false);
          showToast('目的地天气获取失败，已按季节估算');
        }
      }

      function computeTripTempInfo(startDateStr, days, overrideVal) {
        const destName = state.tripPack.destCity?.name || '';
        if (overrideVal && overrideVal !== 'auto') {
          const t = Number(overrideVal);
          return { avgTemp: t, minTemp: t - 3, maxTemp: t + 3, rainy: false, label: `${destName ? destName + ' · ' : ''}手动约 ${t}°C` };
        }
        const startD = parseLocalDate(startDateStr) || new Date();
        const temps = [];
        let rainy = false;
        let forecastHits = 0;
        const useDestMap = Boolean(state.tripPack.destCity && Object.keys(state.tripPack.destDailyMap || {}).length > 0);
        for (let i = 0; i < days; i++) {
          const d = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate() + i);
          const ds = getLocalDateStr(d);
          if (useDestMap && state.tripPack.destDailyMap[ds]) {
            const fc = state.tripPack.destDailyMap[ds];
            temps.push(fc.avgTemp);
            forecastHits++;
            if (isRainyWeather(fc.weatherCode)) rainy = true;
          } else {
            const s = getCurrentSeason(d);
            temps.push(s === '冬' ? 7 : (s === '夏' ? 28 : 17));
          }
        }
        const minT = Math.min(...temps);
        const maxT = Math.max(...temps);
        const avgT = Math.round(temps.reduce((a, b) => a + b, 0) / Math.max(1, temps.length));
        const srcText = forecastHits > 0
          ? `${destName} 预报 ${minT}~${maxT}°C`
          : (destName ? `${destName} 超出16日 · 估约 ${avgT}°C` : `请搜目的地城市（当前季节估约 ${avgT}°C）`);
        return { avgTemp: avgT, minTemp: minT, maxTemp: maxT, rainy, label: srcText + (rainy ? '（有雨）' : '') };
      }

      function generateTripCapsule(reroll = false) {
        const startVal = document.getElementById('tripStartInput')?.value || getLocalDateStr(new Date(Date.now() + 86400000));
        const days = Math.max(2, parseInt(document.getElementById('tripDaysInput')?.value, 10) || 4);
        const tempSel = document.getElementById('tripTempSelect')?.value || 'auto';
        const info = computeTripTempInfo(startVal, days, tempSel);

        const pool = state.items.filter(isEligibleForRandomOutfit);
        const chosen = [];
        const pickN = (subPool, count) => {
          const pickedList = [];
          for (let k = 0; k < count; k++) {
            const cand = pickBestFromPool(subPool, info.avgTemp, '通勤外出', [...chosen, ...pickedList], info.rainy);
            if (cand) pickedList.push(cand);
          }
          chosen.push(...pickedList);
        };

        const outerNeed = info.avgTemp >= 23 ? 0 : (days >= 5 ? 2 : 1);
        const topNeed = Math.min(5, Math.max(2, Math.ceil(days * 0.65)));
        const pantsNeed = Math.min(3, Math.max(1, Math.ceil(days / 3)));
        const shoeNeed = days >= 5 ? 2 : 1;

        if (outerNeed > 0) pickN(pool.filter(i => i.category === '外套'), outerNeed);
        pickN(pool.filter(i => i.category === '上装' || (info.avgTemp < 14 && i.category === '打底' && !['underwear', 'long_johns'].includes(inferSilhouetteType(i)))), topNeed);
        pickN(pool.filter(i => i.category === '裤装' && !['underwear', 'long_johns'].includes(inferSilhouetteType(i))), pantsNeed);
        pickN(pool.filter(i => i.category === '鞋履' && (info.avgTemp >= 25 || inferSilhouetteType(i) !== 'slippers')), shoeNeed);
        pickN(pool.filter(i => i.category === '包袋'), 1);
        if (info.avgTemp < 10) {
          pickN(pool.filter(i => i.category === '配饰' && ['neck_gaiter', 'neckwear', 'hat'].includes(inferSilhouetteType(i))), 1);
        }

        chosen.sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9));
        state.tripPack.itemIds = chosen.map(i => i.id);
        state.tripPack.checkedIds = new Set();
        state.tripPack.tempLabel = `${days} 天行程 · ${info.label}`;
        renderTripPackModal();
      }

      function renderTripPackModal() {
        syncTripPackHeaderTitle();
        const items = state.tripPack.itemIds.map(id => state.items.find(i => i.id === id)).filter(Boolean);
        const packed = items.filter(i => state.tripPack.checkedIds.has(i.id)).length;
        const sumEl = document.getElementById('tripPackSummary');
        const listEl = document.getElementById('tripPackList');
        if (sumEl) {
          sumEl.innerHTML = `<strong>${escapeHtml(state.tripPack.tempLabel)}</strong><div style="margin-top:3px; font-size:11px; color:var(--ink-secondary);">推荐携带 <strong>${items.length} 件</strong>可交叉复穿胶囊单品 · 已装袋 <strong class="tabular">${packed}/${items.length}</strong>（已自动排除异地、封存与清洗中）</div>`;
        }
        if (listEl) {
          if (items.length === 0) {
            listEl.innerHTML = `<div style="text-align:center; padding:18px; font-size:12px; color:var(--ink-muted);">手边暂无可打包的常穿单品</div>`;
          } else {
            listEl.innerHTML = items.map(item => {
              const checked = state.tripPack.checkedIds.has(item.id);
              return `
                <div class="trip-pack-item ${checked ? 'checked' : ''}" data-trip-toggle="${escapeHtml(item.id)}">
                  <span class="trip-check-box">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                  </span>
                  ${renderRowThumb(item)}
                  <div class="rank-info">
                    <div class="rank-name">${escapeHtml(item.name)}</div>
                    <div class="rank-meta">${escapeHtml(item.category)} · ${escapeHtml(formatColorFull(item))}${item.size ? ` · ${escapeHtml(item.size)}` : ''}</div>
                  </div>
                </div>
              `;
            }).join('');
          }
        }
      }

      /* ---------- Dust Blind Box (Temp & Warmth Aware) ---------- */
      function isWarmthSuitableForTemp(item, temp) {
        const w = estimateItemWarmth(item);
        const sil = inferSilhouetteType(item);
        if (temp < 8) {
          if (w <= 1 || sil === 'shorts' || sil === 'slippers' || sil === 'short_sleeve' || sil === 'tank') return false;
          return true;
        }
        if (temp < 16) {
          if (w <= 1 || sil === 'shorts' || sil === 'slippers') return false;
          return true;
        }
        if (temp < 23) {
          if (w >= 5 || sil === 'puffer') return false;
          return true;
        }
        if (item.category === '外套' || w >= 4 || sil === 'puffer' || sil === 'coat') return false;
        return true;
      }

      function runDustBlindBox() {
        const todayStr = getLocalDateStr();
        const todayTemp = getAdjustedTemp(todayStr);
        const dustCandidates = state.items.filter(item =>
          isEligibleForRandomOutfit(item) && getIdleInfo(item, state.config).isIdle
        );
        if (dustCandidates.length === 0) {
          showToast('当前没有可盘活的手边吃灰单品');
          return;
        }
        const tempMatched = dustCandidates.filter(i => isWarmthSuitableForTemp(i, todayTemp));
        const pool = tempMatched.length > 0 ? tempMatched : dustCandidates;
        const picked = pool[Math.floor(Math.random() * pool.length)];
        const wLevel = estimateItemWarmth(picked);

        state.calendar.selectedDate = todayStr;
        const nowD = new Date();
        state.calendar.year = nowD.getFullYear();
        state.calendar.month = nowD.getMonth();
        state.dailyDraft.date = todayStr;
        state.dailyDraft.initializedDate = todayStr;
        state.dailyDraft.creatingNewLook = hasLoggedLooks(todayStr);
        state.dailyDraft.itemIds = [picked.id];
        state.dailyDraft.lockedIds = new Set([picked.id]);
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

        const matchHint = tempMatched.length > 0
          ? `保暖${wLevel}档，适配今日 ${todayTemp}°C`
          : `今日 ${todayTemp}°C 无完全同温区吃灰衣，已从当季池随机抽取`;
        showToast(`抽中吃灰单品「${picked.name}」（${matchHint}），已围绕它配好整身`);
      }

      /* ---------- Editorial OOTD Poster Renderer (<canvas> PNG, Zero Dependencies) ---------- */
      function getCurrentStudioDisplayItems() {
        const selDate = state.calendar.selectedDate;
        const savedLooks = getDateLooks(selDate);
        const isShowingLogged = savedLooks.length > 0 && !state.dailyDraft.previewingNew;
        if (isShowingLogged) {
          const curLook = savedLooks[Math.max(0, Math.min(state.dailyDraft.activeLookIdx || 0, savedLooks.length - 1))];
          return (curLook?.itemIds || []).map(id => state.items.find(i => i.id === id)).filter(Boolean)
            .sort((a, b) => (DAILY_DISPLAY_ORDER[a.category] ?? 9) - (DAILY_DISPLAY_ORDER[b.category] ?? 9));
        }
        return state.dailyDraft.itemIds.map(id => state.items.find(i => i.id === id)).filter(Boolean)
          .sort((a, b) => (DAILY_DISPLAY_ORDER[a.category] ?? 9) - (DAILY_DISPLAY_ORDER[b.category] ?? 9));
      }

      let posterRenderSeq = 0;
      let posterRenderPromise = Promise.resolve();

      function renderOotdPosterCanvas() {
        const canvas = document.getElementById('ootdPosterCanvas');
        if (!canvas) return Promise.resolve();
        const mySeq = ++posterRenderSeq;
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;
        const dark = isEffectiveDark();

        const bg = dark ? '#181816' : '#F7F6F2';
        const cardBg = dark ? '#22221F' : '#FFFFFF';
        const borderCol = dark ? '#363530' : '#E6E2DA';
        const ink = dark ? '#F1EFE9' : '#1E1E1C';
        const subInk = dark ? '#ABA69D' : '#6F6B63';
        const mutedInk = dark ? '#7C7870' : '#9D988F';
        const olive = dark ? '#95A884' : '#54604B';
        const oliveSoft = dark ? 'rgba(149,168,132,0.16)' : '#ECF0E8';

        const showCity = Boolean(document.getElementById('posterShowCityChk')?.checked);
        const showTemp = Boolean(document.getElementById('posterShowTempChk')?.checked);
        const showItems = Boolean(document.getElementById('posterShowItemsChk')?.checked);

        const selDate = state.calendar.selectedDate || getLocalDateStr();
        const dayW = getWeatherForDate(selDate);
        const items = getCurrentStudioDisplayItems();
        const sceneLbl = document.getElementById('todaySceneLabel')?.textContent || getActiveSceneForDate(selDate);
        const pTag = getOutfitPaletteTag(items);

        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 2;
        ctx.strokeRect(28, 28, W - 56, H - 56);

        ctx.fillStyle = ink;
        ctx.font = '600 34px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('衣匣 · OOTD', 64, 96);

        ctx.fillStyle = subInk;
        ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(selDate.replace(/-/g, '.'), W - 64, 94);

        const metaParts = [sceneLbl];
        if (showCity && state.config.weatherCity?.name) metaParts.push(state.config.weatherCity.name);
        if (showTemp) metaParts.push(`${dayW.temp}°C`);
        ctx.fillStyle = mutedInk;
        ctx.font = '500 21px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(metaParts.join('  ·  '), 64, 134);

        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(64, 158);
        ctx.lineTo(W - 64, 158);
        ctx.stroke();

        const stageTop = 186;
        const stageH = showItems ? 640 : 820;
        ctx.fillStyle = cardBg;
        ctx.beginPath();
        ctx.roundRect(64, stageTop, W - 128, stageH, 24);
        ctx.fill();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const uniqueHexes = [];
        for (const it of items) {
          const hx = resolveVisualHex(it).toLowerCase();
          if (!uniqueHexes.includes(hx)) uniqueHexes.push(hx);
        }
        const dotCount = Math.min(6, uniqueHexes.length);
        const dotY = stageTop + stageH - (pTag ? 86 : 46);
        if (dotCount > 0) {
          const gap = 28;
          const startX = W / 2 - ((dotCount - 1) * gap) / 2;
          uniqueHexes.slice(0, dotCount).forEach((hx, idx) => {
            ctx.beginPath();
            ctx.arc(startX + idx * gap, dotY, 9.5, 0, Math.PI * 2);
            ctx.fillStyle = hx;
            ctx.fill();
            ctx.strokeStyle = borderCol;
            ctx.lineWidth = 2;
            ctx.stroke();
          });
        }
        if (pTag) {
          ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
          const tw = ctx.measureText(pTag).width;
          const pw = tw + 34;
          const ph = 36;
          const px = (W - pw) / 2;
          const py = dotY + 24;
          ctx.fillStyle = oliveSoft;
          ctx.beginPath();
          ctx.roundRect(px, py, pw, ph, 18);
          ctx.fill();
          ctx.fillStyle = olive;
          ctx.textAlign = 'center';
          ctx.fillText(pTag, W / 2, py + 25);
        }

        if (showItems && items.length > 0) {
          let ly = stageTop + stageH + 46;
          ctx.textAlign = 'left';
          ctx.fillStyle = mutedInk;
          ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
          ctx.fillText(`ITEMS (${items.length})`, 68, ly);
          ly += 34;
          const shown = items.slice(0, 6);
          const colW = (W - 148) / 2;
          shown.forEach((it, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const x = 68 + col * (colW + 20);
            const y = ly + row * 46;
            ctx.beginPath();
            ctx.arc(x + 8, y - 6, 6.5, 0, Math.PI * 2);
            ctx.fillStyle = resolveVisualHex(it);
            ctx.fill();
            ctx.strokeStyle = borderCol;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.fillStyle = ink;
            ctx.font = '500 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
            const label = it.name.length > 12 ? it.name.slice(0, 12) + '…' : it.name;
            ctx.fillText(label, x + 24, y);
          });
        }

        ctx.fillStyle = mutedInk;
        ctx.font = '500 17px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('WARDROBE · LONG-TERMISM ARCHIVE', W / 2, H - 54);

        const svgStr = buildMinimalistAvatarSvg(items).trim();
        const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        posterRenderPromise = new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            if (mySeq === posterRenderSeq) {
              const avAreaH = stageH - (pTag ? 136 : 96);
              const avH = Math.min(avAreaH, 540);
              const avW = avH * (180 / 332);
              ctx.drawImage(img, (W - avW) / 2, stageTop + 26, avW, avH);
            }
            URL.revokeObjectURL(url);
            resolve();
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve();
          };
          img.src = url;
        });
        return posterRenderPromise;
      }
