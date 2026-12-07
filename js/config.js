/* 衣匣 Wardrobe v3.1 — 模块 1/7：常量、工具函数、全局状态、主题与图片压缩 */
'use strict';

/* ======================================================================
         1. Constants & Metadata
         ====================================================================== */
      const DB_NAME = 'MinimalWardrobeDB';
      const DB_VERSION = 2;
      const UI_STATE_KEY = 'MinimalWardrobe_UIState_v2';
      const WEATHER_CACHE_KEY = 'MinimalWardrobe_WeatherCache_v1';
      const DEFAULT_SCENES = ['日常上课', '通勤外出', '休闲放松', '运动户外'];
      const GD_SESSION_TOKEN_KEY = 'MinimalWardrobe_GDToken_v1';
      const ONBOARDING_DONE_KEY = 'MinimalWardrobe_Onboarding_v31';

      const CATEGORIES = ['外套', '上装', '打底', '裤装', '鞋履', '包袋', '配饰'];
      const CATEGORY_ORDER = Object.fromEntries(CATEGORIES.map((c, idx) => [c, idx]));
      const DAILY_DISPLAY_ORDER = { '包袋': 0, '外套': 1, '上装': 2, '打底': 3, '裤装': 4, '鞋履': 5, '配饰': 6 };
      const FIT_CATEGORIES = new Set(['外套', '上装', '打底', '裤装']);
      const FITS = ['紧身', '修身', '合身', '宽松'];
      const PALETTES = [
        { key: 'olive', label: '原纸橄榄', light: '#F7F6F2', dark: '#181816', accent: '#54604B' },
        { key: 'celadon', label: '雾蓝青瓷', light: '#F3F6F8', dark: '#151A1F', accent: '#4A667A' },
        { key: 'terracotta', label: '红茶陶土', light: '#F9F5F0', dark: '#1C1714', accent: '#8C5840' },
        { key: 'ink', label: '松烟墨韵', light: '#F6F6F6', dark: '#151515', accent: '#2D2D2D' },
        { key: 'moss', label: '苔藓森林', light: '#F2F5F0', dark: '#151B16', accent: '#3F5E48' },
        { key: 'season', label: '随季节流转', light: '#F3F6F8', dark: '#181816', accent: '#8C5840' }
      ];

      function resolveEffectivePalette(pref) {
        const p = pref || 'olive';
        if (p === 'season') {
          const s = getCurrentSeason();
          if (s === '春') return 'celadon';
          if (s === '夏') return 'ink';
          if (s === '秋') return 'terracotta';
          return 'olive';
        }
        return PALETTES.some(x => x.key === p && x.key !== 'season') ? p : 'olive';
      }

      function applyWeatherAtmosphere(weatherCode, temp) {
        if (state.config.weatherAtmosphere === false) {
          document.documentElement.removeAttribute('data-atmosphere');
          return;
        }
        let atm = '';
        if (weatherCode !== null && weatherCode !== undefined) {
          if ((weatherCode >= 51 && weatherCode <= 67) || (weatherCode >= 80 && weatherCode <= 99)) atm = 'rainy';
          else if ((weatherCode >= 71 && weatherCode <= 77) || temp <= 5) atm = 'cold';
          else if (weatherCode <= 1) atm = 'sunny';
        } else if (typeof temp === 'number') {
          if (temp <= 5) atm = 'cold';
          else if (temp >= 20) atm = 'sunny';
        }
        if (atm) document.documentElement.setAttribute('data-atmosphere', atm);
        else document.documentElement.removeAttribute('data-atmosphere');
      }

      const SEASONS = ['春', '夏', '秋', '冬'];
      const COLORS = [
        { name: '黑色', hex: '#232322', shades: ['#171716', '#232322', '#343432', '#464643', '#2B2E33', '#363230'] },
        { name: '白色', hex: '#FAF9F5', shades: ['#FFFFFF', '#FAF9F5', '#F3EFE6', '#EAE4D7', '#EFEFF2', '#E5E2DC'] },
        { name: '灰色', hex: '#94938E', shades: ['#D4D3CE', '#B4B3AD', '#94938E', '#7B7E82', '#7C747E', '#575652'] },
        { name: '米/卡其', hex: '#D3C2A8', shades: ['#EAE0CE', '#D9CBB5', '#CBB99B', '#BFA882', '#C5B8A5', '#A99679'] },
        { name: '棕/咖', hex: '#7A5942', shades: ['#B08968', '#966F51', '#7A5942', '#644633', '#4E3629', '#7E6454'] },
        { name: '蓝色', hex: '#3B587A', shades: ['#A6BDD1', '#768EA6', '#4E7299', '#3C597E', '#2A3B52', '#1D293B'] },
        { name: '绿色', hex: '#556B53', shades: ['#A5B8A6', '#799D94', '#6B7A5E', '#526149', '#3E6555', '#2A4035'] },
        { name: '红色', hex: '#A64444', shades: ['#C76D6D', '#B04A4A', '#963A3A', '#7E2E32', '#63262B', '#A35852'] },
        { name: '橙色', hex: '#C97848', shades: ['#E0A074', '#CC8452', '#BC6C46', '#A85734', '#C47E43', '#8E492B'] },
        { name: '黄色', hex: '#D1B05B', shades: ['#E8D89C', '#DEC373', '#C9A94D', '#B38E38', '#C7B270', '#96762C'] },
        { name: '粉色', hex: '#C996A0', shades: ['#E8CDD2', '#D8B0B8', '#C996A0', '#B57F8A', '#AD7C83', '#996A75'] },
        { name: '紫色', hex: '#7D6A8A', shades: ['#C2B5CC', '#A190B0', '#7D6A8A', '#6A5378', '#754D61', '#4C3D59'] },
        { name: '多色/印花', hex: '#8E8981', isMulti: true, shades: ['#4A4946', '#8E8981', '#C8BDAE', '#4F6882', '#6A7B64', '#9E6256'] }
      ];
      const COLOR_MAP = Object.fromEntries(COLORS.map(c => [c.name, c.hex]));
      const COLOR_OBJ_MAP = Object.fromEntries(COLORS.map(c => [c.name, c]));

      function getColorDotAttrs(colorName, overrideHex = '') {
        if (overrideHex) {
          return { cls: 'color-dot', style: `background:${overrideHex};` };
        }
        const obj = COLOR_OBJ_MAP[colorName];
        if (obj && obj.isMulti) {
          return { cls: 'color-dot multicolor', style: '' };
        }
        return { cls: 'color-dot', style: `background:${(obj && obj.hex) || '#94938E'};` };
      }

      function migrateLegacyColor(item) {
        if (!item) return '黑色';
        const c = String(item.color || '').trim();
        if (COLOR_MAP[c]) return c;
        const hay = `${item.subColor || ''} ${item.name || ''} ${item.notes || ''}`;
        if (c === '大地色') {
          if (/深棕|深咖|棕色|棕竖纹|蜜褐|焦糖|灰褐|原木|咖啡|驼色/.test(hay)) return '棕/咖';
          return '米/卡其';
        }
        if (c === '暖色') {
          if (/梅子|紫/.test(hay)) return '紫色';
          if (/脏粉|粉/.test(hay)) return '粉色';
          if (/橙|陶土|砖红|橘/.test(hay)) return '橙色';
          if (/姜黄|黄/.test(hay)) return '黄色';
          if (/红黑大格|满印|拼色/.test(hay)) return '多色/印花';
          return '红色';
        }
        return '灰色';
      }

      function inferFitFromItem(item) {
        if (!item || !FIT_CATEGORIES.has(item.category)) return '';
        if (item.fit === '') return '';
        if (FITS.includes(item.fit)) return item.fit;
        if (item.fit === undefined || item.fit === null) {
          const hay = `${item.name || ''} ${item.notes || ''}`;
          if (/紧身/.test(hay)) return '紧身';
          if (/修身|稍紧/.test(hay)) return '修身';
          if (/宽松|宽腿|落肩|阔腿|廓形|面包|箱型/.test(hay)) return '宽松';
          if (/合身|合体|直筒/.test(hay)) return '合身';
        }
        return '';
      }

      function normalizeItemRecord(item) {
        if (!item) return item;
        const nextColor = migrateLegacyColor(item);
        const nextFit = inferFitFromItem(item);
        if (item.color !== nextColor || item.fit === undefined) {
          return { ...item, color: nextColor, fit: nextFit };
        }
        return item;
      }

      function normalizeWishRecord(wish) {
        if (!wish) return wish;
        const nextColor = migrateLegacyColor(wish);
        if (wish.color !== nextColor) {
          return { ...wish, color: nextColor };
        }
        return wish;
      }

      /* ======================================================================
         2. Date, Format & Pure Utility Helpers
         ====================================================================== */
      function getLocalDateStr(date = new Date()) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }

      function daysAgoDateStr(days) {
        const d = new Date();
        d.setDate(d.getDate() - days);
        return getLocalDateStr(d);
      }

      function parseLocalDate(str) {
        if (!str) return null;
        const parts = str.split('-').map(Number);
        if (parts.length !== 3 || parts.some(isNaN)) return null;
        return new Date(parts[0], parts[1] - 1, parts[2]);
      }

      function daysBetween(dateStr, refDateStr = getLocalDateStr()) {
        const a = parseLocalDate(dateStr);
        const b = parseLocalDate(refDateStr);
        if (!a || !b) return 0;
        return Math.max(0, Math.floor((b - a) / 86400000));
      }

      function genId(prefix = 'id') {
        return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      }

      function deepClone(obj) {
        if (typeof structuredClone === 'function') {
          try { return structuredClone(obj); } catch {}
        }
        return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
      }

      function sanitizeSvgPathD(d) {
        return String(d || '').replace(/[^0-9MLQHVCSAZmlqhvcsaz.,\s-]/g, '');
      }

      function rgbToHsl(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const l = (max + min) / 2;
        const d = max - min;
        let h = 0, s = 0;
        if (d !== 0) {
          s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
          if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
          else if (max === g) h = ((b - r) / d + 2) * 60;
          else h = ((r - g) / d + 4) * 60;
        }
        return { h, s, l, chroma: d * 255 };
      }

      function hexToHsl(hex) {
        const clean = sanitizeHexColor(hex, '#94938E').slice(1);
        const n = parseInt(clean, 16);
        return rgbToHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
      }

      const WARMTH_LABELS = [
        { val: 0, label: '自动' },
        { val: 1, label: '1 轻薄' },
        { val: 2, label: '2 适中' },
        { val: 3, label: '3 偏厚' },
        { val: 4, label: '4 保暖' },
        { val: 5, label: '5 抗寒' }
      ];

      function sanitizeHexColor(hex, fallback = '#94938E') {
        const s = String(hex || '').trim();
        return /^#[0-9a-f]{6}$/i.test(s) ? s : fallback;
      }

      function escapeHtml(str) {
        return String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function formatMoney(num) {
        const val = Number(num) || 0;
        return '¥' + (Number.isInteger(val) ? val.toLocaleString('zh-CN') : val.toFixed(1));
      }

      function formatColorFull(item) {
        return item.subColor ? `${item.color} · ${item.subColor}` : (item.color || '');
      }

      function formatSeasonsCompact(seasons) {
        if (!Array.isArray(seasons) || seasons.length === 0) return '';
        if (seasons.length === 4) return '四季';
        return seasons.join('/');
      }

      function hasPrice(item) {
        return Boolean(item) && item.price !== '' && item.price !== null && item.price !== undefined && !isNaN(Number(item.price));
      }

      function formatPriceDisplay(item) {
        return hasPrice(item) ? formatMoney(item.price) : '待填价';
      }

      function getItemLocation(item) {
        if (!item) return 'local';
        if (item.location === 'remote') return 'remote';
        if (item.location === 'local') return 'local';
        const txt = `${item.notes || ''} ${item.name || ''}`;
        if (/异地|不在身边|老家|很远的地方/.test(txt)) return 'remote';
        return 'local';
      }

      function isIncompleteItem(item) {
        return !hasPrice(item) || !item.image;
      }

      function hasPaidPrice(item) {
        return hasPrice(item) && Number(item.price) > 0;
      }

      function getEffectiveCpw(item) {
        if (!hasPaidPrice(item)) return -1;
        const price = Number(item.price) || 0;
        const wears = Number(item.wearCount) || 0;
        return wears > 0 ? price / wears : price;
      }

      function formatCpwLabel(item) {
        if (!hasPrice(item)) return '待填价';
        const price = Number(item.price) || 0;
        if (price === 0) return '已回本 / 免费';
        const wears = Number(item.wearCount) || 0;
        if (wears === 0) return `未穿 · ${formatMoney(price)}`;
        const cpw = price / wears;
        const formatted = cpw >= 100 ? Math.round(cpw) : cpw.toFixed(1).replace(/\.0$/, '');
        return `¥${formatted}/次`;
      }

      async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
        if (typeof AbortController !== 'function') {
          return window.fetch(url, options);
        }
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
          return await window.fetch(url, { ...options, signal: ctrl.signal });
        } catch (err) {
          if (err && err.name === 'AbortError') {
            throw new Error('网络请求超时，请检查网络后重试');
          }
          throw err;
        } finally {
          clearTimeout(timer);
        }
      }

      function isEligibleForRandomOutfit(item) {
        if (!item) return false;
        if (getItemLocation(item) !== 'local') return false;
        if (item.muteAlerts) return false;
        if (item.inLaundry) return false;
        if (/睡衣|居家/.test(item.name || '')) return false;
        return true;
      }

      function getCurrentSeason(date = new Date()) {
        const m = date.getMonth() + 1;
        if (m >= 3 && m <= 5) return '春';
        if (m >= 6 && m <= 8) return '夏';
        if (m >= 9 && m <= 11) return '秋';
        return '冬';
      }

      function getEffectiveDustMode(config) {
        if (config.dustSeasonMode) return config.dustSeasonMode;
        if (config.excludeOffSeason === false) return 'all';
        return 'auto';
      }

      function getActiveDustSeason(config) {
        const mode = getEffectiveDustMode(config);
        if (mode === 'all') return null;
        if (mode === 'auto') return getCurrentSeason();
        return mode;
      }

      function getIdleInfo(item, config) {
        if (item.muteAlerts) {
          return { isIdle: false, days: 0, label: '', isMuted: true };
        }
        if (getItemLocation(item) === 'remote') {
          return { isIdle: false, days: 0, label: '', isRemote: true };
        }
        const activeSeason = getActiveDustSeason(config);
        if (activeSeason) {
          const seasons = Array.isArray(item.seasons) ? item.seasons : [];
          if (seasons.length > 0 && !seasons.includes(activeSeason)) {
            return { isIdle: false, days: 0, label: '', offSeason: true };
          }
        }
        const today = getLocalDateStr();
        const wears = Number(item.wearCount) || 0;
        const ownedDays = item.purchaseDate ? daysBetween(item.purchaseDate, today) : 0;
        if (wears === 0) {
          if (item.purchaseDate && ownedDays >= config.zeroWearDays) {
            return { isIdle: true, days: ownedDays, label: `购入 ${ownedDays} 天未穿` };
          }
          return { isIdle: false, days: ownedDays, label: '' };
        }
        const refDate = item.lastWornDate || item.purchaseDate;
        if (!refDate) return { isIdle: false, days: 0, label: '' };
        const idleDays = daysBetween(refDate, today);
        if (idleDays >= config.idleDays) {
          return { isIdle: true, days: idleDays, label: `闲置 ${idleDays} 天` };
        }
        return { isIdle: false, days: idleDays, label: '' };
      }

      function getWishCoolingInfo(wish) {
        const coolDays = Math.max(1, Number(wish.coolDays) || 7);
        const elapsed = daysBetween(wish.addedDate || getLocalDateStr());
        const remaining = Math.max(0, coolDays - elapsed);
        const pct = Math.min(100, Math.round((elapsed / coolDays) * 100));
        return { coolDays, elapsed, remaining, pct, isReady: remaining === 0 };
      }

      
