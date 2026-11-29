(function (global) {
  "use strict";

  var TRACK_LENGTH = 24;
  var PAWNS_PER_PLAYER = 3;
  var GOAL_SLOTS = 3;
  var MAX_PROGRESS = TRACK_LENGTH + GOAL_SLOTS - 1; // 26
  var START_INDICES = [0, 6, 12, 18];
  var SAFE_INDICES = [3, 9, 15, 21];

  var PLAYER_META = [
    { id: 0, key: "rot", defaultName: "Nora", colorName: "Rot", hex: "#C44536", css: "#C44536" },
    { id: 1, key: "gelb", defaultName: "Gelb", colorName: "Gelb", hex: "#D99B26", css: "#D99B26" },
    { id: 2, key: "gruen", defaultName: "Grün", colorName: "Grün", hex: "#3F8865", css: "#3F8865" },
    { id: 3, key: "blau", defaultName: "Blau", colorName: "Blau", hex: "#3B6E9C", css: "#3B6E9C" }
  ];

  var PLAYER_MODES = [
    { key: "human", label: "Mensch", face: "", title: "Selbst spielen" },
    { key: "bot_friendly", label: ":-) Lieb", face: ":-)", title: "Schmeißt niemanden raus" },
    { key: "bot_normal", label: ":-| Mittel", face: ":-|", title: "Ausgewogenes Verhalten" },
    { key: "bot_fast", label: "» Schnell", face: "»", title: "Rennt schnell ins Ziel" },
    { key: "bot_mean", label: ":-( Gemein", face: ":-(", title: "Versucht immer rauszuschmeißen" },
    { key: "off", label: "Aus", face: "", title: "Spielt nicht mit" }
  ];

  function isBotType(type) {
    return typeof type === "string" && type.indexOf("bot") === 0;
  }

  function getModeMeta(type) {
    for (var i = 0; i < PLAYER_MODES.length; i++) {
      if (PLAYER_MODES[i].key === type) return PLAYER_MODES[i];
    }
    return PLAYER_MODES[2];
  }

  // 24 Track coordinates on a 7x7 cross (spacing 1.40, outer extent +/- 4.20)
  var TRACK_COORDS = [
    // Q0: Rot (0..5)
    { x: -1.4, z: 4.2 },
    { x: -1.4, z: 2.8 },
    { x: -1.4, z: 1.4 },
    { x: -2.8, z: 1.4 }, // 3: Safe
    { x: -4.2, z: 1.4 },
    { x: -4.2, z: 0.0 },
    // Q1: Gelb (6..11)
    { x: -4.2, z: -1.4 },
    { x: -2.8, z: -1.4 },
    { x: -1.4, z: -1.4 },
    { x: -1.4, z: -2.8 }, // 9: Safe
    { x: -1.4, z: -4.2 },
    { x: 0.0, z: -4.2 },
    // Q2: Grün (12..17)
    { x: 1.4, z: -4.2 },
    { x: 1.4, z: -2.8 },
    { x: 1.4, z: -1.4 },
    { x: 2.8, z: -1.4 }, // 15: Safe
    { x: 4.2, z: -1.4 },
    { x: 4.2, z: 0.0 },
    // Q3: Blau (18..23)
    { x: 4.2, z: 1.4 },
    { x: 2.8, z: 1.4 },
    { x: 1.4, z: 1.4 },
    { x: 1.4, z: 2.8 }, // 21: Safe
    { x: 1.4, z: 4.2 },
    { x: 0.0, z: 4.2 }
  ];

  // 3 Goal slots per player (progress 24, 25, 26 -> outer to center)
  var GOAL_COORDS = [
    [{ x: 0.0, z: 3.10 }, { x: 0.0, z: 2.05 }, { x: 0.0, z: 1.00 }],   // Rot (0)
    [{ x: -3.10, z: 0.0 }, { x: -2.05, z: 0.0 }, { x: -1.00, z: 0.0 }], // Gelb (1)
    [{ x: 0.0, z: -3.10 }, { x: 0.0, z: -2.05 }, { x: 0.0, z: -1.00 }], // Grün (2)
    [{ x: 3.10, z: 0.0 }, { x: 2.05, z: 0.0 }, { x: 1.00, z: 0.0 }]    // Blau (3)
  ];

  // 3 Home Base slots per player (clean triangle in each outer corner)
  var BASE_COORDS = [
    [{ x: -3.85, z: 3.10 }, { x: -3.10, z: 3.85 }, { x: -4.10, z: 4.10 }],   // Rot (0)
    [{ x: -3.10, z: -3.85 }, { x: -3.85, z: -3.10 }, { x: -4.10, z: -4.10 }], // Gelb (1)
    [{ x: 3.85, z: -3.10 }, { x: 3.10, z: -3.85 }, { x: 4.10, z: -4.10 }],   // Grün (2)
    [{ x: 3.10, z: 3.85 }, { x: 3.85, z: 3.10 }, { x: 4.10, z: 4.10 }]      // Blau (3)
  ];

  function getTrackIndex(playerIndex, progress) {
    if (progress < 0 || progress >= TRACK_LENGTH) return -1;
    return (START_INDICES[playerIndex] + progress) % TRACK_LENGTH;
  }

  function getPawnWorldPos(playerIndex, pawnIndex, progress) {
    if (progress < 0) {
      return BASE_COORDS[playerIndex][pawnIndex];
    }
    if (progress >= TRACK_LENGTH) {
      var gIdx = progress - TRACK_LENGTH;
      return GOAL_COORDS[playerIndex][gIdx];
    }
    var tIdx = getTrackIndex(playerIndex, progress);
    return TRACK_COORDS[tIdx];
  }

  function createGameState(playerConfigs, options) {
    var players = [];
    for (var i = 0; i < 4; i++) {
      var cfg = playerConfigs[i] || { type: "off" };
      players.push({
        id: i,
        type: cfg.type === "bot" ? "bot_normal" : cfg.type,
        name: cfg.name && cfg.name.trim() ? cfg.name.trim() : PLAYER_META[i].defaultName,
        pawns: [-1, -1, -1],
        failedExitRolls: 0
      });
    }

    var firstPlayer = 0;
    for (var p = 0; p < 4; p++) {
      if (players[p].type !== "off") {
        firstPlayer = p;
        break;
      }
    }

    return {
      players: players,
      currentPlayer: firstPlayer,
      phase: "WAIT_ROLL", // WAIT_ROLL | WAIT_MOVE | ANIMATING | GAME_OVER
      rollsUsedInTurn: 0,
      lastDie: null,
      winner: null,
      turnCount: 0,
      luckProtection: options && options.luckProtection !== undefined ? Boolean(options.luckProtection) : true
    };
  }

  function isSafeTrackIndex(trackIndex) {
    return SAFE_INDICES.indexOf(trackIndex) !== -1;
  }

  function canUseThreeRolls(state, playerIndex) {
    var player = state.players[playerIndex];
    if (!player || player.type === "off") return false;

    var hasBase = false;
    var goalPawns = [];
    for (var i = 0; i < PAWNS_PER_PLAYER; i++) {
      var prog = player.pawns[i];
      if (prog >= 0 && prog < TRACK_LENGTH) {
        return false;
      }
      if (prog < 0) {
        hasBase = true;
      } else {
        goalPawns.push(prog);
      }
    }
    if (!hasBase) return false;

    for (var k = 0; k < goalPawns.length; k++) {
      var expectedSlot = MAX_PROGRESS - k;
      if (goalPawns.indexOf(expectedSlot) === -1) {
        return false;
      }
    }
    return true;
  }

  function rollDieForPlayer(state, playerIndex) {
    var player = state.players[playerIndex];
    var die = Math.floor(Math.random() * 6) + 1;
    var stuckInBase = canUseThreeRolls(state, playerIndex);

    if (state.luckProtection && stuckInBase && die !== 6 && player) {
      var fails = player.failedExitRolls || 0;
      if (fails === 4 && Math.random() < 0.30) {
        die = 6;
      } else if (fails === 5 && Math.random() < 0.58) {
        die = 6;
      } else if (fails >= 6 && Math.random() < 0.85) {
        die = 6;
      }
    }

    if (player) {
      if (die === 6 || !stuckInBase) {
        player.failedExitRolls = 0;
      } else {
        player.failedExitRolls = (player.failedExitRolls || 0) + 1;
      }
    }
    return die;
  }

  function getOpponentAtTrack(state, playerIndex, trackIndex) {
    for (var p = 0; p < 4; p++) {
      if (p === playerIndex) continue;
      var pl = state.players[p];
      if (pl.type === "off") continue;
      for (var i = 0; i < PAWNS_PER_PLAYER; i++) {
        var prog = pl.pawns[i];
        if (prog >= 0 && prog < TRACK_LENGTH) {
          if (getTrackIndex(p, prog) === trackIndex) {
            return { player: p, pawnIndex: i, progress: prog };
          }
        }
      }
    }
    return null;
  }

  function buildMoveSteps(playerIndex, fromProgress, toProgress) {
    var steps = [];
    if (fromProgress < 0 && toProgress === 0) {
      var startIdx = START_INDICES[playerIndex];
      steps.push({
        kind: "track",
        player: playerIndex,
        index: startIdx,
        progress: 0,
        pos: TRACK_COORDS[startIdx]
      });
      return steps;
    }
    for (var p = fromProgress + 1; p <= toProgress; p++) {
      if (p < TRACK_LENGTH) {
        var tIdx = getTrackIndex(playerIndex, p);
        steps.push({
          kind: "track",
          player: playerIndex,
          index: tIdx,
          progress: p,
          pos: TRACK_COORDS[tIdx]
        });
      } else {
        var gIdx = p - TRACK_LENGTH;
        steps.push({
          kind: "goal",
          player: playerIndex,
          index: gIdx,
          progress: p,
          pos: GOAL_COORDS[playerIndex][gIdx]
        });
      }
    }
    return steps;
  }

  function getLegalMoves(state, playerIndex, die) {
    var player = state.players[playerIndex];
    if (!player || player.type === "off") return [];
    var moves = [];

    for (var i = 0; i < PAWNS_PER_PLAYER; i++) {
      var prog = player.pawns[i];

      // Case 1: Pawn in Base (-1) -> can only come out on 6
      if (prog < 0) {
        if (die !== 6) continue;
        if (player.pawns.indexOf(0) !== -1) continue;

        var startTrackIdx = START_INDICES[playerIndex];
        var oppOnStart = getOpponentAtTrack(state, playerIndex, startTrackIdx);
        moves.push({
          playerIndex: playerIndex,
          pawnIndex: i,
          fromProgress: -1,
          toProgress: 0,
          targetTrackIndex: startTrackIdx,
          steps: buildMoveSteps(playerIndex, -1, 0),
          willCapture: oppOnStart,
          landsOnSafe: false,
          entersGoal: false,
          exitsBase: true
        });
        continue;
      }

      // Case 2: Pawn on Track or in Goal
      var target = prog + die;
      if (target > MAX_PROGRESS) continue; // Exact roll required

      if (target >= TRACK_LENGTH) {
        // Entering or advancing inside Goal: no jumping over own pawns!
        var blockedInGoal = false;
        var checkStart = Math.max(TRACK_LENGTH, prog + 1);
        for (var s = checkStart; s <= target; s++) {
          if (player.pawns.indexOf(s) !== -1) {
            blockedInGoal = true;
            break;
          }
        }
        if (blockedInGoal) continue;

        moves.push({
          playerIndex: playerIndex,
          pawnIndex: i,
          fromProgress: prog,
          toProgress: target,
          targetTrackIndex: -1,
          steps: buildMoveSteps(playerIndex, prog, target),
          willCapture: null,
          landsOnSafe: false,
          entersGoal: true,
          exitsBase: false
        });
      } else {
        // Landing on Track
        if (player.pawns.indexOf(target) !== -1) continue;
        var targetTrackIdx = getTrackIndex(playerIndex, target);
        var safe = isSafeTrackIndex(targetTrackIdx);
        var opp = safe ? null : getOpponentAtTrack(state, playerIndex, targetTrackIdx);

        moves.push({
          playerIndex: playerIndex,
          pawnIndex: i,
          fromProgress: prog,
          toProgress: target,
          targetTrackIndex: targetTrackIdx,
          steps: buildMoveSteps(playerIndex, prog, target),
          willCapture: opp,
          landsOnSafe: safe,
          entersGoal: false,
          exitsBase: false
        });
      }
    }

    return moves;
  }

  function applyMove(state, move) {
    var player = state.players[move.playerIndex];
    player.pawns[move.pawnIndex] = move.toProgress;

    var captured = null;
    if (move.willCapture) {
      var cap = move.willCapture;
      state.players[cap.player].pawns[cap.pawnIndex] = -1;
      captured = cap;
    }

    var won = true;
    for (var i = 0; i < PAWNS_PER_PLAYER; i++) {
      if (player.pawns[i] < TRACK_LENGTH) {
        won = false;
        break;
      }
    }
    if (won) {
      state.winner = move.playerIndex;
      state.phase = "GAME_OVER";
    }

    return {
      captured: captured,
      won: won
    };
  }

  function getNextActivePlayer(state, fromPlayer) {
    for (var offset = 1; offset <= 4; offset++) {
      var idx = (fromPlayer + offset) % 4;
      if (state.players[idx].type !== "off") {
        return idx;
      }
    }
    return fromPlayer;
  }

  function isTrackIndexThreatened(state, playerIndex, trackIndex) {
    if (isSafeTrackIndex(trackIndex)) return false;
    for (var p = 0; p < 4; p++) {
      if (p === playerIndex) continue;
      var pl = state.players[p];
      if (pl.type === "off") continue;
      for (var i = 0; i < PAWNS_PER_PLAYER; i++) {
        var prog = pl.pawns[i];
        if (prog >= 0 && prog < TRACK_LENGTH) {
          var oppIdx = getTrackIndex(p, prog);
          var dist = (trackIndex - oppIdx + TRACK_LENGTH) % TRACK_LENGTH;
          if (dist >= 1 && dist <= 6 && prog + dist < TRACK_LENGTH) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function isStalkingOpponent(state, playerIndex, trackIndex) {
    if (trackIndex < 0) return false;
    for (var p = 0; p < 4; p++) {
      if (p === playerIndex) continue;
      var pl = state.players[p];
      if (pl.type === "off") continue;
      for (var i = 0; i < PAWNS_PER_PLAYER; i++) {
        var prog = pl.pawns[i];
        if (prog >= 0 && prog < TRACK_LENGTH) {
          var oppIdx = getTrackIndex(p, prog);
          if (isSafeTrackIndex(oppIdx)) continue;
          var dist = (oppIdx - trackIndex + TRACK_LENGTH) % TRACK_LENGTH;
          if (dist >= 1 && dist <= 5) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function hasPawnOnTrack(state, playerIndex) {
    var pl = state.players[playerIndex];
    if (!pl) return false;
    for (var i = 0; i < PAWNS_PER_PLAYER; i++) {
      if (pl.pawns[i] >= 0 && pl.pawns[i] < TRACK_LENGTH) return true;
    }
    return false;
  }

  function chooseBotMove(state, moves, botMode) {
    if (!moves || moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    var mode = typeof botMode === "string" ? botMode : "bot_normal";
    var pool = moves;

    // Friendly bot (:-) Lieb): never captures if any peaceful move exists
    if (mode === "bot_friendly") {
      var peaceful = moves.filter(function (m) { return !m.willCapture; });
      if (peaceful.length > 0) pool = peaceful;
    }

    var bestMove = pool[0];
    var bestScore = -Infinity;
    var trackHasOwn = hasPawnOnTrack(state, pool[0].playerIndex);

    for (var i = 0; i < pool.length; i++) {
      var m = pool[i];
      var score = 0;

      if (mode === "bot_friendly") {
        if (m.entersGoal) score += 95 + (m.toProgress - TRACK_LENGTH) * 14;
        if (m.exitsBase) score += 40;
        if (m.landsOnSafe) score += 38;
        if (m.fromProgress === 0) score += 20;
        score += m.toProgress * 0.7;
        score += (Math.random() - 0.5) * 44;
      } else if (mode === "bot_fast") {
        // Sprints furthest pawn straight to the goal
        if (m.entersGoal) score += 165 + (m.toProgress - TRACK_LENGTH) * 25;
        score += m.toProgress * 6.5;
        if (m.exitsBase) score += trackHasOwn ? 14 : 60;
        if (m.fromProgress === 0) score += 28;
        if (m.willCapture) score += 12;
        if (m.targetTrackIndex >= 0 && !m.landsOnSafe) {
          if (isTrackIndexThreatened(state, m.playerIndex, m.targetTrackIndex)) {
            score -= 20;
          }
        }
        score += (Math.random() - 0.5) * 16;
      } else if (mode === "bot_mean") {
        // Relentlessly captures & stalks opponents
        if (m.willCapture) {
          var targetIsHuman = state.players[m.willCapture.player].type === "human";
          score += 500 + m.willCapture.progress * 3.0 + (targetIsHuman ? 35 : 0);
        }
        if (m.targetTrackIndex >= 0 && isStalkingOpponent(state, m.playerIndex, m.targetTrackIndex)) {
          score += 58;
        }
        if (m.entersGoal) score += 110 + (m.toProgress - TRACK_LENGTH) * 18;
        if (m.exitsBase) score += 65;
        if (m.fromProgress === 0) score += 35;
        if (m.landsOnSafe) score += 32;
        if (m.fromProgress >= 0 && m.fromProgress < TRACK_LENGTH) {
          var curT = getTrackIndex(m.playerIndex, m.fromProgress);
          if (isTrackIndexThreatened(state, m.playerIndex, curT)) score += 24;
        }
        if (m.targetTrackIndex >= 0 && !m.landsOnSafe) {
          if (isTrackIndexThreatened(state, m.playerIndex, m.targetTrackIndex)) score -= 18;
        }
        score += m.toProgress * 0.8 + (Math.random() - 0.5) * 16;
      } else {
        // bot_normal (:-| Mittel): balanced play
        if (m.entersGoal) score += 120 + (m.toProgress - TRACK_LENGTH) * 18;
        if (m.willCapture) score += 68 + m.willCapture.progress * 1.8;
        if (m.landsOnSafe) score += 44;
        if (m.exitsBase) score += 52;
        if (m.fromProgress === 0) score += 28;
        if (m.fromProgress >= 0 && m.fromProgress < TRACK_LENGTH) {
          var curTrack = getTrackIndex(m.playerIndex, m.fromProgress);
          if (isTrackIndexThreatened(state, m.playerIndex, curTrack)) score += 22;
        }
        if (m.targetTrackIndex >= 0 && !m.landsOnSafe) {
          if (isTrackIndexThreatened(state, m.playerIndex, m.targetTrackIndex)) score -= 28;
        }
        score += m.toProgress * 1.0 + (Math.random() - 0.5) * 36;
      }

      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
    }

    return bestMove;
  }

  global.NoraRules = {
    TRACK_LENGTH: TRACK_LENGTH,
    PAWNS_PER_PLAYER: PAWNS_PER_PLAYER,
    GOAL_SLOTS: GOAL_SLOTS,
    MAX_PROGRESS: MAX_PROGRESS,
    START_INDICES: START_INDICES,
    SAFE_INDICES: SAFE_INDICES,
    PLAYER_META: PLAYER_META,
    PLAYER_MODES: PLAYER_MODES,
    TRACK_COORDS: TRACK_COORDS,
    GOAL_COORDS: GOAL_COORDS,
    BASE_COORDS: BASE_COORDS,
    isBotType: isBotType,
    getModeMeta: getModeMeta,
    getTrackIndex: getTrackIndex,
    getPawnWorldPos: getPawnWorldPos,
    createGameState: createGameState,
    isSafeTrackIndex: isSafeTrackIndex,
    canUseThreeRolls: canUseThreeRolls,
    rollDieForPlayer: rollDieForPlayer,
    getLegalMoves: getLegalMoves,
    applyMove: applyMove,
    getNextActivePlayer: getNextActivePlayer,
    chooseBotMove: chooseBotMove
  };
})(window);
