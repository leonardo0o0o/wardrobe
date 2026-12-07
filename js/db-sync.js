/* 衣匣 Wardrobe v3.1 — 模块 3/7：IndexedDB 本地数据库、示例数据、GitHub 同步、Google 云盘归档与导入导出 */
'use strict';

/* ======================================================================
         5. IndexedDB Wrapper (MinimalWardrobeDB v2)
         ====================================================================== */
      class WardrobeDB {
        constructor() {
          this.db = null;
        }

        async open() {
          if (this.db) return this.db;
          return new Promise((resolve, reject) => {
            if (!window.indexedDB) {
              reject(new Error('当前浏览器不支持 IndexedDB'));
              return;
            }
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (e) => {
              const db = e.target.result;
              if (!db.objectStoreNames.contains('items')) {
                db.createObjectStore('items', { keyPath: 'id' });
              }
              if (!db.objectStoreNames.contains('outfits')) {
                db.createObjectStore('outfits', { keyPath: 'id' });
              }
              if (!db.objectStoreNames.contains('wishlist')) {
                db.createObjectStore('wishlist', { keyPath: 'id' });
              }
              if (!db.objectStoreNames.contains('settings')) {
                db.createObjectStore('settings', { keyPath: 'key' });
              }
            };
            req.onsuccess = (e) => {
              this.db = e.target.result;
              resolve(this.db);
            };
            req.onerror = (e) => reject(e.target.error || new Error('打开本地数据库失败'));
          });
        }

        async getAll(storeName) {
          const db = await this.open();
          return new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readonly');
            const req = tx.objectStore(storeName).getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => reject(req.error);
          });
        }

        async get(storeName, key) {
          const db = await this.open();
          return new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readonly');
            const req = tx.objectStore(storeName).get(key);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
        }

        async put(storeName, record) {
          const db = await this.open();
          return new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readwrite');
            tx.objectStore(storeName).put(record);
            tx.oncomplete = () => resolve(record);
            tx.onerror = () => reject(tx.error);
          });
        }

        async putMany(storeName, records) {
          if (!records || records.length === 0) return;
          const db = await this.open();
          return new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            for (const rec of records) store.put(rec);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        }

        async delete(storeName, key) {
          const db = await this.open();
          return new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readwrite');
            tx.objectStore(storeName).delete(key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        }

        async clear(storeName) {
          const db = await this.open();
          return new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readwrite');
            tx.objectStore(storeName).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        }

        async replaceAllCollections({ items = [], outfits = [], wishlist = [], settings = null }) {
          const db = await this.open();
          return new Promise((resolve, reject) => {
            const stores = settings ? ['items', 'outfits', 'wishlist', 'settings'] : ['items', 'outfits', 'wishlist'];
            const tx = db.transaction(stores, 'readwrite');
            const sItems = tx.objectStore('items');
            const sOutfits = tx.objectStore('outfits');
            const sWishlist = tx.objectStore('wishlist');
            sItems.clear();
            sOutfits.clear();
            sWishlist.clear();
            for (const rec of items) sItems.put(rec);
            for (const rec of outfits) sOutfits.put(rec);
            for (const rec of wishlist) sWishlist.put(rec);
            if (settings) {
              tx.objectStore('settings').put(settings);
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('原子写入数据库失败'));
            tx.onabort = () => reject(tx.error || new Error('数据库事务已中止'));
          });
        }
      }

      const db = new WardrobeDB();

      
/* ======================================================================
         8. Demo Data Seeder (First Launch Only)
         ====================================================================== */
      function createDemoSeed() {
        const now = Date.now();
        const items = [
          {
            id: 'demo_item_1',
            name: '藏青短款立领羽绒服',
            category: '外套',
            color: '蓝色',
            subColor: '藏青',
            material: '90% 白鸭绒 / 防风锦纶',
            seasons: ['冬'],
            size: 'L',
            price: 899,
            purchaseDate: daysAgoDateStr(120),
            wearCount: 28,
            lastWornDate: daysAgoDateStr(2),
            wearHistory: [daysAgoDateStr(2), daysAgoDateStr(5), daysAgoDateStr(8), daysAgoDateStr(11)],
            notes: '冬季主力外套，蓬松保暖，搭配牛仔裤和卫裤都很稳。',
            image: buildDemoSvgUri('puffer', '#2B3A4E'),
            isDemo: true,
            createdAt: now - 6000,
            updatedAt: now - 6000
          },
          {
            id: 'demo_item_2',
            name: '岩兰雾灰牦牛绒毛衣',
            category: '上装',
            color: '灰色',
            subColor: '岩兰灰',
            material: '50% 牦牛绒 50% 羊毛',
            seasons: ['秋', '冬'],
            size: 'M',
            price: 580,
            purchaseDate: daysAgoDateStr(95),
            wearCount: 16,
            lastWornDate: daysAgoDateStr(3),
            wearHistory: [daysAgoDateStr(3), daysAgoDateStr(5), daysAgoDateStr(14)],
            notes: '亲肤松弛感强，秋冬高频中层。',
            image: buildDemoSvgUri('sweater', '#96938B'),
            isDemo: true,
            createdAt: now - 5000,
            updatedAt: now - 5000
          },
          {
            id: 'demo_item_3',
            name: '靛蓝直筒牛仔裤',
            category: '裤装',
            color: '蓝色',
            subColor: '66号靛蓝',
            material: '14oz 100% 纯棉丹宁',
            seasons: ['春', '夏', '秋', '冬'],
            size: '170/82A',
            price: 299,
            purchaseDate: daysAgoDateStr(180),
            wearCount: 42,
            lastWornDate: daysAgoDateStr(1),
            wearHistory: [daysAgoDateStr(1), daysAgoDateStr(2), daysAgoDateStr(5), daysAgoDateStr(8)],
            notes: '中高腰直筒裤脚 24.5cm，四季通用性价比之王。',
            image: buildDemoSvgUri('jeans', '#385273'),
            isDemo: true,
            createdAt: now - 4000,
            updatedAt: now - 4000
          },
          {
            id: 'demo_item_4',
            name: '纯白复古低帮板鞋',
            category: '鞋履',
            color: '白色',
            subColor: '做旧米白',
            material: '头层牛皮 / 橡胶底',
            seasons: ['春', '夏', '秋', '冬'],
            size: '42',
            price: 459,
            purchaseDate: daysAgoDateStr(150),
            wearCount: 31,
            lastWornDate: daysAgoDateStr(2),
            wearHistory: [daysAgoDateStr(2), daysAgoDateStr(5), daysAgoDateStr(9)],
            notes: '米白做旧鞋底，耐看百搭，通勤步行脚感舒适。',
            image: buildDemoSvgUri('sneaker', '#FAF8F3'),
            isDemo: true,
            createdAt: now - 3000,
            updatedAt: now - 3000
          },
          {
            id: 'demo_item_5',
            name: '原色纯亚麻猎装夹克',
            category: '外套',
            color: '米/卡其',
            visualHex: '#CBB99B',
            subColor: '原色燕麦',
            fit: '宽松',
            iconType: 'jacket',
            material: '100% 法国亚麻',
            seasons: ['春', '秋'],
            size: 'M',
            price: 640,
            purchaseDate: daysAgoDateStr(110),
            wearCount: 2,
            lastWornDate: daysAgoDateStr(74),
            wearHistory: [daysAgoDateStr(74), daysAgoDateStr(92)],
            notes: '春秋过渡季外搭，入冬后已闲置超过两个月。',
            image: '',
            isDemo: true,
            createdAt: now - 2000,
            updatedAt: now - 2000
          },
          {
            id: 'demo_item_6',
            name: '重磅牛津纺长袖衬衫',
            category: '上装',
            color: '黑色',
            subColor: '水洗炭黑',
            material: '100% 长绒棉牛津纺',
            seasons: ['春', '秋', '冬'],
            size: 'M',
            price: 249,
            purchaseDate: daysAgoDateStr(45),
            wearCount: 0,
            lastWornDate: '',
            wearHistory: [],
            notes: '故意留空商品图，展示无图时的「主色系+细分色」记忆色卡效果。',
            image: '',
            isDemo: true,
            createdAt: now - 1000,
            updatedAt: now - 1000
          }
        ];

        const outfits = [
          {
            id: 'demo_outfit_1',
            name: '秋冬松弛通勤套装',
            itemIds: ['demo_item_1', 'demo_item_2', 'demo_item_3', 'demo_item_4'],
            wearCount: 9,
            lastWornDate: daysAgoDateStr(2),
            wearHistory: [daysAgoDateStr(2), daysAgoDateStr(5)],
            notes: '5-12°C 日常主力搭配，藏青+岩兰灰+米白经典层次。',
            isDemo: true,
            createdAt: now - 1000,
            updatedAt: now - 1000
          }
        ];

        const wishlist = [
          {
            id: 'demo_wish_1',
            name: '双面呢中长款大衣',
            category: '外套',
            color: '棕/咖',
            visualHex: '#B08968',
            subColor: '暖驼色',
            material: '100% 澳洲美丽诺羊毛',
            seasons: ['秋', '冬'],
            price: 1680,
            coolDays: 14,
            addedDate: daysAgoDateStr(5),
            reason: '想补一件偏正式的冬季大衣，先冷静两周看现有藏青羽绒服是否已够用。',
            status: 'cooling',
            image: '',
            isDemo: true,
            createdAt: now - 2000,
            updatedAt: now - 2000
          },
          {
            id: 'demo_wish_2',
            name: '美利奴羊毛打底高领',
            category: '打底',
            color: '白色',
            subColor: '暖奶白',
            material: '100% 17.5μm 美利奴羊毛',
            seasons: ['秋', '冬'],
            price: 269,
            coolDays: 7,
            addedDate: daysAgoDateStr(10),
            reason: '衣橱缺少贴身浅色内搭，可提亮藏青外套和炭黑衬衫。',
            status: 'cooling',
            image: '',
            isDemo: true,
            createdAt: now - 1000,
            updatedAt: now - 1000
          }
        ];

        return { items, outfits, wishlist };
      }

      async function loadAllData() {
        try {
          const savedConfig = await db.get('settings', 'config');
          if (!savedConfig || !savedConfig.initialized) {
            const { items, outfits, wishlist } = createDemoSeed();
            await db.putMany('items', items);
            await db.putMany('outfits', outfits);
            await db.putMany('wishlist', wishlist);
            await db.put('settings', state.config);
          } else {
            state.config = { ...state.config, ...savedConfig };
            // If upgrading from v1 with no wishlist seeded yet and demo items still exist, seed demo wishlist once
            const existingWish = await db.getAll('wishlist');
            if (existingWish.length === 0 && !savedConfig.v2Migrated) {
              const { wishlist } = createDemoSeed();
              await db.putMany('wishlist', wishlist);
              state.config.v2Migrated = true;
              await db.put('settings', state.config);
            }
          }
          state.config.tombstones = normalizeTombstones(state.config.tombstones);
          state.config.avatar = normalizeAvatarConfig(state.config.avatar);
          if (!Array.isArray(state.config.customSilhouettes)) state.config.customSilhouettes = [];
          const savedSync = await db.get('settings', 'syncConfig');
          if (savedSync) {
            const mergedGh = { ...state.syncConfig.github, ...(savedSync.github || {}) };
            if (mergedGh.autoSync === undefined) mergedGh.autoSync = true;
            const mergedGd = { ...state.syncConfig.gdrive, ...(savedSync.gdrive || {}) };
            const migratedProv = savedSync.provider === 'github' ? 'github' : 'none';
            state.syncConfig = {
              ...state.syncConfig,
              ...savedSync,
              provider: migratedProv,
              key: 'syncConfig',
              github: mergedGh,
              gdrive: mergedGd
            };
          }
          await reloadAllCollectionsFromDB();
        } catch (err) {
          console.error(err);
          showToast('本地数据库初始化异常，请检查浏览器存储权限');
        }
      }

      async function reloadAllCollectionsFromDB() {
        const byNewest = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
        state.items = (await db.getAll('items')).map(normalizeItemRecord).sort(byNewest);
        state.outfits = (await db.getAll('outfits')).sort(byNewest);
        state.wishlist = (await db.getAll('wishlist')).map(normalizeWishRecord).sort(byNewest);
      }

      