/* ======================================================================
         6. Application State
         ====================================================================== */
      const todayDate = new Date();
      const state = {
        items: [],
        outfits: [],
        wishlist: [],
        config: {
          key: 'config',
          idleDays: 60,
          zeroWearDays: 30,
          excludeOffSeason: true,
          dustSeasonMode: 'auto', // 'auto' | '春' | '夏' | '秋' | '冬' | 'all'
          tombstones: { items: {}, outfits: {}, wishlist: {}, customSilhouettes: {} },
          scenes: [...DEFAULT_SCENES],
          activeScene: '日常上课',
          weatherCity: null, // { name, admin, lat, lon }
          dailyMeta: {}, // 'YYYY-MM-DD' -> { scene, tempText }
          dailyLooks: {}, // 'YYYY-MM-DD' -> [{ id, label, itemIds }]
          avatar: {
            hairStyle: 'side_part',
            hairColor: '#262523',
            customHair: { back: [], front: [] }
          },
          customSilhouettes: [],
          initialized: true,
          imageFitMode: 'cover',
          theme: 'system', // 'system' | 'light' | 'dark'
          palette: 'olive', // 'olive' | 'celadon' | 'terracotta' | 'ink' | 'moss' | 'season'
          weatherAtmosphere: true,
          hideNavLabels: false,
          minimalUi: false,
          tempOffset: 0,
          onboardingDone: false
        },
        syncConfig: {
          key: 'syncConfig',
          provider: 'none', // 'none' | 'github'
          github: {
            owner: '',
            repo: '',
            branch: 'main',
            path: 'wardrobe-sync.json',
            token: '',
            autoSync: true
          },
          gdrive: {
            clientId: '',
            fileName: 'wardrobe-sync.json',
            fileId: '',
            lastArchiveMonth: '',
            lastArchiveAt: 0
          },
          lastSyncedAt: 0,
          lastRemoteVersion: '',
          dirty: false
        },
        syncRuntime: {
          syncing: false,
          archiving: false,
          lastError: '',
          lastAutoCheckAt: 0,
          gdriveAccessToken: '',
          gdriveTokenExpiresAt: 0,
          gisLoaded: false
        },
        activeTab: 'outfits',
        outfitsSubTab: 'calendar', // 'calendar' (今日穿搭) | 'templates' (搭配模板)
        monthCalExpanded: false,
        avatarFocusMode: true,
        extraFiltersOpen: false,
        outfitSceneFilter: '全部',
        outfitSearch: '',
        wishPair: {
          wishId: null,
          pairedIds: []
        },
        weather: {
          loading: false,
          currentTemp: null,
          minTemp: null,
          maxTemp: null,
          weatherCode: null,
          hourlyTemps: [],
          morningTemp: null,
          noonTemp: null,
          eveningTemp: null,
          dailyMap: {},
          manualTemp: null,
          fetchedAt: 0
        },
        dailyDraft: {
          date: getLocalDateStr(todayDate),
          initializedDate: '',
          itemIds: [],
          lockedIds: new Set(),
          previewingNew: false,
          activeLookIdx: 0,
          creatingNewLook: false
        },
        batchMode: false,
        batchSelectedIds: new Set(),
        editQueueIds: [],
        calendar: {
          year: todayDate.getFullYear(),
          month: todayDate.getMonth(), // 0-indexed
          selectedDate: getLocalDateStr(todayDate),
          modalMode: 'diy', // 'diy' (adjust preview) | 'log' (directly log wear to date)
          logSelectedIds: new Set(),
          logPickerCat: '全部',
          logPickerSearch: ''
        },
        wishlistFilter: 'cooling', // 'cooling' | 'done'
        filters: {
          search: '',
          location: 'local', // 'local' | 'remote' | 'all'
          incompleteOnly: false,
          laundryOnly: false,
          cooledOnly: false,
          category: '全部',
          silhouette: '全部',
          color: '全部',
          season: '全部',
          sort: 'grouped'
        },
        eyedropper: {
          target: 'item', // 'item' | 'wish'
          hex: '#94938E',
          dragging: false
        },
        sketch: {
          mode: 'garment', // 'garment' | 'hair'
          category: '上装',
          colorHex: '#94938E',
          hairLayer: 'front', // 'front' | 'back'
          tool: 'fill', // 'fill' | 'line'
          mirror: true,
          showGrid: true,
          penOnly: false,
          strokeWidth: 2.3,
          strokes: [], // garment strokes
          hairBack: [],
          hairFront: [],
          redoStack: [],
          drawing: false,
          activePointerId: null,
          currentPts: []
        },
        insights: {
          cpwMode: 'high', // 'high' | 'low' | 'freq'
          rankCategory: '全部',
          distMode: 'category', // 'category' | 'color' | 'season'
          recapMonth: getLocalDateStr(todayDate).slice(0, 7)
        },
        tripPack: {
          destCity: null, // { name, admin, lat, lon }
          destDailyMap: {},
          loading: false,
          itemIds: [],
          checkedIds: new Set(),
          tempLabel: ''
        },
        formDraft: {
          image: '',
          color: '黑色',
          visualHex: '#232322',
          fit: '',
          warmth: 0,
          seasons: ['春', '秋'],
          location: 'local',
          muteAlerts: false,
          iconType: 'auto',
          showAllSil: false
        },
        wishDraft: {
          image: '',
          color: '米/卡其',
          visualHex: '#D3C2A8',
          seasons: ['秋', '冬']
        },
        outfitDraft: {
          selectedIds: new Set(),
          scenes: [],
          pickerCat: '全部',
          pickerSearch: ''
        },
        detailItemId: null,
        detailFitCover: false,
        detailWishId: null,
        detailWishFitCover: false,
        lastKnownToday: getLocalDateStr(todayDate),
        uiStateTimer: null,
        draftSaveTimer: null,
        toastTimer: null,
        undoCallback: null
      };

      
