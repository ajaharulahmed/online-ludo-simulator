/*
 * Online Ludo Simulator — shared game logic.
 * Works in the browser (window.LudoLogic) and in Node (require).
 * Created by Plibex Mood.
 *
 * Token progress values:
 *   -1     token is in its base yard
 *   0..50  token is on the main 52-square track (relative to its own start)
 *   51..55 token is in its home column
 *   56     token is finished (center) — exact roll required to land here
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LudoLogic = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var COLORS = ['red', 'green', 'yellow', 'blue'];
  var FINISH = 56;
  var TOKENS_PER_PLAYER = 4;

  // Main track: 52 cells [row, col] on a 15x15 board, clockwise from Red start.
  var TRACK = [
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    [0, 7],
    [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [7, 14],
    [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    [14, 7],
    [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    [7, 0],
    [6, 0]
  ];

  // Absolute track index where each color enters the board.
  var START_INDEX = { red: 0, green: 13, yellow: 26, blue: 39 };

  // Safe squares (absolute track indices): the 4 start squares + 4 star squares.
  var SAFE = { 0: true, 8: true, 13: true, 21: true, 26: true, 34: true, 39: true, 47: true };

  // Home columns (5 cells each), progress 51..55.
  var HOME_COLUMN = {
    red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
    green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
    yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
    blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
  };

  // Base yard token spots (cell coords), one per token index.
  var BASE_SPOTS = {
    red: [[1, 1], [1, 4], [4, 1], [4, 4]],
    green: [[1, 10], [1, 13], [4, 10], [4, 13]],
    yellow: [[10, 10], [10, 13], [13, 10], [13, 13]],
    blue: [[10, 1], [10, 4], [13, 1], [13, 4]]
  };

  // playerCount: 2..4. colors: optional array of color names (length = playerCount,
  // unique) — defaults to the first playerCount colors in board order. winTokens:
  // how many finished tokens win the game (4 = classic, 1 = quick mode).
  function createGame(playerCount, colors, winTokens) {
    if (playerCount < 2 || playerCount > 4) {
      throw new Error('playerCount must be 2..4');
    }
    var cols = colors || COLORS.slice(0, playerCount);
    if (!Array.isArray(cols) || cols.length !== playerCount) {
      throw new Error('colors must list one color per player');
    }
    var seenCols = {};
    cols.forEach(function (c) {
      if (COLORS.indexOf(c) === -1) throw new Error('unknown color: ' + c);
      if (seenCols[c]) throw new Error('duplicate color: ' + c);
      seenCols[c] = true;
    });
    var need = winTokens == null ? TOKENS_PER_PLAYER : winTokens;
    if (need < 1 || need > TOKENS_PER_PLAYER) {
      throw new Error('winTokens must be 1..4');
    }
    var players = [];
    for (var i = 0; i < playerCount; i++) {
      players.push({
        color: cols[i],
        tokens: [-1, -1, -1, -1]
      });
    }
    return {
      players: players,
      turn: 0,          // index into players
      dice: null,       // last rolled value, null when waiting for a roll
      phase: 'roll',    // 'roll' | 'move' | 'over'
      winner: null,     // player index once someone reaches winTokens finished tokens
      moveCount: 0,
      winTokens: need,  // finished tokens required to win (4 classic, 1 quick)
      sixStreak: 0,     // consecutive 6s rolled by the current player this turn chain
      forfeit: false    // true after three consecutive 6s: no move, caller must skipTurn
    };
  }

  function absoluteIndex(color, progress) {
    return (START_INDEX[color] + progress) % 52;
  }

  // Board cell [row, col] for rendering a token. Finished tokens (56) map to the center cell.
  function tokenCell(color, tokenIdx, progress) {
    if (progress === -1) return BASE_SPOTS[color][tokenIdx];
    if (progress >= 0 && progress <= 50) return TRACK[absoluteIndex(color, progress)];
    if (progress >= 51 && progress <= 55) return HOME_COLUMN[color][progress - 51];
    return [7, 7]; // center
  }

  function isSafe(progress, color) {
    if (progress < 0 || progress > 50) return true; // base / home column / center are safe
    return !!SAFE[absoluteIndex(color, progress)];
  }

  // New progress if token moves by dice, or null if the move is illegal.
  function moveResult(progress, dice) {
    if (progress === -1) {
      return dice === 6 ? 0 : null;
    }
    if (progress === FINISH) return null;
    var next = progress + dice;
    if (next > FINISH) return null; // exact roll needed to finish
    return next;
  }

  function movableTokens(state, playerIdx, dice) {
    if (state.forfeit) return []; // three consecutive 6s: turn is forfeited
    var out = [];
    var tokens = state.players[playerIdx].tokens;
    for (var i = 0; i < TOKENS_PER_PLAYER; i++) {
      if (moveResult(tokens[i], dice) !== null) out.push(i);
    }
    return out;
  }

  // Roll the dice for the current player. rng: () => float in [0,1). Returns the value.
  // Sets state.dice and state.phase = 'move'. Caller checks movableTokens; if empty,
  // caller should call skipTurn(state) after showing the roll.
  // Three consecutive 6s forfeit the turn: state.forfeit is set and movableTokens
  // returns [] until skipTurn is called.
  function rollDice(state, rng) {
    if (state.phase !== 'roll') throw new Error('not waiting for a roll');
    var value = 1 + Math.floor((rng || Math.random)() * 6);
    state.dice = value;
    state.phase = 'move';
    if (value === 6) {
      state.sixStreak = (state.sixStreak || 0) + 1;
      if (state.sixStreak >= 3) state.forfeit = true;
    } else {
      state.sixStreak = 0;
    }
    return value;
  }

  // Apply a move for the current player. Returns an event object:
  // { from, to, captured: [{player, token}], finishedToken, extraTurn, winner }
  function applyMove(state, tokenIdx) {
    if (state.phase !== 'move') throw new Error('not waiting for a move');
    if (state.forfeit) throw new Error('turn forfeited (three consecutive 6s)');
    var playerIdx = state.turn;
    var player = state.players[playerIdx];
    var dice = state.dice;
    var from = player.tokens[tokenIdx];
    var to = moveResult(from, dice);
    if (to === null) throw new Error('illegal move');

    player.tokens[tokenIdx] = to;
    state.moveCount++;

    var captured = [];
    if (to >= 0 && to <= 50 && !isSafe(to, player.color)) {
      var abs = absoluteIndex(player.color, to);
      for (var p = 0; p < state.players.length; p++) {
        if (p === playerIdx) continue;
        var opp = state.players[p];
        for (var t = 0; t < TOKENS_PER_PLAYER; t++) {
          var op = opp.tokens[t];
          if (op >= 0 && op <= 50 && absoluteIndex(opp.color, op) === abs) {
            opp.tokens[t] = -1;
            captured.push({ player: p, token: t });
          }
        }
      }
    }

    var finishedToken = to === FINISH;
    var winner = null;
    var finishedCount = player.tokens.filter(function (x) { return x === FINISH; }).length;
    if (finishedCount >= (state.winTokens || TOKENS_PER_PLAYER)) {
      winner = playerIdx;
      state.winner = playerIdx;
      state.phase = 'over';
    }

    var extraTurn = winner === null && (dice === 6 || captured.length > 0 || finishedToken);
    state.dice = null;
    if (winner === null) {
      state.phase = 'roll';
      if (!extraTurn) {
        state.turn = (state.turn + 1) % state.players.length;
        state.sixStreak = 0;
      }
    }

    return {
      player: playerIdx,
      token: tokenIdx,
      from: from,
      to: to,
      dice: dice,
      captured: captured,
      finishedToken: finishedToken,
      extraTurn: extraTurn,
      winner: winner
    };
  }

  // Pass the turn without moving (no legal move, three-6s forfeit, or player idle).
  function skipTurn(state) {
    if (state.phase === 'over') return;
    state.dice = null;
    state.phase = 'roll';
    state.forfeit = false;
    state.sixStreak = 0;
    state.turn = (state.turn + 1) % state.players.length;
  }

  // Is a token on the main track threatened by an opponent 1..6 squares behind?
  function inDanger(state, playerIdx, progress) {
    var color = state.players[playerIdx].color;
    if (progress < 0 || progress > 50 || isSafe(progress, color)) return false;
    var abs = absoluteIndex(color, progress);
    for (var p = 0; p < state.players.length; p++) {
      if (p === playerIdx) continue;
      var opp = state.players[p];
      for (var t = 0; t < TOKENS_PER_PLAYER; t++) {
        var op = opp.tokens[t];
        if (op >= 0 && op <= 50) {
          var behind = (abs - absoluteIndex(opp.color, op) + 52) % 52;
          if (behind >= 1 && behind <= 6) return true;
        }
      }
    }
    return false;
  }

  // Would moving this token capture an opponent? Returns captured count.
  function captureCount(state, playerIdx, tokenIdx, dice) {
    var player = state.players[playerIdx];
    var to = moveResult(player.tokens[tokenIdx], dice);
    if (to === null || to < 0 || to > 50 || isSafe(to, player.color)) return 0;
    var abs = absoluteIndex(player.color, to);
    var n = 0;
    for (var p = 0; p < state.players.length; p++) {
      if (p === playerIdx) continue;
      var opp = state.players[p];
      for (var t = 0; t < TOKENS_PER_PLAYER; t++) {
        var op = opp.tokens[t];
        if (op >= 0 && op <= 50 && absoluteIndex(opp.color, op) === abs) n++;
      }
    }
    return n;
  }

  // Sensible computer move: capture > finish > leave base > escape danger >
  // land on safe square > move the token closest to home.
  function chooseAiMove(state, playerIdx, dice) {
    var movable = movableTokens(state, playerIdx, dice);
    if (movable.length === 0) return null;
    var player = state.players[playerIdx];
    var best = null;
    var bestScore = -Infinity;
    for (var i = 0; i < movable.length; i++) {
      var ti = movable[i];
      var from = player.tokens[ti];
      var to = moveResult(from, dice);
      var score = to; // base preference: token closest to home
      if (captureCount(state, playerIdx, ti, dice) > 0) score += 1000;
      if (to === FINISH) score += 800;
      if (from === -1) score += 600;
      if (inDanger(state, playerIdx, from)) score += 400;
      if (to >= 0 && to <= 50 && isSafe(to, player.color)) score += 200;
      if (to >= 51) score += 100; // entering home column is safe progress
      if (score > bestScore) {
        bestScore = score;
        best = ti;
      }
    }
    return best;
  }

  // Rank players: most finished tokens first, then highest total progress.
  function rankings(state) {
    var rows = state.players.map(function (p, idx) {
      var finished = p.tokens.filter(function (x) { return x === FINISH; }).length;
      var progress = p.tokens.reduce(function (s, x) { return s + Math.max(x, 0); }, 0);
      return { player: idx, color: p.color, finished: finished, progress: progress };
    });
    rows.sort(function (a, b) {
      if (b.finished !== a.finished) return b.finished - a.finished;
      return b.progress - a.progress;
    });
    return rows;
  }

  return {
    COLORS: COLORS,
    FINISH: FINISH,
    TOKENS_PER_PLAYER: TOKENS_PER_PLAYER,
    TRACK: TRACK,
    START_INDEX: START_INDEX,
    SAFE: SAFE,
    HOME_COLUMN: HOME_COLUMN,
    BASE_SPOTS: BASE_SPOTS,
    createGame: createGame,
    absoluteIndex: absoluteIndex,
    tokenCell: tokenCell,
    isSafe: isSafe,
    moveResult: moveResult,
    movableTokens: movableTokens,
    rollDice: rollDice,
    applyMove: applyMove,
    skipTurn: skipTurn,
    inDanger: inDanger,
    captureCount: captureCount,
    chooseAiMove: chooseAiMove,
    rankings: rankings
  };
});
