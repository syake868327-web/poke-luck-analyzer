/* ==========================================================================
   メインアプリケーション UIコントローラ (app.js)
   ========================================================================== */

(function () {
  const state = {
    activeCategory: 'accuracy',
    actor: 'self', // 'self' | 'opponent'
    rightTab: 'current', // 'current' | 'history'
    mobileTab: 'calc', // 'calc' | 'luck' | 'history'
    customLabelTouched: false,
    selectedBreakdownIndex: null,
    currentCalc: null,
    activeEvents: [],
    savedMatches: [],
    configs: {
      accuracy: {
        mode: 'normal',
        baseAcc: 80,
        accStage: 0,
        evaStage: 0,
        mods: [],
        trials: 1,
        minHits: 1,
        ohkoType: 'standard',
        userLv: 50,
        targetLv: 50
      },
      crit: {
        stage: 0,
        genMode: 'gen6plus',
        hits: 1,
        shellArmor: false
      },
      secondary: {
        moveAcc: 100,
        accStage: 0,
        evaStage: 0,
        effectRate: 30,
        sereneGrace: false,
        kingsRock: false,
        blocked: false,
        doubleSpread: false,
        evalBasis: 'total'
      },
      status: {
        flinchPct: 0,
        paralysis: true,
        confusion: false,
        confGen: 'gen7plus',
        infatuation: false,
        freeze: false,
        freezeTurns: 3,
        sleepMode: 'none',
        viewTarget: 'immobilize'
      },
      multihit: {
        moveType: 'standard25',
        baseAcc: 90,
        accStage: 0,
        evaStage: 0,
        itemMode: 'loaded_dice',
        wideLens: false,
        minHits: 4
      },
      protect: {
        streak: 2,
        genMode: 'gen6plus',
        calcMode: 'conditional'
      },
      damage: {
        inputMode: 'quick16',
        favorableRolls: 10,
        maxDmg: 106,
        targetHp: 195,
        hits: 2,
        healPerTurn: 0,
        moveAcc: 100,
        accStage: 0,
        evaStage: 0,
        includeAcc: false
      },
      custom: {
        mode: 'item_ability',
        presetKey: 'quick_claw',
        contactHits: 1,
        operator: 'AND',
        chainItems: [
          { name: 'せんせいのツメ発動', prob: 20 },
          { name: '一撃必殺技命中', prob: 30 }
        ]
      }
    }
  };

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('app-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('visible');
    }, 2200);
  }

  /* ------------------------------------------------------------------------
     Theme Initialization & Toggle
     ------------------------------------------------------------------------ */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = $('theme-toggle-btn');
    if (btn) {
      btn.textContent = theme === 'dark' ? 'ライト' : 'ダーク';
    }
    window.PokeStorage.saveTheme(theme);
  }

  /* ------------------------------------------------------------------------
     Quick Presets Bar
     ------------------------------------------------------------------------ */
  function renderQuickPresets() {
    const wrap = $('quick-preset-container');
    wrap.innerHTML = window.PokeData.QUICK_PRESETS.map((p) => `
      <button type="button" id="preset-btn-${p.id}" class="preset-chip" data-preset-id="${p.id}">
        <span>${escapeHtml(p.name)}</span>
        <span class="chip-prob">${escapeHtml(p.badge)}</span>
      </button>
    `).join('');

    wrap.querySelectorAll('.preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = window.PokeData.QUICK_PRESETS.find((x) => x.id === btn.dataset.presetId);
        if (!preset) return;
        state.activeCategory = preset.cat;
        state.configs[preset.cat] = {
          ...state.configs[preset.cat],
          ...JSON.parse(JSON.stringify(preset.config))
        };
        state.customLabelTouched = true;
        updateCategoryTabsUI();
        renderCategoryForm();
        recalcAndRender(false);
        $('record-label-input').value = preset.label;
        showToast(`「${preset.name}」の条件をセットしました`);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Dynamic Category Form Rendering (All 8 Categories)
     ------------------------------------------------------------------------ */
  function stageOptionsHtml(selectedVal) {
    let html = '';
    for (let s = 6; s >= -6; s--) {
      const sign = s > 0 ? `+${s}` : `${s}`;
      html += `<option value="${s}" ${Number(selectedVal) === s ? 'selected' : ''}>ランク ${sign}</option>`;
    }
    return html;
  }

  function renderCategoryForm() {
    const mount = $('calc-form-mount');
    const cat = state.activeCategory;
    const cfg = state.configs[cat];

    if (cat === 'accuracy') {
      const isOhko = cfg.mode === 'ohko';
      mount.innerHTML = `
        <div class="segmented" role="group" aria-label="命中計算モード">
          <button type="button" id="acc-mode-normal" class="seg-btn ${!isOhko ? 'active' : ''}">通常技の命中率</button>
          <button type="button" id="acc-mode-ohko" class="seg-btn ${isOhko ? 'active' : ''}">一撃必殺技 (零度/地割れ等)</button>
        </div>

        ${!isOhko ? `
          <div class="field-grid cols-2">
            <div class="field-group">
              <label for="acc-move-select" class="field-label">代表的な技から選択</label>
              <select id="acc-move-select" class="select-control">
                ${window.PokeData.ACCURACY_MOVES.map((m, idx) =>
                  `<option value="${idx}" ${m.acc === Number(cfg.baseAcc) ? 'selected' : ''}>${escapeHtml(m.name)}</option>`
                ).join('')}
              </select>
            </div>
            <div class="field-group">
              <label for="acc-base-num" class="field-label">
                <span>基本命中率 (%)</span>
                <span class="field-hint">1〜100%</span>
              </label>
              <div class="range-row">
                <input type="range" id="acc-base-slider" class="range-slider" min="30" max="100" step="5" value="${cfg.baseAcc}" />
                <input type="number" id="acc-base-num" class="input-control number-box" min="1" max="100" value="${cfg.baseAcc}" />
              </div>
            </div>
          </div>

          <div class="field-grid cols-2">
            <div class="field-group">
              <label for="acc-stage-sel" class="field-label">自分の命中ランク</label>
              <select id="acc-stage-sel" class="select-control">${stageOptionsHtml(cfg.accStage)}</select>
            </div>
            <div class="field-group">
              <label for="eva-stage-sel" class="field-label">相手の回避ランク</label>
              <select id="eva-stage-sel" class="select-control">${stageOptionsHtml(cfg.evaStage)}</select>
            </div>
          </div>

          <div class="field-group">
            <span class="field-label">持ち物・特性・フィールド補正</span>
            <div class="check-grid">
              ${[
                ['wide_lens', 'こうかくレンズ (×1.1)'],
                ['zoom_lens', 'フォーカスレンズ (×1.2)'],
                ['compound_eyes', 'ふくがん (×1.3)'],
                ['gravity', 'じゅうりょく (×1.67)'],
                ['hustle', 'はりきり (×0.8)'],
                ['bright_powder', 'ひかりのこな (×0.9)'],
                ['sand_snow_veil', 'すながくれ/ゆきがくれ (×0.8)'],
                ['tangled_feet', 'ちどりあし (×0.5)']
              ].map(([key, label]) => `
                <label class="toggle-chip" for="acc-mod-${key}">
                  <input type="checkbox" id="acc-mod-${key}" data-mod="${key}" ${cfg.mods.includes(key) ? 'checked' : ''} />
                  <span>${label}</span>
                </label>
              `).join('')}
            </div>
          </div>

          <div class="field-grid cols-2">
            <div class="field-group">
              <label for="acc-trials-input" class="field-label">試行回数 N (連続使用)</label>
              <input type="number" id="acc-trials-input" class="input-control tabular" min="1" max="12" value="${cfg.trials}" />
            </div>
            <div class="field-group">
              <label for="acc-minhits-input" class="field-label">目標命中回数 K回以上</label>
              <input type="number" id="acc-minhits-input" class="input-control tabular" min="1" max="${cfg.trials}" value="${Math.min(cfg.minHits, cfg.trials)}" />
            </div>
          </div>
        ` : `
          <div class="field-group">
            <label for="ohko-type-select" class="field-label">一撃必殺技の種類（氷タイプ補正対応）</label>
            <select id="ohko-type-select" class="select-control">
              <option value="standard" ${cfg.ohkoType === 'standard' ? 'selected' : ''}>じわれ / つのドリル / ハサミギロチン / 氷タイプの絶対零度 (基本30%)</option>
              <option value="non_ice_sheer_cold" ${cfg.ohkoType === 'non_ice_sheer_cold' ? 'selected' : ''}>こおりタイプ以外の「ぜったいれいど」 (基本20%)</option>
            </select>
          </div>
          <div class="field-grid cols-3">
            <div class="field-group">
              <label for="ohko-user-lv" class="field-label">自分のレベル</label>
              <input type="number" id="ohko-user-lv" class="input-control tabular" min="1" max="100" value="${cfg.userLv}" />
            </div>
            <div class="field-group">
              <label for="ohko-target-lv" class="field-label">相手のレベル</label>
              <input type="number" id="ohko-target-lv" class="input-control tabular" min="1" max="100" value="${cfg.targetLv}" />
            </div>
            <div class="field-group">
              <label for="ohko-trials" class="field-label">試行回数 (N回中1回以上)</label>
              <input type="number" id="ohko-trials" class="input-control tabular" min="1" max="10" value="${cfg.trials}" />
            </div>
          </div>
        `}
      `;

      $('acc-mode-normal').addEventListener('click', () => { cfg.mode = 'normal'; state.customLabelTouched = false; renderCategoryForm(); recalcAndRender(true); });
      $('acc-mode-ohko').addEventListener('click', () => { cfg.mode = 'ohko'; state.customLabelTouched = false; renderCategoryForm(); recalcAndRender(true); });

      if (!isOhko) {
        $('acc-move-select').addEventListener('change', (e) => {
          const item = window.PokeData.ACCURACY_MOVES[Number(e.target.value)];
          if (item && item.acc !== null) {
            cfg.baseAcc = item.acc;
            $('acc-base-slider').value = item.acc;
            $('acc-base-num').value = item.acc;
            state.customLabelTouched = false;
            recalcAndRender(true);
          }
        });
        $('acc-base-slider').addEventListener('input', (e) => {
          cfg.baseAcc = Number(e.target.value);
          $('acc-base-num').value = cfg.baseAcc;
          state.customLabelTouched = false;
          recalcAndRender(true);
        });
        $('acc-base-num').addEventListener('input', (e) => {
          cfg.baseAcc = Number(e.target.value) || 100;
          $('acc-base-slider').value = cfg.baseAcc;
          state.customLabelTouched = false;
          recalcAndRender(true);
        });
        $('acc-stage-sel').addEventListener('change', (e) => { cfg.accStage = Number(e.target.value); recalcAndRender(true); });
        $('eva-stage-sel').addEventListener('change', (e) => { cfg.evaStage = Number(e.target.value); recalcAndRender(true); });
        mount.querySelectorAll('input[data-mod]').forEach((cb) => {
          cb.addEventListener('change', () => {
            const checked = Array.from(mount.querySelectorAll('input[data-mod]:checked')).map((el) => el.dataset.mod);
            cfg.mods = checked;
            recalcAndRender(true);
          });
        });
        $('acc-trials-input').addEventListener('input', (e) => {
          cfg.trials = Math.max(1, Math.min(12, Number(e.target.value) || 1));
          $('acc-minhits-input').max = cfg.trials;
          if (cfg.minHits > cfg.trials) {
            cfg.minHits = cfg.trials;
            $('acc-minhits-input').value = cfg.minHits;
          }
          state.customLabelTouched = false;
          recalcAndRender(true);
        });
        $('acc-minhits-input').addEventListener('input', (e) => {
          cfg.minHits = Math.max(1, Math.min(cfg.trials, Number(e.target.value) || 1));
          state.customLabelTouched = false;
          recalcAndRender(true);
        });
      } else {
        $('ohko-type-select').addEventListener('change', (e) => { cfg.ohkoType = e.target.value; state.customLabelTouched = false; recalcAndRender(true); });
        $('ohko-user-lv').addEventListener('input', (e) => { cfg.userLv = Number(e.target.value) || 50; recalcAndRender(true); });
        $('ohko-target-lv').addEventListener('input', (e) => { cfg.targetLv = Number(e.target.value) || 50; recalcAndRender(true); });
        $('ohko-trials').addEventListener('input', (e) => { cfg.trials = Number(e.target.value) || 1; state.customLabelTouched = false; recalcAndRender(true); });
      }
      return;
    }

    if (cat === 'crit') {
      mount.innerHTML = `
        <div class="field-group">
          <span class="field-label">急所ランク（急所技・ピントレンズ・きょううん・きあいだめ合計）</span>
          <div class="segmented" role="group" aria-label="急所ランク">
            ${[
              [0, '±0 (1/24)'],
              [1, '+1 (1/8)'],
              [2, '+2 (1/2)'],
              [3, '+3以上 (確定)']
            ].map(([st, txt]) => `
              <button type="button" id="crit-stage-btn-${st}" class="seg-btn ${Number(cfg.stage) === st ? 'active' : ''}" data-stage="${st}">${txt}</button>
            `).join('')}
          </div>
        </div>

        <div class="field-grid cols-2">
          <div class="field-group">
            <label for="crit-hits-input" class="field-label">ヒット回数・被弾回数 (N回中1回以上急所)</label>
            <input type="number" id="crit-hits-input" class="input-control tabular" min="1" max="10" value="${cfg.hits}" />
          </div>
          <div class="field-group">
            <label for="crit-gen-select" class="field-label">世代仕様</label>
            <select id="crit-gen-select" class="select-control">
              <option value="gen6plus" ${cfg.genMode === 'gen6plus' ? 'selected' : ''}>第6〜9世代 (通常 1/24 = 4.17%)</option>
              <option value="gen2to5" ${cfg.genMode === 'gen2to5' ? 'selected' : ''}>第2〜5世代 (通常 1/16 = 6.25%)</option>
            </select>
          </div>
        </div>

        <div class="check-grid">
          <label class="toggle-chip" for="crit-shell-armor">
            <input type="checkbox" id="crit-shell-armor" ${cfg.shellArmor ? 'checked' : ''} />
            <span>相手がカブトアーマー / シェルアーマー (急所無効 0%)</span>
          </label>
        </div>
      `;

      mount.querySelectorAll('button[data-stage]').forEach((btn) => {
        btn.addEventListener('click', () => {
          cfg.stage = Number(btn.dataset.stage);
          state.customLabelTouched = false;
          renderCategoryForm();
          recalcAndRender(true);
        });
      });
      $('crit-hits-input').addEventListener('input', (e) => { cfg.hits = Number(e.target.value) || 1; state.customLabelTouched = false; recalcAndRender(true); });
      $('crit-gen-select').addEventListener('change', (e) => { cfg.genMode = e.target.value; recalcAndRender(true); });
      $('crit-shell-armor').addEventListener('change', (e) => { cfg.shellArmor = e.target.checked; recalcAndRender(true); });
      return;
    }

    if (cat === 'secondary') {
      mount.innerHTML = `
        <div class="field-group">
          <label for="sec-preset-select" class="field-label">代表的な追加効果・怯み技から選択</label>
          <select id="sec-preset-select" class="select-control">
            ${window.PokeData.SECONDARY_MOVES.map((m, i) => `<option value="${i}">${escapeHtml(m.name)}</option>`).join('')}
          </select>
        </div>

        <div class="field-grid cols-2">
          <div class="field-group">
            <label for="sec-acc-input" class="field-label">技の命中率 (%)</label>
            <input type="number" id="sec-acc-input" class="input-control tabular" min="1" max="100" value="${cfg.moveAcc}" />
          </div>
          <div class="field-group">
            <label for="sec-rate-input" class="field-label">元の追加効果・怯み率 (%)</label>
            <input type="number" id="sec-rate-input" class="input-control tabular" min="0" max="100" value="${cfg.effectRate}" />
          </div>
        </div>

        <div class="field-grid cols-2">
          <div class="field-group">
            <label for="sec-acc-stage" class="field-label">自分の命中ランク</label>
            <select id="sec-acc-stage" class="select-control">${stageOptionsHtml(cfg.accStage)}</select>
          </div>
          <div class="field-group">
            <label for="sec-eva-stage" class="field-label">相手の回避ランク</label>
            <select id="sec-eva-stage" class="select-control">${stageOptionsHtml(cfg.evaStage)}</select>
          </div>
        </div>

        <div class="check-grid">
          <label class="toggle-chip" for="sec-serene-grace">
            <input type="checkbox" id="sec-serene-grace" ${cfg.sereneGrace ? 'checked' : ''} />
            <span>てんのめぐみ / 虹 (追加効果率 ×2)</span>
          </label>
          <label class="toggle-chip" for="sec-kings-rock">
            <input type="checkbox" id="sec-kings-rock" ${cfg.kingsRock ? 'checked' : ''} />
            <span>おうじゃのしるし / するどいキバ (+10%怯み)</span>
          </label>
          <label class="toggle-chip" for="sec-blocked">
            <input type="checkbox" id="sec-blocked" ${cfg.blocked ? 'checked' : ''} />
            <span>おんみつマント / りんぷん (追加効果 0%)</span>
          </label>
          <label class="toggle-chip" for="sec-double-spread">
            <input type="checkbox" id="sec-double-spread" ${cfg.doubleSpread ? 'checked' : ''} />
            <span>ダブル範囲技 (2体同時判定: いわなだれ等)</span>
          </label>
        </div>

        <div class="field-group">
          <span class="field-label">主表示の基準</span>
          <div class="segmented">
            <button type="button" id="sec-basis-total" class="seg-btn ${cfg.evalBasis !== 'on_hit' ? 'active' : ''}">技選択時点の実質発生率 (命中×効果)</button>
            <button type="button" id="sec-basis-hit" class="seg-btn ${cfg.evalBasis === 'on_hit' ? 'active' : ''}">命中した前提での追加効果率</button>
          </div>
        </div>
      `;

      $('sec-preset-select').addEventListener('change', (e) => {
        const item = window.PokeData.SECONDARY_MOVES[Number(e.target.value)];
        if (item && item.acc !== null) {
          cfg.moveAcc = item.acc;
          cfg.effectRate = item.rate;
          $('sec-acc-input').value = item.acc;
          $('sec-rate-input').value = item.rate;
          state.customLabelTouched = false;
          recalcAndRender(true);
        }
      });
      $('sec-acc-input').addEventListener('input', (e) => { cfg.moveAcc = Number(e.target.value) || 100; recalcAndRender(true); });
      $('sec-rate-input').addEventListener('input', (e) => { cfg.effectRate = Number(e.target.value) || 0; state.customLabelTouched = false; recalcAndRender(true); });
      $('sec-acc-stage').addEventListener('change', (e) => { cfg.accStage = Number(e.target.value); recalcAndRender(true); });
      $('sec-eva-stage').addEventListener('change', (e) => { cfg.evaStage = Number(e.target.value); recalcAndRender(true); });
      $('sec-serene-grace').addEventListener('change', (e) => { cfg.sereneGrace = e.target.checked; recalcAndRender(true); });
      $('sec-kings-rock').addEventListener('change', (e) => { cfg.kingsRock = e.target.checked; recalcAndRender(true); });
      $('sec-blocked').addEventListener('change', (e) => { cfg.blocked = e.target.checked; recalcAndRender(true); });
      $('sec-double-spread').addEventListener('change', (e) => { cfg.doubleSpread = e.target.checked; recalcAndRender(true); });
      $('sec-basis-total').addEventListener('click', () => { cfg.evalBasis = 'total'; renderCategoryForm(); recalcAndRender(true); });
      $('sec-basis-hit').addEventListener('click', () => { cfg.evalBasis = 'on_hit'; renderCategoryForm(); recalcAndRender(true); });
      return;
    }

    if (cat === 'status') {
      mount.innerHTML = `
        <div class="field-group">
          <span class="field-label">重なっている状態異常・状態変化を自由に選択（複合「まひるみ」等対応）</span>
          <div class="check-grid">
            <label class="toggle-chip" for="st-paralysis">
              <input type="checkbox" id="st-paralysis" ${cfg.paralysis ? 'checked' : ''} />
              <span>まひ (25% しびれ)</span>
            </label>
            <label class="toggle-chip" for="st-confusion">
              <input type="checkbox" id="st-confusion" ${cfg.confusion ? 'checked' : ''} />
              <span>こんらん (${cfg.confGen === 'gen1to6' ? '50%' : '33.3%'} 自傷)</span>
            </label>
            <label class="toggle-chip" for="st-infatuation">
              <input type="checkbox" id="st-infatuation" ${cfg.infatuation ? 'checked' : ''} />
              <span>メロメロ (50% 行動不能)</span>
            </label>
            <label class="toggle-chip" for="st-freeze">
              <input type="checkbox" id="st-freeze" ${cfg.freeze ? 'checked' : ''} />
              <span>こおり (80% 氷継続 / 20% 解除)</span>
            </label>
          </div>
        </div>

        <div class="field-grid cols-2">
          <div class="field-group">
            <label for="st-flinch-input" class="field-label">
              <span>ひるみ発生率 (%)</span>
              <span class="field-hint">例: 岩雪崩27 / 天恵エアスラ57</span>
            </label>
            <input type="number" id="st-flinch-input" class="input-control tabular" min="0" max="100" step="0.5" value="${cfg.flinchPct}" />
          </div>
          <div class="field-group">
            <label for="st-sleep-select" class="field-label">ねむり状態 (経過ターン別起床率)</label>
            <select id="st-sleep-select" class="select-control">
              <option value="none" ${cfg.sleepMode === 'none' ? 'selected' : ''}>ねむりなし</option>
              <option value="turn0" ${cfg.sleepMode === 'turn0' ? 'selected' : ''}>眠り1ターン目 (確定眠り・起床0%)</option>
              <option value="turn1" ${cfg.sleepMode === 'turn1' ? 'selected' : ''}>1ターン消費後 (このターン起床 33.3%)</option>
              <option value="turn2" ${cfg.sleepMode === 'turn2' ? 'selected' : ''}>2ターン消費後 (このターン起床 50.0%)</option>
              <option value="turn3" ${cfg.sleepMode === 'turn3' ? 'selected' : ''}>3ターン消費後 (最長眠り・確定起床 100%)</option>
            </select>
          </div>
        </div>

        <div class="field-grid cols-2">
          <div class="field-group">
            <label for="st-conf-gen" class="field-label">こんらん自傷仕様</label>
            <select id="st-conf-gen" class="select-control">
              <option value="gen7plus" ${cfg.confGen !== 'gen1to6' ? 'selected' : ''}>第7〜9世代 (1/3 = 33.3%)</option>
              <option value="gen1to6" ${cfg.confGen === 'gen1to6' ? 'selected' : ''}>第1〜6世代 (1/2 = 50.0%)</option>
            </select>
          </div>
          <div class="field-group">
            <span class="field-label">算出したい確率の向き</span>
            <div class="segmented">
              <button type="button" id="st-view-immob" class="seg-btn ${cfg.viewTarget !== 'can_act' ? 'active' : ''}">行動不能率</button>
              <button type="button" id="st-view-act" class="seg-btn ${cfg.viewTarget === 'can_act' ? 'active' : ''}">行動成功率</button>
            </div>
          </div>
        </div>
      `;

      $('st-paralysis').addEventListener('change', (e) => { cfg.paralysis = e.target.checked; state.customLabelTouched = false; recalcAndRender(true); });
      $('st-confusion').addEventListener('change', (e) => { cfg.confusion = e.target.checked; state.customLabelTouched = false; recalcAndRender(true); });
      $('st-infatuation').addEventListener('change', (e) => { cfg.infatuation = e.target.checked; state.customLabelTouched = false; recalcAndRender(true); });
      $('st-freeze').addEventListener('change', (e) => { cfg.freeze = e.target.checked; state.customLabelTouched = false; recalcAndRender(true); });
      $('st-flinch-input').addEventListener('input', (e) => { cfg.flinchPct = Number(e.target.value) || 0; state.customLabelTouched = false; recalcAndRender(true); });
      $('st-sleep-select').addEventListener('change', (e) => { cfg.sleepMode = e.target.value; state.customLabelTouched = false; recalcAndRender(true); });
      $('st-conf-gen').addEventListener('change', (e) => { cfg.confGen = e.target.value; renderCategoryForm(); recalcAndRender(true); });
      $('st-view-immob').addEventListener('click', () => { cfg.viewTarget = 'immobilize'; state.customLabelTouched = false; renderCategoryForm(); recalcAndRender(true); });
      $('st-view-act').addEventListener('click', () => { cfg.viewTarget = 'can_act'; state.customLabelTouched = false; renderCategoryForm(); recalcAndRender(true); });
      return;
    }

    if (cat === 'multihit') {
      const maxK = cfg.moveType === 'triple_axel' ? 3 : cfg.moveType === 'population_bomb' ? 10 : 5;
      const minKFloor = cfg.moveType === 'standard25' ? 2 : 1;
      mount.innerHTML = `
        <div class="field-group">
          <label for="mh-type-select" class="field-label">連続技のタイプ</label>
          <select id="mh-type-select" class="select-control">
            <option value="standard25" ${cfg.moveType === 'standard25' ? 'selected' : ''}>2〜5回連続技 (スケイルショット / つららばり / タネマシンガン / ロックブラスト)</option>
            <option value="triple_axel" ${cfg.moveType === 'triple_axel' ? 'selected' : ''}>3段独立命中 (トリプルアクセル / トリプルキック)</option>
            <option value="population_bomb" ${cfg.moveType === 'population_bomb' ? 'selected' : ''}>10段独立命中 (ネズミざん)</option>
          </select>
        </div>

        <div class="field-grid cols-2">
          <div class="field-group">
            <label for="mh-acc-input" class="field-label">基本命中率 (%)</label>
            <input type="number" id="mh-acc-input" class="input-control tabular" min="1" max="100" value="${cfg.baseAcc}" />
          </div>
          <div class="field-group">
            <label for="mh-minhits-input" class="field-label">目標ヒット回数 (${minKFloor}〜${maxK}回以上)</label>
            <input type="number" id="mh-minhits-input" class="input-control tabular" min="${minKFloor}" max="${maxK}" value="${Math.min(maxK, Math.max(minKFloor, cfg.minHits))}" />
          </div>
        </div>

        <div class="field-grid cols-2">
          <div class="field-group">
            <label for="mh-acc-stage" class="field-label">自分の命中ランク</label>
            <select id="mh-acc-stage" class="select-control">${stageOptionsHtml(cfg.accStage)}</select>
          </div>
          <div class="field-group">
            <label for="mh-eva-stage" class="field-label">相手の回避ランク</label>
            <select id="mh-eva-stage" class="select-control">${stageOptionsHtml(cfg.evaStage)}</select>
          </div>
        </div>

        ${cfg.moveType === 'standard25' ? `
          <div class="field-group">
            <span class="field-label">回数補正 (持ち物・特性)</span>
            <div class="segmented">
              <button type="button" id="mh-item-none" class="seg-btn ${cfg.itemMode === 'none' ? 'active' : ''}">補正なし</button>
              <button type="button" id="mh-item-dice" class="seg-btn ${cfg.itemMode === 'loaded_dice' ? 'active' : ''}">いかさまダイス (4〜5回)</button>
              <button type="button" id="mh-item-skill" class="seg-btn ${cfg.itemMode === 'skill_link' ? 'active' : ''}">スキルリンク (5回)</button>
            </div>
          </div>
        ` : ''}

        <div class="check-grid">
          <label class="toggle-chip" for="mh-wide-lens">
            <input type="checkbox" id="mh-wide-lens" ${cfg.wideLens ? 'checked' : ''} />
            <span>こうかくレンズ装着 (命中 ×1.1 → 90%技が99%に)</span>
          </label>
        </div>
      `;

      $('mh-type-select').addEventListener('change', (e) => {
        cfg.moveType = e.target.value;
        if (cfg.moveType === 'triple_axel') { cfg.baseAcc = 90; cfg.minHits = 3; }
        else if (cfg.moveType === 'population_bomb') { cfg.baseAcc = 90; cfg.minHits = 10; }
        else { cfg.minHits = 4; }
        state.customLabelTouched = false;
        renderCategoryForm();
        recalcAndRender(true);
      });
      $('mh-acc-input').addEventListener('input', (e) => { cfg.baseAcc = Number(e.target.value) || 90; recalcAndRender(true); });
      $('mh-minhits-input').addEventListener('input', (e) => { cfg.minHits = Number(e.target.value) || minKFloor; state.customLabelTouched = false; recalcAndRender(true); });
      $('mh-acc-stage').addEventListener('change', (e) => { cfg.accStage = Number(e.target.value); recalcAndRender(true); });
      $('mh-eva-stage').addEventListener('change', (e) => { cfg.evaStage = Number(e.target.value); recalcAndRender(true); });
      $('mh-wide-lens').addEventListener('change', (e) => { cfg.wideLens = e.target.checked; recalcAndRender(true); });
      if (cfg.moveType === 'standard25') {
        $('mh-item-none').addEventListener('click', () => { cfg.itemMode = 'none'; renderCategoryForm(); recalcAndRender(true); });
        $('mh-item-dice').addEventListener('click', () => { cfg.itemMode = 'loaded_dice'; renderCategoryForm(); recalcAndRender(true); });
        $('mh-item-skill').addEventListener('click', () => { cfg.itemMode = 'skill_link'; renderCategoryForm(); recalcAndRender(true); });
      }
      return;
    }

    if (cat === 'protect') {
      mount.innerHTML = `
        <div class="field-group">
          <span class="field-label">連続まもる・みきり・こらえる回数</span>
          <div class="segmented">
            ${[1, 2, 3, 4, 5].map((n) => `
              <button type="button" id="prot-streak-${n}" class="seg-btn ${Number(cfg.streak) === n ? 'active' : ''}" data-streak="${n}">${n}回目</button>
            `).join('')}
          </div>
        </div>

        <div class="field-grid cols-2">
          <div class="field-group">
            <label for="prot-calc-mode" class="field-label">計算対象</label>
            <select id="prot-calc-mode" class="select-control">
              <option value="conditional" ${cfg.calcMode !== 'cumulative' ? 'selected' : ''}>そのターン単体の成功率 (直前まで成功前提)</option>
              <option value="cumulative" ${cfg.calcMode === 'cumulative' ? 'selected' : ''}>1回目からN回目まで全て成功する累積確率</option>
            </select>
          </div>
          <div class="field-group">
            <label for="prot-gen-mode" class="field-label">世代仕様</label>
            <select id="prot-gen-mode" class="select-control">
              <option value="gen6plus" ${cfg.genMode !== 'gen3to5' ? 'selected' : ''}>第6〜9世代 (1/3ずつ減衰: 33.3% → 11.1%)</option>
              <option value="gen3to5" ${cfg.genMode === 'gen3to5' ? 'selected' : ''}>第3〜5世代 (1/2ずつ減衰: 50.0% → 25.0%)</option>
            </select>
          </div>
        </div>
      `;

      mount.querySelectorAll('button[data-streak]').forEach((btn) => {
        btn.addEventListener('click', () => {
          cfg.streak = Number(btn.dataset.streak);
          state.customLabelTouched = false;
          renderCategoryForm();
          recalcAndRender(true);
        });
      });
      $('prot-calc-mode').addEventListener('change', (e) => { cfg.calcMode = e.target.value; recalcAndRender(true); });
      $('prot-gen-mode').addEventListener('change', (e) => { cfg.genMode = e.target.value; recalcAndRender(true); });
      return;
    }

    if (cat === 'damage') {
      const isQuick = cfg.inputMode === 'quick16';
      mount.innerHTML = `
        <div class="segmented">
          <button type="button" id="dmg-mode-quick" class="seg-btn ${isQuick ? 'active' : ''}">16段階乱数から即計算 (k/16)</button>
          <button type="button" id="dmg-mode-conv" class="seg-btn ${!isQuick ? 'active' : ''}">最大ダメージとHPから複数発乱数計算</button>
        </div>

        ${isQuick ? `
          <div class="field-group">
            <label for="dmg-rolls-slider" class="field-label">
              <span>撃破できる乱数の個数 (0〜16 / 16段階)</span>
              <strong class="tabular">${cfg.favorableRolls} / 16 (${((cfg.favorableRolls / 16) * 100).toFixed(2)}%)</strong>
            </label>
            <div class="range-row">
              <input type="range" id="dmg-rolls-slider" class="range-slider" min="0" max="16" step="1" value="${cfg.favorableRolls}" />
              <input type="number" id="dmg-rolls-num" class="input-control number-box" min="0" max="16" value="${cfg.favorableRolls}" />
            </div>
          </div>
        ` : `
          <div class="field-grid cols-2">
            <div class="field-group">
              <label for="dmg-max-input" class="field-label">
                <span>1発の最高乱数ダメージ (100%時)</span>
                <span class="field-hint">最小は自動で85%計算</span>
              </label>
              <input type="number" id="dmg-max-input" class="input-control tabular" min="1" max="9999" value="${cfg.maxDmg}" />
            </div>
            <div class="field-group">
              <label for="dmg-hp-input" class="field-label">相手の残りHP</label>
              <input type="number" id="dmg-hp-input" class="input-control tabular" min="1" max="9999" value="${cfg.targetHp}" />
            </div>
          </div>
          <div class="field-grid cols-2">
            <div class="field-group">
              <label for="dmg-hits-sel" class="field-label">攻撃回数 (畳み込み厳密計算)</label>
              <select id="dmg-hits-sel" class="select-control">
                <option value="1" ${Number(cfg.hits) === 1 ? 'selected' : ''}>1発 (16通り)</option>
                <option value="2" ${Number(cfg.hits) === 2 ? 'selected' : ''}>2発合計 (256通り厳密計算)</option>
                <option value="3" ${Number(cfg.hits) === 3 ? 'selected' : ''}>3発合計 (4,096通り厳密計算)</option>
              </select>
            </div>
            <div class="field-group">
              <label for="dmg-heal-input" class="field-label">ターン間回復量 (残飯/オボン等)</label>
              <input type="number" id="dmg-heal-input" class="input-control tabular" min="0" max="2000" value="${cfg.healPerTurn}" />
            </div>
          </div>
        `}

        <div class="field-grid cols-2" style="align-items: end;">
          <div class="field-group">
            <label for="dmg-acc-input" class="field-label">技の命中率 (%)</label>
            <input type="number" id="dmg-acc-input" class="input-control tabular" min="1" max="100" value="${cfg.moveAcc}" />
          </div>
          <div class="check-grid" style="padding-bottom: 0.2rem;">
            <label class="toggle-chip" for="dmg-inc-acc">
              <input type="checkbox" id="dmg-inc-acc" ${cfg.includeAcc ? 'checked' : ''} />
              <span>命中率も掛け合わせた実質突破率にする</span>
            </label>
          </div>
        </div>

        <div class="field-grid cols-2">
          <div class="field-group">
            <label for="dmg-acc-stage" class="field-label">自分の命中ランク</label>
            <select id="dmg-acc-stage" class="select-control">${stageOptionsHtml(cfg.accStage)}</select>
          </div>
          <div class="field-group">
            <label for="dmg-eva-stage" class="field-label">相手の回避ランク</label>
            <select id="dmg-eva-stage" class="select-control">${stageOptionsHtml(cfg.evaStage)}</select>
          </div>
        </div>
      `;

      $('dmg-mode-quick').addEventListener('click', () => { cfg.inputMode = 'quick16'; state.customLabelTouched = false; renderCategoryForm(); recalcAndRender(true); });
      $('dmg-mode-conv').addEventListener('click', () => { cfg.inputMode = 'conv'; state.customLabelTouched = false; renderCategoryForm(); recalcAndRender(true); });

      if (isQuick) {
        $('dmg-rolls-slider').addEventListener('input', (e) => {
          cfg.favorableRolls = Number(e.target.value);
          state.customLabelTouched = false;
          renderCategoryForm();
          recalcAndRender(true);
        });
        $('dmg-rolls-num').addEventListener('input', (e) => {
          cfg.favorableRolls = Math.max(0, Math.min(16, Number(e.target.value) || 0));
          state.customLabelTouched = false;
          renderCategoryForm();
          recalcAndRender(true);
        });
      } else {
        $('dmg-max-input').addEventListener('input', (e) => { cfg.maxDmg = Number(e.target.value) || 100; state.customLabelTouched = false; recalcAndRender(true); });
        $('dmg-hp-input').addEventListener('input', (e) => { cfg.targetHp = Number(e.target.value) || 150; state.customLabelTouched = false; recalcAndRender(true); });
        $('dmg-hits-sel').addEventListener('change', (e) => { cfg.hits = Number(e.target.value); state.customLabelTouched = false; recalcAndRender(true); });
        $('dmg-heal-input').addEventListener('input', (e) => { cfg.healPerTurn = Number(e.target.value) || 0; recalcAndRender(true); });
      }
      $('dmg-acc-input').addEventListener('input', (e) => { cfg.moveAcc = Number(e.target.value) || 100; recalcAndRender(true); });
      $('dmg-inc-acc').addEventListener('change', (e) => { cfg.includeAcc = e.target.checked; state.customLabelTouched = false; recalcAndRender(true); });
      $('dmg-acc-stage').addEventListener('change', (e) => { cfg.accStage = Number(e.target.value); recalcAndRender(true); });
      $('dmg-eva-stage').addEventListener('change', (e) => { cfg.evaStage = Number(e.target.value); recalcAndRender(true); });
      return;
    }

    if (cat === 'custom') {
      const isChain = cfg.mode === 'chain';
      const selectedItem = window.PokeData.ITEM_ABILITY_LIST.find((x) => x.key === cfg.presetKey) || window.PokeData.ITEM_ABILITY_LIST[0];

      mount.innerHTML = `
        <div class="segmented">
          <button type="button" id="cust-mode-item" class="seg-btn ${!isChain ? 'active' : ''}">持ち物・特性の発動率</button>
          <button type="button" id="cust-mode-chain" class="seg-btn ${isChain ? 'active' : ''}">自由複合ビルダー (AND/OR連結)</button>
        </div>

        ${!isChain ? `
          <div class="field-group">
            <label for="cust-item-select" class="field-label">確率発動する特性・持ち物を選択</label>
            <select id="cust-item-select" class="select-control">
              ${window.PokeData.ITEM_ABILITY_LIST.map((it) => `
                <option value="${it.key}" ${it.key === cfg.presetKey ? 'selected' : ''}>${escapeHtml(it.name)}</option>
              `).join('')}
            </select>
          </div>
          ${selectedItem.perHit ? `
            <div class="field-group">
              <label for="cust-contact-hits" class="field-label">接触回数・判定回数 (例: 水流連打3回接触 → 65.7%)</label>
              <input type="number" id="cust-contact-hits" class="input-control tabular" min="1" max="10" value="${cfg.contactHits}" />
            </div>
          ` : ''}
        ` : `
          <div class="field-group">
            <label for="cust-chain-op" class="field-label">複数事象の組み合わせ条件</label>
            <select id="cust-chain-op" class="select-control">
              <option value="AND" ${cfg.operator === 'AND' ? 'selected' : ''}>すべて同時に起こる (AND: 掛け算)</option>
              <option value="OR" ${cfg.operator === 'OR' ? 'selected' : ''}>少なくとも1つ起こる (OR)</option>
              <option value="EXACT1" ${cfg.operator === 'EXACT1' ? 'selected' : ''}>ちょうど1つだけ起こる</option>
            </select>
          </div>

          <div class="chain-list" id="cust-chain-list">
            ${cfg.chainItems.map((ci, idx) => `
              <div class="chain-item">
                <input type="text" id="chain-name-${idx}" class="input-control" data-cidx="${idx}" data-cfield="name" value="${escapeHtml(ci.name)}" placeholder="事象名" />
                <input type="number" id="chain-prob-${idx}" class="input-control tabular" data-cidx="${idx}" data-cfield="prob" min="0" max="100" step="0.1" value="${ci.prob}" aria-label="確率(%)" />
                <button type="button" id="chain-del-${idx}" class="btn-icon-del" data-cdel="${idx}" title="削除" ${cfg.chainItems.length <= 1 ? 'disabled' : ''}>✕</button>
              </div>
            `).join('')}
          </div>
          <div>
            <button type="button" id="cust-add-row-btn" class="btn-ghost">+ 事象を追加 (最大6個)</button>
          </div>
        `}
      `;

      $('cust-mode-item').addEventListener('click', () => { cfg.mode = 'item_ability'; state.customLabelTouched = false; renderCategoryForm(); recalcAndRender(true); });
      $('cust-mode-chain').addEventListener('click', () => { cfg.mode = 'chain'; state.customLabelTouched = false; renderCategoryForm(); recalcAndRender(true); });

      if (!isChain) {
        $('cust-item-select').addEventListener('change', (e) => {
          cfg.presetKey = e.target.value;
          state.customLabelTouched = false;
          renderCategoryForm();
          recalcAndRender(true);
        });
        const hitsEl = $('cust-contact-hits');
        if (hitsEl) {
          hitsEl.addEventListener('input', (e) => {
            cfg.contactHits = Number(e.target.value) || 1;
            state.customLabelTouched = false;
            recalcAndRender(true);
          });
        }
      } else {
        $('cust-chain-op').addEventListener('change', (e) => { cfg.operator = e.target.value; recalcAndRender(true); });
        mount.querySelectorAll('input[data-cidx]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const idx = Number(inp.dataset.cidx);
            const field = inp.dataset.cfield;
            if (field === 'name') cfg.chainItems[idx].name = inp.value;
            else cfg.chainItems[idx].prob = Number(inp.value) || 0;
            state.customLabelTouched = false;
            recalcAndRender(true);
          });
        });
        mount.querySelectorAll('button[data-cdel]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (cfg.chainItems.length <= 1) return;
            cfg.chainItems.splice(Number(btn.dataset.cdel), 1);
            renderCategoryForm();
            recalcAndRender(true);
          });
        });
        $('cust-add-row-btn').addEventListener('click', () => {
          if (cfg.chainItems.length >= 6) return;
          cfg.chainItems.push({ name: `事象${cfg.chainItems.length + 1}`, prob: 50 });
          renderCategoryForm();
          recalcAndRender(true);
        });
      }
    }
  }

  /* ------------------------------------------------------------------------
     Recalculate & Update Probability Display + Record Dock
     ------------------------------------------------------------------------ */
  function getActiveRecordTarget() {
    if (!state.currentCalc) return { prob: 0.5, label: '事象判定', isBreakdown: false };
    const idx = state.selectedBreakdownIndex;
    const bd = state.currentCalc.breakdown || [];
    if (idx !== null && idx >= 0 && idx < bd.length) {
      return {
        prob: bd[idx].prob,
        label: bd[idx].label,
        isBreakdown: true
      };
    }
    return {
      prob: state.currentCalc.prob,
      label: state.currentCalc.defaultLabel,
      isBreakdown: false
    };
  }

  function renderBreakdownRows() {
    const res = state.currentCalc;
    const subWrap = $('result-sub-breakdown');
    const hintEl = $('breakdown-select-hint');
    if (!res || !res.breakdown || res.breakdown.length === 0) {
      subWrap.classList.add('hidden');
      subWrap.innerHTML = '';
      if (hintEl) hintEl.classList.add('hidden');
      return;
    }

    subWrap.classList.remove('hidden');
    if (hintEl) {
      hintEl.classList.remove('hidden');
      if (state.selectedBreakdownIndex !== null && res.breakdown[state.selectedBreakdownIndex]) {
        const sel = res.breakdown[state.selectedBreakdownIndex];
        hintEl.innerHTML = `
          <span>✓ 内訳を選択中: <strong>${escapeHtml(sel.label)}</strong> (${(sel.prob * 100).toFixed(2)}%)</span>
          <button type="button" id="clear-breakdown-sel-btn" class="btn-inline-clear">選択解除</button>
        `;
        $('clear-breakdown-sel-btn').addEventListener('click', () => {
          state.selectedBreakdownIndex = null;
          state.customLabelTouched = false;
          $('record-label-input').value = res.defaultLabel;
          renderBreakdownRows();
          updateRecordDockUI();
        });
      } else {
        hintEl.innerHTML = `<span>下の内訳をタップすると、その確率を記録対象に選択できます</span>`;
      }
    }

    subWrap.innerHTML = res.breakdown.map((b, idx) => {
      const bp = Math.max(0, Math.min(100, b.prob * 100));
      const isSelected = state.selectedBreakdownIndex === idx;
      return `
        <button type="button" class="breakdown-row${isSelected ? ' selected' : ''}" data-bidx="${idx}" aria-pressed="${isSelected ? 'true' : 'false'}">
          <span class="breakdown-label">${isSelected ? '✓ ' : ''}${escapeHtml(b.label)}</span>
          <div class="breakdown-bar-wrap">
            <div class="breakdown-bar-bg">
              <div class="breakdown-bar-fg" style="width: ${bp.toFixed(1)}%;"></div>
            </div>
            <span class="breakdown-val tabular">${bp.toFixed(2)}%</span>
          </div>
        </button>
      `;
    }).join('');

    subWrap.querySelectorAll('.breakdown-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.bidx);
        if (state.selectedBreakdownIndex === idx) {
          state.selectedBreakdownIndex = null;
          state.customLabelTouched = false;
          $('record-label-input').value = res.defaultLabel;
        } else {
          state.selectedBreakdownIndex = idx;
          state.customLabelTouched = true;
          $('record-label-input').value = res.breakdown[idx].label;
        }
        renderBreakdownRows();
        updateRecordDockUI();
      });
    });
  }

  function recalcAndRender(updateLabelIfUntouched) {
    if (updateLabelIfUntouched) {
      state.selectedBreakdownIndex = null;
    }
    const cat = state.activeCategory;
    const res = window.ProbEngine.evaluate(cat, state.configs[cat]);
    state.currentCalc = res;

    $('result-event-caption').textContent = res.caption;
    $('result-formula-note').textContent = res.note;
    $('result-primary-pct').textContent = `${(res.prob * 100).toFixed(2)}%`;
    $('result-complement-pct').textContent = `${(res.complement * 100).toFixed(2)}%`;
    $('result-odds-text').textContent = res.oddsText;
    $('result-fraction-text').textContent = res.fractionText;

    const bar = $('result-prob-bar');
    const pctWidth = Math.max(0, Math.min(100, res.prob * 100));
    bar.style.width = `${pctWidth}%`;
    if (res.prob >= 0.7) bar.style.backgroundColor = 'var(--luck-good)';
    else if (res.prob >= 0.35) bar.style.backgroundColor = 'var(--luck-neutral)';
    else bar.style.backgroundColor = 'var(--accent-primary)';

    renderBreakdownRows();

    if (updateLabelIfUntouched && !state.customLabelTouched) {
      $('record-label-input').value = res.defaultLabel;
    }

    updateRecordDockUI();
  }

  function updateRecordDockUI() {
    const target = getActiveRecordTarget();
    const p = target.prob;
    $('record-prob-preview').textContent = `対象確率: ${(p * 100).toFixed(2)}%${target.isBreakdown ? ' (内訳選択中)' : ''}`;

    const selfBtn = $('actor-self-btn');
    const oppBtn = $('actor-opp-btn');
    if (state.actor === 'self') {
      selfBtn.classList.add('active', 'active-self');
      oppBtn.classList.remove('active', 'active-opp');

      const gain = 1 - p;
      const loss = -p;
      $('record-fav-main-text').textContent = '✓ 成功・発生した（+運）';
      $('record-fav-sub-text').textContent = `期待差分 +${gain.toFixed(2)} / 自分に有利`;
      $('record-unfav-main-text').textContent = '✕ 失敗・不発だった（-運）';
      $('record-unfav-sub-text').textContent = `期待差分 ${loss.toFixed(2)} / 自分に不利`;
    } else {
      oppBtn.classList.add('active', 'active-opp');
      selfBtn.classList.remove('active', 'active-self');

      // Opponent event with probability p: player avoiding it has favorable prob (1 - p).
      // Avoiding gives +p gain over expected (1 - p); getting hit gives -(1 - p).
      const avoidGain = p;
      const hitLoss = -(1 - p);
      $('record-fav-main-text').textContent = '🛡 回避・相手が不発（+運）';
      $('record-fav-sub-text').textContent = `期待差分 +${avoidGain.toFixed(2)} / 被弾回避`;
      $('record-unfav-main-text').textContent = '⚡ 被弾・相手が通した（-運）';
      $('record-unfav-sub-text').textContent = `期待差分 ${hitLoss.toFixed(2)} / 相手上振れ`;
    }
  }

  /* ------------------------------------------------------------------------
     Record Event & Live Luck Diagnosis Rendering
     ------------------------------------------------------------------------ */
  function recordCurrentEvent(outcomeType) {
    if (!state.currentCalc) return;
    const target = getActiveRecordTarget();
    const turnVal = Math.max(1, parseInt($('record-turn-input').value, 10) || 1);
    const labelVal = ($('record-label-input').value || '').trim() || target.label;

    const newEv = {
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      turn: turnVal,
      actor: state.actor,
      label: labelVal,
      rawProb: target.prob,
      outcome: outcomeType // 'favorable' | 'unfavorable'
    };

    state.activeEvents.push(newEv);
    window.PokeStorage.saveActiveEvents(state.activeEvents);
    renderLuckAndTimeline();

    const msgPrefix = outcomeType === 'favorable' ? '好転(+運)を記録:' : '悪化(-運)を記録:';
    showToast(`${msgPrefix} T${turnVal} ${labelVal}`);
  }

  function renderLuckAndTimeline() {
    const analysis = window.LuckEngine.analyzeEvents(state.activeEvents);
    const devStr = analysis.deviation.toFixed(1);

    // Header badge & counts
    $('header-deviation-val').textContent = devStr;
    const hTag = $('header-rank-tag');
    hTag.textContent = analysis.rank.title;
    hTag.className = 'pill-rank' + (analysis.rank.tone === 'good' ? ' is-good' : analysis.rank.tone === 'bad' ? ' is-bad' : '');

    $('current-event-count').textContent = String(analysis.count);
    $('mob-event-count').textContent = String(analysis.count);
    $('save-match-btn').disabled = analysis.count === 0;

    // Main luck box
    $('luck-deviation-big').textContent = devStr;
    const badge = $('luck-rank-badge');
    badge.textContent = analysis.rank.title;
    badge.className = 'luck-rank-badge' + (analysis.rank.tone === 'good' ? ' rank-good' : analysis.rank.tone === 'bad' ? ' rank-bad' : '');

    // Diverging gauge from 20..80 (50 = 50% center)
    const fill = $('deviation-fill-bar');
    const clampedDev = Math.max(20, Math.min(80, analysis.deviation));
    const pctPos = ((clampedDev - 20) / 60) * 100;
    if (clampedDev >= 50) {
      fill.style.left = '50%';
      fill.style.width = `${(pctPos - 50).toFixed(2)}%`;
      fill.style.backgroundColor = 'var(--luck-good)';
    } else {
      fill.style.left = `${pctPos.toFixed(2)}%`;
      fill.style.width = `${(50 - pctPos).toFixed(2)}%`;
      fill.style.backgroundColor = 'var(--luck-bad)';
    }

    $('luck-verdict-comment').textContent = analysis.detailedComment;
    $('kpi-exp-actual').textContent = `${analysis.actualFav} / ${analysis.expectedFav.toFixed(2)}`;
    $('kpi-percentile').textContent = analysis.percentileLabel;
    $('kpi-self-luck').textContent = analysis.selfDeviation.toFixed(1);
    $('kpi-opp-luck').textContent = analysis.oppDeviation.toFixed(1);

    // Turning point highlight
    const tpBox = $('turning-point-box');
    if (analysis.turningPoint && analysis.count > 0) {
      tpBox.classList.remove('hidden');
      const tp = analysis.turningPoint;
      const sign = tp.delta >= 0 ? '+' : '';
      $('turning-point-text').textContent = `最大要因: T${tp.turn} ${tp.label}`;
      $('turning-point-impact').textContent = `${tp.x === 1 ? '好転' : '不運'} (差分 ${sign}${tp.delta.toFixed(2)})`;
      $('turning-point-impact').style.color = tp.x === 1 ? 'var(--luck-good)' : 'var(--luck-bad)';
    } else {
      tpBox.classList.add('hidden');
    }

    // Timeline list
    const listWrap = $('current-events-list');
    if (analysis.count === 0) {
      listWrap.innerHTML = `
        <div class="empty-state">
          まだ事象が記録されていません。<br />左のパネルで確率を計算して結果ボタンを押すか、上の「サンプル試算」をお試しください。
        </div>
      `;
      return;
    }

    listWrap.innerHTML = analysis.normalizedEvents.map((ev, idx) => {
      const isSelf = ev.actor !== 'opponent';
      const rawPct = (ev.rawProb * 100).toFixed(1);
      const sign = ev.delta >= 0 ? '+' : '';
      let outcomeText = '';
      if (isSelf) {
        outcomeText = ev.x === 1 ? `成功 (${sign}${ev.delta.toFixed(2)})` : `失敗 (${sign}${ev.delta.toFixed(2)})`;
      } else {
        outcomeText = ev.x === 1 ? `回避 (${sign}${ev.delta.toFixed(2)})` : `被弾 (${sign}${ev.delta.toFixed(2)})`;
      }

      return `
        <div class="event-row">
          <span class="turn-badge tabular">T${ev.turn}</span>
          <div class="event-name-wrap">
            <div class="event-title-line">
              <span class="actor-tag ${isSelf ? 'actor-self' : 'actor-opp'}">${isSelf ? '自分' : '相手'}</span>
              <span>${escapeHtml(ev.label)}</span>
            </div>
            <div class="event-sub-line tabular">発生確率 ${rawPct}% | 好転期待 ${(ev.pFav * 100).toFixed(1)}%</div>
          </div>
          <span class="outcome-pill tabular ${ev.x === 1 ? 'outcome-good' : 'outcome-bad'}">${outcomeText}</span>
          <button type="button" id="del-ev-${idx}" class="btn-icon-del" data-del-idx="${idx}" title="この記録を削除" aria-label="削除">✕</button>
        </div>
      `;
    }).join('');

    listWrap.querySelectorAll('button[data-del-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delIdx);
        state.activeEvents.splice(idx, 1);
        window.PokeStorage.saveActiveEvents(state.activeEvents);
        renderLuckAndTimeline();
      });
    });
  }

  /* ------------------------------------------------------------------------
     Saved Matches History & Career Luck Aggregation
     ------------------------------------------------------------------------ */
  function saveCurrentMatch() {
    if (state.activeEvents.length === 0) return;
    const analysis = window.LuckEngine.analyzeEvents(state.activeEvents);
    const titleRaw = ($('match-title-input').value || '').trim();
    const now = new Date();
    const dateLabel = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const matchRecord = {
      id: `match_${Date.now()}`,
      title: titleRaw || `対戦記録 (${dateLabel})`,
      createdAt: dateLabel,
      result: $('match-outcome-select').value || 'WIN',
      deviation: Number(analysis.deviation.toFixed(1)),
      rankTitle: analysis.rank.title,
      rankTone: analysis.rank.tone,
      percentileLabel: analysis.percentileLabel,
      expectedFav: Number(analysis.expectedFav.toFixed(2)),
      actualFav: analysis.actualFav,
      events: JSON.parse(JSON.stringify(state.activeEvents))
    };

    state.savedMatches = window.PokeStorage.addMatchToHistory(matchRecord);
    state.activeEvents = [];
    window.PokeStorage.saveActiveEvents([]);
    $('match-title-input').value = '';
    $('record-turn-input').value = '1';

    renderLuckAndTimeline();
    renderSavedHistory();
    switchRightSubtab('history');
    if (window.innerWidth < 1024) {
      applyMobileTab('history');
    }
    showToast('試合結果と運診断を履歴に保存しました');
  }

  function renderSavedHistory() {
    const matches = state.savedMatches;
    $('saved-match-count').textContent = String(matches.length);
    $('mob-history-count').textContent = String(matches.length);

    // Aggregate all events across all saved matches
    const allEvents = [];
    let wins = 0;
    let losses = 0;
    let draws = 0;
    let unluckyWins = 0;
    let unluckyTotal = 0;

    matches.forEach((m) => {
      if (m.result === 'WIN') wins++;
      else if (m.result === 'LOSE') losses++;
      else draws++;

      if (m.deviation <= 45) {
        unluckyTotal++;
        if (m.result === 'WIN') unluckyWins++;
      }
      if (Array.isArray(m.events)) {
        allEvents.push(...m.events);
      }
    });

    const careerAnalysis = window.LuckEngine.analyzeEvents(allEvents);
    $('career-deviation-val').textContent = matches.length ? careerAnalysis.deviation.toFixed(1) : '50.0';
    $('career-record-text').textContent = `${wins}勝 ${losses}敗${draws ? ` ${draws}分` : ''} (${allEvents.length}事象)`;

    if (matches.length === 0) {
      $('career-insight-text').textContent = '試合結果を保存すると、長期的な上振れ・下振れ傾向と勝率の関係を自動集計します。';
    } else {
      const winRate = wins + losses > 0 ? ((wins / (wins + losses)) * 100).toFixed(1) : '0.0';
      let extra = `通算勝率 ${winRate}% / 通算判定 ${careerAnalysis.rank.title} (${careerAnalysis.percentileLabel})。`;
      if (unluckyTotal > 0) {
        extra += ` 下振れ試合(偏差値45以下)での踏ん張り勝率: ${unluckyWins}/${unluckyTotal}勝。`;
      }
      $('career-insight-text').textContent = extra;
    }

    const listEl = $('saved-matches-list');
    if (matches.length === 0) {
      listEl.innerHTML = `<div class="empty-state">保存された試合履歴はまだありません。</div>`;
      return;
    }

    listEl.innerHTML = matches.map((m, idx) => `
      <div class="saved-match-item">
        <div class="saved-match-top">
          <div style="min-width: 0;">
            <span class="result-tag result-${escapeHtml(m.result)}">${escapeHtml(m.result)}</span>
            <strong style="margin-left: 0.4rem; font-size: 0.86rem;">${escapeHtml(m.title)}</strong>
          </div>
          <span class="field-hint tabular">${escapeHtml(m.createdAt)}</span>
        </div>
        <div class="result-meta-row" style="font-size: 0.77rem;">
          <span>運偏差値: <strong class="tabular">${Number(m.deviation).toFixed(1)}</strong> (${escapeHtml(m.rankTitle)})</span>
          <span>好転: <strong class="tabular">${m.actualFav} / ${m.expectedFav}</strong> (${escapeHtml(m.percentileLabel)})</span>
          <span>記録数: <strong class="tabular">${(m.events || []).length}件</strong></span>
        </div>
        <div style="display: flex; gap: 0.45rem; justify-content: flex-end;">
          <button type="button" id="reload-match-${idx}" class="btn-ghost" data-reload-id="${escapeHtml(m.id)}">ログを再表示</button>
          <button type="button" id="delete-match-${idx}" class="btn-ghost" data-delete-id="${escapeHtml(m.id)}">削除</button>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('button[data-reload-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = state.savedMatches.find((x) => x.id === btn.dataset.reloadId);
        if (!target) return;
        state.activeEvents = JSON.parse(JSON.stringify(target.events || []));
        window.PokeStorage.saveActiveEvents(state.activeEvents);
        $('match-title-input').value = target.title;
        $('match-outcome-select').value = target.result || 'WIN';
        renderLuckAndTimeline();
        switchRightSubtab('current');
        if (window.innerWidth < 1024) applyMobileTab('luck');
        showToast(`「${target.title}」のログを読み込みました`);
      });
    });

    listEl.querySelectorAll('button[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.savedMatches = window.PokeStorage.deleteMatchFromHistory(btn.dataset.deleteId);
        renderSavedHistory();
        showToast('履歴から1件削除しました');
      });
    });
  }

  /* ------------------------------------------------------------------------
     Navigation, Tabs & Responsive Layout Sync
     ------------------------------------------------------------------------ */
  function updateCategoryTabsUI() {
    document.querySelectorAll('.cat-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cat === state.activeCategory);
    });
  }

  function switchRightSubtab(tab) {
    state.rightTab = tab;
    $('subtab-current-btn').classList.toggle('active', tab === 'current');
    $('subtab-history-btn').classList.toggle('active', tab === 'history');
    $('view-current-match').classList.toggle('hidden', tab !== 'current');
    $('view-saved-history').classList.toggle('hidden', tab !== 'history');
  }

  function applyMobileTab(mobTab) {
    state.mobileTab = mobTab;
    document.querySelectorAll('.mob-nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mobtab === mobTab);
    });

    const isMobile = window.innerWidth < 1024;
    const calcPane = $('pane-calculator');
    const rightPane = $('pane-right');

    if (!isMobile) {
      calcPane.classList.remove('mobile-hidden');
      rightPane.classList.remove('mobile-hidden');
      return;
    }

    if (mobTab === 'calc') {
      calcPane.classList.remove('mobile-hidden');
      rightPane.classList.add('mobile-hidden');
    } else if (mobTab === 'luck') {
      calcPane.classList.add('mobile-hidden');
      rightPane.classList.remove('mobile-hidden');
      switchRightSubtab('current');
    } else {
      calcPane.classList.add('mobile-hidden');
      rightPane.classList.remove('mobile-hidden');
      switchRightSubtab('history');
    }
  }

  /* ------------------------------------------------------------------------
     JSON Export / Import & Sample Match Loader
     ------------------------------------------------------------------------ */
  function exportHistoryJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'ポケ運アナライザー',
      activeEvents: state.activeEvents,
      savedMatches: state.savedMatches
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `poke-luck-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('JSONバックアップを保存しました');
  }

  function importHistoryJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.savedMatches)) {
          state.savedMatches = parsed.savedMatches;
          window.PokeStorage.saveHistory(state.savedMatches);
        }
        if (Array.isArray(parsed.activeEvents)) {
          state.activeEvents = parsed.activeEvents;
          window.PokeStorage.saveActiveEvents(state.activeEvents);
        }
        renderLuckAndTimeline();
        renderSavedHistory();
        showToast('JSONバックアップを読み込みました');
      } catch (_) {
        showToast('JSONファイルの形式が正しくありません');
      }
    };
    reader.readAsText(file);
  }

  /* ------------------------------------------------------------------------
     Bootstrap Event Listeners
     ------------------------------------------------------------------------ */
  function init() {
    applyTheme(window.PokeStorage.loadTheme());
    state.activeEvents = window.PokeStorage.loadActiveEvents();
    state.savedMatches = window.PokeStorage.loadHistory();

    renderQuickPresets();
    renderCategoryForm();
    recalcAndRender(true);
    renderLuckAndTimeline();
    renderSavedHistory();
    applyMobileTab('calc');

    // Theme toggle
    $('theme-toggle-btn').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });

    // Header pill jumps to Luck Diagnosis view
    $('header-luck-summary-btn').addEventListener('click', () => {
      switchRightSubtab('current');
      if (window.innerWidth < 1024) applyMobileTab('luck');
    });

    // Demo sample match button
    $('load-demo-btn').addEventListener('click', () => {
      state.activeEvents = window.PokeData.DEMO_MATCH_EVENTS.map((ev, i) => ({
        ...ev,
        id: `demo_${Date.now()}_${i}`
      }));
      window.PokeStorage.saveActiveEvents(state.activeEvents);
      $('match-title-input').value = 'ランクマ サンプル対戦 (vs パオジアン・カイリュー)';
      $('match-outcome-select').value = 'LOSE';
      $('record-turn-input').value = '7';
      renderLuckAndTimeline();
      switchRightSubtab('current');
      if (window.innerWidth < 1024) applyMobileTab('luck');
      showToast('実戦サンプル8ターンの判定ログを読み込みました');
    });

    // Category tabs
    document.querySelectorAll('.cat-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeCategory = btn.dataset.cat;
        state.customLabelTouched = false;
        updateCategoryTabsUI();
        renderCategoryForm();
        recalcAndRender(true);
      });
    });

    // Custom label edit tracking
    $('record-label-input').addEventListener('input', () => {
      state.customLabelTouched = true;
    });

    // Actor perspective buttons
    $('actor-self-btn').addEventListener('click', () => {
      state.actor = 'self';
      updateRecordDockUI();
    });
    $('actor-opp-btn').addEventListener('click', () => {
      state.actor = 'opponent';
      updateRecordDockUI();
    });

    // Record favorable / unfavorable outcome buttons
    $('record-favorable-btn').addEventListener('click', () => recordCurrentEvent('favorable'));
    $('record-unfavorable-btn').addEventListener('click', () => recordCurrentEvent('unfavorable'));

    // Undo & Clear current match events
    $('undo-event-btn').addEventListener('click', () => {
      if (state.activeEvents.length === 0) return;
      state.activeEvents.pop();
      window.PokeStorage.saveActiveEvents(state.activeEvents);
      renderLuckAndTimeline();
      showToast('直前の記録を1件取り消しました');
    });

    $('clear-events-btn').addEventListener('click', () => {
      if (state.activeEvents.length === 0) return;
      state.activeEvents = [];
      window.PokeStorage.saveActiveEvents([]);
      $('record-turn-input').value = '1';
      renderLuckAndTimeline();
      showToast('現在の試合ログをリセットしました');
    });

    // Save match
    $('save-match-btn').addEventListener('click', saveCurrentMatch);

    // Right column subtabs
    $('subtab-current-btn').addEventListener('click', () => switchRightSubtab('current'));
    $('subtab-history-btn').addEventListener('click', () => switchRightSubtab('history'));

    // JSON Export / Import / Clear History
    $('export-json-btn').addEventListener('click', exportHistoryJson);
    $('import-json-input').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        importHistoryJson(e.target.files[0]);
        e.target.value = '';
      }
    });
    $('clear-history-btn').addEventListener('click', () => {
      if (state.savedMatches.length === 0) return;
      state.savedMatches = window.PokeStorage.clearAllHistory();
      renderSavedHistory();
      showToast('保存履歴をすべて削除しました');
    });

    // Mobile bottom navigation
    document.querySelectorAll('.mob-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => applyMobileTab(btn.dataset.mobtab));
    });

    // AI Natural Language Parser
    function handleAIParseInput(textVal) {
      const fb = $('ai-parse-feedback');
      if (!window.PokeAIParser) return;
      const parsed = window.PokeAIParser.parse(textVal);
      if (!parsed) {
        if (fb) {
          fb.classList.add('hidden');
          fb.innerHTML = '';
        }
        return;
      }
      if (!parsed.ok) {
        if (fb) {
          fb.classList.remove('hidden', 'is-ok');
          fb.classList.add('is-err');
          fb.innerHTML = `<span>${escapeHtml(parsed.error)}</span>`;
        }
        return;
      }

      state.activeCategory = parsed.category;
      state.configs[parsed.category] = {
        ...state.configs[parsed.category],
        ...parsed.configPatch
      };
      state.actor = parsed.actor;
      state.customLabelTouched = true;
      state.selectedBreakdownIndex = null;

      updateCategoryTabsUI();
      renderCategoryForm();
      recalcAndRender(false);
      $('record-label-input').value = parsed.label;
      updateRecordDockUI();

      const probPct = state.currentCalc ? (state.currentCalc.prob * 100).toFixed(2) : '0.00';
      const actorStr = parsed.actor === 'opponent' ? '相手の事象' : '自分の事象';
      const outcomeStr = parsed.outcome === 'favorable' ? '+運 (好転)' : '-運 (悪化)';
      const rankInfo = (parsed.accStage !== 0 || parsed.evaStage !== 0)
        ? ` | 命中${parsed.accStage >= 0 ? '+' : ''}${parsed.accStage} / 回避${parsed.evaStage >= 0 ? '+' : ''}${parsed.evaStage}`
        : '';

      if (fb) {
        fb.classList.remove('hidden', 'is-err');
        fb.classList.add('is-ok');
        fb.innerHTML = `
          <div class="ai-fb-main">
            <strong>🤖 AI解析結果:</strong> ${escapeHtml(parsed.detectedName)} → <strong class="tabular">${probPct}%</strong>（${actorStr} / ${outcomeStr}${rankInfo}）
            <div class="ai-fb-reason">${escapeHtml(parsed.reason)}</div>
          </div>
          <button type="button" id="ai-quick-record-btn" class="btn-ai-record ${parsed.outcome === 'favorable' ? 'is-fav' : 'is-unfav'}">
            このまま記録 (${outcomeStr})
          </button>
        `;
        $('ai-quick-record-btn').addEventListener('click', () => {
          recordCurrentEvent(parsed.outcome);
        });
      }
      showToast(`AI解析完了: ${parsed.detectedName} (${probPct}%)`);
    }

    const aiInput = $('ai-nl-input');
    const aiBtn = $('ai-nl-submit-btn');
    if (aiBtn && aiInput) {
      aiBtn.addEventListener('click', () => handleAIParseInput(aiInput.value));
      aiInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleAIParseInput(aiInput.value);
        }
      });
    }
    document.querySelectorAll('.ai-ex-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (aiInput) aiInput.value = chip.dataset.aiEx;
        handleAIParseInput(chip.dataset.aiEx);
      });
    });

    window.addEventListener('resize', () => applyMobileTab(state.mobileTab));
  }

  document.addEventListener('DOMContentLoaded', init);
})();