/* ======================================================================
         3. Theme Management (System Auto + Manual Override)
         ====================================================================== */
      const darkMediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

      function isEffectiveDark() {
        const pref = state.config.theme || 'system';
        if (pref === 'dark') return true;
        if (pref === 'light') return false;
        return Boolean(darkMediaQuery && darkMediaQuery.matches);
      }

      let themeMorphTimer = null;

      function transitionThemeChange(applyFn, sourceEvent = null) {
        const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduceMotion) {
          applyFn();
          return;
        }

        // Compute origin point from tapped button or click coordinates
        let x = window.innerWidth - 36;
        let y = 28;
        if (sourceEvent) {
          if (typeof sourceEvent.clientX === 'number' && sourceEvent.clientX > 0) {
            x = sourceEvent.clientX;
            y = sourceEvent.clientY;
          } else if (sourceEvent.currentTarget && sourceEvent.currentTarget.getBoundingClientRect) {
            const r = sourceEvent.currentTarget.getBoundingClientRect();
            x = r.left + r.width / 2;
            y = r.top + r.height / 2;
          }
        }

        // Layer 1: Native View Transitions circular ink-wash bloom (Android Chrome / modern desktop)
        if (typeof document.startViewTransition === 'function') {
          const maxRadius = Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y)
          );
          const vt = document.startViewTransition(() => {
            applyFn();
          });
          vt.ready.then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`,
                  `circle(${maxRadius.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`
                ]
              },
              {
                duration: 560,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)'
              }
            );
          }).catch(() => {});
          return;
        }

        // Layer 2: Soft CSS color-morph fallback
        document.documentElement.classList.add('theme-morphing');
        applyFn();
        if (themeMorphTimer) clearTimeout(themeMorphTimer);
        themeMorphTimer = setTimeout(() => {
          document.documentElement.classList.remove('theme-morphing');
          themeMorphTimer = null;
        }, 560);
      }

      function applyTheme() {
        const pref = state.config.theme || 'system';
        document.documentElement.setAttribute('data-theme', pref);
        document.documentElement.classList.toggle('nav-icon-only', Boolean(state.config.hideNavLabels));
        document.documentElement.classList.toggle('minimal-ui', Boolean(state.config.minimalUi));
        const navLblChk = document.getElementById('settingHideNavLabels');
        if (navLblChk) navLblChk.checked = Boolean(state.config.hideNavLabels);
        const minUiChk = document.getElementById('settingMinimalUi');
        if (minUiChk) minUiChk.checked = Boolean(state.config.minimalUi);
        const dark = isEffectiveDark();
        document.documentElement.classList.toggle('is-dark', dark);
        const palPref = state.config.palette || 'olive';
        const effPal = resolveEffectivePalette(palPref);
        if (effPal === 'olive') document.documentElement.removeAttribute('data-palette');
        else document.documentElement.setAttribute('data-palette', effPal);
        const palObj = PALETTES.find(x => x.key === effPal) || PALETTES[0];
        const meta = document.getElementById('themeColorMeta');
        if (meta) meta.setAttribute('content', dark ? palObj.dark : palObj.light);
        const atmChk = document.getElementById('settingWeatherAtmosphere');
        if (atmChk) atmChk.checked = state.config.weatherAtmosphere !== false;
        const palGrid = document.getElementById('palettePickerGrid');
        if (palGrid) {
          palGrid.innerHTML = PALETTES.map(p => `
            <button type="button" class="palette-chip ${palPref === p.key ? 'active' : ''}" data-set-palette="${p.key}">
              <span class="palette-swatch-pair"><span style="background:${p.light};"></span><span style="background:${p.accent};"></span></span>
              <span>${p.label}</span>
            </button>
          `).join('');
        }
        const appPill = document.getElementById('appearanceSummaryPill');
        if (appPill) {
          const prefObj = PALETTES.find(x => x.key === palPref) || PALETTES[0];
          const modeTxt = state.config.theme === 'dark' ? '深色' : (state.config.theme === 'light' ? '浅色' : '跟随系统');
          appPill.textContent = `${prefObj.label} · ${modeTxt}`;
        }

        // Update header theme icon & tooltip
        const btn = document.getElementById('themeCycleBtn');
        const iconWrap = document.getElementById('themeCycleIcon');
        if (btn && iconWrap) {
          if (pref === 'system') {
            btn.title = '外观：跟随系统（点击切换）';
            iconWrap.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" opacity="0.25"/></svg>`;
          } else if (pref === 'dark') {
            btn.title = '外观：深色暖炭（点击切换）';
            iconWrap.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
          } else {
            btn.title = '外观：浅色纸感（点击切换）';
            iconWrap.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
          }
        }

        // Sync settings segmented buttons
        document.querySelectorAll('[data-set-theme]').forEach(el => {
          el.classList.toggle('active', el.dataset.setTheme === pref);
        });
        syncSegmentedControl(document.getElementById('themeOptSystem')?.parentElement, true);
      }

      if (darkMediaQuery) {
        const onSysThemeChange = () => {
          if ((state.config.theme || 'system') === 'system') applyTheme();
        };
        if (darkMediaQuery.addEventListener) {
          darkMediaQuery.addEventListener('change', onSysThemeChange);
        } else if (darkMediaQuery.addListener) {
          darkMediaQuery.addListener(onSysThemeChange);
        }
      }

      
