/* 衣匣 Wardrobe v3.1 — 模块 2/7：50 套男士廓形、8 款发型、极简人偶与手绘引擎 */
'use strict';

/* ======================================================================
         4. 50 Unified Menswear Silhouettes + Parametric Fit Morphing
         ====================================================================== */
      const SILHOUETTES = [
        // 上装 / 打底 (12)
        { key: 'tank', label: '背心' },
        { key: 'short_sleeve', label: '短袖T' },
        { key: 'long_sleeve', label: '长袖T' },
        { key: 'shirt', label: '长袖衬衫' },
        { key: 'short_shirt', label: '短袖衬衫' },
        { key: 'polo', label: 'Polo衫' },
        { key: 'turtleneck', label: '高领衫' },
        { key: 'half_zip', label: '半拉链' },
        { key: 'sweater', label: '毛衣' },
        { key: 'hoodie', label: '连帽卫衣' },
        { key: 'cardigan', label: '针织开衫' },
        { key: 'vest', label: '马甲' },
        // 外套 (5)
        { key: 'jacket', label: '夹克' },
        { key: 'puffer', label: '羽绒服' },
        { key: 'blazer', label: '西装' },
        { key: 'safari_jacket', label: '猎装/工装' },
        { key: 'coat', label: '大衣/风衣' },
        // 裤装 / 下装 (8)
        { key: 'pants', label: '休闲/西裤' },
        { key: 'jeans', label: '牛仔裤' },
        { key: 'sweatpants', label: '卫裤' },
        { key: 'cargo_pants', label: '工装裤' },
        { key: 'shorts', label: '短裤' },
        { key: 'culottes', label: '阔腿/裙裤' },
        { key: 'long_johns', label: '秋裤/打底' },
        { key: 'underwear', label: '内裤' },
        // 鞋履 (10)
        { key: 'skate_shoe', label: '板鞋' },
        { key: 'trainer', label: '德训鞋' },
        { key: 'wallabee', label: '袋鼠鞋' },
        { key: 'canvas_shoe', label: '帆布鞋' },
        { key: 'sneaker', label: '运动/跑鞋' },
        { key: 'hiking_shoe', label: '登山/徒步' },
        { key: 'loafer', label: '乐福鞋' },
        { key: 'dress_shoe', label: '德比/皮鞋' },
        { key: 'boot', label: '靴子' },
        { key: 'slippers', label: '拖鞋/勃肯' },
        // 包袋 (3)
        { key: 'backpack', label: '双肩包' },
        { key: 'tote', label: '帆布/托特' },
        { key: 'crossbody', label: '斜挎/邮差' },
        // 配饰 (12)
        { key: 'neck_gaiter', label: '魔术头巾' },
        { key: 'neckwear', label: '围巾' },
        { key: 'triangle_scarf', label: '三角巾' },
        { key: 'hat', label: '冷帽' },
        { key: 'cap', label: '鸭舌帽' },
        { key: 'bucket_hat', label: '渔夫帽' },
        { key: 'glasses', label: '眼镜' },
        { key: 'socks', label: '袜子' },
        { key: 'necklace', label: '项链' },
        { key: 'wristband', label: '表/手环' },
        { key: 'belt', label: '皮带' },
        { key: 'waist_charm', label: '腰挂' }
      ];
      const SILHOUETTE_MAP = Object.fromEntries(SILHOUETTES.map(s => [s.key, s]));
      const SILHOUETTE_ORDER = Object.fromEntries(SILHOUETTES.map((s, idx) => [s.key, idx]));
      const VALID_SILHOUETTE_KEYS = new Set(SILHOUETTES.map(s => s.key));

      const CATEGORY_SILHOUETTES = {
        '外套': ['jacket', 'puffer', 'blazer', 'safari_jacket', 'coat', 'cardigan', 'vest'],
        '上装': ['shirt', 'short_shirt', 'polo', 'short_sleeve', 'long_sleeve', 'sweater', 'turtleneck', 'half_zip', 'hoodie', 'cardigan', 'vest', 'tank'],
        '打底': ['long_sleeve', 'turtleneck', 'half_zip', 'short_sleeve', 'tank', 'sweater', 'long_johns', 'underwear'],
        '裤装': ['pants', 'jeans', 'sweatpants', 'cargo_pants', 'shorts', 'culottes', 'long_johns', 'underwear'],
        '鞋履': ['skate_shoe', 'trainer', 'wallabee', 'canvas_shoe', 'sneaker', 'hiking_shoe', 'loafer', 'dress_shoe', 'boot', 'slippers'],
        '包袋': ['backpack', 'tote', 'crossbody'],
        '配饰': ['neck_gaiter', 'neckwear', 'triangle_scarf', 'hat', 'cap', 'bucket_hat', 'glasses', 'socks', 'necklace', 'wristband', 'belt', 'waist_charm']
      };

      const TOP_FIT_SCALE = {
        '紧身': 0.80,
        '修身': 0.90,
        '合身': 1.00,
        '宽松': 1.13
      };

      function resolveVisualHex(item) {
        if (!item) return '#94938E';
        if (item.visualHex && /^#[0-9a-f]{6}$/i.test(String(item.visualHex).trim())) {
          return String(item.visualHex).trim();
        }
        // Fallback smart tone resolution for legacy items without explicit visualHex
        const sub = String(item.subColor || '').toLowerCase();
        const name = String(item.name || '').toLowerCase();
        const hay = `${sub} ${name}`;
        if (/藏青|藏蓝|深蓝/.test(hay)) return '#2A3B52';
        if (/靛蓝|66号|丹宁/.test(hay)) return '#3C597E';
        if (/雾蓝|雾霾蓝|灰蓝/.test(hay)) return '#768EA6';
        if (/海蓝/.test(hay)) return '#4E7299';
        if (/紫灰|06/.test(hay)) return '#7C747E';
        if (/岩兰|雾灰|米灰/.test(hay)) return '#94938E';
        if (/青灰|07|冷灰/.test(hay)) return '#7B7E82';
        if (/浅灰|灰白|银灰/.test(hay)) return '#C6C5BF';
        if (/碳黑|炭黑|水洗黑|渐变灰/.test(hay)) return '#343432';
        if (/橄榄|57深橄榄|深军绿/.test(hay)) return '#526149';
        if (/军绿|浅军绿/.test(hay)) return '#6B7A5E';
        if (/森林绿|墨绿|青绿|55青绿/.test(hay)) return '#3E6555';
        if (/浅青|青色/.test(hay)) return '#799D94';
        if (/燕麦|浅米|原色|米色|杏色/.test(hay)) return '#D3C2A8';
        if (/小麦|麦色|卡其|驼色|原木/.test(hay)) return '#B99870';
        if (/深棕|深咖|棕色/.test(hay)) return '#644633';
        if (/蜜褐|焦糖|灰褐/.test(hay)) return '#8F6A50';
        if (/橙褐|27橙褐|陶土|砖红/.test(hay)) return '#BC6C46';
        if (/枣红|酒红|红黑/.test(hay)) return '#8A4240';
        if (/脏粉|梅子/.test(hay)) return '#AD7C83';
        if (/米白|奶白|30浅米|白垩/.test(hay)) return '#F3EFE6';
        const migratedColor = migrateLegacyColor(item);
        return COLOR_MAP[migratedColor] || '#94938E';
      }

      function inferAccessorySubtype(name) {
        if (/袜/.test(name)) return 'socks';
        if (/魔术头巾|围脖|脖套|面罩|防风巾|gaiter/i.test(name)) return 'neck_gaiter';
        if (/三角巾|方巾|领巾|巴拉克拉法/.test(name)) return 'triangle_scarf';
        if (/围巾|丝巾|披肩/.test(name)) return 'neckwear';
        if (/鸭舌帽|棒球帽|弯檐帽|cap/i.test(name)) return 'cap';
        if (/渔夫帽|盆帽|钟形帽|bucket/i.test(name)) return 'bucket_hat';
        if (/冷帽|针织帽|毛线帽|瓜皮帽|贝雷|帽/.test(name)) return 'hat';
        if (/眼镜|墨镜/.test(name)) return 'glasses';
        if (/项链|吊坠|锁骨链/.test(name)) return 'necklace';
        if (/表|手环|手串|手链|watch/i.test(name)) return 'wristband';
        if (/皮带|腰带/.test(name)) return 'belt';
        if (/腰挂|挂饰|钥匙扣|裤链/.test(name)) return 'waist_charm';
        return 'neckwear';
      }

      function inferShoeSubtype(name) {
        if (/拖鞋|勃肯|溯溪|凉鞋|洞洞鞋/.test(name)) return 'slippers';
        if (/德训|GAT/i.test(name)) return 'trainer';
        if (/袋鼠鞋|莫卡辛|wallabee|华莱士|clarks/i.test(name)) return 'wallabee';
        if (/帆布鞋|开口笑|匡威|万斯|vans|converse/i.test(name)) return 'canvas_shoe';
        if (/登山鞋|徒步鞋|越野|V底|vibram|开山/i.test(name)) return 'hiking_shoe';
        if (/乐福|loafer|一脚蹬/i.test(name)) return 'loafer';
        if (/皮鞋|德比|牛津鞋|正装鞋/.test(name)) return 'dress_shoe';
        if (/靴|切尔西|马丁|雪地靴/.test(name)) return 'boot';
        if (/板鞋|小白鞋|club c|AF1/i.test(name)) return 'skate_shoe';
        return 'sneaker';
      }

      function inferSilhouetteType(item) {
        if (!item) return 'long_sleeve';
        const name = String(item.name || '');
        const cat = String(item.category || '');
        const rawIcon = item.iconType;

        if (rawIcon === 'none') return 'none';
        if (rawIcon && String(rawIcon).startsWith('csil_') && findCustomSilhouette(rawIcon)) return rawIcon;
        if (rawIcon && VALID_SILHOUETTE_KEYS.has(rawIcon) && item.v4IconLocked) {
          return rawIcon;
        }

        // Legacy explicit keys mapping when unlocked
        if (rawIcon === 'safari') return 'safari_jacket';
        if (rawIcon === 'gaiter') return 'neck_gaiter';
        if (rawIcon === 'scarf') return 'neckwear';
        if (rawIcon === 'watch' || rawIcon === 'bracelet') return 'wristband';

        // Rich name-based auto inference across all 50 menswear silhouettes
        if (/羽绒|面包服|棉服|鹅绒|鸭绒/.test(name)) return 'puffer';
        if (/猎装|四袋|野战夹克|工装夹克/.test(name)) return 'safari_jacket';
        if (/西装|西服|blazer/i.test(name)) return /马甲/.test(name) ? 'vest' : 'blazer';
        if (/大衣|风衣|派克/.test(name)) return 'coat';
        if (/开衫/.test(name)) return 'cardigan';
        if (/马甲/.test(name)) return 'vest';
        if (/夹克|外套|冲锋衣|软壳|皮肤衣/.test(name)) return 'jacket';

        if (/内裤/.test(name)) return 'underwear';
        if (/打底裤|秋裤/.test(name)) return 'long_johns';
        if (/裙裤/.test(name)) return 'culottes';
        if (/短裤/.test(name)) return 'shorts';
        if (/牛仔裤|黑牛|丹宁|denim/i.test(name)) return 'jeans';
        if (/工装裤|多袋裤|cargo/i.test(name)) return 'cargo_pants';
        if (/卫裤|运动裤|束脚裤|慢跑裤|网球长裤/.test(name)) return 'sweatpants';
        if (/裤|连体衣/.test(name)) return 'pants';

        if (/短袖衬衫|古巴领|夏威夷/.test(name)) return 'short_shirt';
        if (/衬衫|衬衣|牛津纺/.test(name)) return 'shirt';
        if (/polo|保罗衫|翻领短袖/i.test(name)) return 'polo';
        if (/半拉链/.test(name)) return 'half_zip';
        if (/高领|半高领|堆堆领/.test(name)) return 'turtleneck';
        if (/连帽|卫衣|hoodie/i.test(name)) return 'hoodie';
        if (/毛衣|针织衫|羊绒衫|羊毛衫|牦牛绒/.test(name)) return 'sweater';
        if (/背心/.test(name)) return 'tank';
        if (/短袖/.test(name)) return 'short_sleeve';

        if (/拖鞋|勃肯|溯溪|凉鞋|德训|袋鼠鞋|莫卡辛|wallabee|帆布鞋|登山鞋|徒步鞋|V底|开山|乐福|皮鞋|德比|牛津鞋|靴|板鞋|跑鞋|网球鞋|鞋|club c|AF1|vans|converse/i.test(name)) {
          return inferShoeSubtype(name);
        }
        if (/斜挎|邮差|单肩包|胸包|腰包|信使包/.test(name)) return 'crossbody';
        if (/双肩包|书包/.test(name)) return 'backpack';
        if (/帆布袋|托特|手提包/.test(name)) return 'tote';
        if (/袜|魔术头巾|围脖|脖套|面罩|三角巾|方巾|领巾|围巾|丝巾|帽|眼镜|墨镜|项链|表|手环|手串|皮带|腰带|腰挂|cap|bucket|watch|gaiter/i.test(name)) {
          return inferAccessorySubtype(name);
        }

        // Fall back to existing valid iconType if present, else category default
        if (rawIcon && VALID_SILHOUETTE_KEYS.has(rawIcon)) return rawIcon;
        if (cat === '外套') return 'jacket';
        if (cat === '上装') return 'long_sleeve';
        if (cat === '打底') return 'long_sleeve';
        if (cat === '裤装') return 'pants';
        if (cat === '鞋履') return 'sneaker';
        if (cat === '包袋') return 'backpack';
        if (cat === '配饰') return inferAccessorySubtype(name);
        return 'long_sleeve';
      }

      function pickSvgStroke(fillHex, fallback = '#3D3B36') {
        const m = /^#([0-9a-f]{6})$/i.exec(String(fillHex || '').trim());
        if (!m) return fallback;
        const n = parseInt(m[1], 16);
        const r = (n >> 16) & 255;
        const g = (n >> 8) & 255;
        const b = n & 255;
        const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luma < 0.24 ? (isEffectiveDark() ? '#9A958A' : '#736F66') : fallback;
      }

      function buildDemoSvgUri(kind, fillHex, fit = '', strokeHex = null) {
        const k = kind === 'safari' ? 'safari_jacket'
          : (kind === 'gaiter' ? 'neck_gaiter'
          : (kind === 'scarf' || kind === 'accessory' ? 'neckwear'
          : (kind === 'watch' || kind === 'bracelet' ? 'wristband'
          : (kind === 'tshirt' ? 'short_sleeve' : kind))));
        const s = strokeHex || pickSvgStroke(fillHex);
        const nv = 'vector-effect="non-scaling-stroke"';
        const sx = TOP_FIT_SCALE[fit] || 1.0;
        const wrapTop = (inner) => sx === 1.0
          ? inner
          : `<g transform="translate(120,0) scale(${sx},1) translate(-120,0)">${inner}</g>`;

        let shape = '';

        // 1. Tops & Base Layers (12)
        if (k === 'tank') {
          shape = wrapTop(`
            <path d="M88 58 H101 C103 94 137 94 139 58 H152 V98 C152 118 162 128 162 142 V234 H78 V142 C78 128 88 118 88 98 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M98 60 C102 98 138 98 142 60" fill="none" stroke="${s}" stroke-opacity="0.45" stroke-width="2" ${nv}/>
          `);
        } else if (k === 'short_sleeve') {
          shape = wrapTop(`
            <path d="M94 64 Q120 82 146 64 L190 92 L173 132 L155 122 L155 228 H85 V122 L67 132 L50 92 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M94 64 Q120 86 146 64" fill="none" stroke="${s}" stroke-width="2.2" ${nv}/>
          `);
        } else if (k === 'long_sleeve') {
          shape = wrapTop(`
            <path d="M95 62 Q120 79 145 62 L182 84 L199 208 L173 213 L156 124 V228 H84 V124 L67 213 L41 208 L58 84 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M95 62 Q120 83 145 62" fill="none" stroke="${s}" stroke-width="2.2" ${nv}/>
            <line x1="84" y1="214" x2="156" y2="214" stroke="${s}" stroke-opacity="0.38" stroke-width="2" ${nv}/>
          `);
        } else if (k === 'shirt') {
          // 长袖衬衫 — 尖领/纽扣领 + 前襟门襟 + 纽扣 + 胸袋 + 袖口
          shape = wrapTop(`
            <path d="M95 56 L120 68 L145 56 L183 82 L200 206 L174 212 L156 122 V230 Q120 238 84 230 V122 L66 212 L40 206 L57 82 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M95 56 L101 86 L120 70 L139 86 L145 56" fill="${fillHex}" stroke="${s}" stroke-width="2.2" stroke-linejoin="round" ${nv}/>
            <circle cx="103" cy="79" r="1.6" fill="${s}" opacity="0.72"/>
            <circle cx="137" cy="79" r="1.6" fill="${s}" opacity="0.72"/>
            <line x1="120" y1="70" x2="120" y2="233" stroke="${s}" stroke-width="2" ${nv}/>
            <circle cx="120" cy="96" r="2.2" fill="${s}"/>
            <circle cx="120" cy="122" r="2.2" fill="${s}"/>
            <circle cx="120" cy="148" r="2.2" fill="${s}"/>
            <circle cx="120" cy="174" r="2.2" fill="${s}"/>
            <circle cx="120" cy="200" r="2.2" fill="${s}"/>
            <path d="M130 112 H149 V132 L139.5 137 L130 132 Z" fill="none" stroke="${s}" stroke-opacity="0.52" stroke-width="1.9" stroke-linejoin="round" ${nv}/>
            <line x1="42" y1="192" x2="68" y2="197" stroke="${s}" stroke-opacity="0.45" stroke-width="2" ${nv}/>
            <line x1="198" y1="192" x2="172" y2="197" stroke="${s}" stroke-opacity="0.45" stroke-width="2" ${nv}/>
          `);
        } else if (k === 'short_shirt') {
          // 短袖衬衫 — 翻领/古巴领 + 门襟纽扣 + 胸袋
          shape = wrapTop(`
            <path d="M94 58 L120 72 L146 58 L192 90 L174 134 L156 124 V228 H84 V124 L66 134 L48 90 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M94 58 L101 89 L120 74 L139 89 L146 58" fill="${fillHex}" stroke="${s}" stroke-width="2.2" stroke-linejoin="round" ${nv}/>
            <line x1="120" y1="74" x2="120" y2="228" stroke="${s}" stroke-width="2" ${nv}/>
            <circle cx="120" cy="100" r="2.2" fill="${s}"/>
            <circle cx="120" cy="128" r="2.2" fill="${s}"/>
            <circle cx="120" cy="156" r="2.2" fill="${s}"/>
            <circle cx="120" cy="184" r="2.2" fill="${s}"/>
            <circle cx="120" cy="210" r="2.2" fill="${s}"/>
            <rect x="130" y="114" width="19" height="21" rx="2" fill="none" stroke="${s}" stroke-opacity="0.5" stroke-width="1.9" ${nv}/>
          `);
        } else if (k === 'polo') {
          // Polo衫 — 翻领 + 短开襟两粒扣
          shape = wrapTop(`
            <path d="M94 60 L120 72 L146 60 L190 90 L173 132 L155 122 V228 H85 V122 L67 132 L50 90 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M94 60 L103 88 L120 75 L137 88 L146 60" fill="${fillHex}" stroke="${s}" stroke-width="2.2" stroke-linejoin="round" ${nv}/>
            <rect x="115" y="75" width="10" height="44" rx="2" fill="none" stroke="${s}" stroke-opacity="0.55" stroke-width="1.9" ${nv}/>
            <circle cx="120" cy="90" r="2.1" fill="${s}"/>
            <circle cx="120" cy="108" r="2.1" fill="${s}"/>
          `);
        } else if (k === 'turtleneck') {
          // 高领/半高领 — 立体罗纹高领 + 长袖针织收边
          shape = wrapTop(`
            <path d="M98 44 H142 V70 L182 86 L199 208 L173 213 L156 124 V228 H84 V124 L67 213 L41 208 L58 86 L98 70 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <rect x="98" y="44" width="44" height="28" rx="4" fill="${fillHex}" stroke="${s}" stroke-width="2.5" ${nv}/>
            <path d="M108 46 V70 M120 46 V70 M132 46 V70" stroke="${s}" stroke-opacity="0.4" stroke-width="1.8" ${nv}/>
            <line x1="84" y1="214" x2="156" y2="214" stroke="${s}" stroke-opacity="0.45" stroke-width="2" ${nv}/>
          `);
        } else if (k === 'half_zip') {
          // 半拉链 — 立领 + 胸前半拉链与拉链头
          shape = wrapTop(`
            <path d="M98 48 H142 V70 L182 86 L199 208 L173 213 L156 124 V228 H84 V124 L67 213 L41 208 L58 86 L98 70 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M98 48 H142 V70 H98 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.4" stroke-linejoin="round" ${nv}/>
            <line x1="120" y1="48" x2="120" y2="128" stroke="${s}" stroke-width="2.6" stroke-linecap="round" ${nv}/>
            <rect x="116" y="124" width="8" height="11" rx="2" fill="${s}" opacity="0.82"/>
            <line x1="84" y1="214" x2="156" y2="214" stroke="${s}" stroke-opacity="0.4" stroke-width="2" ${nv}/>
          `);
        } else if (k === 'sweater') {
          // 针织毛衣 — 厚罗纹圆领/袖口/下摆
          shape = wrapTop(`
            <path d="M94 60 Q120 79 146 60 L184 84 L200 208 L174 214 L156 124 V228 H84 V124 L66 214 L40 208 L56 84 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M92 62 Q120 86 148 62" fill="none" stroke="${s}" stroke-width="4.2" stroke-linecap="round" ${nv}/>
            <line x1="84" y1="210" x2="156" y2="210" stroke="${s}" stroke-opacity="0.52" stroke-width="2.2" ${nv}/>
            <path d="M96 210 V228 M108 210 V228 M120 210 V228 M132 210 V228 M144 210 V228" stroke="${s}" stroke-opacity="0.34" stroke-width="1.6" ${nv}/>
            <line x1="42" y1="196" x2="68" y2="201" stroke="${s}" stroke-opacity="0.48" stroke-width="2" ${nv}/>
            <line x1="198" y1="196" x2="172" y2="201" stroke="${s}" stroke-opacity="0.48" stroke-width="2" ${nv}/>
          `);
        } else if (k === 'hoodie') {
          // 连帽卫衣 — 连帽轮廓 + 抽绳 + 袋鼠兜
          shape = wrapTop(`
            <path d="M92 56 C92 34 148 34 148 56 L184 84 L200 208 L174 214 L156 124 V228 H84 V124 L66 214 L40 208 L56 84 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M95 56 Q120 78 145 56 C140 42 100 42 95 56 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.2" stroke-linejoin="round" ${nv}/>
            <path d="M111 72 V104 M129 72 V104" stroke="${s}" stroke-opacity="0.72" stroke-width="2" stroke-linecap="round" ${nv}/>
            <path d="M94 176 H146 L152 212 H88 Z" fill="none" stroke="${s}" stroke-opacity="0.55" stroke-width="2.1" stroke-linejoin="round" ${nv}/>
            <line x1="84" y1="214" x2="156" y2="214" stroke="${s}" stroke-opacity="0.4" stroke-width="2" ${nv}/>
          `);
        } else if (k === 'cardigan') {
          // 针织开衫 — 深V领 + 单排扣 + 下方贴袋
          shape = wrapTop(`
            <path d="M94 58 L120 118 L146 58 L183 84 L199 208 L173 213 L156 124 V230 H84 V124 L67 213 L41 208 L57 84 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <line x1="120" y1="118" x2="120" y2="230" stroke="${s}" stroke-width="2.2" ${nv}/>
            <circle cx="120" cy="134" r="2.4" fill="${s}"/>
            <circle cx="120" cy="160" r="2.4" fill="${s}"/>
            <circle cx="120" cy="186" r="2.4" fill="${s}"/>
            <circle cx="120" cy="212" r="2.4" fill="${s}"/>
            <rect x="89" y="176" width="22" height="24" rx="2" fill="none" stroke="${s}" stroke-opacity="0.48" stroke-width="1.9" ${nv}/>
            <rect x="129" y="176" width="22" height="24" rx="2" fill="none" stroke="${s}" stroke-opacity="0.48" stroke-width="1.9" ${nv}/>
          `);
        } else if (k === 'vest') {
          shape = wrapTop(`
            <path d="M88 58 H104 L120 102 L136 58 H152 L162 84 C156 106 156 124 162 140 V232 H78 V140 C84 124 84 106 78 84 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <line x1="120" y1="102" x2="120" y2="232" stroke="${s}" stroke-width="2.2" ${nv}/>
            <rect x="88" y="164" width="22" height="28" rx="3" fill="none" stroke="${s}" stroke-opacity="0.48" stroke-width="2" ${nv}/>
            <rect x="130" y="164" width="22" height="28" rx="3" fill="none" stroke="${s}" stroke-opacity="0.48" stroke-width="2" ${nv}/>
          `);

        // 2. Outerwear (5)
        } else if (k === 'jacket') {
          shape = wrapTop(`
            <path d="M95 58 L120 78 L145 58 L184 82 L200 208 L173 214 L157 124 V230 H83 V124 L67 214 L40 208 L56 82 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M95 58 L106 86 L120 78 L134 86 L145 58" fill="none" stroke="${s}" stroke-width="2.2" stroke-linejoin="round" ${nv}/>
            <line x1="120" y1="78" x2="120" y2="230" stroke="${s}" stroke-width="2.2" ${nv}/>
            <rect x="90" y="162" width="21" height="28" rx="2" fill="none" stroke="${s}" stroke-opacity="0.48" stroke-width="2" ${nv}/>
            <rect x="129" y="162" width="21" height="28" rx="2" fill="none" stroke="${s}" stroke-opacity="0.48" stroke-width="2" ${nv}/>
          `);
        } else if (k === 'puffer') {
          // 羽绒服/面包服 — 立领 + 蓬松横向绗缝格
          shape = wrapTop(`
            <path d="M94 48 H146 V68 L186 86 L204 206 L174 214 L158 128 V232 H82 V128 L66 214 L36 206 L54 86 L94 68 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <rect x="94" y="48" width="52" height="22" rx="6" fill="${fillHex}" stroke="${s}" stroke-width="2.5" ${nv}/>
            <line x1="120" y1="48" x2="120" y2="232" stroke="${s}" stroke-width="2.4" ${nv}/>
            <path d="M82 110 H158 M82 146 H158 M82 182 H158 M82 214 H158" stroke="${s}" stroke-opacity="0.42" stroke-width="2.1" ${nv}/>
            <path d="M48 124 L74 130 M42 162 L69 168 M192 124 L166 130 M198 162 L171 168" stroke="${s}" stroke-opacity="0.38" stroke-width="2" ${nv}/>
          `);
        } else if (k === 'blazer') {
          // 休闲西装 — 戗驳/平驳领 + 双扣 + 袋盖口袋
          shape = wrapTop(`
            <path d="M94 52 L120 116 L146 52 L183 78 L198 208 L174 212 L157 122 V236 Q138 240 120 228 Q102 240 83 236 V122 L66 212 L42 208 L57 78 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M94 52 L84 86 L96 92 L89 102 L120 118 L151 102 L144 92 L156 86 L146 52" fill="${fillHex}" stroke="${s}" stroke-width="2.2" stroke-linejoin="round" ${nv}/>
            <line x1="120" y1="118" x2="120" y2="228" stroke="${s}" stroke-width="2" ${nv}/>
            <circle cx="120" cy="144" r="2.8" fill="${s}"/>
            <circle cx="120" cy="176" r="2.8" fill="${s}"/>
            <line x1="130" y1="108" x2="148" y2="108" stroke="${s}" stroke-opacity="0.58" stroke-width="2" ${nv}/>
            <line x1="90" y1="184" x2="112" y2="184" stroke="${s}" stroke-opacity="0.58" stroke-width="2.2" ${nv}/>
            <line x1="128" y1="184" x2="150" y2="184" stroke="${s}" stroke-opacity="0.58" stroke-width="2.2" ${nv}/>
          `);
        } else if (k === 'safari_jacket') {
          // 猎装/工装夹克 — 翻领 + 经典四袋袋盖 + 门襟纽扣
          shape = wrapTop(`
            <path d="M94 54 L120 72 L146 54 L184 80 L200 208 L174 213 L157 124 V234 H83 V124 L66 213 L40 208 L56 80 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M94 54 L102 82 L120 72 L138 82 L146 54" fill="${fillHex}" stroke="${s}" stroke-width="2.2" stroke-linejoin="round" ${nv}/>
            <line x1="120" y1="72" x2="120" y2="234" stroke="${s}" stroke-width="2" ${nv}/>
            <circle cx="120" cy="100" r="2.2" fill="${s}"/><circle cx="120" cy="136" r="2.2" fill="${s}"/><circle cx="120" cy="172" r="2.2" fill="${s}"/><circle cx="120" cy="206" r="2.2" fill="${s}"/>
            <rect x="89" y="102" width="22" height="26" rx="2" fill="none" stroke="${s}" stroke-opacity="0.58" stroke-width="1.9" ${nv}/>
            <line x1="89" y1="110" x2="111" y2="110" stroke="${s}" stroke-opacity="0.58" stroke-width="1.8" ${nv}/>
            <rect x="129" y="102" width="22" height="26" rx="2" fill="none" stroke="${s}" stroke-opacity="0.58" stroke-width="1.9" ${nv}/>
            <line x1="129" y1="110" x2="151" y2="110" stroke="${s}" stroke-opacity="0.58" stroke-width="1.8" ${nv}/>
            <rect x="88" y="168" width="24" height="32" rx="2" fill="none" stroke="${s}" stroke-opacity="0.58" stroke-width="1.9" ${nv}/>
            <line x1="88" y1="178" x2="112" y2="178" stroke="${s}" stroke-opacity="0.58" stroke-width="1.8" ${nv}/>
            <rect x="128" y="168" width="24" height="32" rx="2" fill="none" stroke="${s}" stroke-opacity="0.58" stroke-width="1.9" ${nv}/>
            <line x1="128" y1="178" x2="152" y2="178" stroke="${s}" stroke-opacity="0.58" stroke-width="1.8" ${nv}/>
          `);
        } else if (k === 'coat') {
          shape = wrapTop(`
            <path d="M95 46 L120 70 L145 46 L184 74 L200 198 L175 204 L159 116 L167 254 H73 L81 116 L65 204 L40 198 L56 74 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round" ${nv}/>
            <path d="M95 46 L104 92 L120 74 L136 92 L145 46" fill="none" stroke="${s}" stroke-width="2.2" stroke-linejoin="round" ${nv}/>
            <line x1="120" y1="74" x2="120" y2="254" stroke="${s}" stroke-opacity="0.55" stroke-width="2" ${nv}/>
            <rect x="86" y="168" width="22" height="30" rx="2" fill="none" stroke="${s}" stroke-opacity="0.48" stroke-width="2" ${nv}/>
            <rect x="132" y="168" width="22" height="30" rx="2" fill="none" stroke="${s}" stroke-opacity="0.48" stroke-width="2" ${nv}/>
          `);

        // 3. Bottoms (8)
        } else if (k === 'underwear') {
          shape = `
            <path d="M68 96 H172 L176 190 H134 L120 162 L106 190 H64 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <rect x="68" y="96" width="104" height="18" fill="${fillHex}" stroke="${s}" stroke-width="2.4"/>
            <path d="M108 114 V142 Q120 156 132 142 V114" fill="none" stroke="${s}" stroke-opacity="0.42" stroke-width="2"/>
          `;
        } else if (k === 'long_johns') {
          const cuffOut = fit === '宽松' ? 156 : (fit === '紧身' ? 142 : 148);
          const cuffOutL = 240 - cuffOut;
          shape = `
            <path d="M84 58 H156 L${cuffOut} 238 H130 L120 124 L110 238 H${cuffOutL} Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <rect x="84" y="58" width="72" height="15" fill="${fillHex}" stroke="${s}" stroke-width="2.2"/>
            <line x1="${cuffOutL + 1}" y1="226" x2="111" y2="226" stroke="${s}" stroke-opacity="0.5" stroke-width="2"/>
            <line x1="129" y1="226" x2="${cuffOut - 1}" y2="226" stroke="${s}" stroke-opacity="0.5" stroke-width="2"/>
          `;
        } else if (k === 'shorts') {
          const hemR = fit === '宽松' ? 186 : (fit === '紧身' ? 162 : (fit === '修身' ? 168 : 176));
          const hemL = 240 - hemR;
          shape = `
            <path d="M78 82 H162 L${hemR} 202 H132 L120 152 L108 202 H${hemL} Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="78" y1="100" x2="162" y2="100" stroke="${s}" stroke-width="2.2"/>
            <line x1="120" y1="100" x2="120" y2="138" stroke="${s}" stroke-width="2.2"/>
          `;
        } else if (k === 'jeans') {
          // 牛仔裤 — 门襟J字车线 + 弧形五袋 + 怀表袋 + 铜钉
          const hemMap = { '紧身': [149, 126], '修身': [156, 128], '合身': [165, 130], '宽松': [180, 128] };
          const [hemR, inR] = hemMap[fit] || hemMap['合身'];
          const hemL = 240 - hemR;
          const inL = 240 - inR;
          shape = `
            <path d="M82 56 H158 L${hemR} 238 H${inR} L120 128 L${inL} 238 H${hemL} Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="82" y1="74" x2="158" y2="74" stroke="${s}" stroke-width="2.2"/>
            <circle cx="120" cy="65" r="2.8" fill="${s}"/>
            <path d="M120 74 V108 Q120 116 112 116" fill="none" stroke="${s}" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M83 96 Q102 94 106 74 M157 96 Q138 94 134 74" fill="none" stroke="${s}" stroke-opacity="0.62" stroke-width="2"/>
            <path d="M140 75 V87 H155" fill="none" stroke="${s}" stroke-opacity="0.52" stroke-width="1.6"/>
          `;
        } else if (k === 'sweatpants') {
          // 卫裤 — 松紧褶皱腰头 + 双抽绳
          const hemMap = { '紧身': [148, 126], '修身': [156, 128], '合身': [166, 130], '宽松': [182, 128] };
          const [hemR, inR] = hemMap[fit] || hemMap['宽松'];
          const hemL = 240 - hemR;
          const inL = 240 - inR;
          shape = `
            <path d="M82 56 H158 L${hemR} 238 H${inR} L120 128 L${inL} 238 H${hemL} Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="82" y1="75" x2="158" y2="75" stroke="${s}" stroke-width="2.2"/>
            <path d="M96 58 V74 M144 58 V74" stroke="${s}" stroke-opacity="0.38" stroke-width="1.8"/>
            <path d="M115 66 Q110 88 112 106 M125 66 Q130 88 128 106" fill="none" stroke="${s}" stroke-width="2.2" stroke-linecap="round"/>
          `;
        } else if (k === 'cargo_pants') {
          // 工装裤 — 大腿两侧立体风琴大口袋
          const hemMap = { '紧身': [152, 126], '修身': [159, 128], '合身': [168, 130], '宽松': [182, 128] };
          const [hemR, inR] = hemMap[fit] || hemMap['宽松'];
          const hemL = 240 - hemR;
          const inL = 240 - inR;
          shape = `
            <path d="M82 56 H158 L${hemR} 238 H${inR} L120 128 L${inL} 238 H${hemL} Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="82" y1="74" x2="158" y2="74" stroke="${s}" stroke-width="2.2"/>
            <line x1="120" y1="74" x2="120" y2="112" stroke="${s}" stroke-width="2.2"/>
            <rect x="66" y="132" width="22" height="44" rx="3" fill="${fillHex}" stroke="${s}" stroke-width="2.3"/>
            <line x1="66" y1="143" x2="88" y2="143" stroke="${s}" stroke-width="1.9"/>
            <rect x="152" y="132" width="22" height="44" rx="3" fill="${fillHex}" stroke="${s}" stroke-width="2.3"/>
            <line x1="152" y1="143" x2="174" y2="143" stroke="${s}" stroke-width="1.9"/>
          `;
        } else if (k === 'pants') {
          const hemMap = { '紧身': [149, 126], '修身': [156, 128], '合身': [165, 130], '宽松': [180, 128] };
          const [hemR, inR] = hemMap[fit] || hemMap['合身'];
          const hemL = 240 - hemR;
          const inL = 240 - inR;
          shape = `
            <path d="M82 56 H158 L${hemR} 238 H${inR} L120 128 L${inL} 238 H${hemL} Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="82" y1="74" x2="158" y2="74" stroke="${s}" stroke-width="2.2"/>
            <line x1="120" y1="74" x2="120" y2="112" stroke="${s}" stroke-width="2.2"/>
            <path d="M85 84 Q96 96 102 74 M155 84 Q144 96 138 74" fill="none" stroke="${s}" stroke-opacity="0.45" stroke-width="2"/>
          `;
        } else if (k === 'culottes') {
          const flareR = fit === '宽松' ? 196 : (fit === '修身' ? 176 : 186);
          const flareL = 240 - flareR;
          shape = `
            <path d="M82 62 H158 L${flareR} 226 H128 L120 140 L112 226 H${flareL} Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="82" y1="79" x2="158" y2="79" stroke="${s}" stroke-width="2.2"/>
            <path d="M104 79 L96 138 M136 79 L144 138" fill="none" stroke="${s}" stroke-opacity="0.38" stroke-width="2"/>
          `;

        // 4. Footwear (10 distinct menswear shoe profiles!)
        } else if (k === 'slippers') {
          shape = `
            <path d="M46 178 C46 154 78 134 114 134 H158 C176 134 196 150 198 176 H46 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M42 178 H198 C200 192 190 198 174 198 H56 C44 198 40 190 42 178 Z" fill="#D5C6AE" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <rect x="92" y="144" width="22" height="14" rx="3" fill="#C9C3B8" stroke="${s}" stroke-width="2.2"/>
          `;
        } else if (k === 'sneaker') {
          shape = `
            <path d="M44 172 L58 116 L84 128 Q106 118 124 134 L164 144 Q194 150 198 170 L194 182 H44 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M42 178 Q120 186 198 172 L195 194 Q120 202 44 194 Z" fill="#E6E1D8" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M112 134 L126 144 M126 138 L140 148 M140 142 L152 150" stroke="${s}" stroke-width="2.2" stroke-linecap="round"/>
          `;
        } else if (k === 'skate_shoe') {
          shape = `
            <path d="M44 176 L58 124 L94 130 Q118 146 152 148 L190 158 Q198 164 196 180 H44 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <rect x="44" y="180" width="152" height="17" rx="5" fill="#E3DDD2" stroke="${s}" stroke-width="2.8"/>
            <path d="M104 136 L118 146 M118 142 L132 150 M132 146 L146 152" stroke="${s}" stroke-width="2.2" stroke-linecap="round"/>
          `;
        } else if (k === 'trainer') {
          // 德训鞋 (GAT) — 招牌翻毛皮T字鞋头拼片 + 薄生胶底
          shape = `
            <path d="M44 178 L58 130 Q78 144 102 128 L144 150 Q176 154 196 166 Q200 172 196 182 H44 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M148 152 Q168 160 196 168 L196 182 H152 Q146 168 148 152 Z" fill="#B9B3A8" fill-opacity="0.55" stroke="${s}" stroke-width="2.2" stroke-linejoin="round"/>
            <path d="M44 182 H196 V193 Q120 196 44 193 Z" fill="#A67C52" stroke="${s}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M104 136 L118 145 M116 141 L130 150 M128 146 L142 154" stroke="${s}" stroke-width="2.1" stroke-linecap="round"/>
          `;
        } else if (k === 'wallabee') {
          // 袋鼠鞋 (Wallabee / 莫卡辛) — 方圆围裙缝线鞋头 + 两孔系带 + 厚平生胶底
          shape = `
            <path d="M48 176 L58 118 Q84 126 106 116 L124 140 Q158 144 188 152 Q198 158 196 176 H48 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M126 142 Q156 152 192 158" fill="none" stroke="${s}" stroke-width="2.4" stroke-dasharray="4 3" stroke-linecap="round"/>
            <circle cx="110" cy="126" r="2.3" fill="${s}"/><circle cx="118" cy="136" r="2.3" fill="${s}"/>
            <rect x="46" y="176" width="152" height="22" rx="4" fill="#C7B28E" stroke="${s}" stroke-width="2.8"/>
            <line x1="50" y1="187" x2="194" y2="187" stroke="${s}" stroke-opacity="0.32" stroke-width="1.6"/>
          `;
        } else if (k === 'canvas_shoe') {
          // 帆布鞋 — 经典橡胶包头 + 围条黑线 + 金属鞋眼
          shape = `
            <path d="M44 178 L58 122 L92 132 Q122 146 158 152 L192 162 Q198 168 196 180 H44 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M162 154 Q184 158 196 170 V180 H158 Q158 164 162 154 Z" fill="#F2EFE8" stroke="${s}" stroke-width="2.4" stroke-linejoin="round"/>
            <rect x="44" y="180" width="152" height="16" rx="4" fill="#F2EFE8" stroke="${s}" stroke-width="2.8"/>
            <line x1="46" y1="186" x2="194" y2="186" stroke="${s}" stroke-width="2"/>
            <circle cx="96" cy="142" r="2.2" fill="#F2EFE8" stroke="${s}" stroke-width="1.5"/>
            <circle cx="112" cy="148" r="2.2" fill="#F2EFE8" stroke="${s}" stroke-width="1.5"/>
            <circle cx="128" cy="153" r="2.2" fill="#F2EFE8" stroke="${s}" stroke-width="1.5"/>
          `;
        } else if (k === 'hiking_shoe') {
          // 登山/徒步鞋 — 护趾防撞头 + 厚锯齿V底 + 户外D扣鞋带
          shape = `
            <path d="M44 176 L56 108 Q84 122 108 112 L144 142 Q178 146 196 164 L196 180 H44 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M166 150 Q186 154 196 166 V180 H164 Z" fill="#3B3935" fill-opacity="0.72" stroke="${s}" stroke-width="2.2"/>
            <path d="M44 180 H196 V196 L186 202 L176 196 L166 202 L154 196 L142 202 L130 196 L118 202 L104 196 L92 202 L80 196 L68 202 L56 196 L44 200 Z" fill="#2F2E2B" stroke="${s}" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M108 122 L122 132 M120 130 L134 140 M132 138 L146 146" stroke="${s}" stroke-width="2.4" stroke-linecap="round"/>
          `;
        } else if (k === 'loafer') {
          // 乐福鞋 — 无鞋带一脚蹬 + 经典便士饰带 + 低跟
          shape = `
            <path d="M44 178 L54 134 Q78 152 106 134 L144 150 Q176 154 196 166 Q200 172 196 182 H44 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M110 136 L128 144 L120 162 L102 154 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.3" stroke-linejoin="round"/>
            <path d="M44 182 H196 V191 H114 L104 188 H94 V196 H44 Z" fill="#32302D" stroke="${s}" stroke-width="2.6" stroke-linejoin="round"/>
          `;
        } else if (k === 'dress_shoe') {
          shape = `
            <path d="M44 178 L54 126 Q74 142 96 126 L138 148 Q166 152 194 162 Q202 168 196 182 H44 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M44 182 H196 V192 H116 L106 188 H94 V196 H44 Z" fill="#32302D" stroke="${s}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M98 134 L112 142 M110 140 L124 148" stroke="${s}" stroke-opacity="0.65" stroke-width="2.2" stroke-linecap="round"/>
          `;
        } else if (k === 'boot') {
          shape = `
            <path d="M62 84 H114 L120 148 Q144 156 178 164 Q194 170 192 190 H58 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M56 190 H194 V206 H128 L114 202 H56 Z" fill="#3B3935" stroke="${s}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M106 106 H116 M108 122 H118 M110 138 H120" stroke="${s}" stroke-opacity="0.58" stroke-width="2.2" stroke-linecap="round"/>
          `;

        // 5. Bags (3)
        } else if (k === 'backpack') {
          shape = `
            <path d="M98 76 Q120 50 142 76" fill="none" stroke="${s}" stroke-width="3" stroke-linecap="round"/>
            <rect x="66" y="78" width="108" height="148" rx="28" fill="${fillHex}" stroke="${s}" stroke-width="2.8"/>
            <rect x="84" y="148" width="72" height="58" rx="12" fill="${fillHex}" stroke="${s}" stroke-width="2.2"/>
            <line x1="94" y1="164" x2="146" y2="164" stroke="${s}" stroke-opacity="0.5" stroke-width="2.2" stroke-linecap="round"/>
          `;
        } else if (k === 'tote') {
          shape = `
            <path d="M92 106 V68 Q120 48 148 68 V106" fill="none" stroke="${s}" stroke-width="3" stroke-linecap="round"/>
            <path d="M66 106 H174 L166 232 H74 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="72" y1="126" x2="168" y2="126" stroke="${s}" stroke-opacity="0.38" stroke-width="2"/>
          `;
        } else if (k === 'crossbody') {
          // 斜挎/邮差包
          shape = `
            <path d="M62 128 C62 56 178 56 178 128" fill="none" stroke="${s}" stroke-width="3" stroke-linecap="round"/>
            <rect x="52" y="126" width="136" height="96" rx="16" fill="${fillHex}" stroke="${s}" stroke-width="2.8"/>
            <path d="M52 142 Q120 174 188 142" fill="none" stroke="${s}" stroke-width="2.4"/>
            <rect x="110" y="152" width="20" height="14" rx="3" fill="${fillHex}" stroke="${s}" stroke-width="2.2"/>
          `;

        // 6. Accessories (12)
        } else if (k === 'neck_gaiter') {
          // 魔术头巾/围脖 — 圆筒无缝针织/抓绒套筒 + 自然堆叠褶皱
          shape = `
            <path d="M68 88 Q120 76 172 88 L178 212 Q120 226 62 212 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <ellipse cx="120" cy="88" rx="52" ry="12" fill="${fillHex}" stroke="${s}" stroke-width="2.6"/>
            <ellipse cx="120" cy="88" rx="40" ry="6.5" fill="#1E1E1C" fill-opacity="0.16" stroke="${s}" stroke-opacity="0.4" stroke-width="1.6"/>
            <path d="M72 132 Q120 144 168 132 M68 164 Q120 176 172 164 M65 192 Q120 202 175 192" fill="none" stroke="${s}" stroke-opacity="0.42" stroke-width="2" stroke-linecap="round"/>
          `;
        } else if (k === 'socks') {
          shape = `
            <path d="M84 58 H134 V152 C134 163 140 170 150 176 L176 193 C192 204 189 230 170 239 C159 244 146 242 134 236 L98 219 C86 213 84 201 84 186 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="84" y1="76" x2="134" y2="76" stroke="${s}" stroke-opacity="0.48" stroke-width="2.2"/>
            <line x1="84" y1="88" x2="134" y2="88" stroke="${s}" stroke-opacity="0.48" stroke-width="2.2"/>
            <path d="M84 182 Q107 185 110 223" fill="none" stroke="${s}" stroke-opacity="0.45" stroke-width="2"/>
            <path d="M158 181 Q148 208 159 240" fill="none" stroke="${s}" stroke-opacity="0.45" stroke-width="2"/>
          `;
        } else if (k === 'hat') {
          shape = `
            <path d="M64 174 C64 102 86 76 120 76 C154 76 176 102 176 174 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M96 84 C92 114 90 144 90 168 M120 78 V168 M144 84 C148 114 150 144 150 168" fill="none" stroke="${s}" stroke-opacity="0.28" stroke-width="2"/>
            <rect x="54" y="166" width="132" height="44" rx="14" fill="${fillHex}" stroke="${s}" stroke-width="2.8"/>
            <path d="M78 168 V208 M98 168 V208 M120 168 V208 M142 168 V208 M162 168 V208" stroke="${s}" stroke-opacity="0.42" stroke-width="2"/>
          `;
        } else if (k === 'cap') {
          shape = `
            <circle cx="110" cy="100" r="5" fill="${fillHex}" stroke="${s}" stroke-width="2.4"/>
            <path d="M48 176 C48 120 74 102 110 102 C146 102 172 122 174 172 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M110 104 C122 124 128 148 128 173" fill="none" stroke="${s}" stroke-opacity="0.38" stroke-width="2"/>
            <path d="M110 104 C92 126 84 148 82 175" fill="none" stroke="${s}" stroke-opacity="0.28" stroke-width="2"/>
            <path d="M126 168 Q174 166 206 184 Q170 198 112 184 Q78 182 48 178 Q88 172 126 168 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M134 176 Q168 176 192 184" fill="none" stroke="${s}" stroke-opacity="0.38" stroke-width="1.8" stroke-linecap="round"/>
          `;
        } else if (k === 'bucket_hat') {
          shape = `
            <path d="M78 96 Q120 88 162 96 L172 162 Q120 172 68 162 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M68 162 Q120 172 172 162 L202 204 Q120 220 38 204 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M52 186 Q120 200 188 186 M46 195 Q120 210 194 195" fill="none" stroke="${s}" stroke-opacity="0.35" stroke-width="1.8"/>
          `;
        } else if (k === 'triangle_scarf') {
          shape = `
            <path d="M44 96 Q120 82 196 96 L120 228 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M58 100 Q120 90 182 100" fill="none" stroke="${s}" stroke-opacity="0.38" stroke-width="2"/>
            <path d="M76 122 Q120 132 164 122 M94 150 Q120 158 146 150" fill="none" stroke="${s}" stroke-opacity="0.34" stroke-width="2" stroke-linecap="round"/>
          `;
        } else if (k === 'glasses') {
          shape = `
            <path d="M44 134 L98 134 C104 134 106 142 106 152 C106 172 90 184 72 184 C52 184 40 170 40 150 C40 140 42 134 44 134 Z" fill="${fillHex}" fill-opacity="0.22" stroke="${s}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M196 134 L142 134 C136 134 134 142 134 152 C134 172 150 184 168 184 C188 184 200 170 200 150 C200 140 198 134 196 134 Z" fill="${fillHex}" fill-opacity="0.22" stroke="${s}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M106 146 Q120 138 134 146" fill="none" stroke="${s}" stroke-width="3" stroke-linecap="round"/>
            <line x1="32" y1="142" x2="42" y2="142" stroke="${s}" stroke-width="3" stroke-linecap="round"/>
            <line x1="198" y1="142" x2="208" y2="142" stroke="${s}" stroke-width="3" stroke-linecap="round"/>
          `;
        } else if (k === 'necklace') {
          shape = `
            <path d="M74 72 C74 160 100 188 120 192 C140 188 166 160 166 72" fill="none" stroke="${s}" stroke-width="2.8" stroke-linecap="round"/>
            <circle cx="120" cy="192" r="5" fill="${fillHex}" stroke="${s}" stroke-width="2.2"/>
            <path d="M120 198 L136 220 L120 242 L104 220 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
          `;
        } else if (k === 'wristband') {
          shape = `
            <circle cx="120" cy="150" r="56" fill="none" stroke="${s}" stroke-width="18" stroke-opacity="0.16"/>
            <circle cx="120" cy="150" r="56" fill="none" stroke="${fillHex}" stroke-width="14"/>
            <circle cx="120" cy="150" r="63" fill="none" stroke="${s}" stroke-width="2.6"/>
            <circle cx="120" cy="150" r="49" fill="none" stroke="${s}" stroke-width="2.6"/>
            <rect x="103" y="80" width="34" height="22" rx="7" fill="${fillHex}" stroke="${s}" stroke-width="2.6"/>
            <line x1="112" y1="91" x2="128" y2="91" stroke="${s}" stroke-opacity="0.6" stroke-width="2.2" stroke-linecap="round"/>
          `;
        } else if (k === 'belt') {
          shape = `
            <path d="M68 134 C68 92 172 92 172 134 V146 C172 114 68 114 68 146 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M84 142 H182 L198 160 L182 178 H84 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <rect x="96" y="138" width="14" height="44" rx="4" fill="${fillHex}" stroke="${s}" stroke-width="2.4"/>
            <path d="M84 138 H64 C48 138 48 182 64 182 H84 V170 H66 C60 170 60 150 66 150 H84 Z" fill="#C9C3B8" stroke="${s}" stroke-width="2.6" stroke-linejoin="round"/>
            <line x1="60" y1="160" x2="86" y2="160" stroke="${s}" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="144" cy="160" r="2.6" fill="${s}" opacity="0.72"/>
            <circle cx="158" cy="160" r="2.6" fill="${s}" opacity="0.72"/>
            <circle cx="172" cy="160" r="2.6" fill="${s}" opacity="0.72"/>
          `;
        } else if (k === 'waist_charm') {
          shape = `
            <rect x="98" y="64" width="44" height="62" rx="22" fill="none" stroke="${s}" stroke-width="3.2"/>
            <line x1="138" y1="84" x2="138" y2="108" stroke="${s}" stroke-width="4.2" stroke-linecap="round"/>
            <circle cx="120" cy="136" r="10" fill="none" stroke="${s}" stroke-width="2.6"/>
            <path d="M104 148 H136 L142 224 C142 234 98 234 98 224 Z" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <circle cx="120" cy="168" r="3.2" fill="${s}" opacity="0.65"/>
          `;
        } else {
          // neckwear (围巾)
          shape = `
            <rect x="74" y="72" width="92" height="54" rx="16" fill="${fillHex}" stroke="${s}" stroke-width="2.8"/>
            <path d="M84 124 V224 H116 V124" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M124 124 V206 H156 V124" fill="${fillHex}" stroke="${s}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M88 224 V236 M98 224 V236 M108 224 V236 M128 206 V218 M138 206 V218 M148 206 V218" stroke="${s}" stroke-width="2.2" stroke-linecap="round"/>
          `;
        }

        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300">${shape}</svg>`;
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      }

      /* ---------- Custom Vector Silhouettes & Avatar Hair Presets ---------- */
      const HAIR_COLORS = [
        { name: '自然黑', hex: '#262523' },
        { name: '暖黑棕', hex: '#3A302B' },
        { name: '深栗棕', hex: '#564033' },
        { name: '亚麻灰', hex: '#746E64' },
        { name: '雾感灰', hex: '#8E8E8B' },
        { name: '雾蓝黑', hex: '#2E3B4A' }
      ];

      const HAIR_PRESETS = [
        { key: 'buzz', label: '极短圆寸' },
        { key: 'short_crop', label: '利落短碎' },
        { key: 'slick_back', label: '清爽背头' },
        { key: 'side_part', label: '三七侧分' },
        { key: 'middle_part', label: '日系中分' },
        { key: 'mullet', label: '微长狼尾' },
        { key: 'man_bun', label: '武士半扎' },
        { key: 'long_flow', label: '文艺长发' }
      ];

      function normalizeAvatarConfig(raw) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const ch = src.customHair && typeof src.customHair === 'object' ? src.customHair : {};
        const legacyHairMap = { bob: 'middle_part', middle_wave: 'middle_part', half_up: 'man_bun' };
        let style = typeof src.hairStyle === 'string' && src.hairStyle ? src.hairStyle : 'side_part';
        if (legacyHairMap[style]) style = legacyHairMap[style];
        return {
          hairStyle: style,
          hairColor: sanitizeHexColor(src.hairColor, '#262523'),
          updatedAt: Number(src.updatedAt) || 0,
          customHair: {
            back: Array.isArray(ch.back) ? ch.back : [],
            front: Array.isArray(ch.front) ? ch.front : []
          }
        };
      }

      function mergeCustomSilhouettes(localArr, remoteArr, delTombs = {}) {
        const map = new Map();
        for (const list of [remoteArr, localArr]) {
          if (!Array.isArray(list)) continue;
          for (const cs of list) {
            if (!cs || !cs.id || !Array.isArray(cs.strokes)) continue;
            const csTs = Number(cs.updatedAt || 0);
            const delTs = Number(delTombs[cs.id] || 0);
            if (delTs > 0 && csTs <= delTs) continue;
            const prev = map.get(cs.id);
            if (!prev || csTs >= Number(prev.updatedAt || 0)) {
              map.set(cs.id, deepClone(cs));
            }
          }
        }
        return Array.from(map.values()).sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
      }

      function mergeAvatarConfigs(localAv, remoteAv) {
        const L = normalizeAvatarConfig(localAv);
        const R = normalizeAvatarConfig(remoteAv);
        const primary = R.updatedAt > L.updatedAt ? R : L;
        const secondary = R.updatedAt > L.updatedAt ? L : R;
        const pHasCustom = primary.customHair.back.length + primary.customHair.front.length > 0;
        const sHasCustom = secondary.customHair.back.length + secondary.customHair.front.length > 0;
        return {
          hairStyle: primary.hairStyle || secondary.hairStyle,
          hairColor: primary.hairColor || secondary.hairColor,
          updatedAt: Math.max(L.updatedAt, R.updatedAt),
          customHair: pHasCustom ? primary.customHair : (sHasCustom ? secondary.customHair : { back: [], front: [] })
        };
      }

      function getCustomSilhouettes() {
        return Array.isArray(state.config.customSilhouettes) ? state.config.customSilhouettes : [];
      }

      function findCustomSilhouette(id) {
        if (!id || !String(id).startsWith('csil_')) return null;
        return getCustomSilhouettes().find(c => c.id === id) || null;
      }

      function renderStrokeListToSvg(strokes, fillHex, strokeHex = null) {
        if (!Array.isArray(strokes) || strokes.length === 0) return '';
        const safeFill = sanitizeHexColor(fillHex, '#94938E');
        const st = sanitizeHexColor(strokeHex || pickSvgStroke(safeFill, '#2C2B28'), '#2C2B28');
        return strokes.map(s => {
          const d = sanitizeSvgPathD(s && s.d);
          if (!d) return '';
          const w = Math.max(0.6, Math.min(8, Number(s.w) || 2.2));
          if (s.mode === 'fill') {
            return `<path d="${d}" fill="${safeFill}" stroke="${st}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
          }
          return `<path d="${d}" fill="none" stroke="${st}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
        }).join('');
      }

      function computeStrokesViewBox(strokes, fallback = '20 40 140 240') {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const s of (strokes || [])) {
          const nums = String(s.d || '').match(/-?\d+(?:\.\d+)?/g);
          if (!nums) continue;
          for (let i = 0; i + 1 < nums.length; i += 2) {
            const x = parseFloat(nums[i]);
            const y = parseFloat(nums[i + 1]);
            if (!isNaN(x) && !isNaN(y)) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (!isFinite(minX)) return fallback;
        const pad = 14;
        const w = Math.max(40, (maxX - minX) + pad * 2);
        const h = Math.max(40, (maxY - minY) + pad * 2);
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const sideW = Math.max(w, h * 0.8);
        const sideH = Math.max(h, w * 1.1);
        return `${(cx - sideW / 2).toFixed(1)} ${(cy - sideH / 2).toFixed(1)} ${sideW.toFixed(1)} ${sideH.toFixed(1)}`;
      }

      function buildCustomSilhouetteSvgUri(csil, fillHex) {
        if (!csil || !Array.isArray(csil.strokes) || csil.strokes.length === 0) return '';
        const vb = computeStrokesViewBox(csil.strokes);
        const body = renderStrokeListToSvg(csil.strokes, fillHex);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${body}</svg>`;
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      }

      function getItemVisualSrc(item) {
        if (item.image) return { src: item.image, isSvg: false };
        const sil = inferSilhouetteType(item);
        if (sil === 'none') return { src: '', isSvg: false };
        const customSil = findCustomSilhouette(sil);
        if (customSil) {
          return { src: buildCustomSilhouetteSvgUri(customSil, resolveVisualHex(item)), isSvg: true };
        }
        const fit = FIT_CATEGORIES.has(item.category) ? inferFitFromItem(item) : '';
        return { src: buildDemoSvgUri(sil, resolveVisualHex(item), fit), isSvg: true };
      }

      function renderRowThumb(item) {
        const vis = getItemVisualSrc(item);
        return vis.src
          ? `<img class="rank-thumb" src="${vis.src}" alt="${escapeHtml(item.name)}" style="${vis.isSvg ? 'object-fit:contain;padding:2px;' : ''}" />`
          : `<div class="rank-thumb-swatch"><span class="color-dot" style="width:20px;height:20px;background:${resolveVisualHex(item)};"></span></div>`;
      }

      function renderNoPhotoCard(item, compact = false) {
        const visual = getItemVisualSrc(item);
        if (visual.src) {
          if (compact) {
            return `<img src="${visual.src}" alt="${escapeHtml(item.name || '')}" style="object-fit:contain; padding:4px; background:var(--bg-subtle);" />`;
          }
          return `<img class="item-photo svg-art" src="${visual.src}" alt="${escapeHtml(item.name || '')}" loading="lazy" />`;
        }
        const hex = resolveVisualHex(item);
        const dotAttrs = getColorDotAttrs(item.color, item.visualHex || '');
        const mainText = item.subColor || item.color || '未标注色';
        const subText = item.subColor ? `${item.color} · ${item.category || ''}` : (item.category || '');
        if (compact) {
          return `
            <div class="picker-tile-swatch">
              <span class="${dotAttrs.cls}" style="width:22px;height:22px;${dotAttrs.style}"></span>
              <span style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(mainText)}</span>
            </div>
          `;
        }
        return `
          <div class="no-photo-card">
            <span class="no-photo-swatch ${dotAttrs.cls.includes('multicolor') ? 'multicolor' : ''}" style="${dotAttrs.style || `background:${hex};`}"></span>
            <div class="no-photo-color-label">${escapeHtml(mainText)}</div>
            <div class="no-photo-sub-label">${escapeHtml(subText)}</div>
          </div>
        `;
      }

      
/* ---------- 8 Layered Hairstyles + Minimalist Avatar ("正身微侧足") ---------- */
      // Pure-JS 1x1 PNG generator (cached) for Dark Reader & mobile dark-mode protection
      const AVATAR_PNG_CACHE = new Map();
      const AVATAR_CRC_TABLE = (() => {
        const tbl = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
          let c = n;
          for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
          tbl[n] = c >>> 0;
        }
        return tbl;
      })();

      function crc32Bytes(bytes) {
        let c = 0xffffffff;
        for (let i = 0; i < bytes.length; i++) {
          c = AVATAR_CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
        }
        return (c ^ 0xffffffff) >>> 0;
      }

      function hexTo1x1PngUri(hex, fallback = '#2C2B28') {
        const norm = (typeof hex === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim()))
          ? hex.trim().toUpperCase()
          : fallback;
        const full = norm.length === 4
          ? `#${norm[1]}${norm[1]}${norm[2]}${norm[2]}${norm[3]}${norm[3]}`
          : norm;
        if (AVATAR_PNG_CACHE.has(full)) return AVATAR_PNG_CACHE.get(full);

        const r = parseInt(full.slice(1, 3), 16);
        const g = parseInt(full.slice(3, 5), 16);
        const b = parseInt(full.slice(5, 7), 16);

        const makeChunk = (typeStr, data) => {
          const out = new Uint8Array(12 + data.length);
          const len = data.length;
          out[0] = (len >>> 24) & 0xff;
          out[1] = (len >>> 16) & 0xff;
          out[2] = (len >>> 8) & 0xff;
          out[3] = len & 0xff;
          for (let i = 0; i < 4; i++) out[4 + i] = typeStr.charCodeAt(i);
          out.set(data, 8);
          const crc = crc32Bytes(out.subarray(4, 8 + len));
          out[8 + len] = (crc >>> 24) & 0xff;
          out[9 + len] = (crc >>> 16) & 0xff;
          out[10 + len] = (crc >>> 8) & 0xff;
          out[11 + len] = crc & 0xff;
          return out;
        };

        // Raw scanline: filter byte (0) + R, G, B
        const raw = [0, r, g, b];
        let s1 = 1, s2 = 0;
        for (let i = 0; i < raw.length; i++) {
          s1 = (s1 + raw[i]) % 65521;
          s2 = (s2 + s1) % 65521;
        }
        const adler = ((s2 << 16) | s1) >>> 0;
        // Zlib wrapper + uncompressed deflate block (4 bytes) + Adler32
        const idatData = new Uint8Array([
          0x78, 0x01,
          0x01, 0x04, 0x00, 0xfb, 0xff,
          0x00, r, g, b,
          (adler >>> 24) & 0xff, (adler >>> 16) & 0xff, (adler >>> 8) & 0xff, adler & 0xff
        ]);
        const ihdrData = new Uint8Array([
          0, 0, 0, 1, // width = 1
          0, 0, 0, 1, // height = 1
          8,          // bit depth = 8
          2,          // color type = 2 (Truecolor RGB)
          0, 0, 0     // compression, filter, interlace
        ]);
        const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
        const ihdr = makeChunk('IHDR', ihdrData);
        const idat = makeChunk('IDAT', idatData);
        const iend = makeChunk('IEND', new Uint8Array(0));

        const png = new Uint8Array(sig.length + ihdr.length + idat.length + iend.length);
        let offset = 0;
        png.set(sig, offset); offset += sig.length;
        png.set(ihdr, offset); offset += ihdr.length;
        png.set(idat, offset); offset += idat.length;
        png.set(iend, offset);

        let bin = '';
        for (let i = 0; i < png.length; i++) bin += String.fromCharCode(png[i]);
        const uri = 'data:image/png;base64,' + btoa(bin);
        AVATAR_PNG_CACHE.set(full, uri);
        return uri;
      }

      let avatarPaintSeq = 0;

      function createAvatarProtectedPaints(hairHex = null) {
        const seq = ++avatarPaintSeq;
        const skinId = `av-skin-${seq}`;
        const inkId = `av-ink-${seq}`;
        const torsoId = `av-torso-${seq}`;
        const skinUri = hexTo1x1PngUri('#F6E8DA');
        const inkUri = hexTo1x1PngUri('#2C2B28');
        const torsoUri = hexTo1x1PngUri('#EFECE6');

        let extraPatterns = '';
        let hairFill = null;
        let hairStroke = null;
        if (hairHex) {
          const hairId = `av-hair-${seq}`;
          const hairStHex = pickSvgStroke(hairHex, '#2C2B28');
          const hairStId = `av-hst-${seq}`;
          const hairUri = hexTo1x1PngUri(hairHex, '#262523');
          const hairStUri = hexTo1x1PngUri(hairStHex, '#2C2B28');
          extraPatterns = `
              <pattern id="${hairId}" patternUnits="userSpaceOnUse" width="8" height="8">
                <image x="0" y="0" width="8" height="8" preserveAspectRatio="none" href="${hairUri}"/>
              </pattern>
              <pattern id="${hairStId}" patternUnits="userSpaceOnUse" width="8" height="8">
                <image x="0" y="0" width="8" height="8" preserveAspectRatio="none" href="${hairStUri}"/>
              </pattern>`;
          hairFill = `url(#${hairId})`;
          hairStroke = `url(#${hairStId})`;
        }

        return {
          defs: `
            <defs>
              <pattern id="${skinId}" patternUnits="userSpaceOnUse" width="8" height="8">
                <image x="0" y="0" width="8" height="8" preserveAspectRatio="none" href="${skinUri}"/>
              </pattern>
              <pattern id="${inkId}" patternUnits="userSpaceOnUse" width="8" height="8">
                <image x="0" y="0" width="8" height="8" preserveAspectRatio="none" href="${inkUri}"/>
              </pattern>
              <pattern id="${torsoId}" patternUnits="userSpaceOnUse" width="8" height="8">
                <image x="0" y="0" width="8" height="8" preserveAspectRatio="none" href="${torsoUri}"/>
              </pattern>${extraPatterns}
            </defs>
          `,
          skinFill: `url(#${skinId})`,
          inkFill: `url(#${inkId})`,
          torsoFill: `url(#${torsoId})`,
          hairFill,
          hairStroke
        };
      }

      function buildHairLayers(styleKey, hairHex, hasHat = false, customHair = null, paintOverride = null) {
        const ink = '#2C2B28';
        const stHex = pickSvgStroke(hairHex, ink);
        const hf = (paintOverride && paintOverride.fill) ? paintOverride.fill : hairHex;
        const st = (paintOverride && paintOverride.stroke) ? paintOverride.stroke : stHex;
        const filledAttr = `class="avatar-hair" fill="${hf}" stroke="${st}" style="fill:${hf} !important;stroke:${st} !important;"`;
        const strokeOnlyAttr = `class="avatar-hair" fill="none" stroke="${st}" style="stroke:${st} !important;"`;

        if (styleKey === 'custom' && customHair && (customHair.back.length > 0 || customHair.front.length > 0)) {
          return {
            back: renderStrokeListToSvg(customHair.back, hf, st),
            front: renderStrokeListToSvg(customHair.front, hf, st)
          };
        }

        let back = '';
        let front = '';

        if (styleKey === 'buzz') {
          // 1. 极短圆寸 — 贴合头骨、利落平直发际线与鬓角
          front = hasHat ? '' : `
            <path d="M64 59 C64 42 75 35 90 35 C105 35 116 42 116 59 L113 55 C108 48 100 46 90 46 C80 46 72 48 67 55 Z" ${filledAttr} stroke-width="1.8" stroke-linejoin="round"/>
          `;
        } else if (styleKey === 'short_crop') {
          // 2. 利落短碎 — 干爽层次碎刘海，露耳清爽收边
          front = hasHat ? `
            <path d="M63 54 L66 61 L71 56 M117 54 L114 61 L109 56" ${strokeOnlyAttr} stroke-width="2" stroke-linecap="round"/>
          ` : `
            <path d="M62 62 C61 40 74 30 90 30 C106 30 119 40 118 62 L114 57 L111 50 L105 56 L98 48 L90 55 L82 47 L74 56 L69 50 L66 57 Z" ${filledAttr} stroke-width="2" stroke-linejoin="round"/>
          `;
        } else if (styleKey === 'slick_back') {
          // 3. 清爽背头 — 露出额头、两侧收紧、头顶向后梳蓬松纹理
          front = hasHat ? `
            <path d="M63 54 L65 62 M117 54 L115 62" ${strokeOnlyAttr} stroke-width="2.1" stroke-linecap="round"/>
          ` : `
            <path d="M63 60 C62 43 70 29 90 27 C110 29 118 43 117 60 L114 55 C113 47 106 42 90 41 C74 42 67 47 66 55 Z" ${filledAttr} stroke-width="2" stroke-linejoin="round"/>
            <path d="M78 36 Q90 32 103 36 M82 32 Q90 29 99 32" ${strokeOnlyAttr} stroke-opacity="0.4" stroke-width="1.4" stroke-linecap="round"/>
          `;
        } else if (styleKey === 'middle_part') {
          // 5. 日系中分 — 男士清爽括号中分，露出额心与下颌线，发尾锐利收束不圆钝
          back = `
            <path d="M62 64 L60 82 L67 86 H113 L120 82 L118 64 Z" ${filledAttr} stroke-width="1.9" stroke-linejoin="round"/>
          `;
          front = hasHat ? `
            <path d="M63 53 L60 72 L67 78 L69 56 Z M117 53 L120 72 L113 78 L111 56 Z" ${filledAttr} stroke-width="1.8" stroke-linejoin="round"/>
          ` : `
            <path d="M61 65 C60 40 72 29 90 32 C108 29 120 40 119 65 L117 77 L112 72 C112 62 110 53 103 48 C97 46 93 45 90 40 C87 45 83 46 77 48 C70 53 68 62 68 72 L63 77 Z" ${filledAttr} stroke-width="2" stroke-linejoin="round"/>
          `;
        } else if (styleKey === 'mullet') {
          // 6. 微长狼尾 — 顶发利落有层次，后颈发尾自然外撇修饰颈线
          back = `
            <path d="M63 68 L58 102 L68 98 L74 107 L85 103 L95 103 L106 107 L112 98 L122 102 L117 68 Z" ${filledAttr} stroke-width="1.9" stroke-linejoin="round"/>
          `;
          front = hasHat ? `
            <path d="M63 53 L61 68 L67 74 L69 55 Z M117 53 L119 68 L113 74 L111 55 Z" ${filledAttr} stroke-width="1.8" stroke-linejoin="round"/>
          ` : `
            <path d="M61 64 C60 39 73 29 90 29 C107 29 120 39 119 64 L115 73 L112 60 L104 51 L95 56 L88 48 L78 55 L68 52 L65 73 Z" ${filledAttr} stroke-width="2" stroke-linejoin="round"/>
          `;
        } else if (styleKey === 'man_bun') {
          // 7. 武士半扎 — 利落全梳后高扎小发髻，两侧干净贴合、后颈留少量碎发
          back = `
            <path d="M82 28 C80 18 85 14 91 15 C98 16 101 21 98 28 Z" ${filledAttr} stroke-width="2" stroke-linejoin="round"/>
            <path d="M65 72 L63 96 L74 93 L90 96 L106 93 L117 96 L115 72 Z" ${filledAttr} stroke-width="1.8" stroke-linejoin="round"/>
          `;
          front = hasHat ? `
            <path d="M63 54 L64 66 M117 54 L116 66" ${strokeOnlyAttr} stroke-width="2" stroke-linecap="round"/>
          ` : `
            <path d="M63 62 C62 40 73 29 90 29 C107 29 118 40 117 62 L114 55 C110 46 101 42 90 42 C79 42 70 46 66 55 Z" ${filledAttr} stroke-width="2" stroke-linejoin="round"/>
          `;
        } else if (styleKey === 'long_flow') {
          // 8. 文艺长发 — 男士蓄发偏分/中分齐领直垂，窄线条不臃肿，偏日系文艺感
          back = `
            <path d="M62 66 L58 112 L68 118 L80 114 L90 118 L100 114 L112 118 L122 112 L118 66 Z" ${filledAttr} stroke-width="2" stroke-linejoin="round"/>
          `;
          front = hasHat ? `
            <path d="M63 53 L59 96 L66 104 L69 56 Z M117 53 L121 96 L114 104 L111 56 Z" ${filledAttr} stroke-width="1.8" stroke-linejoin="round"/>
          ` : `
            <path d="M61 65 C60 39 73 29 90 31 C107 29 120 39 119 65 L119 98 L113 104 C112 84 111 62 106 51 C99 47 93 45 90 40 C87 45 81 47 74 51 C69 62 68 84 67 104 L61 98 Z" ${filledAttr} stroke-width="2" stroke-linejoin="round"/>
          `;
        } else {
          // 4. Default: side_part (三七侧分) — 经典男士偏分，一侧微垂、一侧利落露额
          front = hasHat ? `
            <path d="M63 53 L64 65 L69 61 M117 53 L116 65 L111 61" ${strokeOnlyAttr} stroke-width="2" stroke-linecap="round"/>
          ` : `
            <path d="M61 63 C60 39 73 29 92 30 C109 31 119 41 118 63 L114 55 C109 47 101 44 96 42 L92 49 C82 47 72 52 65 62 Z" ${filledAttr} stroke-width="2" stroke-linejoin="round"/>
          `;
        }

        return { back, front };
      }

      function buildAvatarUnderlayPaths(includeFace = true, sharedPaints = null, opts = {}) {
        const p = sharedPaints || createAvatarProtectedPaints();
        const includeDefs = !sharedPaints;
        const torsoMode = opts.torsoMode || 'full'; // 'full' | 'inset' | 'chest_skin'
        const armMode = opts.armMode || 'full'; // 'full' | 'hands_only'
        const armPad = Number(opts.armPad) || 0;
        const skinStyle = `fill:${p.skinFill} !important;stroke:${p.inkFill} !important;`;
        const skinNoStrokeStyle = `fill:${p.skinFill} !important;`;
        const inkFillStyle = `fill:${p.inkFill} !important;`;
        const inkStrokeStyle = `stroke:${p.inkFill} !important;`;
        const torsoStyle = `fill:${p.torsoFill} !important;stroke:${p.inkFill} !important;`;

        let torsoMarkup = '';
        if (torsoMode === 'chest_skin') {
          // Top covers torso; only fill upper chest/collar opening with skin so no grey underlay peeks out
          torsoMarkup = `<path class="avatar-skin" d="M73 103 H107 L105 124 H75 Z" fill="${p.skinFill}" style="${skinNoStrokeStyle}"/>`;
        } else if (torsoMode === 'inset') {
          // Outerwear worn without a top: slightly inset undershirt so it never bleeds past slim outer seams
          torsoMarkup = `<path d="M66 108 Q90 102 114 108 L113 200 H67 Z" fill="${p.torsoFill}" stroke="${p.inkFill}" style="${torsoStyle}" stroke-width="1.9" stroke-linejoin="round"/>`;
        } else {
          torsoMarkup = `<path d="M62 108 Q90 100 118 108 L116 202 H64 Z" fill="${p.torsoFill}" stroke="${p.inkFill}" style="${torsoStyle}" stroke-width="2.1" stroke-linejoin="round"/>`;
        }

        return `
          ${includeDefs ? p.defs : ''}
          <!-- Legs (relaxed front-facing stance, ankles gently parted for angled shoes) -->
          <path class="avatar-skin" d="M65 200 H84 L81 304 H66 Z" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.1" stroke-linejoin="round"/>
          <path class="avatar-skin" d="M96 200 H115 L114 304 H99 Z" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.1" stroke-linejoin="round"/>
          <!-- Arms & Hands (when wearing long sleeves, render only hands aligned to cuffs so bare arms never peek in sleeve-torso gaps) -->
          ${armMode === 'hands_only' ? `
            <path class="avatar-skin" d="M${42.5 - armPad} 190 L${41.5 - armPad} 197 C${41 - armPad} 204 ${48 - armPad} 207 ${53 - armPad} 202 L${53.5 - armPad} 191 Z" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.1" stroke-linejoin="round"/>
            <path class="avatar-skin" d="M${137.5 + armPad} 190 L${138.5 + armPad} 197 C${139 + armPad} 204 ${132 + armPad} 207 ${127 + armPad} 202 L${126.5 + armPad} 191 Z" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.1" stroke-linejoin="round"/>
          ` : `
            <path class="avatar-skin" d="M58 112 L42 194 C40 202 47 208 53 204 L67 148" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.1" stroke-linejoin="round"/>
            <path class="avatar-skin" d="M122 112 L138 194 C140 202 133 208 127 204 L113 148" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.1" stroke-linejoin="round"/>
          `}
          <!-- Torso Base -->
          ${torsoMarkup}
          <!-- Neck & Head -->
          <rect class="avatar-skin" x="83" y="88" width="14" height="18" rx="5" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.1"/>
          <circle class="avatar-skin" cx="90" cy="64" r="26.5" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.3"/>
          ${includeFace ? `
            <circle class="avatar-face-ink" cx="81" cy="67" r="2.2" fill="${p.inkFill}" style="${inkFillStyle}"/>
            <circle class="avatar-face-ink" cx="99" cy="67" r="2.2" fill="${p.inkFill}" style="${inkFillStyle}"/>
            <path class="avatar-face-ink" d="M87 76 Q90 78.5 93 76" fill="none" stroke="${p.inkFill}" style="${inkStrokeStyle}" stroke-width="1.8" stroke-linecap="round"/>
          ` : ''}
        `;
      }

      function buildMinimalistAvatarSvg(items, overrideAvatar = null) {
        const ink = '#2C2B28';
        const av = normalizeAvatarConfig(overrideAvatar || state.config.avatar);

        const OUTER_SILS = new Set(['coat', 'jacket', 'puffer', 'blazer', 'safari_jacket', 'vest', 'cardigan']);
        const byCat = { outer: null, top: null, pants: null, shoe: null, socks: null, neck: null, hat: null, glasses: null, bag: null, necklace: null };
        for (const it of (items || [])) {
          const sil = inferSilhouetteType(it);
          if (it.category === '外套' || OUTER_SILS.has(sil)) {
            if (!byCat.outer) byCat.outer = it;
            else if (!byCat.top) byCat.top = it;
          } else if (it.category === '上装' || it.category === '打底') {
            if (!byCat.top && !['underwear', 'long_johns'].includes(sil)) byCat.top = it;
          } else if (it.category === '裤装' && !['underwear', 'long_johns'].includes(sil)) {
            if (!byCat.pants) byCat.pants = it;
          } else if (it.category === '鞋履') {
            if (!byCat.shoe) byCat.shoe = it;
          } else if (it.category === '包袋') {
            if (!byCat.bag) byCat.bag = it;
          } else if (it.category === '配饰') {
            if (sil === 'socks') byCat.socks = it;
            else if (sil === 'neckwear' || sil === 'triangle_scarf' || sil === 'neck_gaiter') byCat.neck = it;
            else if (sil === 'hat' || sil === 'cap' || sil === 'bucket_hat') byCat.hat = it;
            else if (sil === 'glasses') byCat.glasses = it;
            else if (sil === 'necklace') byCat.necklace = it;
            else if (findCustomSilhouette(sil)) {
              if (!byCat.neck) byCat.neck = it;
            }
          }
        }

        const getFill = (it, def = '#E8E4DC') => it ? resolveVisualHex(it) : def;
        const getSt = (hex) => pickSvgStroke(hex, ink);
        const renderCustomIfAny = (it) => {
          if (!it) return null;
          const cs = findCustomSilhouette(inferSilhouetteType(it));
          if (!cs) return null;
          const fill = getFill(it);
          return renderStrokeListToSvg(cs.strokes, fill, getSt(fill));
        };

        const paints = createAvatarProtectedPaints(av.hairColor);
        const hairLayers = buildHairLayers(av.hairStyle, av.hairColor, Boolean(byCat.hat), av.customHair, {
          fill: paints.hairFill,
          stroke: paints.hairStroke
        });

        // Pre-compute outerwear geometry so lower layers (torso base, pants waist, inner top) tuck cleanly inside
        const customOuter = byCat.outer ? renderCustomIfAny(byCat.outer) : null;
        const oSil = byCat.outer ? inferSilhouetteType(byCat.outer) : null;
        const oFit = byCat.outer ? inferFitFromItem(byCat.outer) : null;
        const isPuffer = byCat.outer ? (oSil === 'puffer' || /羽绒|面包|棉服/.test(byCat.outer.name || '')) : false;
        const oPad = byCat.outer ? (oFit === '宽松' || isPuffer ? 6 : (oFit === '修身' ? 1 : 3)) : 0;
        const hasSleevedOuter = Boolean(byCat.outer && !customOuter && oSil !== 'vest');
        const hasVestOuter = Boolean(byCat.outer && !customOuter && oSil === 'vest');

        // 0. Back layer (standing backpack beside the right foot)
        let backLayer = '';
        if (byCat.bag && !renderCustomIfAny(byCat.bag)) {
          const bSil = inferSilhouetteType(byCat.bag);
          if (bSil === 'backpack') {
            const bf = getFill(byCat.bag);
            const bs = getSt(bf);
            backLayer = `
              <ellipse cx="152" cy="316" rx="19" ry="3.6" fill="#1E1E1C" opacity="0.10"/>
              <path d="M145 256 C145 247 159 247 159 256" fill="none" stroke="${bs}" stroke-width="2.1" stroke-linecap="round"/>
              <path d="M133 272 C128 282 128 297 133 305" fill="none" stroke="${bs}" stroke-width="2" stroke-linecap="round"/>
              <path d="M135 268 C135 257 142 254 152 254 C162 254 169 257 169 268 L171 307 C171 312 167 314 162 314 H142 C137 314 133 312 133 307 Z" fill="${bf}" stroke="${bs}" stroke-width="2.1" stroke-linejoin="round"/>
              <path d="M138 269 Q152 264 166 269" fill="none" stroke="${bs}" stroke-opacity="0.55" stroke-width="1.5" stroke-linecap="round"/>
              <rect x="139" y="286" width="26" height="20" rx="5" fill="${bf}" stroke="${bs}" stroke-width="1.8"/>
              <line x1="143" y1="292" x2="161" y2="292" stroke="${bs}" stroke-opacity="0.65" stroke-width="1.5" stroke-linecap="round"/>
            `;
          }
        }

        // 1. Base Body ("正身微侧足")
        const customTopPre = byCat.top ? renderCustomIfAny(byCat.top) : null;
        const tSilPre = byCat.top ? inferSilhouetteType(byCat.top) : null;
        const tFitPre = byCat.top ? inferFitFromItem(byCat.top) : null;
        const tRawPadPre = byCat.top ? (tFitPre === '宽松' ? 5 : (tFitPre === '紧身' ? 0 : (tFitPre === '修身' ? 1 : 2.5))) : 0;
        const hasLongSleeveTop = Boolean(byCat.top && !customTopPre && !['tank', 'short_sleeve', 'short_shirt', 'polo'].includes(tSilPre));
        const hasLongSleeves = hasSleevedOuter || hasLongSleeveTop;
        const activeSleevePad = hasSleevedOuter ? oPad : (hasLongSleeveTop ? tRawPadPre : 0);
        const torsoMode = byCat.top ? 'chest_skin' : (byCat.outer ? 'inset' : 'full');
        const baseBody = buildAvatarUnderlayPaths(true, paints, {
          torsoMode,
          armMode: hasLongSleeves ? 'hands_only' : 'full',
          armPad: activeSleevePad
        });

        // 2. Socks Layer
        let socksLayer = '';
        if (byCat.socks) {
          const customSocks = renderCustomIfAny(byCat.socks);
          if (customSocks) {
            socksLayer = customSocks;
          } else {
            const sf = getFill(byCat.socks);
            const ss = getSt(sf);
            socksLayer = `
              <path d="M66 278 H82 L81 304 H66 Z" fill="${sf}" stroke="${ss}" stroke-width="2"/>
              <path d="M98 278 H114 L114 304 H99 Z" fill="${sf}" stroke="${ss}" stroke-width="2"/>
            `;
          }
        }

        // 3. Shoes Layer (10 distinct menswear profiles!)
        let shoesLayer = '';
        if (byCat.shoe) {
          const customShoe = renderCustomIfAny(byCat.shoe);
          if (customShoe) {
            shoesLayer = customShoe;
          } else {
            const shf = getFill(byCat.shoe);
            const shs = getSt(shf);
            const shSil = inferSilhouetteType(byCat.shoe);
            if (shSil === 'boot') {
              shoesLayer = `
                <path d="M64 282 H83 V312 H53 C53 304 58 299 64 297 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M53 311 H83 V316 H53 Z" fill="#32302D" stroke="${ink}" stroke-width="1.6"/>
                <path d="M98 282 H116 L118 297 Q128 299 140 304 Q145 307 143 312 H97 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M97 312 H144 V317 H116 L112 315 H97 Z" fill="#32302D" stroke="${ink}" stroke-width="1.6"/>
                <path d="M112 292 H117 M114 297 H119" stroke="${shs}" stroke-opacity="0.58" stroke-width="1.6" stroke-linecap="round"/>
              `;
            } else if (shSil === 'hiking_shoe') {
              shoesLayer = `
                <path d="M63 294 H83 V311 H52 C52 303 57 298 63 294 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M51 311 H84 V316 L78 318 L72 316 L65 318 L58 316 L51 317 Z" fill="#2E2C2A" stroke="${ink}" stroke-width="1.5"/>
                <path d="M98 292 L114 294 Q124 299 139 303 Q145 305 144 311 H97 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M96 311 H145 V316 L138 318 L131 316 L124 318 L117 316 L110 318 L103 316 L96 317 Z" fill="#2E2C2A" stroke="${ink}" stroke-width="1.5"/>
              `;
            } else if (shSil === 'wallabee') {
              shoesLayer = `
                <path d="M63 296 H83 V310 H53 C53 302 57 298 63 296 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <rect x="52" y="310" width="32" height="6.2" rx="1.8" fill="#C7B28E" stroke="${ink}" stroke-width="1.6"/>
                <path d="M98 295 L113 295 Q125 299 139 302 Q144 304 143 310 H97 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M122 301 Q132 303 141 305" fill="none" stroke="${shs}" stroke-width="1.6" stroke-dasharray="2.5 2"/>
                <rect x="96" y="310" width="48" height="6.2" rx="1.8" fill="#C7B28E" stroke="${ink}" stroke-width="1.6"/>
              `;
            } else if (shSil === 'trainer') {
              shoesLayer = `
                <path d="M63 299 H83 V312 H52 C52 305 56 301 63 299 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <rect x="51" y="312" width="33" height="4" rx="2" fill="#A67C52" stroke="${ink}" stroke-width="1.5"/>
                <path d="M98 298 L113 298 Q124 303 139 305 Q145 307 144 312 H97 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M129 304 Q138 305 144 308 V312 H129 Z" fill="#B9B3A8" fill-opacity="0.65" stroke="${shs}" stroke-width="1.4"/>
                <rect x="96" y="312" width="49" height="4" rx="2" fill="#A67C52" stroke="${ink}" stroke-width="1.5"/>
              `;
            } else if (shSil === 'canvas_shoe') {
              shoesLayer = `
                <path d="M63 298 H83 V311 H52 C52 304 56 300 63 298 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <rect x="51" y="311" width="33" height="5" rx="2" fill="#F2EFE8" stroke="${ink}" stroke-width="1.6"/>
                <path d="M98 297 L112 298 Q124 302 139 305 Q145 307 144 311 H97 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M133 305 Q141 306 144 310 V311 H133 Z" fill="#F2EFE8" stroke="${ink}" stroke-width="1.4"/>
                <rect x="96" y="311" width="49" height="5" rx="2" fill="#F2EFE8" stroke="${ink}" stroke-width="1.6"/>
              `;
            } else if (shSil === 'slippers') {
              shoesLayer = `
                <path d="M62 298 H83 V311 H54 C54 303 57 300 62 298 Z" fill="${shf}" stroke="${shs}" stroke-width="2.1" stroke-linejoin="round"/>
                <rect x="53" y="311" width="31" height="4.5" rx="2" fill="#D5C6AE" stroke="${ink}" stroke-width="1.5"/>
                <path d="M98 302 H116 Q128 300 139 306 L141 311 H98 Z" fill="${shf}" stroke="${shs}" stroke-width="2.1" stroke-linejoin="round"/>
                <rect x="97" y="311" width="46" height="4.5" rx="2" fill="#D5C6AE" stroke="${ink}" stroke-width="1.5"/>
              `;
            } else {
              const isFormal = shSil === 'dress_shoe' || shSil === 'loafer';
              const soleColor = isFormal ? '#2E2C2A' : '#ECE7DE';
              const soleH = shSil === 'skate_shoe' ? 5.2 : 4.5;
              shoesLayer = `
                <path d="M63 298 L83 298 V312 H52 C52 304 56 300 63 298 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <rect x="51" y="311" width="33" height="${soleH}" rx="2.2" fill="${soleColor}" stroke="${ink}" stroke-width="1.6"/>
                <path d="M98 296 L112 296 Q122 301 138 304 Q145 306 144 312 H97 Z" fill="${shf}" stroke="${shs}" stroke-width="2.2" stroke-linejoin="round"/>
                <rect x="96" y="311" width="49" height="${soleH}" rx="2.2" fill="${soleColor}" stroke="${ink}" stroke-width="1.6"/>
                ${shSil === 'loafer'
                  ? `<line x1="115" y1="300" x2="122" y2="306" stroke="${shs}" stroke-width="2.4" stroke-linecap="round"/>`
                  : (!isFormal ? `<path d="M115 299 L121 303 M121 301 L127 305" stroke="${shs}" stroke-opacity="0.65" stroke-width="1.6" stroke-linecap="round"/>` : '')
                }
              `;
            }
          }
        } else {
          shoesLayer = `
            <path d="M64 303 H83 V313 H56 C56 307 59 304 64 303 Z" fill="#D5D0C6" stroke="${ink}" stroke-width="1.8"/>
            <path d="M98 303 H116 Q128 304 139 308 Q142 310 140 313 H97 Z" fill="#D5D0C6" stroke="${ink}" stroke-width="1.8"/>
          `;
        }

        // 4. Bottoms Layer (jeans / sweatpants / cargo_pants / shorts / culottes / pants)
        let pantsLayer = '';
        if (byCat.pants) {
          const customPants = renderCustomIfAny(byCat.pants);
          if (customPants) {
            pantsLayer = customPants;
          } else {
            const pf = getFill(byCat.pants);
            const ps = getSt(pf);
            const pSil = inferSilhouetteType(byCat.pants);
            const pFit = inferFitFromItem(byCat.pants);
            // Slightly inset waistband when covered by a top or outerwear so waist corners never poke out
            const waistL = (byCat.top || byCat.outer) ? 65 : 64;
            const waistR = (byCat.top || byCat.outer) ? 115 : 116;
            if (pSil === 'shorts') {
              const spread = pFit === '宽松' ? 6 : (pFit === '修身' || pFit === '紧身' ? 1 : 3);
              pantsLayer = `
                <path d="M${waistL} 196 H${waistR} L${120 + spread} 252 H95 L90 226 L85 252 H${60 - spread} Z" fill="${pf}" stroke="${ps}" stroke-width="2.3" stroke-linejoin="round"/>
                <line x1="90" y1="198" x2="90" y2="218" stroke="${ps}" stroke-opacity="0.45" stroke-width="1.8"/>
              `;
            } else {
              const hem = pSil === 'culottes' ? 12 : (pFit === '宽松' || pSil === 'cargo_pants' ? 9 : (pFit === '紧身' ? 1 : (pFit === '修身' ? 3 : 5)));
              const inGap = pFit === '宽松' ? 2.5 : 4.5;
              const cargoExtras = pSil === 'cargo_pants' ? `
                <rect x="${56 - Math.round(hem * 0.2)}" y="236" width="11" height="22" rx="2" fill="${pf}" stroke="${ps}" stroke-width="1.9"/>
                <rect x="${113 + Math.round(hem * 0.2)}" y="236" width="11" height="22" rx="2" fill="${pf}" stroke="${ps}" stroke-width="1.9"/>
              ` : '';
              const sweatExtras = pSil === 'sweatpants' ? `
                <path d="M87 200 V215 M93 200 V215" stroke="${ps}" stroke-opacity="0.65" stroke-width="1.6" stroke-linecap="round"/>
              ` : `<line x1="90" y1="198" x2="90" y2="218" stroke="${ps}" stroke-opacity="0.45" stroke-width="1.8"/>`;
              pantsLayer = `
                <path d="M${waistL} 196 H${waistR} L${118 + hem} 299 H${90 + inGap} L90 226 L${90 - inGap} 299 H${62 - hem} Z" fill="${pf}" stroke="${ps}" stroke-width="2.3" stroke-linejoin="round"/>
                ${sweatExtras}
                ${cargoExtras}
              `;
            }
          }
        }

        // 5. Inner / Main Top Layer (shirt / short_shirt / polo / turtleneck / half_zip / hoodie / sweater / tank / short_sleeve / long_sleeve)
        let topLayer = '';
        if (byCat.top) {
          const customTop = renderCustomIfAny(byCat.top);
          if (customTop) {
            topLayer = customTop;
          } else {
            const tf = getFill(byCat.top);
            const ts = getSt(tf);
            const tSil = inferSilhouetteType(byCat.top);
            const tFit = inferFitFromItem(byCat.top);
            // Keep tight tops >= 0 so arms & waistband never peek outside top edges
            const rawPad = tFit === '宽松' ? 5 : (tFit === '紧身' ? 0 : (tFit === '修身' ? 1 : 2.5));

            if (hasSleevedOuter) {
              // Tucked inner-layer mode: no outer sleeves, torso strictly enclosed inside outerwear (x=67..113, y<=202)
              let innerDetail = '';
              if (tSil === 'shirt' || tSil === 'short_shirt') {
                innerDetail = `
                  <path d="M76 102 L82 117 L90 109 L98 117 L104 102" fill="${tf}" stroke="${ts}" stroke-width="1.8" stroke-linejoin="round"/>
                  <line x1="90" y1="109" x2="90" y2="201" stroke="${ts}" stroke-width="1.6"/>
                  <circle cx="90" cy="126" r="1.5" fill="${ts}"/><circle cx="90" cy="148" r="1.5" fill="${ts}"/><circle cx="90" cy="170" r="1.5" fill="${ts}"/><circle cx="90" cy="191" r="1.5" fill="${ts}"/>
                `;
              } else if (tSil === 'polo') {
                innerDetail = `
                  <path d="M76 102 L82 116 L90 110 L98 116 L104 102" fill="${tf}" stroke="${ts}" stroke-width="1.8" stroke-linejoin="round"/>
                  <line x1="90" y1="110" x2="90" y2="132" stroke="${ts}" stroke-width="1.8"/>
                  <circle cx="90" cy="121" r="1.5" fill="${ts}"/>
                `;
              } else if (tSil === 'turtleneck') {
                innerDetail = `<rect x="79" y="92" width="22" height="15" rx="4" fill="${tf}" stroke="${ts}" stroke-width="2.1"/>`;
              } else if (tSil === 'half_zip') {
                innerDetail = `
                  <rect x="79" y="94" width="22" height="13" rx="3" fill="${tf}" stroke="${ts}" stroke-width="2"/>
                  <line x1="90" y1="95" x2="90" y2="136" stroke="${ts}" stroke-width="2.1" stroke-linecap="round"/>
                  <circle cx="90" cy="136" r="2.2" fill="${ts}"/>
                `;
              } else if (tSil === 'hoodie') {
                innerDetail = `
                  <path d="M76 104 Q90 118 104 104" fill="none" stroke="${ts}" stroke-width="2.1"/>
                  <path d="M84 111 V132 M96 111 V132" stroke="${ts}" stroke-opacity="0.65" stroke-width="1.6" stroke-linecap="round"/>
                `;
              }
              const innerBodyPath = tSil === 'tank'
                ? `<path d="M74 104 H80 Q90 116 100 104 H106 L112 126 V202 H68 V126 Z" fill="${tf}" stroke="${ts}" stroke-width="1.8" stroke-linejoin="round"/>`
                : `<path d="M74 104 Q90 113 106 104 L113 114 V202 H67 V114 Z" fill="${tf}" stroke="${ts}" stroke-width="1.8" stroke-linejoin="round"/>`;
              topLayer = `${innerBodyPath}${innerDetail}`;
            } else {
              // Standalone top OR under a sleeveless vest (keep sleeves; tuck torso inside vest if vest is worn)
              const sleevePad = rawPad;
              const torsoPad = hasVestOuter ? Math.min(rawPad, oPad - 1) : rawPad;
              const hemY = hasVestOuter ? 202 : 204;

              if (tSil === 'tank') {
                topLayer = `<path d="M72 104 H80 Q90 116 100 104 H108 L${116 + torsoPad} 126 V${hemY} H${64 - torsoPad} V126 Z" fill="${tf}" stroke="${ts}" stroke-width="2.3" stroke-linejoin="round"/>`;
              } else if (tSil === 'short_sleeve' || tSil === 'short_shirt' || tSil === 'polo') {
                const collarAndButtons = tSil === 'short_shirt' ? `
                  <path d="M76 102 L82 117 L90 110 L98 117 L104 102" fill="${tf}" stroke="${ts}" stroke-width="1.8" stroke-linejoin="round"/>
                  <line x1="90" y1="110" x2="90" y2="${hemY}" stroke="${ts}" stroke-width="1.6"/>
                  <circle cx="90" cy="128" r="1.6" fill="${ts}"/><circle cx="90" cy="150" r="1.6" fill="${ts}"/><circle cx="90" cy="172" r="1.6" fill="${ts}"/><circle cx="90" cy="192" r="1.6" fill="${ts}"/>
                ` : (tSil === 'polo' ? `
                  <path d="M76 102 L82 116 L90 110 L98 116 L104 102" fill="${tf}" stroke="${ts}" stroke-width="1.8" stroke-linejoin="round"/>
                  <line x1="90" y1="110" x2="90" y2="132" stroke="${ts}" stroke-width="1.8"/>
                  <circle cx="90" cy="121" r="1.5" fill="${ts}"/>
                ` : '');
                topLayer = `
                  <path d="M74 104 Q90 114 106 104 L${124 + sleevePad} 114 L${136 + sleevePad} 146 L${119 + sleevePad} 152 L${116 + torsoPad} 138 V${hemY} H${64 - torsoPad} V138 L${61 - sleevePad} 152 L${44 - sleevePad} 146 L${56 - sleevePad} 114 Z" fill="${tf}" stroke="${ts}" stroke-width="2.3" stroke-linejoin="round"/>
                  ${collarAndButtons}
                `;
              } else {
                let detailMarkup = '';
                if (tSil === 'shirt') {
                  detailMarkup = `
                    <path d="M76 101 L82 117 L90 109 L98 117 L104 101" fill="${tf}" stroke="${ts}" stroke-width="1.9" stroke-linejoin="round"/>
                    <line x1="90" y1="109" x2="90" y2="${hemY}" stroke="${ts}" stroke-width="1.7"/>
                    <circle cx="90" cy="126" r="1.6" fill="${ts}"/><circle cx="90" cy="148" r="1.6" fill="${ts}"/><circle cx="90" cy="170" r="1.6" fill="${ts}"/><circle cx="90" cy="191" r="1.6" fill="${ts}"/>
                    ${hasVestOuter ? '' : `<rect x="97" y="132" width="12" height="14" rx="1.5" fill="none" stroke="${ts}" stroke-opacity="0.52" stroke-width="1.5"/>`}
                  `;
                } else if (tSil === 'turtleneck') {
                  detailMarkup = `<rect x="79" y="92" width="22" height="15" rx="4" fill="${tf}" stroke="${ts}" stroke-width="2.1"/>`;
                } else if (tSil === 'half_zip') {
                  detailMarkup = `
                    <rect x="79" y="94" width="22" height="13" rx="3" fill="${tf}" stroke="${ts}" stroke-width="2"/>
                    <line x1="90" y1="95" x2="90" y2="136" stroke="${ts}" stroke-width="2.1" stroke-linecap="round"/>
                    <circle cx="90" cy="136" r="2.2" fill="${ts}"/>
                  `;
                } else if (tSil === 'hoodie') {
                  detailMarkup = `
                    <path d="M76 104 Q90 118 104 104" fill="none" stroke="${ts}" stroke-width="2.2"/>
                    <path d="M84 111 V132 M96 111 V132" stroke="${ts}" stroke-opacity="0.65" stroke-width="1.6" stroke-linecap="round"/>
                    ${hasVestOuter ? '' : `<path d="M73 172 H107 L111 196 H69 Z" fill="none" stroke="${ts}" stroke-opacity="0.5" stroke-width="1.8" stroke-linejoin="round"/>`}
                  `;
                }
                // Long sleeve outer edge starts at 55-sleevePad -> 40-sleevePad so it strictly covers skin arm (58->42)
                topLayer = `
                  <path d="M74 104 Q90 113 106 104 L${125 + sleevePad} 114 L${140 + sleevePad} 192 L${124 + sleevePad} 195 L${116 + torsoPad} 136 V${hemY} H${64 - torsoPad} V136 L${56 - sleevePad} 195 L${40 - sleevePad} 192 L${55 - sleevePad} 114 Z" fill="${tf}" stroke="${ts}" stroke-width="2.3" stroke-linejoin="round"/>
                  ${detailMarkup}
                `;
              }
            }
          }
        }

        // 6. Outerwear Layer (jacket / puffer / blazer / safari_jacket / coat / cardigan / vest)
        let outerLayer = '';
        if (byCat.outer) {
          if (customOuter) {
            outerLayer = customOuter;
          } else {
            const of = getFill(byCat.outer);
            const os = getSt(of);
            const pad = oPad;

            if (oSil === 'vest') {
              outerLayer = `
                <path d="M72 103 H81 L90 130 L99 103 H108 L${118 + pad} 118 V204 H${62 - pad} V118 Z" fill="${of}" stroke="${os}" stroke-width="2.3" stroke-linejoin="round"/>
                <line x1="90" y1="130" x2="90" y2="204" stroke="${os}" stroke-width="2"/>
              `;
            } else if (oSil === 'cardigan') {
              outerLayer = `
                <path d="M74 103 L90 138 L106 103 L${125 + pad} 114 L${140 + pad} 192 L${124 + pad} 195 L${116 + pad} 136 V206 H93 V138 H87 V206 H${64 - pad} V136 L${56 - pad} 195 L${40 - pad} 192 L${55 - pad} 114 Z" fill="${of}" stroke="${os}" stroke-width="2.3" stroke-linejoin="round"/>
                <circle cx="90" cy="152" r="1.8" fill="${os}"/><circle cx="90" cy="172" r="1.8" fill="${os}"/><circle cx="90" cy="192" r="1.8" fill="${os}"/>
              `;
            } else if (oSil === 'coat') {
              outerLayer = `
                <path d="M74 102 L90 128 L106 102 L${125 + pad} 113 L${141 + pad} 192 L${125 + pad} 195 L${117 + pad} 136 L${122 + pad} 262 H92 V128 H88 V262 H${58 - pad} L${63 - pad} 136 L${55 - pad} 195 L${39 - pad} 192 L${55 - pad} 113 Z" fill="${of}" stroke="${os}" stroke-width="2.3" stroke-linejoin="round"/>
                <path d="M74 102 L82 132 L90 128 L98 132 L106 102" fill="none" stroke="${os}" stroke-width="2" stroke-linejoin="round"/>
              `;
            } else if (oSil === 'blazer') {
              outerLayer = `
                <path d="M74 102 L90 136 L106 102 L${125 + pad} 113 L${140 + pad} 192 L${125 + pad} 195 L${117 + pad} 136 V210 H92 V136 H88 V210 H${63 - pad} V136 L${55 - pad} 195 L${40 - pad} 192 L${55 - pad} 113 Z" fill="${of}" stroke="${os}" stroke-width="2.3" stroke-linejoin="round"/>
                <path d="M74 102 L68 122 L76 126 L72 132 L90 138 L108 132 L104 126 L112 122 L106 102" fill="${of}" stroke="${os}" stroke-width="1.9" stroke-linejoin="round"/>
                <circle cx="90" cy="154" r="2" fill="${os}"/><circle cx="90" cy="176" r="2" fill="${os}"/>
              `;
            } else {
              const baffles = isPuffer ? `
                <rect x="76" y="95" width="28" height="13" rx="4" fill="${of}" stroke="${os}" stroke-width="2"/>
                <line x1="${60 - pad}" y1="142" x2="87" y2="142" stroke="${os}" stroke-opacity="0.34" stroke-width="1.8"/>
                <line x1="93" y1="142" x2="${120 + pad}" y2="142" stroke="${os}" stroke-opacity="0.34" stroke-width="1.8"/>
                <line x1="${60 - pad}" y1="168" x2="87" y2="168" stroke="${os}" stroke-opacity="0.34" stroke-width="1.8"/>
                <line x1="93" y1="168" x2="${120 + pad}" y2="168" stroke="${os}" stroke-opacity="0.34" stroke-width="1.8"/>
                <line x1="${60 - pad}" y1="190" x2="87" y2="190" stroke="${os}" stroke-opacity="0.34" stroke-width="1.8"/>
                <line x1="93" y1="190" x2="${120 + pad}" y2="190" stroke="${os}" stroke-opacity="0.34" stroke-width="1.8"/>
              ` : (oSil === 'safari_jacket' ? `
                <rect x="66" y="132" width="15" height="17" rx="1.5" fill="none" stroke="${os}" stroke-opacity="0.58" stroke-width="1.6"/>
                <rect x="99" y="132" width="15" height="17" rx="1.5" fill="none" stroke="${os}" stroke-opacity="0.58" stroke-width="1.6"/>
                <rect x="65" y="172" width="16" height="20" rx="1.5" fill="none" stroke="${os}" stroke-opacity="0.58" stroke-width="1.6"/>
                <rect x="99" y="172" width="16" height="20" rx="1.5" fill="none" stroke="${os}" stroke-opacity="0.58" stroke-width="1.6"/>
              ` : '');
              outerLayer = `
                <path d="M74 102 L90 124 L106 102 L${126 + pad} 114 L${141 + pad} 193 L${125 + pad} 196 L${117 + pad} 136 L${119 + pad} 208 H93 V124 H87 V208 H${61 - pad} L${63 - pad} 136 L${55 - pad} 196 L${39 - pad} 193 L${54 - pad} 114 Z" fill="${of}" stroke="${os}" stroke-width="2.3" stroke-linejoin="round"/>
                <path d="M74 102 L81 122 L90 124 L99 122 L106 102" fill="none" stroke="${os}" stroke-width="2" stroke-linejoin="round"/>
                ${baffles}
              `;
            }
          }
        }

        // 7. Front Bag Overlay (crossbody & tote; backpack stands beside the right foot in backLayer)
        let bagFrontLayer = '';
        if (byCat.bag) {
          const customBag = renderCustomIfAny(byCat.bag);
          if (customBag) {
            bagFrontLayer = customBag;
          } else {
            const bf = getFill(byCat.bag);
            const bs = getSt(bf);
            const bSil = inferSilhouetteType(byCat.bag);
            if (bSil === 'backpack') {
              bagFrontLayer = '';
            } else if (bSil === 'crossbody') {
              bagFrontLayer = `
                <line x1="70" y1="106" x2="122" y2="186" stroke="${bs}" stroke-width="3" stroke-linecap="round"/>
                <rect x="110" y="178" width="32" height="26" rx="6" fill="${bf}" stroke="${bs}" stroke-width="2.1"/>
              `;
            } else {
              bagFrontLayer = `
                <path d="M126 116 Q142 150 138 190" fill="none" stroke="${bs}" stroke-width="2.2"/>
                <path d="M126 186 H158 L154 228 H130 Z" fill="${bf}" stroke="${bs}" stroke-width="2.1" stroke-linejoin="round"/>
              `;
            }
          }
        }

        // 8. Neckwear (魔术头巾 / 围巾 / 三角巾 / 项链 / custom)
        let neckLayer = '';
        if (byCat.necklace) {
          const customNecklace = renderCustomIfAny(byCat.necklace);
          if (customNecklace) {
            neckLayer += customNecklace;
          } else {
            const nf = getFill(byCat.necklace);
            neckLayer += `<path d="M80 104 Q90 122 100 104" fill="none" stroke="${ink}" stroke-width="1.6"/><circle cx="90" cy="116" r="3" fill="${nf}" stroke="${ink}" stroke-width="1.3"/>`;
          }
        }
        if (byCat.neck) {
          const customNeck = renderCustomIfAny(byCat.neck);
          if (customNeck) {
            neckLayer += customNeck;
          } else {
            const nf = getFill(byCat.neck);
            const ns = getSt(nf);
            const nSil = inferSilhouetteType(byCat.neck);
            if (nSil === 'neck_gaiter') {
              neckLayer += `
                <path d="M74 90 Q90 86 106 90 L108 112 Q90 118 72 112 Z" fill="${nf}" stroke="${ns}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M76 99 Q90 104 104 99 M75 106 Q90 111 105 106" fill="none" stroke="${ns}" stroke-opacity="0.42" stroke-width="1.5" stroke-linecap="round"/>
              `;
            } else if (nSil === 'triangle_scarf') {
              neckLayer += `
                <path d="M69 102 Q90 98 111 102 L90 144 Z" fill="${nf}" stroke="${ns}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M78 114 Q90 120 102 114" fill="none" stroke="${ns}" stroke-opacity="0.38" stroke-width="1.6" stroke-linecap="round"/>
              `;
            } else {
              neckLayer += `
                <rect x="70" y="96" width="40" height="16" rx="7" fill="${nf}" stroke="${ns}" stroke-width="2.2"/>
                <path d="M94 110 V148 H108 V110" fill="${nf}" stroke="${ns}" stroke-width="2.2" stroke-linejoin="round"/>
              `;
            }
          }
        }

        // 9. Glasses & Hats (冷帽 / 鸭舌帽 / 渔夫帽 / custom)
        let headLayer = '';
        if (byCat.glasses) {
          const customGlasses = renderCustomIfAny(byCat.glasses);
          if (customGlasses) {
            headLayer += customGlasses;
          } else {
            const gf = getFill(byCat.glasses);
            const gs = getSt(gf);
            headLayer += `
              <rect x="73" y="61" width="14" height="11" rx="4" fill="${gf}" fill-opacity="0.18" stroke="${gs}" stroke-width="2"/>
              <rect x="93" y="61" width="14" height="11" rx="4" fill="${gf}" fill-opacity="0.18" stroke="${gs}" stroke-width="2"/>
              <line x1="87" y1="66" x2="93" y2="66" stroke="${gs}" stroke-width="2"/>
            `;
          }
        }
        if (byCat.hat) {
          const customHat = renderCustomIfAny(byCat.hat);
          if (customHat) {
            headLayer += customHat;
          } else {
            const hf = getFill(byCat.hat);
            const hs = getSt(hf);
            const hSil = inferSilhouetteType(byCat.hat);
            if (hSil === 'cap') {
              headLayer += `
                <path d="M61 52 C61 32 74 24 90 24 C106 24 119 32 119 52 Z" fill="${hf}" stroke="${hs}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M88 47 Q118 46 136 56 Q114 62 84 55 Q68 54 61 52 Z" fill="${hf}" stroke="${hs}" stroke-width="2.2" stroke-linejoin="round"/>
              `;
            } else if (hSil === 'bucket_hat') {
              headLayer += `
                <path d="M69 27 Q90 23 111 27 L115 47 Q90 52 65 47 Z" fill="${hf}" stroke="${hs}" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M65 47 Q90 52 115 47 L130 60 Q90 67 50 60 Z" fill="${hf}" stroke="${hs}" stroke-width="2.2" stroke-linejoin="round"/>
              `;
            } else {
              headLayer += `
                <path d="M63 48 C63 26 75 20 90 20 C105 20 117 26 117 48 Z" fill="${hf}" stroke="${hs}" stroke-width="2.2" stroke-linejoin="round"/>
                <rect x="59" y="42" width="62" height="14" rx="6" fill="${hf}" stroke="${hs}" stroke-width="2.2"/>
                <path d="M72 44 V54 M84 44 V54 M96 44 V54 M108 44 V54" stroke="${hs}" stroke-opacity="0.38" stroke-width="1.6"/>
              `;
            }
          }
        }

        return `
          <svg class="avatar-svg-protected" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 332" aria-label="极简造型人偶">
            ${paints.defs}
            <ellipse cx="94" cy="319" rx="50" ry="6" fill="#1E1E1C" opacity="0.08"/>
            ${backLayer}
            ${hairLayers.back}
            ${baseBody}
            ${socksLayer}
            ${shoesLayer}
            ${pantsLayer}
            ${topLayer}
            ${outerLayer}
            ${bagFrontLayer}
            ${neckLayer}
            ${hairLayers.front}
            ${headLayer}
          </svg>
        `;
      }

      /* ---------- Avatar Style Modal (Hairstyles & Custom Hair Color) ---------- */
      function buildHairThumbSvg(styleKey, hairHex, customHair = null) {
        const p = createAvatarProtectedPaints(hairHex);
        const layers = buildHairLayers(styleKey, hairHex, false, customHair, {
          fill: p.hairFill,
          stroke: p.hairStroke
        });
        const skinStyle = `fill:${p.skinFill} !important;stroke:${p.inkFill} !important;`;
        const inkFillStyle = `fill:${p.inkFill} !important;`;
        const inkStrokeStyle = `stroke:${p.inkFill} !important;`;
        return `
          <svg class="avatar-svg-protected" xmlns="http://www.w3.org/2000/svg" viewBox="36 10 108 118">
            ${p.defs}
            ${layers.back}
            <rect class="avatar-skin" x="83" y="88" width="14" height="18" rx="5" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.1"/>
            <circle class="avatar-skin" cx="90" cy="64" r="26.5" fill="${p.skinFill}" stroke="${p.inkFill}" style="${skinStyle}" stroke-width="2.3"/>
            <circle class="avatar-face-ink" cx="81" cy="67" r="2.2" fill="${p.inkFill}" style="${inkFillStyle}"/>
            <circle class="avatar-face-ink" cx="99" cy="67" r="2.2" fill="${p.inkFill}" style="${inkFillStyle}"/>
            <path class="avatar-face-ink" d="M87 76 Q90 78.5 93 76" fill="none" stroke="${p.inkFill}" style="${inkStrokeStyle}" stroke-width="1.8" stroke-linecap="round"/>
            ${layers.front}
          </svg>
        `;
      }

      function renderAvatarModal() {
        const av = normalizeAvatarConfig(state.config.avatar);
        const heroEl = document.getElementById('avatarPreviewHero');
        if (heroEl) {
          heroEl.innerHTML = buildHairThumbSvg(av.hairStyle, av.hairColor, av.customHair);
        }
        const badge = document.getElementById('hairHexBadge');
        if (badge) badge.textContent = av.hairColor.toUpperCase();

        const colorRow = document.getElementById('hairColorRow');
        if (colorRow) {
          const normCur = av.hairColor.toLowerCase();
          const isCustom = !HAIR_COLORS.some(c => c.hex.toLowerCase() === normCur);
          colorRow.innerHTML = HAIR_COLORS.map(c => `
            <button type="button" class="shade-dot ${c.hex.toLowerCase() === normCur ? 'selected' : ''}" data-pick-hair-color="${c.hex}" style="background:${c.hex};" title="${c.name}"></button>
          `).join('') + `
            <label class="custom-color-trigger ${isCustom ? 'selected' : ''}" title="自定义发色">
              <span class="custom-color-inner" style="${isCustom ? `background:${normCur}; color:transparent;` : ''}">+</span>
              <input id="hairCustomHexInput" type="color" value="${normCur}" />
            </label>
          `;
        }

        const grid = document.getElementById('hairPresetGrid');
        if (grid) {
          const hasCustom = (av.customHair.back.length + av.customHair.front.length) > 0;
          const presetCards = HAIR_PRESETS.map(p => `
            <button type="button" class="hair-card ${av.hairStyle === p.key ? 'selected' : ''}" data-pick-hair-style="${p.key}">
              ${buildHairThumbSvg(p.key, av.hairColor)}
              <span>${p.label}</span>
            </button>
          `).join('');
          const customCard = `
            <button type="button" class="hair-card ${av.hairStyle === 'custom' ? 'selected' : ''}" data-pick-hair-style="custom">
              ${hasCustom
                ? buildHairThumbSvg('custom', av.hairColor, av.customHair)
                : `<div style="width:52px;height:52px;display:flex;align-items:center;justify-content:center;border:1.5px dashed var(--border-strong);border-radius:50%;color:var(--ink-muted);font-size:18px;">✎</div>`
              }
              <span>${hasCustom ? '手绘发型' : '去手绘'}</span>
            </button>
          `;
          grid.innerHTML = presetCards + customCard;
        }
      }

      /* ---------- Vector Sketch Studio Engine (Mirror + Grid + Pen-Only + RDP) ---------- */
      function simplifyPointsRdp(pts, epsilon = 1.15) {
        if (pts.length <= 2) return pts;
        const sqDistSeg = (p, a, b) => {
          let x = a.x, y = a.y, dx = b.x - x, dy = b.y - y;
          if (dx !== 0 || dy !== 0) {
            const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
            if (t > 1) { x = b.x; y = b.y; }
            else if (t > 0) { x += dx * t; y += dy * t; }
          }
          return (p.x - x) ** 2 + (p.y - y) ** 2;
        };
        const epsSq = epsilon * epsilon;
        const keep = new Uint8Array(pts.length);
        keep[0] = 1;
        keep[pts.length - 1] = 1;
        const stack = [[0, pts.length - 1]];
        while (stack.length > 0) {
          const [start, end] = stack.pop();
          let maxD = 0, maxIdx = 0;
          for (let i = start + 1; i < end; i++) {
            const d = sqDistSeg(pts[i], pts[start], pts[end]);
            if (d > maxD) { maxD = d; maxIdx = i; }
          }
          if (maxD > epsSq) {
            keep[maxIdx] = 1;
            stack.push([start, maxIdx], [maxIdx, end]);
          }
        }
        return pts.filter((_, i) => keep[i]);
      }

      function pointsToSmoothSvgPath(pts, closed = false) {
        if (!pts || pts.length < 2) return '';
        const r = (n) => Math.round(n * 10) / 10;
        if (pts.length === 2) {
          return `M${r(pts[0].x)} ${r(pts[0].y)} L${r(pts[1].x)} ${r(pts[1].y)}${closed ? ' Z' : ''}`;
        }
        let d = `M${r(pts[0].x)} ${r(pts[0].y)}`;
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i].x + pts[i + 1].x) / 2;
          const my = (pts[i].y + pts[i + 1].y) / 2;
          d += ` Q${r(pts[i].x)} ${r(pts[i].y)} ${r(mx)} ${r(my)}`;
        }
        const last = pts[pts.length - 1];
        d += ` L${r(last.x)} ${r(last.y)}`;
        if (closed) d += ' Z';
        return d;
      }

      function buildCommittedStrokesFromPoints(rawPts, tool, mirror, width) {
        const simplified = simplifyPointsRdp(rawPts, 1.15);
        if (simplified.length < 2) return [];
        const mirrorPt = (p) => ({ x: 180 - p.x, y: p.y });

        if (!mirror) {
          const d = pointsToSmoothSvgPath(simplified, tool === 'fill');
          return d ? [{ mode: tool, w: width, d }] : [];
        }

        const first = simplified[0];
        const last = simplified[simplified.length - 1];
        if (tool === 'fill' && Math.abs(first.x - 90) <= 15 && Math.abs(last.x - 90) <= 15) {
          const snapped = simplified.map((p, idx) =>
            (idx === 0 || idx === simplified.length - 1) ? { x: 90, y: p.y } : p
          );
          const mirroredRev = snapped.slice(1, -1).reverse().map(mirrorPt);
          const welded = [...snapped, ...mirroredRev];
          const d = pointsToSmoothSvgPath(welded, true);
          return d ? [{ mode: 'fill', w: width, d }] : [];
        }

        const gid = genId('g');
        const d1 = pointsToSmoothSvgPath(simplified, tool === 'fill');
        const d2 = pointsToSmoothSvgPath(simplified.map(mirrorPt), tool === 'fill');
        const out = [];
        if (d1) out.push({ mode: tool, w: width, d: d1, gid });
        if (d2) out.push({ mode: tool, w: width, d: d2, gid });
        return out;
      }

      function getActiveSketchStrokeList() {
        if (state.sketch.mode === 'hair') {
          return state.sketch.hairLayer === 'back' ? state.sketch.hairBack : state.sketch.hairFront;
        }
        return state.sketch.strokes;
      }

      function renderSketchGridAndGuide() {
        const svg = document.getElementById('sketchSvg');
        const gridLayer = document.getElementById('sketchGridLayer');
        const guideLayer = document.getElementById('sketchGuideLayer');
        if (!svg || !gridLayer || !guideLayer) return;

        const isHair = state.sketch.mode === 'hair';
        svg.setAttribute('viewBox', isHair ? '20 6 140 144' : '0 0 180 332');

        let gridHtml = '';
        if (state.sketch.showGrid) {
          const step = isHair ? 10 : 15;
          const xMin = isHair ? 20 : 0, xMax = isHair ? 160 : 180;
          const yMin = isHair ? 10 : 0, yMax = isHair ? 150 : 332;
          const gCol = isEffectiveDark() ? '#F1EFE9' : '#1E1E1C';
          for (let x = xMin; x <= xMax; x += step) {
            gridHtml += `<line x1="${x}" y1="${yMin}" x2="${x}" y2="${yMax}" stroke="${gCol}" stroke-opacity="0.09" stroke-width="0.6"/>`;
          }
          for (let y = yMin; y <= yMax; y += step) {
            gridHtml += `<line x1="${xMin}" y1="${y}" x2="${xMax}" y2="${y}" stroke="${gCol}" stroke-opacity="0.09" stroke-width="0.6"/>`;
          }
        }
        if (state.sketch.mirror || state.sketch.showGrid) {
          gridHtml += `<line x1="90" y1="0" x2="90" y2="332" stroke="#54604B" stroke-opacity="${state.sketch.mirror ? '0.45' : '0.18'}" stroke-width="1" stroke-dasharray="3 3"/>`;
        }
        gridLayer.innerHTML = gridHtml;
        guideLayer.innerHTML = buildAvatarUnderlayPaths(true);
      }

      function renderSketchStrokes() {
        const strokesLayer = document.getElementById('sketchStrokesLayer');
        const inactiveLayer = document.getElementById('sketchInactiveLayer');
        const countEl = document.getElementById('sketchStrokeCount');
        if (!strokesLayer || !inactiveLayer) return;

        const hex = state.sketch.colorHex;
        const st = pickSvgStroke(hex, '#2C2B28');

        if (state.sketch.mode === 'hair') {
          const activeList = state.sketch.hairLayer === 'back' ? state.sketch.hairBack : state.sketch.hairFront;
          const otherList = state.sketch.hairLayer === 'back' ? state.sketch.hairFront : state.sketch.hairBack;
          inactiveLayer.innerHTML = renderStrokeListToSvg(otherList, hex, st);
          strokesLayer.innerHTML = renderStrokeListToSvg(activeList, hex, st);
          if (countEl) countEl.textContent = `前${state.sketch.hairFront.length} / 后${state.sketch.hairBack.length} 笔`;
        } else {
          inactiveLayer.innerHTML = '';
          strokesLayer.innerHTML = renderStrokeListToSvg(state.sketch.strokes, hex, st);
          if (countEl) countEl.textContent = `${state.sketch.strokes.length} 笔`;
        }
      }

      function renderSketchLivePreview() {
        const liveLayer = document.getElementById('sketchLiveLayer');
        if (!liveLayer) return;
        const pts = state.sketch.currentPts;
        if (!state.sketch.drawing || pts.length < 2) {
          liveLayer.innerHTML = '';
          return;
        }
        const hex = state.sketch.colorHex;
        const st = pickSvgStroke(hex, '#2C2B28');
        const w = state.sketch.strokeWidth;
        const isFill = state.sketch.tool === 'fill';
        const d1 = pointsToSmoothSvgPath(pts, isFill);
        let htmlOut = `<path d="${d1}" fill="${isFill ? hex : 'none'}" fill-opacity="${isFill ? '0.68' : '0'}" stroke="${st}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
        if (state.sketch.mirror) {
          const d2 = pointsToSmoothSvgPath(pts.map(p => ({ x: 180 - p.x, y: p.y })), isFill);
          htmlOut += `<path d="${d2}" fill="${isFill ? hex : 'none'}" fill-opacity="${isFill ? '0.68' : '0'}" stroke="${st}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
        }
        liveLayer.innerHTML = htmlOut;
      }

      function updateSketchToolbarUI() {
        document.querySelectorAll('[data-sketch-tool]').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.sketchTool === state.sketch.tool);
        });
        document.querySelectorAll('[data-sketch-width]').forEach(btn => {
          btn.classList.toggle('active', Number(btn.dataset.sketchWidth) === Number(state.sketch.strokeWidth));
        });
        document.getElementById('sketchMirrorBtn')?.classList.toggle('active', state.sketch.mirror);
        document.getElementById('sketchGridBtn')?.classList.toggle('active', state.sketch.showGrid);
        document.getElementById('sketchPenOnlyBtn')?.classList.toggle('earth-on', state.sketch.penOnly);
        document.querySelectorAll('[data-hair-layer]').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.hairLayer === state.sketch.hairLayer);
        });
        syncSegmentedControl(document.getElementById('sketchHairLayerRow'), true);
      }

      function openSketchStudio(mode = 'garment') {
        state.sketch.mode = mode;
        state.sketch.drawing = false;
        state.sketch.activePointerId = null;
        state.sketch.currentPts = [];
        state.sketch.tool = 'fill';
        state.sketch.mirror = true;
        state.sketch.redoStack = [];

        const nameRow = document.getElementById('sketchNameRow');
        const hairRow = document.getElementById('sketchHairLayerRow');
        const titleEl = document.getElementById('sketchStudioTitle');
        const hintEl = document.getElementById('sketchHintText');

        if (mode === 'hair') {
          const av = normalizeAvatarConfig(state.config.avatar);
          state.sketch.colorHex = av.hairColor;
          state.sketch.hairLayer = 'front';
          state.sketch.hairBack = deepClone(av.customHair.back);
          state.sketch.hairFront = deepClone(av.customHair.front);
          if (titleEl) titleEl.textContent = '手绘专属发型';
          if (nameRow) nameRow.style.display = 'none';
          if (hairRow) hairRow.style.display = 'grid';
          if (hintEl) hintEl.textContent = '提示：先在「后发层」画颈后与长发轮廓，再切「前发层」画刘海与耳侧发丝；开启「仅笔绘防误触」可放心把手掌搭在平板上画。';
        } else {
          const cat = document.getElementById('itemCategoryInput')?.value || '上装';
          const itemName = (document.getElementById('itemNameInput')?.value || '').trim();
          state.sketch.category = cat;
          state.sketch.colorHex = state.formDraft.visualHex || COLOR_MAP[state.formDraft.color] || '#94938E';
          const existingCustom = findCustomSilhouette(state.formDraft.iconType);
          state.sketch.strokes = existingCustom ? deepClone(existingCustom.strokes) : [];
          if (titleEl) titleEl.textContent = `手绘${cat}廓形`;
          if (nameRow) nameRow.style.display = 'block';
          if (hairRow) hairRow.style.display = 'none';
          const nameInp = document.getElementById('sketchNameInput');
          if (nameInp) {
            nameInp.value = existingCustom ? existingCustom.name : (itemName ? itemName.slice(0, 10) : `手绘${cat}`);
          }
          if (hintEl) hintEl.textContent = '提示：照着淡灰人偶轮廓描边即可自动对齐！开启「对称镜像」画左半边自动补全右半边，矢量保存仅占 1~2 KB 且自动同步。';
        }

        updateSketchToolbarUI();
        renderSketchGridAndGuide();
        renderSketchStrokes();
        renderSketchLivePreview();
        openModal('sketchStudioModal');
        requestAnimationFrame(() => syncSegmentedControl(document.getElementById('sketchHairLayerRow'), false));
      }

      function clientToSketchSvgPoint(e) {
        const svg = document.getElementById('sketchSvg');
        const pt = svg.createSVGPoint();
        pt.x = e.clientX;
        pt.y = e.clientY;
        const ctm = svg.getScreenCTM();
        if (!ctm) return { x: 90, y: 120 };
        const res = pt.matrixTransform(ctm.inverse());
        return { x: res.x, y: res.y };
      }

      async function saveSketchStudio() {
        if (state.sketch.mode === 'hair') {
          const av = normalizeAvatarConfig(state.config.avatar);
          av.customHair = {
            back: deepClone(state.sketch.hairBack),
            front: deepClone(state.sketch.hairFront)
          };
          if (av.customHair.back.length + av.customHair.front.length > 0) {
            av.hairStyle = 'custom';
          }
          av.updatedAt = Date.now();
          state.config.avatar = av;
          await db.put('settings', state.config);
          markLocalDirty();
          closeModal('sketchStudioModal');
          renderAvatarModal();
          renderCalendar();
          showToast('手绘发型已保存并应用到人偶');
          return;
        }

        if (state.sketch.strokes.length === 0) {
          showToast('画板还是空的，请先画几笔再保存');
          return;
        }
        const name = (document.getElementById('sketchNameInput')?.value || '').trim() || `手绘${state.sketch.category}`;
        const existingCustom = findCustomSilhouette(state.formDraft.iconType);
        const now = Date.now();
        const record = {
          id: existingCustom ? existingCustom.id : genId('csil'),
          name,
          category: state.sketch.category,
          strokes: deepClone(state.sketch.strokes),
          updatedAt: now
        };

        const list = getCustomSilhouettes();
        const idx = list.findIndex(c => c.id === record.id);
        if (idx !== -1) list[idx] = record;
        else list.unshift(record);
        state.config.customSilhouettes = list;
        clearTombstone('customSilhouettes', record.id);
        await db.put('settings', state.config);
        markLocalDirty();

        state.formDraft.iconType = record.id;
        renderFormSilhouettePicker();
        scheduleFormDraftSave();
        closeModal('sketchStudioModal');
        showToast(`手绘廓形「${record.name}」已保存并应用`);
      }
