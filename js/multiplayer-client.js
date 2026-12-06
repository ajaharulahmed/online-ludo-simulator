/* Online Ludo Simulator — multiplayer API client. Created by Plibex Mood.
   Talks to the room service over HTTP POST JSON.
   Local mock: same origin (mock-server.js). Production: point API_BASE at the
   Telegram Serverless endpoint once deployed. */
(function (root) {
  'use strict';

  var API_BASE = ''; // same origin by default

  function post(path, body) {
    return fetch(API_BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok || data.error) {
          throw new Error(data.error || ('Request failed (' + res.status + ')'));
        }
        return data;
      });
    });
  }

  root.LudoNet = {
    setBase: function (url) { API_BASE = url || ''; },
    createRoom: function (playerId, name) { return post('/api/createRoom', { playerId: playerId, name: name }); },
    joinRoom: function (code, playerId, name) { return post('/api/joinRoom', { code: code, playerId: playerId, name: name }); },
    startGame: function (code, playerId) { return post('/api/startGame', { code: code, playerId: playerId }); },
    rollDice: function (code, playerId) { return post('/api/rollDice', { code: code, playerId: playerId }); },
    moveToken: function (code, playerId, tokenIdx) { return post('/api/moveToken', { code: code, playerId: playerId, tokenIdx: tokenIdx }); },
    getState: function (code, playerId) { return post('/api/getState', { code: code, playerId: playerId }); }
  };
})(typeof self !== 'undefined' ? self : this);