/* ======================================================================
         7. Client-Side Image Compression (<canvas>, max 720px, JPEG 0.78)
         ====================================================================== */
      function compressImageFile(file, maxDim = 720, quality = 0.78) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('读取图片失败'));
          reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('解析图片失败'));
            img.onload = () => {
              let { width, height } = img;
              if (width > maxDim || height > maxDim) {
                if (width >= height) {
                  height = Math.round((height * maxDim) / width);
                  width = maxDim;
                } else {
                  width = Math.round((width * maxDim) / height);
                  height = maxDim;
                }
              }
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              const wantsAlpha = file && (file.type === 'image/png' || file.type === 'image/webp');
              let dataUrl = '';
              if (wantsAlpha) {
                ctx.drawImage(img, 0, 0, width, height);
                const webpUrl = canvas.toDataURL('image/webp', 0.82);
                if (webpUrl.startsWith('data:image/webp')) {
                  dataUrl = webpUrl;
                }
              }
              if (!dataUrl) {
                ctx.fillStyle = '#F0EDE7';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                dataUrl = canvas.toDataURL('image/jpeg', quality);
              }
              const approxKb = Math.round((dataUrl.length * 3) / 4 / 1024);
              resolve({ dataUrl, approxKb });
            };
            img.src = reader.result;
          };
          reader.readAsDataURL(file);
        });
      }
