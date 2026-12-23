/* ==========================================================================
   統計的運診断エンジン (Exact Convolution DP + Mid-P Probit Luck Deviation)
   ========================================================================== */

window.LuckEngine = (function () {
  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  // Acklam's rational approximation for Inverse Standard Normal CDF (Probit)
  function inverseNormalCDF(p) {
    const u = clamp(p, 1e-7, 1 - 1e-7);
    const a = [
      -3.969683028665376e+01,
       2.209460984245205e+02,
      -2.759285104469687e+02,
       1.383577518672690e+02,
      -3.066479806614716e+01,
       2.506628277459239e+00
    ];
    const b = [
      -5.447609879822406e+01,
       1.615858368580409e+02,
      -1.556989798598866e+02,
       6.680131188771972e+01,
      -1.328068155288572e+01
    ];
    const c = [
      -7.784894002430293e-03,
      -3.223964580411365e-01,
      -2.400758277161838e+00,
      -2.549732539343734e+00,
       4.374664141464968e+00,
       2.938163982698783e+00
    ];
    const d = [
       7.784695709041462e-03,
       3.224671290700398e-01,
       2.445134137142996e+00,
       3.754408661907416e+00
    ];

    const pLow = 0.02425;
    const pHigh = 1 - pLow;
    let q, r;

    if (u < pLow) {
      q = Math.sqrt(-2 * Math.log(u));
      return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
             ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    if (u <= pHigh) {
      q = u - 0.5;
      r = q * q;
      return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
             (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    }
    q = Math.sqrt(-2 * Math.log(1 - u));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
            ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }

  // Standard Normal CDF
  function normalCDF(z) {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
    const prob = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z > 0 ? 1 - prob : prob;
  }

  // Normalize an event into player-favorable probability pFav and X in {0, 1}
  function normalizeEvent(ev) {
    const rawP = clamp(parseFloat(ev.rawProb) || 0, 0, 1);
    const isSelf = ev.actor !== 'opponent';
    // If self event: rawP is favorable probability.
    // If opponent event: rawP is opponent's success probability, so player's favorable probability (avoiding it) is 1 - rawP.
    const pFav = isSelf ? rawP : 1 - rawP;
    const x = ev.outcome === 'favorable' ? 1 : 0;
    const delta = x - pFav;

    let zSingle = 0;
    let isNonTrivial = false;
    if (pFav > 1e-5 && pFav < 1 - 1e-5) {
      isNonTrivial = true;
      const pSafe = clamp(pFav, 0.002, 0.998);
      zSingle = (x - pSafe) / Math.sqrt(pSafe * (1 - pSafe));
    }

    return {
      ...ev,
      pFav,
      x,
      delta,
      zSingle,
      isNonTrivial
    };
  }

  /**
   * Compute Exact or High-Resolution Discretized DP Distribution of Standardized Surprise Score
   * Returns { midP, upperTail, lowerTail, zEquiv, deviation }
   */
  function computeDistributionStats(normEvents) {
    const valid = normEvents.filter((e) => e.isNonTrivial);
    const m = valid.length;
    if (m === 0) {
      return {
        midP: 0.5,
        upperTail: 0.5,
        lowerTail: 0.5,
        zEquiv: 0,
        rawZ: 0,
        deviation: 50.0
      };
    }

    // For m <= 14: Exact 2^m enumeration (<= 16,384 states, sub-millisecond, 100% exact!)
    if (m <= 14) {
      let dist = [{ score: 0, prob: 1 }];
      let obsScore = 0;

      for (let i = 0; i < m; i++) {
        const p = clamp(valid[i].pFav, 0.002, 0.998);
        const sd = Math.sqrt(p * (1 - p));
        const wHit = (1 - p) / sd;
        const wMiss = -p / sd;
        obsScore += valid[i].x === 1 ? wHit : wMiss;

        const nextMap = new Map();
        for (const st of dist) {
          const s1 = Math.round((st.score + wHit) * 1e6) / 1e6;
          const s0 = Math.round((st.score + wMiss) * 1e6) / 1e6;
          nextMap.set(s1, (nextMap.get(s1) || 0) + st.prob * p);
          nextMap.set(s0, (nextMap.get(s0) || 0) + st.prob * (1 - p));
        }
        dist = [];
        nextMap.forEach((pr, sc) => {
          if (pr > 1e-14) dist.push({ score: sc, prob: pr });
        });
      }

      const target = Math.round(obsScore * 1e6) / 1e6;
      let probLess = 0;
      let probEqual = 0;
      let probGreater = 0;

      for (const st of dist) {
        if (Math.abs(st.score - target) <= 1e-4) {
          probEqual += st.prob;
        } else if (st.score < target) {
          probLess += st.prob;
        } else {
          probGreater += st.prob;
        }
      }

      const midP = clamp(probLess + 0.5 * probEqual, 1e-6, 1 - 1e-6);
      const upperTail = clamp(probGreater + probEqual, 0, 1);
      const lowerTail = clamp(probLess + probEqual, 0, 1);
      const zEquiv = inverseNormalCDF(midP);
      const rawZ = obsScore / Math.sqrt(m);

      return {
        midP,
        upperTail,
        lowerTail,
        zEquiv,
        rawZ,
        deviation: 50 + 10 * zEquiv
      };
    }

    // For m > 14: High-resolution 2000-bin Discretized Convolution DP (handles hundreds of events accurately)
    let minPossible = 0;
    let maxPossible = 0;
    let obsScore = 0;
    const items = valid.map((ev) => {
      const p = clamp(ev.pFav, 0.002, 0.998);
      const sd = Math.sqrt(p * (1 - p));
      const wHit = (1 - p) / sd;
      const wMiss = -p / sd;
      minPossible += wMiss;
      maxPossible += wHit;
      obsScore += ev.x === 1 ? wHit : wMiss;
      return { p, wHit, wMiss };
    });

    const span = Math.max(1e-6, maxPossible - minPossible);
    const BINS = 2000;
    let dp = new Float64Array(BINS + 1);
    const zeroBin = clamp(Math.round(((0 - minPossible) / span) * BINS), 0, BINS);
    dp[zeroBin] = 1.0;

    let curScoreMin = 0;
    // Incremental DP in shifted non-negative offset coordinates
    const stepScale = BINS / span;
    dp.fill(0);
    dp[0] = 1.0;
    let obsBinOffset = 0;

    for (const it of items) {
      const deltaBins = Math.round((it.wHit - it.wMiss) * stepScale);
      if (obsScore !== null) {
        // Track exact bin of observed outcome
      }
      const next = new Float64Array(BINS + 1);
      const q = 1 - it.p;
      for (let b = 0; b <= BINS; b++) {
        const val = dp[b];
        if (val <= 1e-15) continue;
        next[b] += val * q;
        const bHit = Math.min(BINS, b + deltaBins);
        next[bHit] += val * it.p;
      }
      dp = next;
      curScoreMin += it.wMiss;
    }

    for (let i = 0; i < valid.length; i++) {
      if (valid[i].x === 1) {
        obsBinOffset += Math.round((items[i].wHit - items[i].wMiss) * stepScale);
      }
    }
    obsBinOffset = clamp(obsBinOffset, 0, BINS);

    let probLess = 0;
    let probEqual = dp[obsBinOffset];
    let probGreater = 0;
    for (let b = 0; b < obsBinOffset; b++) probLess += dp[b];
    for (let b = obsBinOffset + 1; b <= BINS; b++) probGreater += dp[b];

    const midP = clamp(probLess + 0.5 * probEqual, 1e-6, 1 - 1e-6);
    const zEquiv = inverseNormalCDF(midP);
    const rawZ = obsScore / Math.sqrt(m);

    return {
      midP,
      upperTail: clamp(probGreater + probEqual, 0, 1),
      lowerTail: clamp(probLess + probEqual, 0, 1),
      zEquiv,
      rawZ,
      deviation: 50 + 10 * zEquiv
    };
  }

  function getRankInfo(deviation, count) {
    if (count === 0) {
      return {
        code: 'C',
        title: 'C 平常運',
        tone: 'neutral',
        comment: '左の計算機からバトル中の判定結果を記録すると、統計的な運の良さを自動算出します。'
      };
    }
    if (deviation >= 67) {
      return {
        code: 'S+',
        title: 'S+ 神豪運',
        tone: 'good',
        comment: '圧倒的な上振れです！低確率のチャンスを通し、危険な被弾も回避できています。'
      };
    }
    if (deviation >= 60) {
      return {
        code: 'A',
        title: 'A 豪運',
        tone: 'good',
        comment: '明確に運が味方しています。期待値を大きく上回る好展開です。'
      };
    }
    if (deviation >= 54) {
      return {
        code: 'B',
        title: 'B やや上振れ',
        tone: 'good',
        comment: '期待値よりやや有利に確率が収束している堅調な運勢です。'
      };
    }
    if (deviation > 46) {
      return {
        code: 'C',
        title: 'C 平常運',
        tone: 'neutral',
        comment: 'ほぼ確率通りの妥当な収束範囲内です。プレイングが素直に反映されています。'
      };
    }
    if (deviation > 40) {
      return {
        code: 'D',
        title: 'D やや下振れ',
        tone: 'bad',
        comment: '期待値を少し下回る向かい風の展開です。まだ十分ケア可能な範囲です。'
      };
    }
    if (deviation > 33) {
      return {
        code: 'E',
        title: 'E 不運',
        tone: 'bad',
        comment: '明確な下振れです。技外しや相手の追加効果・急所などが重なっています。'
      };
    }
    return {
      code: 'F',
      title: 'F 理不尽な大凶',
      tone: 'bad',
      comment: '統計的に極めて稀なレベルの大下振れです。立ち回りのせいではなく完全に運の事故と言えます。'
    };
  }

  function analyzeEvents(events) {
    const list = (events || []).map(normalizeEvent);
    const totalCount = list.length;

    let expectedFav = 0;
    let actualFav = 0;
    list.forEach((e) => {
      expectedFav += e.pFav;
      actualFav += e.x;
    });

    const overallStats = computeDistributionStats(list);
    const selfEvents = list.filter((e) => e.actor !== 'opponent');
    const oppEvents = list.filter((e) => e.actor === 'opponent');

    const selfStats = computeDistributionStats(selfEvents);
    const oppStats = computeDistributionStats(oppEvents);

    // Find biggest turning point event (largest |zSingle|)
    let turningPoint = null;
    for (const e of list) {
      if (!turningPoint || Math.abs(e.zSingle) > Math.abs(turningPoint.zSingle)) {
        turningPoint = e;
      }
    }

    const rank = getRankInfo(overallStats.deviation, totalCount);

    // Add diagnostic nuance comparing Self vs Opponent luck
    let detailedComment = rank.comment;
    if (totalCount >= 2) {
      const diffSelfOpp = selfStats.deviation - oppStats.deviation;
      if (oppEvents.length > 0 && oppStats.deviation <= 38 && selfStats.deviation >= 45) {
        detailedComment += ' 特に「相手側の上振れ（被弾運の悪さ）」が足を引っ張っています。';
      } else if (selfEvents.length > 0 && selfStats.deviation <= 38 && oppStats.deviation >= 45) {
        detailedComment += ' 主に「自分の技外し・不発」による自陣側の下振れが要因です。';
      } else if (diffSelfOpp > 14 && overallStats.deviation >= 55) {
        detailedComment += ' 自分の行動が特に強く上振れています。';
      }
    }

    let percentileLabel = '平常 (50.0%)';
    if (totalCount > 0) {
      if (overallStats.deviation >= 50.05) {
        percentileLabel = `上位 ${(overallStats.upperTail * 100).toFixed(1)}%`;
      } else if (overallStats.deviation <= 49.95) {
        percentileLabel = `下位 ${(overallStats.lowerTail * 100).toFixed(1)}%`;
      } else {
        percentileLabel = '中央 (50.0%)';
      }
    }

    return {
      count: totalCount,
      normalizedEvents: list,
      expectedFav,
      actualFav,
      netDiff: actualFav - expectedFav,
      deviation: overallStats.deviation,
      zScore: overallStats.zEquiv,
      upperTail: overallStats.upperTail,
      lowerTail: overallStats.lowerTail,
      percentileLabel,
      selfDeviation: selfEvents.length ? selfStats.deviation : 50.0,
      oppDeviation: oppEvents.length ? oppStats.deviation : 50.0,
      rank,
      detailedComment,
      turningPoint
    };
  }

  return {
    analyzeEvents,
    normalizeEvent,
    normalCDF
  };
})();
