/* ==========================================================================
   ポケモンバトル実戦プリセット & マスターデータ (第9世代SV準拠)
   ========================================================================== */

window.PokeData = {
  QUICK_PRESETS: [
    {
      id: 'hydro_pump',
      name: 'ハイドロポンプ',
      badge: '80%',
      cat: 'accuracy',
      label: 'ハイドロポンプ 命中判定',
      config: { mode: 'normal', baseAcc: 80, accStage: 0, evaStage: 0, mods: [], trials: 1, minHits: 1 }
    },
    {
      id: 'fire_blast',
      name: 'だいもんじ/おにび',
      badge: '85%',
      cat: 'accuracy',
      label: 'だいもんじ/おにび 命中判定',
      config: { mode: 'normal', baseAcc: 85, accStage: 0, evaStage: 0, mods: [], trials: 1, minHits: 1 }
    },
    {
      id: 'play_rough',
      name: 'じゃれつく/流星群',
      badge: '90%',
      cat: 'accuracy',
      label: '命中90技 命中判定',
      config: { mode: 'normal', baseAcc: 90, accStage: 0, evaStage: 0, mods: [], trials: 1, minHits: 1 }
    },
    {
      id: 'hurricane',
      name: 'ぼうふう/きあいだま',
      badge: '70%',
      cat: 'accuracy',
      label: '命中70技 命中判定',
      config: { mode: 'normal', baseAcc: 70, accStage: 0, evaStage: 0, mods: [], trials: 1, minHits: 1 }
    },
    {
      id: 'sheer_cold_ice',
      name: '一撃必殺(氷零度/地割れ)',
      badge: '30%',
      cat: 'accuracy',
      label: '一撃必殺技 命中判定',
      config: { mode: 'ohko', ohkoType: 'standard', userLv: 50, targetLv: 50, trials: 1 }
    },
    {
      id: 'sheer_cold_non_ice',
      name: '絶対零度(氷以外)',
      badge: '20%',
      cat: 'accuracy',
      label: 'ぜったいれいど(非氷) 命中判定',
      config: { mode: 'ohko', ohkoType: 'non_ice_sheer_cold', userLv: 50, targetLv: 50, trials: 1 }
    },
    {
      id: 'crit_stage0',
      name: '通常急所',
      badge: '4.17%',
      cat: 'crit',
      label: '通常急所 (1/24) 判定',
      config: { stage: 0, genMode: 'gen6plus', hits: 1, shellArmor: false }
    },
    {
      id: 'scald_burn',
      name: '熱湯/放電 3割追加効果',
      badge: '30%',
      cat: 'secondary',
      label: '30%追加効果 発生判定',
      config: { moveAcc: 100, effectRate: 30, sereneGrace: false, kingsRock: false, blocked: false, doubleSpread: false, evalBasis: 'total' }
    },
    {
      id: 'rock_slide_flinch',
      name: 'いわなだれ/つらら怯み',
      badge: '27%',
      cat: 'secondary',
      label: 'つららおとし/岩雪崩 怯み判定',
      config: { moveAcc: 90, effectRate: 30, sereneGrace: false, kingsRock: false, blocked: false, doubleSpread: false, evalBasis: 'total' }
    },
    {
      id: 'serene_air_slash',
      name: 'てんめぐエアスラ怯み',
      badge: '57%',
      cat: 'secondary',
      label: 'てんめぐエアスラッシュ 怯み判定',
      config: { moveAcc: 95, effectRate: 30, sereneGrace: true, kingsRock: false, blocked: false, doubleSpread: false, evalBasis: 'total' }
    },
    {
      id: 'para_full',
      name: 'まひ行動不能',
      badge: '25%',
      cat: 'status',
      label: 'まひ しびれ(行動不能)判定',
      config: { flinchPct: 0, paralysis: true, confusion: false, confGen: 'gen7plus', infatuation: false, freeze: false, freezeTurns: 1, sleepMode: 'none', viewTarget: 'immobilize' }
    },
    {
      id: 'para_flinch',
      name: 'まひ+てんめぐエアスラ',
      badge: '67.8%',
      cat: 'status',
      label: 'まひるみ(てんめぐエアスラ)行動不能判定',
      config: { flinchPct: 57, paralysis: true, confusion: false, confGen: 'gen7plus', infatuation: false, freeze: false, freezeTurns: 1, sleepMode: 'none', viewTarget: 'immobilize' }
    },
    {
      id: 'double_protect',
      name: '2連まもる',
      badge: '33.3%',
      cat: 'protect',
      label: '2連まもる 成功判定',
      config: { streak: 2, genMode: 'gen6plus', calcMode: 'conditional' }
    },
    {
      id: 'quick_claw',
      name: 'せんせいのツメ',
      badge: '20%',
      cat: 'custom',
      label: 'せんせいのツメ 発動判定',
      config: { mode: 'item_ability', presetKey: 'quick_claw', contactHits: 1 }
    }
  ],

  ACCURACY_MOVES: [
    { name: 'カスタム自由入力', acc: null },
    { name: '100% (じしん / ムーンフォース 等)', acc: 100 },
    { name: '95% (エアスラッシュ / せいなるほのお / とびひざげり)', acc: 95 },
    { name: '90% (じゃれつく / りゅうせいぐん / つららおとし / いわなだれ)', acc: 90 },
    { name: '85% (だいもんじ / おにび / パワーウィップ / でんじは[旧90→現90要注意])', acc: 85 },
    { name: '90% (でんじは / どくどく)', acc: 90 },
    { name: '80% (ハイドロポンプ / ストーンエッジ / ダストシュート)', acc: 80 },
    { name: '75% (ねむりごな / しびれごな / マグマストーム)', acc: 75 },
    { name: '70% (ぼうふう / かみなり / きあいだま / ふぶき)', acc: 70 },
    { name: '60% (さいみんじゅつ)', acc: 60 },
    { name: '55% (うたう / くさぶえ)', acc: 55 },
    { name: '50% (でんじほう / ばくれつパンチ / れんごく)', acc: 50 }
  ],

  SECONDARY_MOVES: [
    { name: 'カスタム入力', acc: null, rate: null },
    { name: 'つららおとし / いわなだれ (命90%・怯み30%)', acc: 90, rate: 30 },
    { name: 'アイアンヘッド / たきのぼり[怯20注意:アイへ30] (命100%・怯み30%)', acc: 100, rate: 30 },
    { name: 'たきのぼり / あくのはどう (命100%・怯み20%)', acc: 100, rate: 20 },
    { name: 'エアスラッシュ (命95%・怯み30%)', acc: 95, rate: 30 },
    { name: 'ねっとう / ほうでん / どくづき / ムーンフォース (命100%・30%)', acc: 100, rate: 30 },
    { name: '10まんボルト / れいとうビーム / かえんほうしゃ (命100%・10%)', acc: 100, rate: 10 },
    { name: 'シャドーボール / かみくだく (命100%・B/D↓20%)', acc: 100, rate: 20 },
    { name: 'せいなるほのお (命95%・火傷50%)', acc: 95, rate: 50 },
    { name: 'かみなり / ぼうふう (命70%・麻痺/混乱30%)', acc: 70, rate: 30 },
    { name: 'じゃれつく (命90%・A↓10%)', acc: 90, rate: 10 },
    { name: 'ラスターパージ / ミストボール (命100%・50%)', acc: 100, rate: 50 }
  ],

  ITEM_ABILITY_LIST: [
    { key: 'quick_claw', name: 'せんせいのツメ (先制発動 20%)', prob: 0.20, perHit: false },
    { key: 'quick_draw', name: '特性「クイックドロウ」 (先制発動 30%)', prob: 0.30, perHit: false },
    { key: 'claw_plus_draw', name: 'クイックドロウ + せんせいのツメ併用 (44%)', prob: 0.44, perHit: false },
    { key: 'focus_band', name: 'きあいのハチマキ (HP1耐え 10%)', prob: 0.10, perHit: false },
    { key: 'flame_body', name: 'ほのおのからだ / せいでんき / どくのトゲ (接触1回あたり 30%)', prob: 0.30, perHit: true },
    { key: 'effect_spore', name: '特性「ほうし」 (接触1回あたり 30% 眠/麻/毒)', prob: 0.30, perHit: true },
    { key: 'cute_charm', name: '特性「メロメロボディ」 (接触1回あたり 30%)', prob: 0.30, perHit: true },
    { key: 'cursed_body', name: '特性「のろわれボディ」 (被弾時かなしばり 30%)', prob: 0.30, perHit: true },
    { key: 'shed_skin', name: '特性「だっぴ」 (ターン終了時状態異常回復 33.3%)', prob: 1 / 3, perHit: false },
    { key: 'harvest', name: '特性「しゅうかく」 (通常時きのみ再生 50%)', prob: 0.50, perHit: false },
    { key: 'poison_touch', name: '特性「どくしゅ」 (接触攻撃時 30%)', prob: 0.30, perHit: true },
    { key: 'stench', name: 'おうじゃのしるし / 特性「あくしゅう」 (怯み 10%)', prob: 0.10, perHit: true }
  ],

  DEMO_MATCH_EVENTS: [
    { turn: 1, actor: 'self', label: '自分のつららおとし 命中判定', rawProb: 0.90, outcome: 'favorable' },
    { turn: 1, actor: 'self', label: 'つららおとし 怯み(30%)判定', rawProb: 0.30, outcome: 'unfavorable' },
    { turn: 2, actor: 'opponent', label: '相手の電磁波 命中判定(90%)', rawProb: 0.90, outcome: 'unfavorable' },
    { turn: 2, actor: 'self', label: 'まひ状態での行動成功(75%)', rawProb: 0.75, outcome: 'unfavorable' },
    { turn: 3, actor: 'opponent', label: '相手の通常急所 (4.17%)', rawProb: 1 / 24, outcome: 'unfavorable' },
    { turn: 4, actor: 'self', label: 'ハイドロポンプ 命中判定(80%)', rawProb: 0.80, outcome: 'unfavorable' },
    { turn: 5, actor: 'opponent', label: '相手のじわれ 命中判定(30%)', rawProb: 0.30, outcome: 'favorable' },
    { turn: 6, actor: 'self', label: '自分の2連まもる 成功判定(33.3%)', rawProb: 1 / 3, outcome: 'favorable' }
  ]
};
