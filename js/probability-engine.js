/* ==========================================================================
   ポケモンバトル全確率計算エンジン (Probability Engine)
   ========================================================================== */

window.ProbEngine = (function () {
  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function nCr(n, r) {
    if (r < 0 || r > n) return 0;
    if (r === 0 || r === n) return 1;
    let k = Math.min(r, n - r);
    let res = 1;
    for (let i = 1; i <= k; i++) {
      res = (res * (n - k + i)) / i;
    }
    return res;
  }

  function binomialPMF(n, k, p) {
    if (p <= 0) return k === 0 ? 1 : 0;
    if (p >= 1) return k === n ? 1 : 0;
    return nCr(n, k) * Math.pow(p, k) * Math.pow(1 - p, n - k);
  }

  function binomialAtLeast(n, minK, p) {
    let sum = 0;
    for (let k = minK; k <= n; k++) {
      sum += binomialPMF(n, k, p);
    }
    return clamp(sum, 0, 1);
  }

  function accuracyStageMultiplier(netStage) {
    const s = clamp(Math.round(netStage), -6, 6);
    if (s >= 0) return (3 + s) / 3;
    return 3 / (3 - s);
  }

  // Approximate clean fraction for intuition (e.g. 1/24, 4/5, 27/100)
  function approximateFraction(p) {
    if (p <= 0) return '0 / 1';
    if (p >= 1) return '1 / 1';
    let bestNum = 1;
    let bestDen = 1;
    let minErr = Infinity;
    const candidateDens = [2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20, 24, 25, 27, 32, 48, 50, 64, 81, 100, 256];
    for (const d of candidateDens) {
      const n = Math.round(p * d);
      if (n <= 0 || n >= d) continue;
      const err = Math.abs(p - n / d);
      if (err < minErr - 1e-7) {
        minErr = err;
        bestNum = n;
        bestDen = d;
      }
    }
    if (minErr > 0.006) {
      return `${(p * 100).toFixed(1)} / 100`;
    }
    return `${bestNum} / ${bestDen}`;
  }

  function formatOdds(p) {
    if (p <= 0) return '発生なし (0%)';
    if (p >= 1) return '確定発生 (100%)';
    const inv = 1 / p;
    return `約 ${inv < 10 ? inv.toFixed(2) : inv.toFixed(1)}回に1回`;
  }

  /* ------------------------------------------------------------------------
     1. 命中・回避・一撃必殺 (Accuracy, Evasion & OHKO)
     ------------------------------------------------------------------------ */
  function calcAccuracy(cfg) {
    const trials = clamp(parseInt(cfg.trials, 10) || 1, 1, 12);

    if (cfg.mode === 'ohko') {
      const userLv = clamp(parseInt(cfg.userLv, 10) || 50, 1, 100);
      const targetLv = clamp(parseInt(cfg.targetLv, 10) || 50, 1, 100);
      const baseOhko = cfg.ohkoType === 'non_ice_sheer_cold' ? 20 : 30;
      let singleProb = 0;
      let note = '';
      if (userLv < targetLv) {
        singleProb = 0;
        note = `自分Lv(${userLv}) < 相手Lv(${targetLv}) のため一撃必殺は無効 (0%)`;
      } else {
        const pct = clamp(baseOhko + (userLv - targetLv), 0, 100);
        singleProb = pct / 100;
        note = `${ cfg.ohkoType === 'non_ice_sheer_cold' ? '絶対零度(氷以外:基本20%)' : '一撃必殺(基本30%)' } + Lv差(${userLv - targetLv})`;
      }
      const atLeastOnce = 1 - Math.pow(1 - singleProb, trials);
      const primary = trials === 1 ? singleProb : atLeastOnce;

      const breakdown = [];
      for (let t = 1; t <= Math.max(trials, 4); t++) {
        breakdown.push({
          label: `${t}回試行で少なくとも1回命中`,
          prob: 1 - Math.pow(1 - singleProb, t)
        });
      }

      return {
        prob: primary,
        caption: trials === 1 ? '一撃必殺技が命中する確率' : `${trials}回撃って1回以上一撃必殺が当たる確率`,
        note,
        defaultLabel: trials === 1
          ? `${cfg.ohkoType === 'non_ice_sheer_cold' ? '絶対零度(非氷)' : '一撃必殺技'} 命中判定`
          : `一撃必殺 ${trials}回中1回以上命中判定`,
        breakdown
      };
    }

    // Normal Accuracy
    const baseAcc = clamp(parseFloat(cfg.baseAcc) || 100, 1, 100);
    const accStage = clamp(parseInt(cfg.accStage, 10) || 0, -6, 6);
    const evaStage = clamp(parseInt(cfg.evaStage, 10) || 0, -6, 6);
    const netStage = clamp(accStage - evaStage, -6, 6);
    const stageMult = accuracyStageMultiplier(netStage);

    let modMult = 1.0;
    const modNames = [];
    const mods = cfg.mods || [];
    if (mods.includes('wide_lens')) { modMult *= 1.1; modNames.push('広角×1.1'); }
    if (mods.includes('zoom_lens')) { modMult *= 1.2; modNames.push('フォーカス×1.2'); }
    if (mods.includes('compound_eyes')) { modMult *= 1.3; modNames.push('複眼×1.3'); }
    if (mods.includes('victory_star')) { modMult *= 1.1; modNames.push('勝利の星×1.1'); }
    if (mods.includes('gravity')) { modMult *= 5 / 3; modNames.push('重力×1.67'); }
    if (mods.includes('hustle')) { modMult *= 0.8; modNames.push('はりきり×0.8'); }
    if (mods.includes('bright_powder')) { modMult *= 0.9; modNames.push('光の粉×0.9'); }
    if (mods.includes('sand_snow_veil')) { modMult *= 0.8; modNames.push('砂/雪隠れ×0.8'); }
    if (mods.includes('tangled_feet')) { modMult *= 0.5; modNames.push('ちどりあし×0.5'); }

    const singleProb = clamp((baseAcc / 100) * stageMult * modMult, 0, 1);
    const minHits = clamp(parseInt(cfg.minHits, 10) || trials, 1, trials);
    const primary = trials === 1 ? singleProb : binomialAtLeast(trials, minHits, singleProb);

    const breakdown = [];
    if (trials === 1) {
      for (let n = 2; n <= 5; n++) {
        breakdown.push({
          label: `${n}回連続で全て命中する確率`,
          prob: Math.pow(singleProb, n)
        });
      }
    } else {
      for (let k = trials; k >= 0; k--) {
        breakdown.push({
          label: `${trials}回中 ちょうど${k}回命中`,
          prob: binomialPMF(trials, k, singleProb)
        });
      }
    }

    const stageText = netStage === 0 ? 'ランク±0' : `実質ランク${netStage > 0 ? '+' + netStage : netStage}(×${stageMult.toFixed(2)})`;
    return {
      prob: primary,
      caption: trials === 1 ? '技が命中する確率' : `${trials}回中 ${minHits}回以上命中する確率`,
      note: `基本命中 ${baseAcc}% | ${stageText}${modNames.length ? ' | ' + modNames.join('・') : ''} (単発 ${(singleProb * 100).toFixed(2)}%)`,
      defaultLabel: trials === 1 ? `命中${baseAcc}%技 命中判定` : `命中${baseAcc}%技 (${trials}回中${minHits}回以上)`,
      breakdown
    };
  }

  /* ------------------------------------------------------------------------
     2. 急所 (Critical Hit)
     ------------------------------------------------------------------------ */
  function calcCrit(cfg) {
    const hits = clamp(parseInt(cfg.hits, 10) || 1, 1, 10);
    if (cfg.shellArmor) {
      return {
        prob: 0,
        caption: '急所に当たる確率（カブトアーマー/シェルアーマー）',
        note: '相手の特性により急所無効 (0%)',
        defaultLabel: '急所判定 (特性により無効)',
        breakdown: []
      };
    }

    const stage = clamp(parseInt(cfg.stage, 10) || 0, 0, 3);
    const isGen6Plus = cfg.genMode !== 'gen2to5';
    let singleCrit = 0;
    if (stage === 0) singleCrit = isGen6Plus ? 1 / 24 : 1 / 16;
    else if (stage === 1) singleCrit = 1 / 8;
    else if (stage === 2) singleCrit = 1 / 2;
    else singleCrit = 1.0;

    const atLeastOne = 1 - Math.pow(1 - singleCrit, hits);
    const breakdown = [];
    if (hits > 1) {
      for (let k = 0; k <= Math.min(hits, 5); k++) {
        breakdown.push({
          label: `${hits}回ヒット中 ちょうど${k}回急所`,
          prob: binomialPMF(hits, k, singleCrit)
        });
      }
    } else {
      [2, 3, 5, 10].forEach((n) => {
        breakdown.push({
          label: `${n}回被弾/攻撃して1回以上急所を引く`,
          prob: 1 - Math.pow(1 - singleCrit, n)
        });
      });
    }

    const stageLabels = [
      isGen6Plus ? 'ランク0 (1/24 = 4.17%)' : 'ランク0 [旧世代] (1/16 = 6.25%)',
      'ランク+1 (1/8 = 12.5%)',
      'ランク+2 (1/2 = 50.0%)',
      'ランク+3以上 (確定急所 100%)'
    ];

    return {
      prob: atLeastOne,
      caption: hits === 1 ? '急所に当たる確率' : `${hits}回ヒット中 1回以上急所に当たる確率`,
      note: `${stageLabels[stage]} | 試行ヒット数 ${hits}回`,
      defaultLabel: hits === 1 ? `急所判定 (${stageLabels[stage].split(' ')[0]})` : `${hits}連撃での急所発生判定`,
      breakdown
    };
  }

  /* ------------------------------------------------------------------------
     3. 追加効果・ひるみ (Secondary Effects & Flinch)
     ------------------------------------------------------------------------ */
  function calcSecondary(cfg) {
    const baseMoveAcc = clamp(parseFloat(cfg.moveAcc) || 100, 1, 100);
    const accStage = clamp(parseInt(cfg.accStage, 10) || 0, -6, 6);
    const evaStage = clamp(parseInt(cfg.evaStage, 10) || 0, -6, 6);
    const netStage = clamp(accStage - evaStage, -6, 6);
    const stageMult = accuracyStageMultiplier(netStage);
    const moveAcc = clamp((baseMoveAcc / 100) * stageMult, 0, 1);

    let rawEffect = clamp(parseFloat(cfg.effectRate) || 0, 0, 100) / 100;

    if (cfg.blocked) {
      rawEffect = 0;
    } else {
      if (cfg.sereneGrace) rawEffect = clamp(rawEffect * 2, 0, 1);
      if (cfg.kingsRock && rawEffect === 0) rawEffect = 0.10;
      else if (cfg.kingsRock && rawEffect > 0) rawEffect = 1 - (1 - rawEffect) * 0.9;
    }

    const hitAndEffect = moveAcc * rawEffect;
    const hitNoEffect = moveAcc * (1 - rawEffect);
    const missProb = 1 - moveAcc;
    const stageText = netStage === 0 ? '' : ` (ランク補正${netStage > 0 ? '+' : ''}${netStage})`;

    if (cfg.doubleSpread) {
      // Double battle spread move hitting 2 targets independently
      const bothEffect = hitAndEffect * hitAndEffect;
      const atLeastOneEffect = 1 - Math.pow(1 - hitAndEffect, 2);
      const bothHit = moveAcc * moveAcc;

      return {
        prob: atLeastOneEffect,
        caption: 'ダブル範囲技で少なくとも1体に追加効果(怯み等)が出る確率',
        note: `1体あたり実質発生率 ${(hitAndEffect * 100).toFixed(2)}% (実効命中${(moveAcc * 100).toFixed(1)}%${stageText} × 効果${(rawEffect * 100).toFixed(0)}%)`,
        defaultLabel: '範囲技(2体) 追加効果/怯み判定',
        breakdown: [
          { label: '2体とも追加効果(両方怯み等)', prob: bothEffect },
          { label: '少なくとも1体に追加効果発生', prob: atLeastOneEffect },
          { label: '2体とも技が命中する確率', prob: bothHit },
          { label: '2体とも追加効果が発生しない', prob: Math.pow(1 - hitAndEffect, 2) }
        ]
      };
    }

    const primary = cfg.evalBasis === 'on_hit' ? rawEffect : hitAndEffect;
    return {
      prob: primary,
      caption: cfg.evalBasis === 'on_hit'
        ? '命中した前提で追加効果・怯みが発生する確率'
        : '技選択時点で命中かつ追加効果・怯みが発生する確率',
      note: `実効命中 ${(moveAcc * 100).toFixed(1)}%${stageText} × 追加効果率 ${(rawEffect * 100).toFixed(1)}%${cfg.sereneGrace ? ' (てんめぐ補正込)' : ''}${cfg.blocked ? ' (隠密マント/りんぷん無効)' : ''}`,
      defaultLabel: `追加効果/怯み判定 (${(primary * 100).toFixed(1)}%)`,
      breakdown: [
        { label: '命中 かつ 追加効果発生', prob: hitAndEffect },
        { label: '命中 だが 追加効果なし', prob: hitNoEffect },
        { label: '技自体が外れる (Miss)', prob: missProb }
      ]
    };
  }

  /* ------------------------------------------------------------------------
     4. 状態異常・まひるみ・複合行動阻害 (Status & Combined Immobilization)
     ------------------------------------------------------------------------ */
  function calcStatus(cfg) {
    let canActProb = 1.0;
    const activeFactors = [];

    // Sleep check
    if (cfg.sleepMode && cfg.sleepMode !== 'none') {
      let wakeProb = 0;
      if (cfg.sleepMode === 'turn0') { wakeProb = 0; activeFactors.push('眠り初手(起床0%)'); }
      else if (cfg.sleepMode === 'turn1') { wakeProb = 1 / 3; activeFactors.push('眠り1T消費後(起床33.3%)'); }
      else if (cfg.sleepMode === 'turn2') { wakeProb = 1 / 2; activeFactors.push('眠り2T消費後(起床50.0%)'); }
      else if (cfg.sleepMode === 'turn3') { wakeProb = 1.0; activeFactors.push('眠り3T消費後(確定起床100%)'); }
      canActProb *= wakeProb;
    }

    // Freeze check (20% thaw per turn)
    if (cfg.freeze) {
      const thawProb = 0.20;
      canActProb *= thawProb;
      activeFactors.push('こおり(当日解除20%)');
    }

    // Flinch check (applied before moving)
    const flinchP = clamp(parseFloat(cfg.flinchPct) || 0, 0, 100) / 100;
    if (flinchP > 0) {
      canActProb *= (1 - flinchP);
      activeFactors.push(`怯み(${(flinchP * 100).toFixed(1)}%)`);
    }

    // Paralysis (25% full para)
    if (cfg.paralysis) {
      canActProb *= 0.75;
      activeFactors.push('まひ(25%)');
    }

    // Infatuation (50% immobilized)
    if (cfg.infatuation) {
      canActProb *= 0.50;
      activeFactors.push('メロメロ(50%)');
    }

    // Confusion (1/3 Gen 7+, 1/2 Gen 1-6)
    if (cfg.confusion) {
      const selfHit = cfg.confGen === 'gen1to6' ? 0.50 : 1 / 3;
      canActProb *= (1 - selfHit);
      activeFactors.push(`こんらん(${(selfHit * 100).toFixed(1)}%)`);
    }

    const immobilizeProb = clamp(1 - canActProb, 0, 1);
    const showImmobilize = cfg.viewTarget !== 'can_act';
    const primary = showImmobilize ? immobilizeProb : canActProb;

    const breakdown = [
      { label: '行動不能になる (足止め成功)', prob: immobilizeProb },
      { label: 'すべての阻害を突破して行動成功', prob: canActProb }
    ];

    if (cfg.freeze) {
      const ft = clamp(parseInt(cfg.freezeTurns, 10) || 3, 1, 8);
      for (let t = 1; t <= ft; t++) {
        breakdown.push({
          label: `${t}ターン連続で凍り続ける確率`,
          prob: Math.pow(0.8, t)
        });
      }
    } else {
      [2, 3].forEach((t) => {
        breakdown.push({
          label: `${t}ターン連続で行動不能になる確率`,
          prob: Math.pow(immobilizeProb, t)
        });
      });
    }

    const factorStr = activeFactors.length ? activeFactors.join(' + ') : '阻害要素なし';
    return {
      prob: primary,
      caption: showImmobilize ? '行動不能（足止め）になる確率' : '阻害を突破して行動できる確率',
      note: `適用条件: ${factorStr}`,
      defaultLabel: `${factorStr} ${showImmobilize ? '行動不能' : '行動成功'}判定`,
      breakdown
    };
  }

  /* ------------------------------------------------------------------------
     5. 連続技 (Multi-Hit Moves: 2-5 Hit, Triple Axel, Population Bomb)
     ------------------------------------------------------------------------ */
  function calcMultiHit(cfg) {
    const baseAcc = clamp(parseFloat(cfg.baseAcc) || 90, 1, 100) / 100;
    const accStage = clamp(parseInt(cfg.accStage, 10) || 0, -6, 6);
    const evaStage = clamp(parseInt(cfg.evaStage, 10) || 0, -6, 6);
    const netStage = clamp(accStage - evaStage, -6, 6);
    const stageMult = accuracyStageMultiplier(netStage);
    const wideLens = !!cfg.wideLens;
    const pHit = clamp(baseAcc * stageMult * (wideLens ? 1.1 : 1.0), 0, 1);
    const stageNote = netStage === 0 ? '' : `・ランク${netStage > 0 ? '+' : ''}${netStage}`;

    if (cfg.moveType === 'triple_axel') {
      // 3 independent accuracy checks (20 -> 40 -> 60 BP)
      const p0 = 1 - pHit;
      const p1 = pHit * (1 - pHit);
      const p2 = pHit * pHit * (1 - pHit);
      const p3 = Math.pow(pHit, 3);
      const minHits = clamp(parseInt(cfg.minHits, 10) || 3, 1, 3);
      const dist = [p0, p1, p2, p3];
      let targetProb = 0;
      for (let k = minHits; k <= 3; k++) targetProb += dist[k];
      const expBp = 0 * p0 + 20 * p1 + 60 * p2 + 120 * p3;

      return {
        prob: targetProb,
        caption: `トリプルアクセルが ${minHits}回以上ヒットする確率`,
        note: `1段あたり命中 ${(pHit * 100).toFixed(1)}%${wideLens ? '(広角込)' : ''}${stageNote} | 期待合計威力 ${expBp.toFixed(1)} (完走時120)`,
        defaultLabel: `トリプルアクセル ${minHits}発以上命中判定`,
        breakdown: [
          { label: '3発完走 (合計威力 120)', prob: p3 },
          { label: '2発止まり (合計威力 60)', prob: p2 },
          { label: '1発止まり (合計威力 20)', prob: p1 },
          { label: '初段外れ (0発)', prob: p0 }
        ]
      };
    }

    if (cfg.moveType === 'population_bomb') {
      // Up to 10 independent accuracy checks
      const minHits = clamp(parseInt(cfg.minHits, 10) || 10, 1, 10);
      // P(hits >= minHits) for sequential stop-on-miss = pHit^minHits
      const targetProb = Math.pow(pHit, minHits);
      let expHits = 0;
      for (let k = 1; k <= 10; k++) expHits += Math.pow(pHit, k);

      return {
        prob: targetProb,
        caption: `ネズミざんが ${minHits}回以上連続ヒットする確率`,
        note: `1段あたり命中 ${(pHit * 100).toFixed(1)}%${wideLens ? '(広角込)' : ''}${stageNote} | 期待ヒット数 ${expHits.toFixed(2)}回 (期待威力 ${(expHits * 20).toFixed(0)})`,
        defaultLabel: `ネズミざん ${minHits}回以上ヒット判定`,
        breakdown: [
          { label: '10発完走 (威力 200)', prob: Math.pow(pHit, 10) },
          { label: '8発以上ヒット (威力 160+)', prob: Math.pow(pHit, 8) },
          { label: '5発以上ヒット (威力 100+)', prob: Math.pow(pHit, 5) },
          { label: '初段外れ (0発)', prob: 1 - pHit }
        ]
      };
    }

    // Standard 2-5 multi-hit move
    let weights = { 2: 0.35, 3: 0.35, 4: 0.15, 5: 0.15 };
    let itemNote = '通常確率 (35/35/15/15%)';
    if (cfg.itemMode === 'loaded_dice') {
      weights = { 2: 0, 3: 0, 4: 0.50, 5: 0.50 };
      itemNote = 'いかさまダイス (4回50% / 5回50%)';
    } else if (cfg.itemMode === 'skill_link') {
      weights = { 2: 0, 3: 0, 4: 0, 5: 1.0 };
      itemNote = 'スキルリンク (確定5回)';
    }

    const minHits = clamp(parseInt(cfg.minHits, 10) || 4, 2, 5);
    let targetProb = 0;
    let expHits = 0;
    for (let k = 2; k <= 5; k++) {
      const pk = pHit * weights[k];
      expHits += k * pk;
      if (k >= minHits) targetProb += pk;
    }

    return {
      prob: targetProb,
      caption: `連続技が命中して ${minHits}回以上ヒットする確率`,
      note: `技命中 ${(pHit * 100).toFixed(1)}%${stageNote} | ${itemNote} | 期待ヒット数 ${expHits.toFixed(2)}回`,
      defaultLabel: `連続技 ${minHits}回以上ヒット判定`,
      breakdown: [
        { label: '5回ヒット', prob: pHit * weights[5] },
        { label: '4回ヒット', prob: pHit * weights[4] },
        { label: '3回ヒット', prob: pHit * weights[3] },
        { label: '2回ヒット', prob: pHit * weights[2] },
        { label: '技自体が外れる (0回)', prob: 1 - pHit }
      ]
    };
  }

  /* ------------------------------------------------------------------------
     6. 連続まもる・こらえる (Consecutive Protect / Endure)
     ------------------------------------------------------------------------ */
  function calcProtect(cfg) {
    const streak = clamp(parseInt(cfg.streak, 10) || 2, 1, 6);
    const ratio = cfg.genMode === 'gen3to5' ? 0.5 : 1 / 3;
    const conditionalProb = Math.pow(ratio, streak - 1);

    let cumulativeProb = 1.0;
    for (let i = 1; i <= streak; i++) {
      cumulativeProb *= Math.pow(ratio, i - 1);
    }

    const primary = cfg.calcMode === 'cumulative' ? cumulativeProb : conditionalProb;
    const breakdown = [];
    for (let s = 1; s <= 5; s++) {
      breakdown.push({
        label: `${s}回目単体のまもる成功率`,
        prob: Math.pow(ratio, s - 1)
      });
    }

    return {
      prob: primary,
      caption: cfg.calcMode === 'cumulative'
        ? `1回目から${streak}連まもるまで全て連続成功する累積確率`
        : `直前まで成功している状態で ${streak}連まもるが成功する確率`,
      note: `${cfg.genMode === 'gen3to5' ? '旧世代(1/2倍減衰)' : '第6〜9世代仕様 (1/3倍減衰)'} | ${streak}回目単体 ${(conditionalProb * 100).toFixed(2)}%`,
      defaultLabel: `${streak}連まもる 成功判定`,
      breakdown
    };
  }

  /* ------------------------------------------------------------------------
     7. ダメージ乱数・複数発突破率 (16-Step Damage Roll & Convolution)
     ------------------------------------------------------------------------ */
  function calcDamageRoll(cfg) {
    const baseMoveAcc = clamp(parseFloat(cfg.moveAcc) || 100, 1, 100);
    const accStage = clamp(parseInt(cfg.accStage, 10) || 0, -6, 6);
    const evaStage = clamp(parseInt(cfg.evaStage, 10) || 0, -6, 6);
    const netStage = clamp(accStage - evaStage, -6, 6);
    const moveAcc = clamp((baseMoveAcc / 100) * accuracyStageMultiplier(netStage), 0, 1);
    const stageText = netStage === 0 ? '' : `(ランク${netStage > 0 ? '+' : ''}${netStage})`;

    if (cfg.inputMode === 'quick16') {
      const favRolls = clamp(parseInt(cfg.favorableRolls, 10) || 8, 0, 16);
      const rollProb = favRolls / 16;
      const withAcc = cfg.includeAcc ? rollProb * moveAcc : rollProb;
      return {
        prob: withAcc,
        caption: cfg.includeAcc ? '命中率込みの乱数1発突破確率' : 'ダメージ乱数(16段階)での突破確率',
        note: `16段階中 ${favRolls}個の乱数で撃破 (${(rollProb * 100).toFixed(2)}%)${cfg.includeAcc ? ` × 実効命中${(moveAcc * 100).toFixed(1)}%${stageText}` : ''}`,
        defaultLabel: `乱数撃破判定 (${favRolls}/16${cfg.includeAcc ? '・命中込' : ''})`,
        breakdown: [
          { label: '乱数のみで倒せる確率 (命中前提)', prob: rollProb },
          { label: '命中 かつ 乱数で倒せる確率', prob: rollProb * moveAcc },
          { label: '命中したがミリ耐えされる確率', prob: (1 - rollProb) * moveAcc }
        ]
      };
    }

    // Exact 16-roll multi-hit convolution from maxDmg (or min~max) and targetHP
    const maxDmg = clamp(parseInt(cfg.maxDmg, 10) || 105, 1, 9999);
    const targetHp = clamp(parseInt(cfg.targetHp, 10) || 195, 1, 9999);
    const hits = clamp(parseInt(cfg.hits, 10) || 2, 1, 3);
    const healBetween = clamp(parseInt(cfg.healPerTurn, 10) || 0, 0, 2000);

    // Build 16 exact Pokémon damage rolls: floor(maxDmg * r / 100) for r = 85..100
    const rolls = [];
    for (let r = 85; r <= 100; r++) {
      rolls.push(Math.max(1, Math.floor((maxDmg * r) / 100)));
    }

    const totalCombos = Math.pow(16, hits);
    let koCount = 0;

    if (hits === 1) {
      for (let i = 0; i < 16; i++) {
        if (rolls[i] >= targetHp) koCount++;
      }
    } else if (hits === 2) {
      for (let i = 0; i < 16; i++) {
        const after1 = targetHp - rolls[i];
        if (after1 <= 0) {
          koCount += 16;
          continue;
        }
        const hpFor2 = after1 + healBetween;
        for (let j = 0; j < 16; j++) {
          if (rolls[j] >= hpFor2) koCount++;
        }
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const after1 = targetHp - rolls[i];
        if (after1 <= 0) {
          koCount += 256;
          continue;
        }
        const hp2 = after1 + healBetween;
        for (let j = 0; j < 16; j++) {
          const after2 = hp2 - rolls[j];
          if (after2 <= 0) {
            koCount += 16;
            continue;
          }
          const hp3 = after2 + healBetween;
          for (let k = 0; k < 16; k++) {
            if (rolls[k] >= hp3) koCount++;
          }
        }
      }
    }

    const rollKoProb = koCount / totalCombos;
    const allHitProb = Math.pow(moveAcc, hits);
    const totalProb = cfg.includeAcc ? rollKoProb * allHitProb : rollKoProb;

    return {
      prob: totalProb,
      caption: `${hits}発合計での乱数突破確率${cfg.includeAcc ? '（全段命中率込み）' : '（命中前提）'}`,
      note: `1発ダメージ範囲 ${rolls[0]}〜${rolls[15]} | 相手HP ${targetHp}${healBetween > 0 ? ` (ターン回復+${healBetween})` : ''} | ${koCount}/${totalCombos}通り撃破`,
      defaultLabel: `乱数${hits}発 突破判定 (${koCount}/${totalCombos})`,
      breakdown: [
        { label: `乱数のみで突破 (${koCount}/${totalCombos}通り)`, prob: rollKoProb },
        { label: `${hits}回すべて命中 かつ 乱数突破`, prob: rollKoProb * allHitProb },
        { label: `${hits}回すべて命中する確率`, prob: allHitProb }
      ]
    };
  }

  /* ------------------------------------------------------------------------
     8. 特性・持ち物 & カスタム複合事象ビルダー (Items, Abilities & Custom Chain)
     ------------------------------------------------------------------------ */
  function calcCustom(cfg) {
    if (cfg.mode === 'chain') {
      const items = (cfg.chainItems || []).filter((it) => it && !isNaN(parseFloat(it.prob)));
      const probs = items.map((it) => clamp(parseFloat(it.prob) / 100, 0, 1));
      if (probs.length === 0) {
        return {
          prob: 0,
          caption: 'カスタム複合事象',
          note: '事象を追加してください',
          defaultLabel: 'カスタム事象',
          breakdown: []
        };
      }

      const allAnd = probs.reduce((acc, p) => acc * p, 1);
      const anyOr = 1 - probs.reduce((acc, p) => acc * (1 - p), 1);
      const noneProb = probs.reduce((acc, p) => acc * (1 - p), 1);
      let exactOne = 0;
      for (let i = 0; i < probs.length; i++) {
        let term = probs[i];
        for (let j = 0; j < probs.length; j++) {
          if (i !== j) term *= (1 - probs[j]);
        }
        exactOne += term;
      }

      const op = cfg.operator || 'AND';
      const primary = op === 'OR' ? anyOr : op === 'EXACT1' ? exactOne : allAnd;
      const opTitle = op === 'OR' ? '少なくとも1つが発生する確率 (OR)' : op === 'EXACT1' ? 'ちょうど1つだけ発生する確率' : 'すべての事象が同時に起こる確率 (AND)';

      return {
        prob: primary,
        caption: opTitle,
        note: `${probs.length}個の独立事象を連結: ${items.map((it) => `${it.name || '事象'}(${it.prob}%)`).join(' × ')}`,
        defaultLabel: `複合事象 (${items.map((it) => it.name || `${it.prob}%`).join('・')})`,
        breakdown: [
          { label: 'すべて同時に発生する (AND)', prob: allAnd },
          { label: '少なくとも1つ発生する (OR)', prob: anyOr },
          { label: 'ちょうど1つだけ発生する', prob: exactOne },
          { label: '1つも発生しない', prob: noneProb }
        ]
      };
    }

    // Item / Ability Trigger
    const list = window.PokeData.ITEM_ABILITY_LIST;
    const item = list.find((x) => x.key === cfg.presetKey) || list[0];
    const hits = item.perHit ? clamp(parseInt(cfg.contactHits, 10) || 1, 1, 10) : 1;
    const triggerProb = 1 - Math.pow(1 - item.prob, hits);

    const breakdown = [];
    [1, 2, 3, 5].forEach((n) => {
      breakdown.push({
        label: `${n}回判定機会があって1回以上発動`,
        prob: 1 - Math.pow(1 - item.prob, n)
      });
    });

    return {
      prob: triggerProb,
      caption: hits > 1 ? `${hits}回接触・試行して1回以上発動する確率` : '持ち物・特性が発動する確率',
      note: `${item.name}${hits > 1 ? ` | 接触・試行回数 ${hits}回` : ''}`,
      defaultLabel: `${item.name.split(' ')[0]}${hits > 1 ? `(${hits}回接触)` : ''} 発動判定`,
      breakdown
    };
  }

  function evaluate(category, cfg) {
    let res;
    switch (category) {
      case 'accuracy': res = calcAccuracy(cfg); break;
      case 'crit': res = calcCrit(cfg); break;
      case 'secondary': res = calcSecondary(cfg); break;
      case 'status': res = calcStatus(cfg); break;
      case 'multihit': res = calcMultiHit(cfg); break;
      case 'protect': res = calcProtect(cfg); break;
      case 'damage': res = calcDamageRoll(cfg); break;
      case 'custom': res = calcCustom(cfg); break;
      default: res = calcAccuracy(cfg);
    }
    res.prob = clamp(res.prob, 0, 1);
    res.complement = 1 - res.prob;
    res.oddsText = formatOdds(res.prob);
    res.fractionText = approximateFraction(res.prob);
    return res;
  }

  return {
    evaluate,
    approximateFraction,
    formatOdds
  };
})();
