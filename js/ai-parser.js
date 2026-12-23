/* ==========================================================================
   AIバトル事象オート解析エンジン (ai-parser.js)
   技名 + 「当たった / 当てられた / 当てた / 外した」等の自然文から
   自動的にカテゴリ・確率・視点(自分/相手)・運の向き(+/-)を推論します。
   ========================================================================== */

window.PokeAIParser = (function () {
  function toHiragana(str) {
    return String(str || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
      .replace(/\s+/g, '');
  }

  // 技・事象データベース (第9世代SV準拠)
  // type: 'accuracy' | 'ohko' | 'secondary' | 'multihit' | 'crit' | 'protect' | 'status' | 'item'
  const MOVE_DB = [
    // 一撃必殺
    { name: 'ぜったいれいど', aliases: ['絶対零度', '零度', 'れいど'], type: 'ohko', ohkoType: 'standard', acc: 30 },
    { name: 'じわれ', aliases: ['地割れ'], type: 'ohko', ohkoType: 'standard', acc: 30 },
    { name: 'つのドリル', aliases: ['角ドリル', 'ドリル'], type: 'ohko', ohkoType: 'standard', acc: 30 },
    { name: 'ハサミギロチン', aliases: ['ギロチン'], type: 'ohko', ohkoType: 'standard', acc: 30 },

    // 連続技
    { name: 'トリプルアクセル', aliases: ['トリアク'], type: 'multihit', moveType: 'triple_axel', acc: 90, defaultHits: 3 },
    { name: 'ネズミざん', aliases: ['ねずみざん', '鼠算'], type: 'multihit', moveType: 'population_bomb', acc: 90, defaultHits: 10 },
    { name: 'スケイルショット', aliases: ['スケショ'], type: 'multihit', moveType: 'standard25', acc: 90, defaultHits: 4 },
    { name: 'ロックブラスト', aliases: ['ロクブラ'], type: 'multihit', moveType: 'standard25', acc: 90, defaultHits: 4 },
    { name: 'つららばり', aliases: ['氷柱針'], type: 'multihit', moveType: 'standard25', acc: 100, defaultHits: 4 },
    { name: 'タネマシンガン', aliases: ['タネガン', '種マシンガン'], type: 'multihit', moveType: 'standard25', acc: 100, defaultHits: 4 },
    { name: 'みずしゅりけん', aliases: ['水手裏剣'], type: 'multihit', moveType: 'standard25', acc: 100, defaultHits: 4 },
    { name: 'ミサイルばり', aliases: ['ミサイル針'], type: 'multihit', moveType: 'standard25', acc: 95, defaultHits: 4 },
    { name: 'スイープビンタ', aliases: [], type: 'multihit', moveType: 'standard25', acc: 85, defaultHits: 4 },

    // 命中率・追加効果あり（主要ランクマ技）
    { name: 'ハイドロポンプ', aliases: ['ドロポン', 'ハイポン'], type: 'accuracy', acc: 80 },
    { name: 'だいもんじ', aliases: ['大文字'], type: 'accuracy', acc: 85, secRate: 10, secNote: 'やけど' },
    { name: 'おにび', aliases: ['鬼火'], type: 'accuracy', acc: 85 },
    { name: 'でんじは', aliases: ['電磁波'], type: 'accuracy', acc: 90 },
    { name: 'どくどく', aliases: ['毒々'], type: 'accuracy', acc: 90 },
    { name: 'じゃれつく', aliases: ['じゃれ'], type: 'accuracy', acc: 90, secRate: 10, secNote: 'A↓' },
    { name: 'りゅうせいぐん', aliases: ['流星群', 'りゅうせい'], type: 'accuracy', acc: 90 },
    { name: 'オーバーヒート', aliases: ['オバヒ'], type: 'accuracy', acc: 90 },
    { name: 'リーフストーム', aliases: ['リフスト'], type: 'accuracy', acc: 90 },
    { name: 'つららおとし', aliases: ['つらら落とし', 'つらら'], type: 'accuracy', acc: 90, secRate: 30, secNote: '怯み' },
    { name: 'いわなだれ', aliases: ['岩雪崩', '雪崩'], type: 'accuracy', acc: 90, secRate: 30, secNote: '怯み' },
    { name: 'エアスラッシュ', aliases: ['エアスラ'], type: 'accuracy', acc: 95, secRate: 30, secNote: '怯み' },
    { name: 'アイアンヘッド', aliases: ['アイへ'], type: 'secondary', acc: 100, secRate: 30, secNote: '怯み' },
    { name: 'たきのぼり', aliases: ['滝登り'], type: 'secondary', acc: 100, secRate: 20, secNote: '怯み' },
    { name: 'あくのはどう', aliases: ['悪の波動', '悪波'], type: 'secondary', acc: 100, secRate: 20, secNote: '怯み' },
    { name: 'ねっとう', aliases: ['熱湯'], type: 'secondary', acc: 100, secRate: 30, secNote: 'やけど' },
    { name: 'ほうでん', aliases: ['放電'], type: 'secondary', acc: 100, secRate: 30, secNote: 'まひ' },
    { name: 'ムーンフォース', aliases: ['ムンフォ'], type: 'secondary', acc: 100, secRate: 30, secNote: 'C↓' },
    { name: 'どくづき', aliases: ['毒突き'], type: 'secondary', acc: 100, secRate: 30, secNote: 'どく' },
    { name: '10まんボルト', aliases: ['十万ボルト', '10万ボルト', '10万'], type: 'secondary', acc: 100, secRate: 10, secNote: 'まひ' },
    { name: 'れいとうビーム', aliases: ['冷凍ビーム', '冷ビ', 'れいビ'], type: 'secondary', acc: 100, secRate: 10, secNote: 'こおり' },
    { name: 'かえんほうしゃ', aliases: ['火炎放射', '放射'], type: 'secondary', acc: 100, secRate: 10, secNote: 'やけど' },
    { name: 'シャドーボール', aliases: ['シャドボ'], type: 'secondary', acc: 100, secRate: 20, secNote: 'D↓' },
    { name: 'かみくだく', aliases: ['噛み砕く'], type: 'secondary', acc: 100, secRate: 20, secNote: 'B↓' },
    { name: 'ラスターパージ', aliases: ['ラスパ'], type: 'secondary', acc: 100, secRate: 50, secNote: 'D↓' },
    { name: 'ミストボール', aliases: [], type: 'secondary', acc: 100, secRate: 50, secNote: 'C↓' },
    { name: 'せいなるほのお', aliases: ['聖なる炎', '聖炎'], type: 'accuracy', acc: 95, secRate: 50, secNote: 'やけど' },
    { name: 'ストーンエッジ', aliases: ['エッジ'], type: 'accuracy', acc: 80, critStage: 1 },
    { name: 'ダストシュート', aliases: ['ダスト'], type: 'accuracy', acc: 80, secRate: 30, secNote: 'どく' },
    { name: 'パワーウィップ', aliases: ['ウィップ'], type: 'accuracy', acc: 85 },
    { name: 'ぼうふう', aliases: ['暴風'], type: 'accuracy', acc: 70, secRate: 30, secNote: 'こんらん' },
    { name: 'かみなり', aliases: ['雷'], type: 'accuracy', acc: 70, secRate: 30, secNote: 'まひ' },
    { name: 'きあいだま', aliases: ['気合玉', '気合い玉'], type: 'accuracy', acc: 70, secRate: 10, secNote: 'D↓' },
    { name: 'ふぶき', aliases: ['吹雪'], type: 'accuracy', acc: 70, secRate: 10, secNote: 'こおり' },
    { name: 'マグマストーム', aliases: ['マグスト'], type: 'accuracy', acc: 75 },
    { name: 'ねむりごな', aliases: ['眠り粉'], type: 'accuracy', acc: 75 },
    { name: 'しびれごな', aliases: ['痺れ粉'], type: 'accuracy', acc: 75 },
    { name: 'さいみんじゅつ', aliases: ['催眠術', '催眠'], type: 'accuracy', acc: 60 },
    { name: 'うたう', aliases: ['歌う'], type: 'accuracy', acc: 55 },
    { name: 'くさぶえ', aliases: ['草笛'], type: 'accuracy', acc: 55 },
    { name: 'れんごく', aliases: ['煉獄'], type: 'accuracy', acc: 50, secRate: 100, secNote: 'やけど' },
    { name: 'でんじほう', aliases: ['電磁砲'], type: 'accuracy', acc: 50, secRate: 100, secNote: 'まひ' },
    { name: 'ばくれつパンチ', aliases: ['爆裂パンチ'], type: 'accuracy', acc: 50, secRate: 100, secNote: 'こんらん' },
    { name: 'がんせきふうじ', aliases: ['岩石封じ', '岩封'], type: 'accuracy', acc: 95 },
    { name: 'こごえるかぜ', aliases: ['凍える風', 'こご風'], type: 'accuracy', acc: 95 },
    { name: 'とびひざげり', aliases: ['飛び膝蹴り', '飛び膝'], type: 'accuracy', acc: 90 },
    { name: '10まんばりき', aliases: ['十万馬力'], type: 'accuracy', acc: 95 },
    { name: 'アクアテール', aliases: [], type: 'accuracy', acc: 90 },
    { name: 'クラブハンマー', aliases: [], type: 'accuracy', acc: 90, critStage: 1 },
    { name: 'ドラゴンテール', aliases: ['ドラテ'], type: 'accuracy', acc: 90 },
    { name: 'ともえなげ', aliases: [], type: 'accuracy', acc: 90 },
    { name: 'やどりぎのタネ', aliases: ['宿り木', 'やどりぎ'], type: 'accuracy', acc: 90 },
    { name: 'いばる', aliases: ['威張る'], type: 'accuracy', acc: 85 },
    { name: 'ちょうおんぱ', aliases: ['超音波'], type: 'accuracy', acc: 55 },
    { name: 'がんせきアックス', aliases: ['岩アックス'], type: 'accuracy', acc: 90 },
    { name: 'ひけん・ちえなみ', aliases: ['秘剣・千重波', 'ちえなみ'], type: 'accuracy', acc: 90, critStage: 1 },
    { name: 'ブレイズキック', aliases: [], type: 'accuracy', acc: 90, critStage: 1 },
    { name: 'ゴッドバード', aliases: [], type: 'accuracy', acc: 90, critStage: 1, secRate: 30, secNote: '怯み' },
    { name: 'ヘッドスマッシュ', aliases: ['諸刃の頭突き', 'もろはのずつき'], type: 'accuracy', acc: 80 },
    { name: 'とびはねる', aliases: ['飛び跳ねる'], type: 'accuracy', acc: 85, secRate: 30, secNote: 'まひ' },
    { name: 'ロケットずつき', aliases: [], type: 'accuracy', acc: 100 },
    { name: 'カタストロフィ', aliases: ['カタスト'], type: 'accuracy', acc: 90 },
    { name: 'いかりのまえば', aliases: ['怒りの前歯', '前歯'], type: 'accuracy', acc: 90 },
    { name: 'しぜんのいかり', aliases: ['自然の怒り'], type: 'accuracy', acc: 90 },
    { name: 'しおみず', aliases: [], type: 'accuracy', acc: 100 },
    { name: 'キノコのほうし', aliases: ['きのこのほうし', '胞子'], type: 'accuracy', acc: 100 },
    { name: 'じしん', aliases: ['地震'], type: 'accuracy', acc: 100 },
    { name: 'インファイト', aliases: [], type: 'accuracy', acc: 100 },
    { name: 'ムーンフォース', aliases: ['ムンフォ'], type: 'secondary', acc: 100, secRate: 30, secNote: 'C↓' },

    // まもる系
    { name: 'まもる', aliases: ['守る', 'こらえる', 'みきり', 'キングシールド', 'トーチカ', 'ニードルガード', 'ブロッキング'], type: 'protect' },

    // 急所
    { name: '急所', aliases: ['きゅうしょ', 'クリティカル'], type: 'crit' },

    // 状態異常・行動不能
    { name: 'まひ', aliases: ['麻痺', 'しびれ', '痺れ'], type: 'status', statusKey: 'paralysis' },
    { name: 'こんらん', aliases: ['混乱', '自傷'], type: 'status', statusKey: 'confusion' },
    { name: 'こおり', aliases: ['氷', '凍り', '凍結'], type: 'status', statusKey: 'freeze' },
    { name: 'メロメロ', aliases: [], type: 'status', statusKey: 'infatuation' },

    // 持ち物・特性
    { name: 'せんせいのツメ', aliases: ['先制の爪', 'ツメ'], type: 'item', presetKey: 'quick_claw' },
    { name: 'クイックドロウ', aliases: [], type: 'item', presetKey: 'quick_draw' },
    { name: 'きあいのハチマキ', aliases: ['気合の鉢巻', 'ハチマキ耐え'], type: 'item', presetKey: 'focus_band' },
    { name: 'ほのおのからだ', aliases: ['炎の体', 'せいでんき', '静電気'], type: 'item', presetKey: 'flame_body' },
    { name: 'のろわれボディ', aliases: ['呪われボディ'], type: 'item', presetKey: 'cursed_body' }
  ];

  // Build sorted alias list (longest first so "つららおとし" matches before "つらら")
  const SEARCH_ENTRIES = [];
  MOVE_DB.forEach((m) => {
    const keys = [m.name, ...(m.aliases || [])];
    keys.forEach((k) => {
      SEARCH_ENTRIES.push({ keyNorm: toHiragana(k), keyRaw: k, move: m });
    });
  });
  SEARCH_ENTRIES.sort((a, b) => b.keyNorm.length - a.keyNorm.length);

  function parseRanks(rawText, normText) {
    let accStage = 0;
    let evaStage = 0;

    const evaMatch = rawText.normalize('NFKC').match(/回避(?:ランク|率)?\s*([+-]?\d+)/);
    if (evaMatch) {
      evaStage = Math.max(-6, Math.min(6, parseInt(evaMatch[1], 10) || 0));
    } else if (normText.includes('ちいさくなる')) {
      evaStage = 2;
    } else if (normText.includes('かげぶんしん')) {
      evaStage = 1;
    }

    const accMatch = rawText.normalize('NFKC').match(/命中(?:ランク|率)?\s*([+-]\d+)/);
    if (accMatch) {
      accStage = Math.max(-6, Math.min(6, parseInt(accMatch[1], 10) || 0));
    } else if (normText.includes('すなかけ') || normText.includes('どろかけ')) {
      accStage = -1;
    }

    return { accStage, evaStage };
  }

  function parseModifiers(normText) {
    const mods = [];
    if (normText.includes('こうかく') || normText.includes('広角')) mods.push('wide_lens');
    if (normText.includes('ふぉーかす') || normText.includes('フォーカス')) mods.push('zoom_lens');
    if (normText.includes('ふくがん') || normText.includes('複眼')) mods.push('compound_eyes');
    if (normText.includes('じゅうりょく') || normText.includes('重力')) mods.push('gravity');
    if (normText.includes('はりきり')) mods.push('hustle');
    if (normText.includes('ひかりのこな') || normText.includes('光の粉')) mods.push('bright_powder');
    if (normText.includes('すながくれ') || normText.includes('ゆきがくれ')) mods.push('sand_snow_veil');
    if (normText.includes('ちどりあし')) mods.push('tangled_feet');
    return mods;
  }

  function parseActorAndOutcome(rawText, normText) {
    const hasOppHint = /(相手|てき|敵|あいて|向こう|むこう)/.test(rawText);
    const hasSelfHint = /(自分|じぶん|味方|こちら|こっち)/.test(rawText);

    // Passive / hit-by-opponent phrases
    if (/(当てられた|あてられた|食らった|くらった|被弾|通された|引かれた|ひかれた|怯まされた|ひるまされた|決められた|きめられた|凍らされた|痺れさせられた)/.test(rawText)) {
      return { actor: 'opponent', outcome: 'unfavorable', reason: '相手側が成功/命中した表現（自分に不利）として判定' };
    }

    // Dodged / opponent missed
    if (/(避けた|よけた|かわした|回避した|外してくれた|はずしてくれた)/.test(rawText)) {
      return { actor: 'opponent', outcome: 'favorable', reason: '相手の技を回避した表現（自分に有利）として判定' };
    }
    if (hasOppHint && /(外した|はずした|失敗|不発)/.test(rawText)) {
      return { actor: 'opponent', outcome: 'favorable', reason: '相手の技が失敗/外れた表現（自分に有利）として判定' };
    }

    // Self negative outcomes
    if (/(外した|はずした|失敗|不発|動けなかった|しびれた|痺れた|自傷|凍った|こおった|起きなかった)/.test(rawText)) {
      return { actor: 'self', outcome: 'unfavorable', reason: '自分が外した・行動不能になった表現（自分に不利）として判定' };
    }

    // "当たった" is often used for both; check opponent hint
    if (/(当たった|あたった)/.test(rawText)) {
      if (hasOppHint && !hasSelfHint) {
        return { actor: 'opponent', outcome: 'unfavorable', reason: '「相手」＋「当たった」から相手の命中（自分に不利）として判定' };
      }
      return { actor: 'self', outcome: 'favorable', reason: '「当たった」から命中成功（自分に有利）として判定' };
    }

    // Self positive outcomes
    if (/(当てた|あてた|成功|引いた|ひいた|発動|通した|とおした|決めた|きめた|怯んだ|ひるんだ)/.test(rawText)) {
      if (hasOppHint && !hasSelfHint) {
        return { actor: 'opponent', outcome: 'unfavorable', reason: '相手の成功・発動（自分に不利）として判定' };
      }
      return { actor: 'self', outcome: 'favorable', reason: '成功・発動した表現（自分に有利）として判定' };
    }

    return {
      actor: hasOppHint && !hasSelfHint ? 'opponent' : 'self',
      outcome: hasOppHint && !hasSelfHint ? 'unfavorable' : 'favorable',
      reason: '結果の表現が見つからないため標準判定（必要に応じて下のボタンで変更可）'
    };
  }

  function parse(inputText) {
    const raw = String(inputText || '').trim();
    if (!raw) return null;
    const norm = toHiragana(raw);

    const { accStage, evaStage } = parseRanks(raw, norm);
    const mods = parseModifiers(norm);
    const { actor, outcome, reason } = parseActorAndOutcome(raw, norm);
    const sereneGrace = norm.includes('てんめぐ') || norm.includes('てんのめぐみ');
    const loadedDice = norm.includes('いかさまだいす') || norm.includes('ダイス');
    const skillLink = norm.includes('すきるりんく') || norm.includes('スキルリンク');

    // Find matching move/event
    let matched = null;
    for (const entry of SEARCH_ENTRIES) {
      if (norm.includes(entry.keyNorm)) {
        matched = entry.move;
        break;
      }
    }

    // Check explicit percentage in input (e.g. "オリジナル技 75% 外した")
    const pctMatch = raw.normalize('NFKC').match(/(\d+(?:\.\d+)?)\s*[%％]/);
    const explicitPct = pctMatch ? Math.max(1, Math.min(100, parseFloat(pctMatch[1]))) : null;

    // Check count (e.g. "2連", "3回", "4発")
    const countMatch = raw.normalize('NFKC').match(/(\d+)\s*(連|回|発)/);
    const countVal = countMatch ? Math.max(1, parseInt(countMatch[1], 10)) : null;

    // Intent: did user mention secondary effect (怯み/やけど/まひ/追加効果/凍) with a move that has secRate?
    const wantsSecondary = /(怯み|ひるみ|怯ま|ひるま|追加効果|やけど|火傷|凍|こお|まひ引|麻痺引)/.test(raw);

    let category = 'accuracy';
    let configPatch = {};
    let label = '';
    let detectedName = matched ? matched.name : (explicitPct !== null ? `カスタム(${explicitPct}%)` : '不明な技');

    if (matched) {
      if (matched.type === 'ohko') {
        category = 'accuracy';
        const nonIce = /(非氷|氷以外|こおり以外)/.test(raw);
        configPatch = {
          mode: 'ohko',
          ohkoType: nonIce ? 'non_ice_sheer_cold' : 'standard',
          userLv: 50,
          targetLv: 50,
          trials: countVal || 1
        };
        label = `${actor === 'opponent' ? '相手 ' : ''}${matched.name} 命中判定`;
      } else if (matched.type === 'protect') {
        category = 'protect';
        configPatch = {
          streak: Math.min(6, Math.max(1, countVal || 2)),
          genMode: 'gen6plus',
          calcMode: 'conditional'
        };
        label = `${actor === 'opponent' ? '相手 ' : ''}${configPatch.streak}連${matched.name} 判定`;
      } else if (matched.type === 'crit') {
        category = 'crit';
        const stageMatch = raw.normalize('NFKC').match(/急所ランク\s*\+?(\d)/);
        configPatch = {
          stage: stageMatch ? Math.min(3, parseInt(stageMatch[1], 10)) : 0,
          genMode: 'gen6plus',
          hits: countVal || 1,
          shellArmor: false
        };
        label = `${actor === 'opponent' ? '相手 ' : ''}急所判定`;
      } else if (matched.type === 'status') {
        category = 'status';
        configPatch = {
          flinchPct: 0,
          paralysis: matched.statusKey === 'paralysis',
          confusion: matched.statusKey === 'confusion',
          confGen: 'gen7plus',
          infatuation: matched.statusKey === 'infatuation',
          freeze: matched.statusKey === 'freeze',
          freezeTurns: 1,
          sleepMode: 'none',
          viewTarget: 'immobilize'
        };
        label = `${actor === 'opponent' ? '相手 ' : ''}${matched.name} 行動不能判定`;
      } else if (matched.type === 'item') {
        category = 'custom';
        configPatch = {
          mode: 'item_ability',
          presetKey: matched.presetKey,
          contactHits: countVal || 1
        };
        label = `${actor === 'opponent' ? '相手 ' : ''}${matched.name} 発動判定`;
      } else if (matched.type === 'multihit') {
        category = 'multihit';
        const maxH = matched.moveType === 'triple_axel' ? 3 : matched.moveType === 'population_bomb' ? 10 : 5;
        configPatch = {
          moveType: matched.moveType,
          baseAcc: matched.acc,
          accStage,
          evaStage,
          itemMode: skillLink ? 'skill_link' : loadedDice ? 'loaded_dice' : 'none',
          wideLens: mods.includes('wide_lens'),
          minHits: Math.min(maxH, countVal || matched.defaultHits)
        };
        label = `${actor === 'opponent' ? '相手 ' : ''}${matched.name} ${configPatch.minHits}回以上ヒット判定`;
      } else if (matched.type === 'secondary' || (matched.secRate && wantsSecondary)) {
        category = 'secondary';
        configPatch = {
          moveAcc: matched.acc,
          accStage,
          evaStage,
          effectRate: matched.secRate || 30,
          sereneGrace,
          kingsRock: false,
          blocked: false,
          doubleSpread: false,
          evalBasis: 'total'
        };
        label = `${actor === 'opponent' ? '相手 ' : ''}${matched.name} ${matched.secNote || '追加効果'}判定`;
      } else {
        category = 'accuracy';
        configPatch = {
          mode: 'normal',
          baseAcc: matched.acc,
          accStage,
          evaStage,
          mods,
          trials: countVal || 1,
          minHits: countVal || 1
        };
        label = `${actor === 'opponent' ? '相手 ' : ''}${matched.name} 命中判定`;
      }
    } else if (explicitPct !== null) {
      category = 'accuracy';
      configPatch = {
        mode: 'normal',
        baseAcc: explicitPct,
        accStage,
        evaStage,
        mods,
        trials: countVal || 1,
        minHits: countVal || 1
      };
      label = `${actor === 'opponent' ? '相手 ' : ''}命中${explicitPct}%判定`;
    } else {
      return {
        ok: false,
        error: '技名または「〇〇%」が見つかりませんでした（例: 「ドロポン 外した」「相手の絶対零度 当てられた」「回避+2 気合玉 当たった」）'
      };
    }

    return {
      ok: true,
      raw,
      detectedName,
      category,
      configPatch,
      actor,
      outcome,
      label,
      reason,
      accStage,
      evaStage
    };
  }

  return {
    parse
  };
})();