/* ======================================================================
         19B. Dual Cloud Sync Engine (GitHub Private Repo + Google Drive 5T)
         ====================================================================== */
      function normalizeTombstones(raw) {
        const src = raw && typeof raw === 'object' ? raw : {};
        return {
          items: src.items && typeof src.items === 'object' ? { ...src.items } : {},
          outfits: src.outfits && typeof src.outfits === 'object' ? { ...src.outfits } : {},
          wishlist: src.wishlist && typeof src.wishlist === 'object' ? { ...src.wishlist } : {},
          customSilhouettes: src.customSilhouettes && typeof src.customSilhouettes === 'object' ? { ...src.customSilhouettes } : {}
        };
      }

      async function saveSyncConfig() {
        state.syncConfig.key = 'syncConfig';
        await db.put('settings', state.syncConfig);
        updateSyncUI();
      }

      function markLocalDirty() {
        if (!state.syncConfig.dirty) {
          state.syncConfig.dirty = true;
          db.put('settings', state.syncConfig).catch(() => {});
        }
        updateSyncUI();
      }

      async function recordTombstone(col, id) {
        if (!id) return;
        state.config.tombstones = normalizeTombstones(state.config.tombstones);
        state.config.tombstones[col][id] = Date.now();
        await db.put('settings', state.config);
      }

      function clearTombstone(col, id) {
        if (!id || !state.config.tombstones || !state.config.tombstones[col]) return;
        if (state.config.tombstones[col][id]) {
          delete state.config.tombstones[col][id];
          db.put('settings', state.config).catch(() => {});
        }
      }

      function buildSanitizedBackupPayload() {
        const cleanSettings = {
          key: 'config',
          idleDays: state.config.idleDays,
          zeroWearDays: state.config.zeroWearDays,
          excludeOffSeason: state.config.excludeOffSeason,
          dustSeasonMode: state.config.dustSeasonMode || 'auto',
          initialized: true,
          v2Migrated: true,
          scenes: Array.isArray(state.config.scenes) && state.config.scenes.length > 0 ? state.config.scenes : [...DEFAULT_SCENES],
          activeScene: state.config.activeScene || '日常上课',
          weatherCity: state.config.weatherCity || null,
          dailyMeta: state.config.dailyMeta || {},
          dailyLooks: state.config.dailyLooks || {},
          avatar: normalizeAvatarConfig(state.config.avatar),
          customSilhouettes: Array.isArray(state.config.customSilhouettes) ? state.config.customSilhouettes : [],
          imageFitMode: state.config.imageFitMode || 'cover',
          theme: state.config.theme || 'system',
          palette: state.config.palette || 'olive',
          weatherAtmosphere: state.config.weatherAtmosphere !== false,
          hideNavLabels: Boolean(state.config.hideNavLabels),
          minimalUi: Boolean(state.config.minimalUi),
          tempOffset: Math.max(-4, Math.min(4, Number(state.config.tempOffset) || 0)),
          onboardingDone: Boolean(state.config.onboardingDone),
          tombstones: normalizeTombstones(state.config.tombstones)
        };
        return {
          app: 'MinimalWardrobe',
          version: 2,
          exportedAt: new Date().toISOString(),
          settings: cleanSettings,
          tombstones: cleanSettings.tombstones,
          items: state.items,
          outfits: state.outfits,
          wishlist: state.wishlist
        };
      }

      function isGithubSyncConfigured(cfg = state.syncConfig) {
        if (!cfg || cfg.provider !== 'github') return false;
        const g = cfg.github || {};
        return Boolean((g.owner || '').trim() && (g.repo || '').trim() && (g.token || '').trim());
      }

      function isGdriveConfigured(cfg = state.syncConfig) {
        return Boolean((cfg?.gdrive?.clientId || '').trim());
      }

      function getSelectedArchiveMonth() {
        const val = (document.getElementById('gdArchiveMonthInput')?.value || '').trim();
        return /^\d{4}-\d{2}$/.test(val) ? val : getLocalDateStr().slice(0, 7);
      }

      function formatRelativeSyncTime(ts) {
        if (!ts) return '尚未同步';
        const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
        if (diffSec < 60) return '刚刚';
        if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
        if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
        const d = new Date(ts);
        return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      }

      function updateSyncUI() {
        const cfg = state.syncConfig;
        const configured = isGithubSyncConfigured(cfg);
        const online = navigator.onLine !== false;
        const syncing = state.syncRuntime.syncing;

        // 1. Header Cloud Sync Button (GitHub Daily Sync)
        const dot = document.getElementById('headerSyncDot');
        const icon = document.getElementById('headerSyncIcon');
        const btn = document.getElementById('headerSyncBtn');
        if (dot && icon && btn) {
          btn.style.display = (configured || syncing) ? 'inline-flex' : 'none';
          dot.className = 'sync-dot';
          icon.classList.toggle('sync-spinning', syncing);
          if (syncing) {
            dot.classList.add('dirty');
            btn.title = '正在与 GitHub 同步...';
          } else if (!configured) {
            btn.title = 'GitHub 自动同步未配置（点击前往设置）';
          } else if (!online) {
            btn.title = '当前离线（联网后将自动同步）';
          } else if (state.syncRuntime.lastError) {
            dot.classList.add('error');
            btn.title = `上次同步失败：${state.syncRuntime.lastError}`;
          } else if (cfg.dirty) {
            dot.classList.add('dirty');
            btn.title = '本地有未同步更改（点击一键同步）';
          } else if (cfg.lastSyncedAt) {
            dot.classList.add('synced');
            btn.title = `GitHub 已同步（${formatRelativeSyncTime(cfg.lastSyncedAt)}）`;
          } else {
            dot.classList.add('dirty');
            btn.title = '点击执行首次 GitHub 同步';
          }
        }

        // 2. Card 1: GitHub Daily Sync Panel
        const prov = cfg.provider === 'github' ? 'github' : 'none';
        document.querySelectorAll('[data-sync-provider]').forEach(el => {
          el.classList.toggle('active', el.dataset.syncProvider === prov);
        });
        syncSegmentedControl(document.getElementById('syncProvNone')?.parentElement, true);
        const ghBox = document.getElementById('syncGithubBox');
        const actWrap = document.getElementById('syncActionsWrap');
        if (ghBox) ghBox.style.display = prov === 'github' ? 'block' : 'none';
        if (actWrap) actWrap.style.display = prov === 'github' ? 'block' : 'none';

        const pill = document.getElementById('syncStatusPill');
        if (pill) {
          pill.className = 'sync-status-pill';
          if (prov === 'none') {
            pill.textContent = '未启用';
          } else if (syncing) {
            pill.classList.add('dirty');
            pill.textContent = '同步中...';
          } else if (!configured) {
            pill.textContent = '待填写配置';
          } else if (!online) {
            pill.textContent = '当前离线';
          } else if (state.syncRuntime.lastError) {
            pill.classList.add('error');
            pill.textContent = '同步异常';
          } else if (cfg.dirty) {
            pill.classList.add('dirty');
            pill.textContent = '有更改待同步';
          } else if (cfg.lastSyncedAt) {
            pill.classList.add('synced');
            pill.textContent = `${cfg.github.autoSync !== false ? '自动同步' : '已同步'} · ${formatRelativeSyncTime(cfg.lastSyncedAt)}`;
          } else {
            pill.textContent = '待首次同步';
          }
        }

        const syncNowBtn = document.getElementById('syncNowBtn');
        const syncNowLbl = document.getElementById('syncNowBtnLabel');
        if (syncNowBtn && syncNowLbl) {
          syncNowBtn.disabled = syncing;
          syncNowBtn.style.opacity = syncing ? '0.65' : '1';
          syncNowLbl.textContent = syncing ? '正在与 GitHub 合并同步...' : '立即智能双向同步';
        }

        const lastTimeEl = document.getElementById('syncLastTimeText');
        const dirtyEl = document.getElementById('syncDirtyText');
        if (lastTimeEl) {
          lastTimeEl.textContent = cfg.lastSyncedAt
            ? `GitHub 私有库 · 上次同步：${formatRelativeSyncTime(cfg.lastSyncedAt)}`
            : 'GitHub 私有库 · 尚未执行同步';
        }
        if (dirtyEl) {
          dirtyEl.textContent = cfg.dirty ? '本地有未上传更改' : (cfg.lastSyncedAt ? '两端已一致' : '');
          dirtyEl.style.color = cfg.dirty ? 'var(--accent-earth)' : 'var(--accent-olive)';
        }

        // 3. Card 2: Google Drive Monthly Archive Panel
        const originCode = document.getElementById('currentOriginCode');
        if (originCode) {
          originCode.textContent = location.origin && location.origin !== 'null' ? location.origin : '需通过 https:// 网址打开';
        }
        const gdConfigured = isGdriveConfigured(cfg);
        const archiving = state.syncRuntime.archiving;
        const curMonth = getLocalDateStr().slice(0, 7);
        const selMonth = getSelectedArchiveMonth();
        const gdPill = document.getElementById('gdArchiveStatusPill');
        if (gdPill) {
          gdPill.className = 'sync-status-pill';
          if (archiving) {
            gdPill.classList.add('dirty');
            gdPill.textContent = '归档中...';
          } else if (!gdConfigured) {
            gdPill.textContent = '未配置';
          } else if (cfg.gdrive.lastArchiveMonth === curMonth) {
            gdPill.classList.add('synced');
            gdPill.textContent = `${curMonth} 已归档`;
          } else {
            gdPill.classList.add('dirty');
            gdPill.textContent = `${curMonth} 待归档`;
          }
        }
        const gdBtn = document.getElementById('gdArchiveNowBtn');
        const gdBtnLbl = document.getElementById('gdArchiveBtnLabel');
        if (gdBtn && gdBtnLbl) {
          gdBtn.disabled = archiving;
          gdBtn.style.opacity = archiving ? '0.65' : '1';
          gdBtnLbl.textContent = archiving
            ? `正在归档 ${selMonth} 总结与快照...`
            : `一键归档 ${selMonth} 总结 + 完整快照`;
        }
        const gdLastEl = document.getElementById('gdArchiveLastText');
        const gdHintEl = document.getElementById('gdArchiveFilesHint');
        if (gdLastEl) {
          gdLastEl.textContent = cfg.gdrive.lastArchiveAt
            ? `上次归档：${cfg.gdrive.lastArchiveMonth || ''}（${formatRelativeSyncTime(cfg.gdrive.lastArchiveAt)}）`
            : '尚未执行月度归档';
        }
        if (gdHintEl) {
          gdHintEl.textContent = `生成 .md 复盘 + .json 快照`;
        }
      }

      function populateSyncFormFields() {
        const g = state.syncConfig.github || {};
        const d = state.syncConfig.gdrive || {};
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
        setVal('ghOwnerInput', g.owner);
        setVal('ghRepoInput', g.repo);
        setVal('ghBranchInput', g.branch || 'main');
        setVal('ghPathInput', g.path || 'wardrobe-sync.json');
        setVal('ghTokenInput', g.token);
        const autoChk = document.getElementById('ghAutoSyncCheck');
        if (autoChk) autoChk.checked = g.autoSync !== false;

        setVal('gdClientIdInput', d.clientId);
        const monthInp = document.getElementById('gdArchiveMonthInput');
        if (monthInp && !monthInp.value) monthInp.value = getLocalDateStr().slice(0, 7);
        // Auto-collapse configured sync & archive cards to keep 「我的」 clean and prevent accidental taps
        const ghDetails = document.getElementById('cloudSyncDetails');
        if (ghDetails) ghDetails.open = false;
        const gdDetails = document.getElementById('gdriveArchiveDetails');
        if (gdDetails) gdDetails.open = false;
        updateSyncUI();
      }

      function readSyncFormIntoState() {
        const g = state.syncConfig.github;
        const d = state.syncConfig.gdrive;
        const prevGhKey = `${g.owner}/${g.repo}/${g.branch}/${g.path}`;
        const prevClientId = d.clientId;

        g.owner = (document.getElementById('ghOwnerInput')?.value || '').trim();
        g.repo = (document.getElementById('ghRepoInput')?.value || '').trim();
        g.branch = (document.getElementById('ghBranchInput')?.value || '').trim() || 'main';
        g.path = (document.getElementById('ghPathInput')?.value || '').trim().replace(/^\/+/, '') || 'wardrobe-sync.json';
        g.token = (document.getElementById('ghTokenInput')?.value || '').trim();
        const autoChk = document.getElementById('ghAutoSyncCheck');
        if (autoChk) g.autoSync = Boolean(autoChk.checked);

        d.clientId = (document.getElementById('gdClientIdInput')?.value || '').trim();

        if (`${g.owner}/${g.repo}/${g.branch}/${g.path}` !== prevGhKey) {
          state.syncConfig.lastRemoteVersion = '';
        }
        if (d.clientId !== prevClientId) {
          d.fileId = '';
          state.syncRuntime.gdriveAccessToken = '';
          saveSessionGdToken('', '', 0);
          state.syncRuntime.gdriveTokenExpiresAt = 0;
        }
      }

      /* ---------- UTF-8 Safe Base64 Helpers (No Stack Overflow on 10MB+ JSON) ---------- */
      function utf8ToBase64(str) {
        return new Promise((resolve, reject) => {
          const blob = new Blob([str], { type: 'application/json;charset=utf-8' });
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('数据编码失败'));
          reader.onload = () => {
            const res = String(reader.result || '');
            const idx = res.indexOf(',');
            resolve(idx >= 0 ? res.slice(idx + 1) : res);
          };
          reader.readAsDataURL(blob);
        });
      }

      function base64ToUtf8(b64) {
        const clean = String(b64 || '').replace(/\s+/g, '');
        const bin = atob(clean);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder('utf-8').decode(bytes);
      }

      /* ---------- Smart Bidirectional Merge (Tombstones + UpdatedAt + Wear Union) ---------- */
      function mergeWearFields(newerRec, olderRec) {
        const countDates = (arr) => {
          const m = new Map();
          if (Array.isArray(arr)) {
            for (const d of arr) {
              if (d) m.set(d, (m.get(d) || 0) + 1);
            }
          }
          return m;
        };
        const mapNew = countDates(newerRec.wearHistory);
        const mapOld = countDates(olderRec.wearHistory);
        const tombsNew = newerRec.wearDateTombstones && typeof newerRec.wearDateTombstones === 'object' ? newerRec.wearDateTombstones : {};
        const tombsOld = olderRec.wearDateTombstones && typeof olderRec.wearDateTombstones === 'object' ? olderRec.wearDateTombstones : {};
        const mergedTombs = {};
        for (const d of new Set([...Object.keys(tombsNew), ...Object.keys(tombsOld)])) {
          mergedTombs[d] = Math.max(Number(tombsNew[d]) || 0, Number(tombsOld[d]) || 0);
        }

        const newTs = Number(newerRec.updatedAt || newerRec.createdAt || 0);
        const oldTs = Number(olderRec.updatedAt || olderRec.createdAt || 0);
        const allDates = new Set([...mapNew.keys(), ...mapOld.keys()]);

        const mergedHist = [];
        let extraWearsFromOlder = 0;
        let suppressedAny = false;
        for (const d of allDates) {
          let cNew = mapNew.get(d) || 0;
          let cOld = mapOld.get(d) || 0;
          const delTs = mergedTombs[d] || 0;
          // If one device explicitly deleted date `d` (delTs > 0 and its count is 0) while the other still has it,
          // suppress resurrection unless the other device actively logged a wear on `d` after delTs
          if (delTs > 0 && cNew === 0 && cOld > 0 && (delTs >= oldTs || !tombsOld[d])) {
            cOld = 0;
            suppressedAny = true;
          } else if (delTs > 0 && cOld === 0 && cNew > 0 && (delTs >= newTs || !tombsNew[d])) {
            cNew = 0;
            suppressedAny = true;
          }
          if (cOld > cNew) extraWearsFromOlder += (cOld - cNew);
          const maxC = Math.max(cNew, cOld);
          for (let i = 0; i < maxC; i++) mergedHist.push(d);
        }
        mergedHist.sort((a, b) => b.localeCompare(a));
        const cappedHist = mergedHist.slice(0, 120);

        const newCount = Number(newerRec.wearCount) || 0;
        const oldCount = Number(olderRec.wearCount) || 0;
        const mergedCount = suppressedAny
          ? Math.max(newCount + extraWearsFromOlder, cappedHist.length)
          : Math.max(newCount + extraWearsFromOlder, oldCount, cappedHist.length);
        const mergedLast = mergedCount === 0
          ? ''
          : (cappedHist[0] || (suppressedAny ? '' : (newerRec.lastWornDate || olderRec.lastWornDate || '')));

        return {
          wearHistory: cappedHist,
          wearCount: mergedCount,
          lastWornDate: mergedLast,
          wearDateTombstones: mergedTombs,
          wearChanged: extraWearsFromOlder > 0 || mergedCount !== newCount
        };
      }

      function mergeDailyLooks(localLooks, remoteLooks) {
        const L = localLooks && typeof localLooks === 'object' ? localLooks : {};
        const R = remoteLooks && typeof remoteLooks === 'object' ? remoteLooks : {};
        const out = {};
        const allDates = new Set([...Object.keys(R), ...Object.keys(L)]);
        for (const d of allDates) {
          const rArr = Array.isArray(R[d]) ? R[d] : [];
          const lArr = Array.isArray(L[d]) ? L[d] : [];
          const byId = new Map();
          for (const lk of [...rArr, ...lArr]) {
            if (!lk || !Array.isArray(lk.itemIds) || lk.itemIds.length === 0) continue;
            const key = lk.id || lk.itemIds.slice().sort().join(',');
            byId.set(key, deepClone(lk));
          }
          const merged = Array.from(byId.values());
          if (merged.length > 0) out[d] = merged;
        }
        return out;
      }

      function smartMergePayloads(localPayload, remotePayload) {
        const localTombs = normalizeTombstones(localPayload.tombstones || localPayload.settings?.tombstones);
        const remoteTombs = normalizeTombstones(remotePayload.tombstones || remotePayload.settings?.tombstones);
        const mergedTombs = { items: {}, outfits: {}, wishlist: {}, customSilhouettes: {} };

        for (const col of ['items', 'outfits', 'wishlist', 'customSilhouettes']) {
          const allDelIds = new Set([...Object.keys(localTombs[col]), ...Object.keys(remoteTombs[col])]);
          for (const id of allDelIds) {
            mergedTombs[col][id] = Math.max(Number(localTombs[col][id]) || 0, Number(remoteTombs[col][id]) || 0);
          }
        }

        const stats = { fromRemoteAdded: 0, fromRemoteUpdated: 0, deletedCount: 0, localNewerOrMerged: 0 };

        function mergeCollection(col, localArr, remoteArr, hasWear) {
          const lMap = new Map((localArr || []).map(x => [x.id, x]));
          const rMap = new Map((remoteArr || []).map(x => [x.id, x]));
          const allIds = new Set([...lMap.keys(), ...rMap.keys()]);
          const result = [];

          for (const id of allIds) {
            let L = lMap.get(id) || null;
            let R = rMap.get(id) || null;
            const delTs = mergedTombs[col][id] || 0;

            if (L && (L.updatedAt || L.createdAt || 0) <= delTs) L = null;
            if (R && (R.updatedAt || R.createdAt || 0) <= delTs) R = null;

            if (!L && !R) {
              stats.deletedCount++;
              continue;
            }
            if (L && !R) {
              result.push(deepClone(L));
              stats.localNewerOrMerged++;
              continue;
            }
            if (!L && R) {
              result.push(deepClone(R));
              if (col === 'items') stats.fromRemoteAdded++;
              continue;
            }

            const lTs = Number(L.updatedAt || L.createdAt || 0);
            const rTs = Number(R.updatedAt || R.createdAt || 0);
            const newer = lTs >= rTs ? L : R;
            const older = lTs >= rTs ? R : L;
            const merged = deepClone(newer);

            if (hasWear) {
              const wf = mergeWearFields(newer, older);
              merged.wearHistory = wf.wearHistory;
              merged.wearCount = wf.wearCount;
              merged.lastWornDate = wf.lastWornDate;
              if (wf.wearDateTombstones && Object.keys(wf.wearDateTombstones).length > 0) {
                merged.wearDateTombstones = wf.wearDateTombstones;
              }
              if (wf.wearChanged) {
                merged.updatedAt = Math.max(lTs, rTs, Date.now());
                stats.localNewerOrMerged++;
              }
            }

            if (rTs > lTs && col === 'items') {
              stats.fromRemoteUpdated++;
            } else if (lTs > rTs) {
              stats.localNewerOrMerged++;
            }
            result.push(merged);
          }

          result.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          return result;
        }

        const mergedItems = mergeCollection('items', localPayload.items, remotePayload.items, true);
        const mergedOutfits = mergeCollection('outfits', localPayload.outfits, remotePayload.outfits, true);
        const mergedWishlist = mergeCollection('wishlist', localPayload.wishlist, remotePayload.wishlist, false);

        const rSet = remotePayload.settings || {};
        const mergedSettings = {
          ...state.config,
          idleDays: state.syncConfig.dirty ? state.config.idleDays : (rSet.idleDays || state.config.idleDays),
          zeroWearDays: state.syncConfig.dirty ? state.config.zeroWearDays : (rSet.zeroWearDays || state.config.zeroWearDays),
          dustSeasonMode: state.syncConfig.dirty ? state.config.dustSeasonMode : (rSet.dustSeasonMode || state.config.dustSeasonMode),
          excludeOffSeason: state.syncConfig.dirty ? state.config.excludeOffSeason : (rSet.excludeOffSeason !== undefined ? rSet.excludeOffSeason : state.config.excludeOffSeason),
          scenes: Array.from(new Set([...(Array.isArray(state.config.scenes) ? state.config.scenes : DEFAULT_SCENES), ...(Array.isArray(rSet.scenes) ? rSet.scenes : [])])),
          weatherCity: state.config.weatherCity || rSet.weatherCity || null,
          dailyMeta: { ...(rSet.dailyMeta || {}), ...(state.config.dailyMeta || {}) },
          dailyLooks: mergeDailyLooks(state.config.dailyLooks, rSet.dailyLooks),
          avatar: mergeAvatarConfigs(state.config.avatar, rSet.avatar),
          customSilhouettes: mergeCustomSilhouettes(state.config.customSilhouettes, rSet.customSilhouettes, mergedTombs.customSilhouettes),
          hideNavLabels: state.syncConfig.dirty ? Boolean(state.config.hideNavLabels) : (rSet.hideNavLabels !== undefined ? Boolean(rSet.hideNavLabels) : Boolean(state.config.hideNavLabels)),
          minimalUi: state.syncConfig.dirty ? Boolean(state.config.minimalUi) : (rSet.minimalUi !== undefined ? Boolean(rSet.minimalUi) : Boolean(state.config.minimalUi)),
          tempOffset: state.syncConfig.dirty ? (Number(state.config.tempOffset) || 0) : (rSet.tempOffset !== undefined ? (Number(rSet.tempOffset) || 0) : (Number(state.config.tempOffset) || 0)),
          onboardingDone: Boolean(state.config.onboardingDone || rSet.onboardingDone),
          tombstones: mergedTombs,
          key: 'config',
          initialized: true,
          v2Migrated: true
        };

        return {
          items: mergedItems,
          outfits: mergedOutfits,
          wishlist: mergedWishlist,
          settings: mergedSettings,
          tombstones: mergedTombs,
          stats
        };
      }

      async function applyMergedStateToDB({ items, outfits, wishlist, settings }) {
        const nextConfig = { ...state.config, ...settings, key: 'config', initialized: true };
        nextConfig.tombstones = normalizeTombstones(nextConfig.tombstones);
        nextConfig.avatar = normalizeAvatarConfig(nextConfig.avatar);
        if (!Array.isArray(nextConfig.customSilhouettes)) nextConfig.customSilhouettes = [];
        await db.replaceAllCollections({ items, outfits, wishlist, settings: nextConfig });
        state.config = nextConfig;
        state.items = items.map(normalizeItemRecord).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        state.outfits = outfits.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        state.wishlist = wishlist.map(normalizeWishRecord).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        renderAll();
      }

      /* ---------- Engine 1: GitHub Private Repository Adapter ---------- */
      function encodeRepoPath(p) {
        return String(p || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
      }

      function githubHeaders(token) {
        return {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28'
        };
      }

      async function githubCheckMeta(gh) {
        const parts = (gh.path || 'wardrobe-sync.json').split('/').filter(Boolean);
        const fileName = parts.pop() || 'wardrobe-sync.json';
        const dirPath = parts.join('/');
        const branchQ = gh.branch ? `?ref=${encodeURIComponent(gh.branch)}` : '';
        const dirSeg = dirPath ? `/${encodeRepoPath(dirPath)}` : '';
        const url = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents${dirSeg}${branchQ}`;

        const resp = await fetchWithTimeout(url, { headers: githubHeaders(gh.token), cache: 'no-store' });
        if (resp.status === 404) {
          const repoResp = await fetchWithTimeout(`https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}`, {
            headers: githubHeaders(gh.token),
            cache: 'no-store'
          });
          if (repoResp.status === 401) throw new Error('GitHub Token 无效或已过期');
          if (repoResp.status === 403) throw new Error('GitHub Token 权限不足');
          if (repoResp.status === 404) throw new Error('找不到指定的 GitHub 仓库，请检查用户名、仓库名及 Token 授权范围');
          return { exists: false, version: '', sha: '' };
        }
        if (resp.status === 401) throw new Error('GitHub Token 无效或已过期');
        if (resp.status === 403) throw new Error('GitHub 权限不足，请确认 Token 已勾选 Contents 读写权限');
        if (!resp.ok) throw new Error(`GitHub 请求失败 (HTTP ${resp.status})`);

        const list = await resp.json();
        if (!Array.isArray(list)) return { exists: false, version: '', sha: '' };
        const found = list.find(entry => entry.type === 'file' && entry.name === fileName);
        if (!found) return { exists: false, version: '', sha: '' };
        return { exists: true, version: found.sha, sha: found.sha, size: found.size || 0 };
      }

      async function githubDownload(gh, sha) {
        const url = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/git/blobs/${encodeURIComponent(sha)}`;
        const resp = await fetchWithTimeout(url, { headers: githubHeaders(gh.token), cache: 'no-store' });
        if (!resp.ok) throw new Error(`拉取 GitHub 云端文件失败 (HTTP ${resp.status})`);
        const blobData = await resp.json();
        const text = base64ToUtf8(blobData.content || '');
        const parsed = JSON.parse(text);
        if (!parsed || !Array.isArray(parsed.items)) {
          throw new Error('云端 JSON 格式无效（缺少 items 数组）');
        }
        return parsed;
      }

      async function githubUpload(gh, payloadObj, existingSha = '') {
        const jsonStr = JSON.stringify(payloadObj);
        const contentB64 = await utf8ToBase64(jsonStr);
        const url = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/${encodeRepoPath(gh.path || 'wardrobe-sync.json')}`;
        const now = new Date();
        const stamp = `${getLocalDateStr(now)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const body = {
          message: `sync wardrobe (${payloadObj.items.length} items) ${stamp}`,
          content: contentB64
        };
        if (gh.branch) body.branch = gh.branch;
        if (existingSha) body.sha = existingSha;

        const resp = await fetchWithTimeout(url, {
          method: 'PUT',
          headers: { ...githubHeaders(gh.token), 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (resp.status === 401) throw new Error('GitHub Token 无效或已过期');
        if (resp.status === 403) throw new Error('GitHub 写入被拒，请确认 Token 的 Contents 权限为 Read and write');
        if (resp.status === 409) throw new Error('云端文件刚刚被其他设备修改，请再次点击同步以合并');
        if (!resp.ok) {
          let detail = '';
          try { const errJson = await resp.json(); detail = errJson.message ? `：${errJson.message}` : ''; } catch {}
          throw new Error(`上传至 GitHub 失败 (HTTP ${resp.status})${detail}`);
        }
        const res = await resp.json();
        return { version: res?.content?.sha || '', sha: res?.content?.sha || '' };
      }

      /* ---------- Engine 2: Google Drive API v3 (5T) Adapter ---------- */
      function ensureGisLoaded() {
        if (window.google && window.google.accounts && window.google.accounts.oauth2) {
          state.syncRuntime.gisLoaded = true;
          return Promise.resolve();
        }
        return new Promise((resolve, reject) => {
          const existing = document.getElementById('gisClientScript');
          let settled = false;
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true;
              reject(new Error('加载 Google 授权服务超时，请确认当前网络可访问 Google'));
            }
          }, 12000);

          const onReady = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (window.google && window.google.accounts && window.google.accounts.oauth2) {
              state.syncRuntime.gisLoaded = true;
              resolve();
            } else {
              reject(new Error('Google 授权组件初始化失败'));
            }
          };

          if (existing) {
            existing.addEventListener('load', onReady, { once: true });
            existing.addEventListener('error', () => {
              if (!settled) { settled = true; clearTimeout(timer); reject(new Error('无法加载 Google 授权脚本，请检查网络环境')); }
            }, { once: true });
            return;
          }

          const s = document.createElement('script');
          s.id = 'gisClientScript';
          s.src = 'https://accounts.google.com/gsi/client';
          s.async = true;
          s.defer = true;
          s.onload = onReady;
          s.onerror = () => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(new Error('无法加载 Google 授权组件，请确认当前网络可访问 Google 服务'));
            }
          };
          document.head.appendChild(s);
        });
      }

      function loadSessionGdToken(clientId) {
        try {
          const raw = sessionStorage.getItem(GD_SESSION_TOKEN_KEY);
          if (!raw) return null;
          const parsed = JSON.parse(raw);
          if (parsed && parsed.clientId === clientId && parsed.token && Date.now() < Number(parsed.expiresAt || 0)) {
            return parsed;
          }
        } catch {}
        return null;
      }

      function saveSessionGdToken(clientId, token, expiresAt) {
        try {
          if (!token) {
            sessionStorage.removeItem(GD_SESSION_TOKEN_KEY);
          } else {
            sessionStorage.setItem(GD_SESSION_TOKEN_KEY, JSON.stringify({ clientId, token, expiresAt }));
          }
        } catch {}
      }

      async function getGdriveToken(clientId, forcePrompt = false) {
        if (forcePrompt) {
          saveSessionGdToken(clientId, '', 0);
        } else {
          if (state.syncRuntime.gdriveAccessToken && Date.now() < state.syncRuntime.gdriveTokenExpiresAt) {
            return state.syncRuntime.gdriveAccessToken;
          }
          const cached = loadSessionGdToken(clientId);
          if (cached) {
            state.syncRuntime.gdriveAccessToken = cached.token;
            state.syncRuntime.gdriveTokenExpiresAt = cached.expiresAt;
            return cached.token;
          }
        }
        await ensureGisLoaded();
        return new Promise((resolve, reject) => {
          try {
            const client = window.google.accounts.oauth2.initTokenClient({
              client_id: clientId,
              scope: 'https://www.googleapis.com/auth/drive.file',
              callback: (resp) => {
                if (resp.error) {
                  reject(new Error(`Google 授权失败：${resp.error_description || resp.error}`));
                  return;
                }
                const expiresIn = Number(resp.expires_in) || 3500;
                const expAt = Date.now() + Math.max(60, expiresIn - 90) * 1000;
                state.syncRuntime.gdriveAccessToken = resp.access_token;
                state.syncRuntime.gdriveTokenExpiresAt = expAt;
                saveSessionGdToken(clientId, resp.access_token, expAt);
                resolve(resp.access_token);
              },
              error_callback: (err) => {
                reject(new Error(err?.type === 'popup_closed' ? '已取消 Google 账号授权弹窗' : 'Google 授权弹窗被拦截，请允许浏览器弹出窗口'));
              }
            });
            client.requestAccessToken({ prompt: forcePrompt ? 'select_account consent' : '' });
          } catch (err) {
            reject(new Error(`初始化 Google 授权失败：${err.message || err}`));
          }
        });
      }

      async function gdriveFindFileByName(fileName, token) {
        const safeName = String(fileName || '').replace(/'/g, "\\'");
        const q = `name='${safeName}' and trashed=false`;
        const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime%20desc&pageSize=1&spaces=drive`;
        const sr = await fetchWithTimeout(searchUrl, { headers: { 'Authorization': `Bearer ${token}` }, cache: 'no-store' });
        if (sr.status === 401) {
          state.syncRuntime.gdriveAccessToken = ''; saveSessionGdToken('', '', 0);
          throw new Error('Google 登录凭证已过期，请再点一次重新授权');
        }
        if (!sr.ok) throw new Error(`查询 Google 云盘失败 (HTTP ${sr.status})`);
        const sJson = await sr.json();
        const file = Array.isArray(sJson.files) && sJson.files[0] ? sJson.files[0] : null;
        if (!file) return { exists: false, fileId: '', version: '', size: 0 };
        return { exists: true, fileId: file.id, version: file.modifiedTime || '', size: Number(file.size) || 0 };
      }

      async function gdriveDownloadJson(fileId, token) {
        const resp = await fetchWithTimeout(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
          headers: { 'Authorization': `Bearer ${token}` },
          cache: 'no-store'
        });
        if (!resp.ok) throw new Error(`下载 Google 云盘备份失败 (HTTP ${resp.status})`);
        const parsed = await resp.json();
        if (!parsed || !Array.isArray(parsed.items)) {
          throw new Error('云端备份文件格式无效（缺少 items 数组）');
        }
        return parsed;
      }

      async function gdriveUpsertFile(token, fileName, textContent, mimeType = 'application/json') {
        const existing = await gdriveFindFileByName(fileName, token);
        const existingFileId = existing.exists ? existing.fileId : '';
        const blob = new Blob([textContent], { type: `${mimeType};charset=utf-8` });
        const authHeaders = { 'Authorization': `Bearer ${token}` };

        let result = null;
        if (blob.size < 4 * 1024 * 1024) {
          if (existingFileId) {
            const resp = await fetchWithTimeout(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=media&fields=id,modifiedTime`, {
              method: 'PATCH',
              headers: { ...authHeaders, 'Content-Type': `${mimeType}; charset=UTF-8` },
              body: blob
            });
            if (!resp.ok) throw new Error(`更新 Google 云盘文件失败 (HTTP ${resp.status})`);
            result = await resp.json();
          } else {
            const boundary = 'wardrobe_archive_boundary_' + Date.now();
            const metaPart = JSON.stringify({ name: fileName, mimeType });
            const multipartBody = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n--${boundary}\r\nContent-Type: ${mimeType}; charset=UTF-8\r\n\r\n${textContent}\r\n--${boundary}--`;
            const resp = await fetchWithTimeout('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime', {
              method: 'POST',
              headers: { ...authHeaders, 'Content-Type': `multipart/related; boundary=${boundary}` },
              body: multipartBody
            });
            if (!resp.ok) throw new Error(`创建 Google 云盘文件失败 (HTTP ${resp.status})`);
            result = await resp.json();
          }
        } else {
          const initUrl = existingFileId
            ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=resumable&fields=id,modifiedTime`
            : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,modifiedTime';
          const initResp = await fetchWithTimeout(initUrl, {
            method: existingFileId ? 'PATCH' : 'POST',
            headers: {
              ...authHeaders,
              'Content-Type': 'application/json; charset=UTF-8',
              'X-Upload-Content-Type': mimeType,
              'X-Upload-Content-Length': String(blob.size)
            },
            body: JSON.stringify({ name: fileName, mimeType })
          });
          if (!initResp.ok) throw new Error(`初始化 Google 大文件上传失败 (HTTP ${initResp.status})`);
          const uploadUrl = initResp.headers.get('Location');
          if (!uploadUrl) throw new Error('未能获取 Google 断点续传地址');
          const putResp = await fetchWithTimeout(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': `${mimeType}; charset=UTF-8` },
            body: blob
          });
          if (!putResp.ok) throw new Error(`上传至 Google 云盘失败 (HTTP ${putResp.status})`);
          result = await putResp.json();
        }
        return { fileId: result?.id || existingFileId, version: result?.modifiedTime || '', size: blob.size };
      }

      async function runGdriveMonthlyArchive(mode = 'archive') {
        if (state.syncRuntime.archiving) return;
        readSyncFormIntoState();
        const gd = state.syncConfig.gdrive;
        if (!isGdriveConfigured(state.syncConfig)) {
          showToast('请先填写 Google OAuth Client ID');
          return;
        }
        if (navigator.onLine === false) {
          showToast('当前离线，联网后再归档至 Google 云盘');
          return;
        }

        const monthStr = getSelectedArchiveMonth();
        const mdFileName = `衣匣-月度复盘-${monthStr}.md`;
        const jsonFileName = `wardrobe-archive-${monthStr}.json`;

        state.syncRuntime.archiving = true;
        updateSyncUI();

        try {
          const token = await getGdriveToken(gd.clientId, false);

          if (mode === 'test') {
            const snapMeta = await gdriveFindFileByName(jsonFileName, token);
            state.syncRuntime.archiving = false;
            await saveSyncConfig();
            showToast(snapMeta.exists
              ? `Google 云盘连接成功！已存在 ${monthStr} 快照（约 ${formatBytes(snapMeta.size)}）`
              : `Google 云盘连接成功！${monthStr} 尚未归档`);
            return;
          }

          if (mode === 'restore') {
            let targetMeta = await gdriveFindFileByName(jsonFileName, token);
            let matchedName = jsonFileName;
            if (!targetMeta.exists) {
              const legacyName = gd.fileName || 'wardrobe-sync.json';
              const legacyMeta = await gdriveFindFileByName(legacyName, token);
              if (legacyMeta.exists) {
                targetMeta = legacyMeta;
                matchedName = legacyName;
              }
            }
            if (!targetMeta.exists) {
              state.syncRuntime.archiving = false;
              updateSyncUI();
              showToast(`Google 云盘中未找到 ${monthStr} 快照文件`);
              return;
            }
            const remoteData = await gdriveDownloadJson(targetMeta.fileId, token);
            state.syncRuntime.archiving = false;
            updateSyncUI();

            const rItems = Array.isArray(remoteData.items) ? remoteData.items : [];
            const rOutfits = Array.isArray(remoteData.outfits) ? remoteData.outfits : [];
            const rWish = Array.isArray(remoteData.wishlist) ? remoteData.wishlist : [];

            showDialog({
              title: `恢复 Google 云盘快照（${matchedName}）`,
              message: `已校验快照完整：共 ${rItems.length} 件单品、${rOutfits.length} 套搭配、${rWish.length} 条愿望（当前本地为 ${state.items.length} 件单品）。确认覆盖本地吗？`,
              buttons: [
                {
                  label: '确认覆盖恢复本地',
                  variant: 'btn-danger-outline',
                  onClick: async () => {
                    const rSet = remoteData.settings && typeof remoteData.settings === 'object' ? remoteData.settings : {};
                    const tombs = normalizeTombstones(remoteData.tombstones || rSet.tombstones);
                    await applyMergedStateToDB({
                      items: rItems,
                      outfits: rOutfits,
                      wishlist: rWish,
                      settings: { ...state.config, ...rSet, tombstones: tombs, key: 'config', initialized: true }
                    });
                    markLocalDirty();
                    showToast(`已从 ${matchedName} 恢复 ${rItems.length} 件单品`);
                  }
                },
                { label: '取消', variant: 'btn-outline' }
              ]
            });
            return;
          }

          // Default mode === 'archive': upload both Monthly Markdown Review + Full JSON Snapshot
          const mdText = generateMarkdownReport(monthStr);
          const jsonText = JSON.stringify(buildSanitizedBackupPayload());

          await gdriveUpsertFile(token, mdFileName, mdText, 'text/markdown');
          const snapRes = await gdriveUpsertFile(token, jsonFileName, jsonText, 'application/json');

          gd.lastArchiveMonth = monthStr;
          gd.lastArchiveAt = Date.now();
          state.syncRuntime.archiving = false;
          await saveSyncConfig();
          showToast(`${monthStr} 月度复盘 + 快照（${formatBytes(snapRes.size)}）已归档至 Google 云盘`);
        } catch (err) {
          console.error(err);
          state.syncRuntime.archiving = false;
          updateSyncUI();
          showToast(err?.message || 'Google 云盘操作失败');
        }
      }

      /* ---------- GitHub Smart Bidirectional Sync Orchestrator ---------- */
      async function runCloudSync(mode = 'smart', { silent = false } = {}) {
        if (state.syncRuntime.syncing) return;
        readSyncFormIntoState();
        const cfg = state.syncConfig;

        if (!isGithubSyncConfigured(cfg)) {
          if (!silent) showToast('请先启用并填写完整的 GitHub 私有库同步配置');
          return;
        }
        if (navigator.onLine === false) {
          if (!silent) showToast('当前处于离线状态，联网后可随时同步');
          updateSyncUI();
          return;
        }

        state.syncRuntime.syncing = true;
        state.syncRuntime.lastError = '';
        state.syncRuntime.lastAutoCheckAt = Date.now();
        updateSyncUI();

        try {
          const meta = await githubCheckMeta(cfg.github);

          if (mode === 'test') {
            state.syncRuntime.syncing = false;
            await saveSyncConfig();
            showToast(meta.exists
              ? `GitHub 连接成功！已发现云端备份（约 ${formatBytes(meta.size || 0)}）`
              : 'GitHub 连接成功！云端暂无备份文件，点击「立即智能双向同步」即可创建');
            return;
          }

          if (mode === 'forcePush') {
            const payload = buildSanitizedBackupPayload();
            const up = await githubUpload(cfg.github, payload, meta.sha || '');
            cfg.lastSyncedAt = Date.now();
            cfg.lastRemoteVersion = up.version || '';
            cfg.dirty = false;
            state.syncRuntime.syncing = false;
            await saveSyncConfig();
            showToast(`已强制推送 ${state.items.length} 件单品覆盖 GitHub 云端`);
            return;
          }

          if (mode === 'forcePull') {
            if (!meta.exists) {
              state.syncRuntime.syncing = false;
              updateSyncUI();
              showToast('GitHub 云端还没有备份文件，无法拉取');
              return;
            }
            const remoteData = await githubDownload(cfg.github, meta.sha);
            state.syncRuntime.syncing = false;
            updateSyncUI();

            const rItems = Array.isArray(remoteData.items) ? remoteData.items : [];
            const rOutfits = Array.isArray(remoteData.outfits) ? remoteData.outfits : [];
            const rWish = Array.isArray(remoteData.wishlist) ? remoteData.wishlist : [];

            showDialog({
              title: '确认以 GitHub 云端覆盖本地',
              message: `已校验云端数据完整：云端共 ${rItems.length} 件单品、${rOutfits.length} 套搭配、${rWish.length} 条愿望（当前本地为 ${state.items.length} 件单品）。确认完全覆盖本地吗？`,
              buttons: [
                {
                  label: '确认覆盖本地',
                  variant: 'btn-danger-outline',
                  onClick: async () => {
                    const rSet = remoteData.settings && typeof remoteData.settings === 'object' ? remoteData.settings : {};
                    const tombs = normalizeTombstones(remoteData.tombstones || rSet.tombstones);
                    await applyMergedStateToDB({
                      items: rItems,
                      outfits: rOutfits,
                      wishlist: rWish,
                      settings: { ...state.config, ...rSet, tombstones: tombs, key: 'config', initialized: true }
                    });
                    cfg.lastSyncedAt = Date.now();
                    cfg.lastRemoteVersion = meta.version || '';
                    cfg.dirty = false;
                    await saveSyncConfig();
                    showToast(`已从 GitHub 覆盖恢复 ${rItems.length} 件单品`);
                  }
                },
                { label: '取消', variant: 'btn-outline' }
              ]
            });
            return;
          }

          // Smart Bidirectional Sync
          if (!meta.exists) {
            const payload = buildSanitizedBackupPayload();
            const up = await githubUpload(cfg.github, payload, '');
            cfg.lastSyncedAt = Date.now();
            cfg.lastRemoteVersion = up.version || '';
            cfg.dirty = false;
            state.syncRuntime.syncing = false;
            await saveSyncConfig();
            showToast(`首次同步完成，已上传 ${state.items.length} 件单品至 GitHub`);
            return;
          }

          const remoteUnchanged = Boolean(meta.version && meta.version === cfg.lastRemoteVersion);
          if (remoteUnchanged && !cfg.dirty) {
            cfg.lastSyncedAt = Date.now();
            state.syncRuntime.syncing = false;
            await saveSyncConfig();
            if (!silent) showToast('已是最新状态，无需传输数据');
            return;
          }

          if (remoteUnchanged && cfg.dirty) {
            const payload = buildSanitizedBackupPayload();
            const up = await githubUpload(cfg.github, payload, meta.sha || '');
            cfg.lastSyncedAt = Date.now();
            cfg.lastRemoteVersion = up.version || '';
            cfg.dirty = false;
            state.syncRuntime.syncing = false;
            await saveSyncConfig();
            showToast(silent
              ? `已自动推送本地更新至 GitHub（共 ${state.items.length} 件）`
              : `已将本地更新推送到 GitHub（共 ${state.items.length} 件）`);
            return;
          }

          const remoteData = await githubDownload(cfg.github, meta.sha);
          const localPayload = buildSanitizedBackupPayload();
          const merged = smartMergePayloads(localPayload, remoteData);
          await applyMergedStateToDB(merged);

          const needsUpload = cfg.dirty || merged.stats.localNewerOrMerged > 0 || !cfg.lastRemoteVersion;
          if (needsUpload) {
            const uploadPayload = buildSanitizedBackupPayload();
            const up = await githubUpload(cfg.github, uploadPayload, meta.sha || '');
            cfg.lastRemoteVersion = up.version || meta.version || '';
          } else {
            cfg.lastRemoteVersion = meta.version || '';
          }

          cfg.lastSyncedAt = Date.now();
          cfg.dirty = false;
          state.syncRuntime.syncing = false;
          await saveSyncConfig();

          const notes = [];
          if (merged.stats.fromRemoteAdded > 0) notes.push(`新增 ${merged.stats.fromRemoteAdded} 件`);
          if (merged.stats.fromRemoteUpdated > 0) notes.push(`更新 ${merged.stats.fromRemoteUpdated} 件`);
          if (notes.length > 0) {
            showToast(`${silent ? '已自动同步' : '双向同步完成'}（${notes.join('，')}，共 ${state.items.length} 件）`);
          } else if (!silent) {
            showToast(`双向同步完成（共 ${state.items.length} 件已一致）`);
          }
        } catch (err) {
          console.error(err);
          state.syncRuntime.syncing = false;
          state.syncRuntime.lastError = err?.message || 'GitHub 同步失败';
          updateSyncUI();
          if (!silent) showToast(state.syncRuntime.lastError);
        }
      }

      function maybeRunAutoGithubSync(trigger = 'boot') {
        const cfg = state.syncConfig;
        if (!isGithubSyncConfigured(cfg) || cfg.github.autoSync === false) return;
        if (navigator.onLine === false || state.syncRuntime.syncing) return;

        const elapsed = Date.now() - (state.syncRuntime.lastAutoCheckAt || 0);
        if (trigger === 'resume' || trigger === 'online') {
          const minGap = cfg.dirty ? 30000 : 300000; // 30s if dirty, 5min if clean
          if (elapsed < minGap) return;
        }
        runCloudSync('smart', { silent: true });
      }

      /* ======================================================================
         20. Export, Import & Clipboard
         ====================================================================== */
      function exportBackupJson() {
        const payload = buildSanitizedBackupPayload();
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `wardrobe-backup-${getLocalDateStr()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('备份文件已开始下载');
      }

      function handleImportFile(file) {
        const reader = new FileReader();
        reader.onerror = () => showToast('读取备份文件失败');
        reader.onload = () => {
          try {
            const parsed = JSON.parse(reader.result);
            if (!parsed || !Array.isArray(parsed.items)) {
              showToast('备份文件格式无效（缺少 items 数据）');
              return;
            }
            const inItems = parsed.items;
            const inOutfits = Array.isArray(parsed.outfits) ? parsed.outfits : [];
            const inWish = Array.isArray(parsed.wishlist) ? parsed.wishlist : [];
            const inSettings = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : null;

            showDialog({
              title: '选择导入方式',
              message: `检测到 ${inItems.length} 件单品、${inOutfits.length} 套搭配、${inWish.length} 条冷静期愿望。请选择恢复策略：`,
              buttons: [
                {
                  label: '合并导入（保留现有，追加/更新同 ID 记录）',
                  variant: 'btn-olive',
                  onClick: async () => {
                    await db.putMany('items', inItems);
                    await db.putMany('outfits', inOutfits);
                    await db.putMany('wishlist', inWish);
                    if (inSettings) {
                      state.config = { ...state.config, ...inSettings, key: 'config', initialized: true };
                      await db.put('settings', state.config);
                    }
                    await reloadAllCollectionsFromDB();
                    markLocalDirty();
                    renderAll();
                    showToast(`已合并导入 ${inItems.length} 件单品`);
                  }
                },
                {
                  label: '覆盖恢复（清空当前数据后完全还原）',
                  variant: 'btn-danger-outline',
                  onClick: async () => {
                    const nextCfg = inSettings
                      ? { ...state.config, ...inSettings, key: 'config', initialized: true }
                      : null;
                    await db.replaceAllCollections({ items: inItems, outfits: inOutfits, wishlist: inWish, settings: nextCfg });
                    if (nextCfg) state.config = nextCfg;
                    await reloadAllCollectionsFromDB();
                    markLocalDirty();
                    renderAll();
                    showToast(`已覆盖恢复 ${inItems.length} 件单品`);
                  }
                },
                { label: '取消', variant: 'btn-outline' }
              ]
            });
          } catch (err) {
            console.error(err);
            showToast('JSON 解析失败，请确认文件完整');
          }
        };
        reader.readAsText(file);
      }

      async function copyTextToClipboard(text) {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return true;
          }
        } catch {
          // Fall through
        }
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-9999px';
          document.body.appendChild(ta);
          ta.select();
          const ok = document.execCommand('copy');
          ta.remove();
          return ok;
        } catch {
          return false;
        }
      }
