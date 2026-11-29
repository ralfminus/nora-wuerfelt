(function (global) {
  "use strict";

  var Rules = global.NoraRules;
  var Audio = global.NoraAudio;
  var SceneClass = global.NoraScene;

  var WINNER_STORAGE_KEY = "nora_mensch_winner";

  var setupConfigs = [
    { type: "human", name: "Nora" },
    { type: "bot_friendly", name: "Gelb" },
    { type: "bot_fast", name: "Grün" },
    { type: "bot_normal", name: "Blau" }
  ];
  var luckProtection = true;
  var lastWinner = loadSavedWinner();
  var gameState = null;
  var sceneCtrl = null;
  var gameHasStarted = false;
  var botTimer = null;

  // DOM refs
  var canvas = document.getElementById("stage-canvas");
  var turnColorDot = document.getElementById("turn-color-dot");
  var turnPlayerName = document.getElementById("turn-player-name");
  var rollAttemptsEl = document.getElementById("roll-attempts");
  var attemptDots = [
    document.getElementById("attempt-1"),
    document.getElementById("attempt-2"),
    document.getElementById("attempt-3")
  ];
  var dieResultBadge = document.getElementById("die-result-badge");
  var microPromptEl = document.getElementById("hud-micro-prompt");

  var setupOverlay = document.getElementById("setup-overlay");
  var setupPlayerList = document.getElementById("setup-player-list");
  var luckToggle = document.getElementById("luck-toggle");
  var setupError = document.getElementById("setup-error");
  var btnSetupCancel = document.getElementById("btn-setup-cancel");
  var btnStartGame = document.getElementById("btn-start-game");

  var rulesOverlay = document.getElementById("rules-overlay");
  var btnRules = document.getElementById("btn-rules");
  var btnRulesClose = document.getElementById("btn-rules-close");

  var winOverlay = document.getElementById("win-overlay");
  var winBadge = document.getElementById("win-badge");
  var winHeading = document.getElementById("win-heading");
  var btnWinReplay = document.getElementById("btn-win-replay");
  var btnWinSetup = document.getElementById("btn-win-setup");

  var btnNewGame = document.getElementById("btn-new-game");
  var btnAudio = document.getElementById("btn-audio");
  var labelAudio = document.getElementById("label-audio");

  function loadSavedWinner() {
    try {
      var raw = global.localStorage.getItem(WINNER_STORAGE_KEY);
      if (raw !== null && raw !== "") {
        var idx = Number(raw);
        if (idx >= 0 && idx <= 3) return idx;
      }
    } catch (_) {}
    return null;
  }

  function saveWinner(idx) {
    lastWinner = idx;
    try {
      global.localStorage.setItem(WINNER_STORAGE_KEY, String(idx));
    } catch (_) {}
  }

  function clearBotTimer() {
    if (botTimer) {
      clearTimeout(botTimer);
      botTimer = null;
    }
  }

  function renderSetupList() {
    setupPlayerList.innerHTML = "";
    for (var i = 0; i < 4; i++) {
      (function (idx) {
        var meta = Rules.PLAYER_META[idx];
        var cfg = setupConfigs[idx];

        var row = document.createElement("div");
        row.className = "player-row";

        var idPart = document.createElement("div");
        idPart.className = "player-row-id";

        var swatch = document.createElement("span");
        swatch.className = "player-swatch";
        swatch.style.backgroundColor = meta.css;

        var input = document.createElement("input");
        input.type = "text";
        input.className = "player-name-input";
        input.value = cfg.name;
        input.maxLength = 14;
        input.setAttribute("aria-label", "Name für " + meta.colorName);
        input.addEventListener("input", function () {
          setupConfigs[idx].name = input.value;
        });

        idPart.appendChild(swatch);
        idPart.appendChild(input);

        var seg = document.createElement("div");
        seg.className = "seg-group";

        Rules.PLAYER_MODES.forEach(function (m) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "seg-btn" + (cfg.type === m.key ? " is-active" : "");
          btn.textContent = m.label;
          if (m.title) btn.title = m.title;
          btn.addEventListener("click", function () {
            setupConfigs[idx].type = m.key;
            setupError.hidden = true;
            renderSetupList();
          });
          seg.appendChild(btn);
        });

        row.appendChild(idPart);
        row.appendChild(seg);
        setupPlayerList.appendChild(row);
      })(i);
    }
  }

  function startNewGame() {
    clearBotTimer();
    var activeCount = setupConfigs.filter(function (c) { return c.type !== "off"; }).length;
    if (activeCount < 2) {
      setupError.hidden = false;
      return;
    }
    setupError.hidden = true;
    setupOverlay.hidden = true;
    winOverlay.hidden = true;
    gameHasStarted = true;
    btnSetupCancel.hidden = false;

    luckProtection = Boolean(luckToggle.checked);
    gameState = Rules.createGameState(setupConfigs, { luckProtection: luckProtection });
    sceneCtrl.setCrownOwner(lastWinner, false);
    sceneCtrl.syncFromState(gameState);
    sceneCtrl.setInteractionState(false, []);
    beginTurn();
  }

  function updateHUD(promptText) {
    if (!gameState) return;
    var player = gameState.players[gameState.currentPlayer];
    var meta = Rules.PLAYER_META[player.id];
    var modeMeta = Rules.getModeMeta(player.type);

    turnColorDot.style.backgroundColor = meta.css;
    turnPlayerName.textContent = player.name + (modeMeta.face ? " " + modeMeta.face : "");

    var threeRolls = Rules.canUseThreeRolls(gameState, player.id);
    if (threeRolls && gameState.phase !== "GAME_OVER") {
      rollAttemptsEl.hidden = false;
      for (var i = 0; i < 3; i++) {
        attemptDots[i].classList.toggle("is-active", i < gameState.rollsUsedInTurn);
      }
    } else {
      rollAttemptsEl.hidden = true;
    }

    if (gameState.lastDie) {
      dieResultBadge.hidden = false;
      dieResultBadge.textContent = String(gameState.lastDie);
    } else {
      dieResultBadge.hidden = true;
    }

    if (promptText) {
      microPromptEl.textContent = promptText;
    }
  }

  function beginTurn() {
    if (!gameState || gameState.phase === "GAME_OVER") return;
    var player = gameState.players[gameState.currentPlayer];
    gameState.phase = "WAIT_ROLL";
    gameState.rollsUsedInTurn = 0;
    gameState.lastDie = null;

    sceneCtrl.setActiveDiePlayer(player.id);

    if (player.type === "human") {
      sceneCtrl.setInteractionState(true, []);
      updateHUD(player.name + ": Drücke auf deinen Würfel");
    } else {
      sceneCtrl.setInteractionState(false, []);
      updateHUD(player.name + " überlegt …");
      botTimer = setTimeout(performRoll, 490);
    }
  }

  function performRoll() {
    if (!gameState || gameState.phase !== "WAIT_ROLL") return;
    var player = gameState.players[gameState.currentPlayer];

    gameState.phase = "ANIMATING";
    gameState.rollsUsedInTurn += 1;
    sceneCtrl.setInteractionState(false, []);

    var die = Rules.rollDieForPlayer(gameState, player.id);
    gameState.lastDie = die;

    if (Audio) Audio.playDiceRoll();
    updateHUD(player.name + " würfelt …");

    sceneCtrl.animateDiceRoll(die, function () {
      onRollFinished(die);
    });
  }

  function onRollFinished(die) {
    if (!gameState) return;
    var player = gameState.players[gameState.currentPlayer];
    var legalMoves = Rules.getLegalMoves(gameState, player.id, die);

    if (die === 6) {
      sceneCtrl.celebrateSix(player.id, gameState);
    }

    if (legalMoves.length > 0) {
      gameState.phase = "WAIT_MOVE";
      if (player.type === "human") {
        sceneCtrl.setInteractionState(false, legalMoves);
        if (legalMoves.length === 1) {
          updateHUD("Tippe auf deine Figur oder direkt aufs Zielfeld");
        } else {
          updateHUD("Drücke eine Figur an — drüberfahren zeigt den Weg");
        }
      } else {
        updateHUD(player.name + " zieht (" + die + ")");
        var chosen = Rules.chooseBotMove(gameState, legalMoves, player.type);
        sceneCtrl.showPathPreview(chosen);
        botTimer = setTimeout(function () {
          sceneCtrl.clearPathPreview();
          executeMove(chosen);
        }, 390);
      }
      return;
    }

    // No legal moves
    var canRetry = Rules.canUseThreeRolls(gameState, player.id) && gameState.rollsUsedInTurn < 3;
    if (canRetry) {
      gameState.phase = "WAIT_ROLL";
      if (player.type === "human") {
        sceneCtrl.setInteractionState(true, []);
        updateHUD("Keine 6 — noch " + (3 - gameState.rollsUsedInTurn) + "× würfeln");
      } else {
        updateHUD(player.name + " würfelt nochmal …");
        botTimer = setTimeout(performRoll, 440);
      }
    } else {
      updateHUD(player.name + " kann nicht ziehen");
      botTimer = setTimeout(function () {
        advanceToNextPlayer();
      }, 840);
    }
  }

  function executeMove(move) {
    if (!gameState) return;
    gameState.phase = "ANIMATING";
    sceneCtrl.setInteractionState(false, []);

    var result = Rules.applyMove(gameState, move);
    sceneCtrl.animateMove(move, function () {
      sceneCtrl.syncFromState(gameState);

      if (result.won) {
        var winner = gameState.players[gameState.winner];
        saveWinner(winner.id);
        sceneCtrl.setCrownOwner(winner.id, true);
        sceneCtrl.playWinConfetti();
        if (Audio) Audio.playWinFanfare();
        showWinModal(winner);
        return;
      }

      if (gameState.lastDie === 6) {
        var player = gameState.players[gameState.currentPlayer];
        gameState.phase = "WAIT_ROLL";
        gameState.rollsUsedInTurn = 0;
        if (player.type === "human") {
          sceneCtrl.setInteractionState(true, []);
          updateHUD("Eine 6! " + player.name + " darf nochmal würfeln");
        } else {
          updateHUD(player.name + " hat eine 6 und würfelt nochmal");
          botTimer = setTimeout(performRoll, 490);
        }
      } else {
        advanceToNextPlayer();
      }
    });
  }

  function advanceToNextPlayer() {
    if (!gameState || gameState.phase === "GAME_OVER") return;
    gameState.currentPlayer = Rules.getNextActivePlayer(gameState, gameState.currentPlayer);
    gameState.turnCount += 1;
    beginTurn();
  }

  function showWinModal(winner) {
    var meta = Rules.PLAYER_META[winner.id];
    winBadge.style.backgroundColor = meta.css;
    winHeading.textContent = winner.name + " hat gewonnen!";
    winOverlay.hidden = false;
    updateHUD(winner.name + " hat alle Figuren im Ziel!");
  }

  // Initialize Scene & Event Bindings
  sceneCtrl = new SceneClass(canvas, {
    onDieClick: function () {
      if (!gameState || gameState.phase !== "WAIT_ROLL") return;
      var player = gameState.players[gameState.currentPlayer];
      if (player.type === "human") {
        performRoll();
      }
    },
    onPawnClick: function (move) {
      if (!gameState || gameState.phase !== "WAIT_MOVE") return;
      var player = gameState.players[gameState.currentPlayer];
      if (player.type === "human") {
        executeMove(move);
      }
    }
  });

  luckToggle.addEventListener("change", function () {
    luckProtection = Boolean(luckToggle.checked);
  });

  btnStartGame.addEventListener("click", function () {
    if (Audio) Audio.unlock();
    startNewGame();
  });

  btnSetupCancel.addEventListener("click", function () {
    setupOverlay.hidden = true;
  });

  btnNewGame.addEventListener("click", function () {
    renderSetupList();
    luckToggle.checked = luckProtection;
    btnSetupCancel.hidden = !gameHasStarted;
    setupOverlay.hidden = false;
  });

  btnRules.addEventListener("click", function () {
    rulesOverlay.hidden = false;
  });

  btnRulesClose.addEventListener("click", function () {
    rulesOverlay.hidden = true;
  });

  btnWinReplay.addEventListener("click", function () {
    startNewGame();
  });

  btnWinSetup.addEventListener("click", function () {
    winOverlay.hidden = true;
    renderSetupList();
    luckToggle.checked = luckProtection;
    setupOverlay.hidden = false;
  });

  btnAudio.addEventListener("click", function () {
    var next = !Audio.enabled;
    Audio.setEnabled(next);
    btnAudio.setAttribute("aria-pressed", next ? "true" : "false");
    labelAudio.textContent = next ? "Audio An" : "Audio Aus";
  });

  global.addEventListener("keydown", function (e) {
    if (e.code === "Space" && setupOverlay.hidden && rulesOverlay.hidden && winOverlay.hidden) {
      if (gameState && gameState.phase === "WAIT_ROLL") {
        var player = gameState.players[gameState.currentPlayer];
        if (player.type === "human") {
          e.preventDefault();
          performRoll();
        }
      }
    }
  });

  // Initial Setup render + board preview behind setup card
  renderSetupList();
  luckToggle.checked = luckProtection;
  gameState = Rules.createGameState(setupConfigs, { luckProtection: luckProtection });
  sceneCtrl.setCrownOwner(lastWinner, false);
  sceneCtrl.syncFromState(gameState);
})(window);
