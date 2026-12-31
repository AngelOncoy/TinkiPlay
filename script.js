(function(){
  'use strict';

  /* ========================================================================
     CONSTANTES
     ======================================================================== */
  var STORAGE_KEYS = {
    players: 'tinkiplay_players_v1',
    yoNuncaShown: 'tinkiplay_yonunca_shown_v1',
    masProbableShown: 'tinkiplay_masprobable_shown_v1'
  };

  // Claves anteriores (cuando la app se llamaba "Ronda"): se leen una vez para
  // no perder los jugadores ni las frases ya vistas.
  var LEGACY_KEYS = {
    tinkiplay_players_v1: 'ronda_players_v1',
    tinkiplay_yonunca_shown_v1: 'ronda_yonunca_shown_v1',
    tinkiplay_masprobable_shown_v1: 'ronda_masprobable_shown_v1'
  };

  var TODITO_CARDS = ['J', 'Q', 'K', 'A'];
  var TODITO_PARTY_CARDS = ['J', 'Q', 'K', 'A', '2', '3', '4', '5'];

  // Significado de cada carta. "effect" define qué rama de lógica se ejecuta.
  var CARD_MEANINGS = {
    'J': { effect: 'left',  label: 'toma el jugador de tu IZQUIERDA' },
    'Q': { effect: 'right', label: 'toma el jugador de tu DERECHA' },
    'K': { effect: 'self',  label: '¡tú tomas!' },
    'A': { effect: 'choose',label: 'elige quién toma' },
    '2': { effect: 'women', label: '¡las mujeres toman!' },
    '3': { effect: 'men',   label: '¡los hombres toman!' },
    '4': { effect: 'all',   label: '¡todos toman!' },
    '5': { effect: 'rule',  label: 'pon una regla' }
  };

  // Se quito el '5' del mazo de Carta Mayor a pedido: ahora son 12 valores.
  // Los enunciados de "Yo nunca nunca" y "Quien es mas probable" viven en
  // yo-nunca-nunca.js y mas-probable.js (se cargan antes que este archivo,
  // por eso YO_NUNCA_STATEMENTS y MAS_PROBABLE_STATEMENTS ya existen aqui).


  // Cartas de la baraja de marca (cards/): el palo es solo visual en estos juegos
  var SUITS = ['corazon', 'oro', 'trebol', 'pica'];
  var SUIT_NAMES = { corazon: 'corazón', oro: 'oro', trebol: 'trébol', pica: 'pica' };
  function randomSuit(){ return SUITS[Math.floor(Math.random() * SUITS.length)]; }
  // 2, J, Q y 8 sin la cinta de efecto (cards/normal/)
  var PLAIN = ['2', 'J', 'Q', '8'];
  function cardSrc(rank, suit){ return '/cards/' + (PLAIN.indexOf(rank) !== -1 ? 'normal/' : '') + rank + '-' + suit + '.svg'; }
  function setCard(img, rank, suit){
    img.src = cardSrc(rank, suit);
    img.alt = rank + ' de ' + SUIT_NAMES[suit];
  }

  // Ícono del sprite de index.html
  function icon(name){ return '<svg class="i" aria-hidden="true"><use href="#i-' + name + '"/></svg>'; }



  /* ========================================================================
     ESTADO EN MEMORIA
     ======================================================================== */
  var state = {
    players: [],
    todito: {
      type: 'todito',        // 'todito' | 'todito-party'
      deck: TODITO_CARDS,
      currentIndex: 0,
      hasDrawn: false,
      currentCard: null,
      selectedDrinker: null,
      activeRule: null       // { ownerIndex, text }
    },
    statement: {
      category: null,        // 'yoNunca' | 'masProbable'
      pool: [],
      shownIndices: [],
      currentIndex: null
    },
    cartaMayor: {
      currentIndex: 0,
      currentCardIdx: 0,
      awaitingGuess: true
    }
  };

  /* ========================================================================
     PERSISTENCIA (localStorage)
     ======================================================================== */
  function safeGet(key){
    try {
      var raw = localStorage.getItem(key);
      if (!raw && LEGACY_KEYS[key]){
        raw = localStorage.getItem(LEGACY_KEYS[key]);
        if (raw){
          localStorage.setItem(key, raw);
          localStorage.removeItem(LEGACY_KEYS[key]);
        }
      }
      return raw ? JSON.parse(raw) : null;
    } catch (e){ return null; }
  }
  function safeSet(key, value){
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (e){ /* almacenamiento no disponible: seguimos sin persistir */ }
  }

  function loadPlayers(){
    var saved = safeGet(STORAGE_KEYS.players);
    state.players = Array.isArray(saved) ? saved : [];
  }
  function savePlayers(){ safeSet(STORAGE_KEYS.players, state.players); }

  function shownKeyFor(category){
    // 'yoNunca-picante' / 'masProbable-picante' llevan su propio registro
    var hot = /-picante$/.test(category);
    var base = hot ? category.replace(/-picante$/, '') : category;
    var key = base === 'yoNunca' ? STORAGE_KEYS.yoNuncaShown : STORAGE_KEYS.masProbableShown;
    return hot ? key + '_picante' : key;
  }
  function loadShown(category){
    var saved = safeGet(shownKeyFor(category));
    return Array.isArray(saved) ? saved : [];
  }
  function saveShown(category, arr){ safeSet(shownKeyFor(category), arr); }

  /* ========================================================================
     NAVEGACIÓN
     ======================================================================== */
  function showScreen(id){
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++){ screens[i].classList.remove('active'); }
    document.getElementById(id).classList.add('active');
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent('tinki:screen', { detail: id }));
  }

  /* ========================================================================
     UTILIDADES DE JUGADORES (posiciones en círculo horario)
     ======================================================================== */
  // Contador de turnos para el modo Regla global (lo define party-games.js)
  function turnTick(){ if (window.TinkiPlay && window.TinkiPlay.turnTick) window.TinkiPlay.turnTick(); }
  function leftOf(index){ return (index + 1) % state.players.length; }
  function rightOf(index){ return (index - 1 + state.players.length) % state.players.length; }

  /* ========================================================================
     ANILLO DE TURNO — SVG generado dinámicamente
     ======================================================================== */
  function renderTurnRing(container, count, activeIndex){
    if (!count){ container.innerHTML = ''; return; }
    var size = 104, cx = size / 2, cy = size / 2, r = 38;
    var parts = ['<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" class="ring-track"></circle>'];

    for (var i = 0; i < count; i++){
      var angle = (-90 + i * (360 / count)) * Math.PI / 180;
      var x = (cx + r * Math.cos(angle)).toFixed(1);
      var y = (cy + r * Math.sin(angle)).toFixed(1);
      var isActive = i === activeIndex;
      if (isActive){
        parts.push('<circle cx="' + x + '" cy="' + y + '" r="12" class="ring-halo"></circle>');
      }
      parts.push('<circle cx="' + x + '" cy="' + y + '" r="' + (isActive ? 8 : 4.5) +
        '" class="ring-dot' + (isActive ? ' ring-dot--active' : '') + '"></circle>');
    }
    container.innerHTML = '<svg viewBox="0 0 ' + size + ' ' + size + '" class="turn-ring-svg" aria-hidden="true">' +
      parts.join('') + '</svg>';
  }

  /* ========================================================================
     PANTALLA 1 · JUGADORES
     ======================================================================== */
  var playersListEl = document.getElementById('players-list');
  var playersHintEl = document.getElementById('players-hint');
  var btnGoMenu = document.getElementById('btn-go-menu');
  var btnClearPlayers = document.getElementById('btn-clear-players');
  var formAddPlayer = document.getElementById('form-add-player');
  var inputPlayerName = document.getElementById('input-player-name');

  var seated = []; // la lista como estaba la última vez
  function renderPlayers(){
    reseat(seated);
    seated = state.players.slice();
    playersListEl.innerHTML = '';
    state.players.forEach(function(name, index){
      var li = document.createElement('li');
      li.className = 'player-row';
      li.innerHTML =
        '<span class="player-row__index">' + (index + 1) + '</span>' +
        '<span class="player-row__name"></span>' +
        '<span class="player-row__actions">' +
          '<button type="button" class="btn-up" aria-label="Mover arriba"' + (index === 0 ? ' disabled' : '') + '>' + icon('up') + '</button>' +
          '<button type="button" class="btn-down" aria-label="Mover abajo"' + (index === state.players.length - 1 ? ' disabled' : '') + '>' + icon('down') + '</button>' +
          '<button type="button" class="btn-remove" aria-label="Eliminar">' + icon('x') + '</button>' +
        '</span>';
      li.querySelector('.player-row__name').textContent = name;
      li.querySelector('.btn-up').addEventListener('click', function(){ movePlayer(index, -1); });
      li.querySelector('.btn-down').addEventListener('click', function(){ movePlayer(index, 1); });
      li.querySelector('.btn-remove').addEventListener('click', function(){ removePlayer(index); });
      li.querySelector('.player-row__index').addEventListener('pointerdown', function(e){ startDrag(e, li, index); });
      playersListEl.appendChild(li);
    });

    var count = state.players.length;
    var online = document.body.classList.contains('room-online');
    playersHintEl.textContent = online
      ? (count < 2 ? 'Que tus amigos escaneen el QR para entrar.' : count + ' jugadores. ¡Listos para jugar!')
      : count === 0 ? 'Los nombres son opcionales: solo los juegos por turnos los usan.'
      : count === 1 ? 'Agrega a los demás, o entra a jugar.'
      : count + ' jugadores. ¡Listos para jugar!';
    playersHintEl.classList.toggle('hint--ready', count > 1);
    document.getElementById('menu-players-chip').classList.toggle('hidden', count === 0);
    document.getElementById('menu-players-chip').textContent = count + (count === 1 ? ' jugador' : ' jugadores');
    btnClearPlayers.classList.toggle('hidden', count === 0 || online);

    // Hook del multijugador (marca quién está conectado desde su celular)
    if (window.TinkiPlay && typeof window.TinkiPlay.onPlayersRendered === 'function'){
      window.TinkiPlay.onPlayersRendered(playersListEl);
    }
    document.dispatchEvent(new CustomEvent('tinki:players'));
  }

  // Alguien entró, salió o cambió de sitio a media partida: el turno sigue
  // siendo de la misma persona
  function reseat(old){
    var now = state.players, t = state.todito, cm = state.cartaMayor;
    if (!now.length){ t.started = cm.started = false; return; }
    if (!old.length || old.join('|') === now.join('|')) return;
    function at(i){ return now[i] === old[i] ? i : now.indexOf(old[i]); }
    if (t.started){
      if (t.activeRule){
        t.activeRule.ownerIndex = at(t.activeRule.ownerIndex);
        if (t.activeRule.ownerIndex === -1) t.activeRule = null;
      }
      var i = at(t.currentIndex);
      if (t.selectedDrinker !== null && (t.selectedDrinker = at(t.selectedDrinker)) === -1) t.selectedDrinker = null;
      if (i === -1){ // se fue justo el del turno: sigue el siguiente
        t.currentIndex %= now.length;
        t.hasDrawn = false; t.selectedDrinker = null;
        renderToditoTurn();
      } else {
        t.currentIndex = i;
        renderTurnRing(toditoRingEl, now.length, i);
        updateRuleBanner();
        if (!toditoChooseEl.classList.contains('hidden')) renderChooseDrinker();
      }
    }
    if (cm.started){
      var j = at(cm.currentIndex);
      if (j === -1){ cm.currentIndex %= now.length; renderCartaMayorTurn(); }
      else {
        cm.currentIndex = j;
        renderTurnRing(cmRingEl, now.length, j);
        if (cm.phase === 'give') openCmGive();
      }
    }
  }

  /* --- Deshacer: devuelve la lista a como estaba antes de quitar a alguien --- */
  var undoBarEl = document.getElementById('players-undo');
  var undo = { list: null, timer: null };
  function hideUndo(){
    clearTimeout(undo.timer);
    undo.list = null;
    undoBarEl.classList.add('hidden');
  }
  function offerUndo(previous, text){
    hideUndo();
    // En sala no aplica: quitar a alguien también lo desconecta
    if (document.body.classList.contains('room-online')) return;
    undo.list = previous;
    document.getElementById('players-undo-text').textContent = text;
    undoBarEl.classList.remove('hidden');
    undo.timer = setTimeout(hideUndo, 8000);
  }
  document.getElementById('btn-players-undo').addEventListener('click', function(){
    if (undo.list) setPlayers(undo.list);
  });

  // Reemplaza la lista completa (lo usa el modo sala online)
  function setPlayers(list){
    hideUndo();
    state.players = list.slice();
    savePlayers();
    renderPlayers();
  }

  function addPlayer(rawName){
    var name = rawName.trim();
    if (!name) return;
    hideUndo();
    state.players.push(name);
    savePlayers();
    renderPlayers();
  }
  function removePlayer(index){
    var previous = state.players.slice();
    state.players.splice(index, 1);
    savePlayers();
    renderPlayers();
    offerUndo(previous, 'Quitaste a ' + previous[index]);
  }
  function movePlayer(index, delta){
    var newIndex = index + delta;
    if (newIndex < 0 || newIndex >= state.players.length) return;
    hideUndo();
    state.players.splice(newIndex, 0, state.players.splice(index, 1)[0]);
    savePlayers();
    renderPlayers();
  }

  // Arrastrar desde el número. Se mueven las filas vecinas y no la arrastrada,
  // porque sacarla del DOM cortaría el gesto táctil.
  function startDrag(e, li, index){
    if (e.button) return;
    e.preventDefault();
    var handle = e.currentTarget;
    var startY = e.pageY, startTop = li.offsetTop, target = index;
    try { handle.setPointerCapture(e.pointerId); } catch (err) {}
    li.classList.add('is-dragging');

    function move(ev){
      var dragged = startTop + ev.pageY - startY;
      var prev = li.previousElementSibling, next = li.nextElementSibling;
      while (prev && dragged < prev.offsetTop + prev.offsetHeight / 2){
        playersListEl.insertBefore(prev, li.nextSibling);
        target--; prev = li.previousElementSibling;
      }
      while (next && dragged + li.offsetHeight > next.offsetTop + next.offsetHeight / 2){
        playersListEl.insertBefore(next, li);
        target++; next = li.nextElementSibling;
      }
      li.style.transform = 'translateY(' + (dragged - li.offsetTop) + 'px)';
    }
    function end(ev){
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      if (!li.isConnected) return; // la lista se redibujó (alguien entró a la sala)
      if (ev.type === 'pointerup' && target !== index) movePlayer(index, target - index);
      else renderPlayers();
    }
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  formAddPlayer.addEventListener('submit', function(e){
    e.preventDefault();
    var mp = window.TinkiPlay.mp;
    if (mp && mp.isHost()) mp.addMate(inputPlayerName.value); // en sala: juega en el celular de otro
    else addPlayer(inputPlayerName.value);
    inputPlayerName.value = '';
    inputPlayerName.focus();
  });
  btnClearPlayers.addEventListener('click', function(){
    if (state.players.length === 0) return;
    var previous = state.players;
    state.players = [];
    savePlayers();
    renderPlayers();
    offerUndo(previous, 'Vaciaste la lista');
  });
  btnGoMenu.addEventListener('click', function(){ showScreen('screen-menu'); });

  /* ========================================================================
     PANTALLA 2 · MENÚ
     ======================================================================== */
  document.getElementById('game-grid').addEventListener('click', function(e){
    var card = e.target.closest('.game-card');
    if (!card) return;
    var game = card.getAttribute('data-game');
    if (game === 'todito' || game === 'todito-party'){
      initTodito(game);
      showScreen('screen-todito');
    } else if (game === 'yo-nunca'){
      initStatement('yoNunca');
      showScreen('screen-statement');
    } else if (game === 'mas-probable'){
      initStatement('masProbable');
      showScreen('screen-statement');
    } else if (game === 'carta-mayor'){
      initCartaMayor();
      showScreen('screen-carta-mayor');
    } else if (game === 'blackjack' && window.Blackjack){
      window.Blackjack.open();
    } else if (game === 'golpeado' && window.Golpeado){
      window.Golpeado.open();
    } else if (game === 'tinkuno' && window.TinkUno){
      window.TinkUno.open();
    } else if (game === 'carta-party' && window.CartaParty){
      window.CartaParty.open();
    }
  });

  // Botones "volver" (compartidos por todas las pantallas de juego)
  document.querySelectorAll('.btn-back').forEach(function(btn){
    btn.addEventListener('click', function(){
      showScreen(btn.getAttribute('data-target'));
    });
  });

  /* ========================================================================
     PANTALLA 3 · TODITO / TODITO PARTY
     ======================================================================== */
  var toditoTitleEl = document.getElementById('todito-title');
  var toditoRingEl = document.getElementById('todito-ring');
  var toditoCurrentPlayerEl = document.getElementById('todito-current-player');
  var toditoCardEl = document.getElementById('todito-card');
  var toditoStatusEl = document.getElementById('todito-status');
  var toditoResultEl = document.getElementById('todito-result');
  var toditoChooseEl = document.getElementById('todito-choose-drinker');
  var toditoRuleInputEl = document.getElementById('todito-rule-input');
  var inputRuleText = document.getElementById('input-rule-text');
  var ruleBannerEl = document.getElementById('rule-banner');
  var btnDrawCard = document.getElementById('btn-draw-card');
  var btnNextTurn = document.getElementById('btn-next-turn');
  var btnSaveRule = document.getElementById('btn-save-rule');

  function initTodito(type){
    var old = state.todito;
    if (old.started && old.type === type && state.players[old.currentIndex]) return; // volver del menú no reinicia
    state.todito = {
      started: true,
      type: type,
      deck: type === 'todito-party' ? TODITO_PARTY_CARDS : TODITO_CARDS,
      currentIndex: 0,
      hasDrawn: false,
      currentCard: null,
      selectedDrinker: null,
      activeRule: null
    };
    toditoTitleEl.textContent = type === 'todito-party' ? 'Todito Party' : 'Todito';
    renderToditoTurn();
  }

  function renderToditoTurn(){
    var t = state.todito;
    toditoCurrentPlayerEl.textContent = state.players[t.currentIndex];
    renderTurnRing(toditoRingEl, state.players.length, t.currentIndex);

    // Tarjeta oculta hasta que se saque
    toditoCardEl.classList.add('hidden');
    toditoCardEl.classList.remove('is-revealed');
    toditoStatusEl.textContent = state.players[t.currentIndex] + ', saca una carta.';
    toditoResultEl.classList.add('hidden');
    toditoChooseEl.classList.add('hidden');
    toditoChooseEl.innerHTML = '';
    toditoRuleInputEl.classList.add('hidden');
    inputRuleText.value = '';

    btnDrawCard.classList.remove('hidden');
    btnDrawCard.disabled = false;
    btnNextTurn.classList.add('hidden');
    btnNextTurn.disabled = true;

    updateRuleBanner();
  }

  function updateRuleBanner(){
    var rule = state.todito.activeRule;
    if (rule){
      var ownerName = state.players[rule.ownerIndex];
      ruleBannerEl.innerHTML = '<strong>Regla de ' + escapeHtml(ownerName) + ':</strong> ' +
        (rule.text ? escapeHtml(rule.text) : '¡Se aplica hasta que le vuelva a tocar!');
      ruleBannerEl.classList.remove('hidden');
    } else {
      ruleBannerEl.classList.add('hidden');
    }
  }

  function escapeHtml(str){
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  btnDrawCard.addEventListener('click', function(){
    var t = state.todito;
    if (t.hasDrawn) return;
    var card = t.deck[Math.floor(Math.random() * t.deck.length)];
    t.currentCard = card;
    t.hasDrawn = true;

    window.TinkiPlay.sound.play('carta');
    setCard(toditoCardEl, card, randomSuit());
    toditoCardEl.classList.remove('hidden');
    toditoCardEl.classList.add('is-revealed');
    btnDrawCard.classList.add('hidden');

    resolveCard(card);
  });

  function resolveCard(card){
    var t = state.todito;
    var meta = CARD_MEANINGS[card];
    var name = state.players[t.currentIndex];
    toditoStatusEl.textContent = name + ' sacó la carta ' + card;

    if (meta.effect === 'left'){
      var leftName = state.players[leftOf(t.currentIndex)];
      showResult({ who: leftName, what: 'toma', note: 'A la izquierda de ' + name, drink: true });
      enableNext();
    } else if (meta.effect === 'right'){
      var rightName = state.players[rightOf(t.currentIndex)];
      showResult({ who: rightName, what: 'toma', note: 'A la derecha de ' + name, drink: true });
      enableNext();
    } else if (meta.effect === 'self'){
      showResult({ who: name, what: 'toma', note: 'Le salió la K', drink: true });
      enableNext();
    } else if (meta.effect === 'women'){
      showResult({ who: 'Las mujeres', what: 'toman', drink: true });
      enableNext();
    } else if (meta.effect === 'men'){
      showResult({ who: 'Los hombres', what: 'toman', drink: true });
      enableNext();
    } else if (meta.effect === 'all'){
      showResult({ who: 'Todos', what: 'toman', drink: true });
      enableNext();
    } else if (meta.effect === 'choose'){
      showResult({ text: name + ', elige quién toma.' });
      renderChooseDrinker();
    } else if (meta.effect === 'rule'){
      showResult({ text: name + ' pone una regla nueva.' });
      toditoRuleInputEl.classList.remove('hidden');
    }
  }

  function showResult(r){ window.TinkiPlay.showResult(toditoResultEl, r); }

  function enableNext(){
    btnNextTurn.classList.remove('hidden');
    btnNextTurn.disabled = false;
  }

  function renderChooseDrinker(){
    toditoChooseEl.innerHTML = '';
    toditoChooseEl.classList.remove('hidden');
    state.players.forEach(function(name, idx){
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.textContent = name;
      btn.classList.toggle('chip--selected', state.todito.selectedDrinker === idx);
      btn.addEventListener('click', function(){
        state.todito.selectedDrinker = idx;
        var chips = toditoChooseEl.querySelectorAll('.chip');
        chips.forEach(function(c){ c.classList.remove('chip--selected'); });
        btn.classList.add('chip--selected');
        showResult({ who: name, what: 'toma', note: 'Lo eligió ' + state.players[state.todito.currentIndex], drink: true });
        enableNext();
      });
      toditoChooseEl.appendChild(btn);
    });
  }

  btnSaveRule.addEventListener('click', function(){
    var t = state.todito;
    var text = inputRuleText.value.trim();
    t.activeRule = { ownerIndex: t.currentIndex, text: text };
    updateRuleBanner();
    showResult('Regla activada hasta que vuelva tu turno.', false);
    toditoRuleInputEl.classList.add('hidden');
    enableNext();
  });

  btnNextTurn.addEventListener('click', function(){
    var t = state.todito;
    t.currentIndex = leftOf(t.currentIndex); // el turno pasa a la izquierda (sentido horario)
    turnTick();
    t.hasDrawn = false;
    t.currentCard = null;
    t.selectedDrinker = null;

    // La regla activa se apaga solo cuando el turno vuelve a su dueño (dio toda la vuelta)
    if (t.activeRule && t.currentIndex === t.activeRule.ownerIndex){
      t.activeRule = null;
    }
    renderToditoTurn();
  });

  /* ========================================================================
     PANTALLA 4 · YO NUNCA NUNCA / QUIÉN ES MÁS PROBABLE
     ======================================================================== */
  var statementTitleEl = document.getElementById('statement-title');
  var statementTextEl = document.getElementById('statement-text');
  var statementProgressEl = document.getElementById('statement-progress');
  var btnStatementNext = document.getElementById('btn-statement-next');
  var btnStatementExit = document.getElementById('btn-statement-exit');

  var statementCardEl = document.getElementById('statement-card');

  // El mazo junta tres grupos: las del juego [0, baseLen), las picantes
  // [baseLen, hotEnd) y las que agregó el grupo [hotEnd, fin). Lo ya mostrado
  // se guarda por texto: agregar o borrar frases no desordena la cuenta.
  function fillPool(category){
    var pool = category === 'yoNunca' ? YO_NUNCA_STATEMENTS : MAS_PROBABLE_STATEMENTS;
    var picante = window.TinkiPicante ? window.TinkiPicante.extra(category) : [];
    var own = window.TinkiFrases ? window.TinkiFrases.of(category) : [];
    var s = state.statement;
    s.category = category;
    s.baseLen = pool.length;
    s.hotEnd = pool.length + picante.length;
    s.storeKey = picante.length ? category + '-picante' : category;
    s.pool = pool.concat(picante, own);
    s.shownIndices = loadShown(s.storeKey).map(function(t){ return s.pool.indexOf(t); }).filter(function(k, n, all){ return k !== -1 && all.indexOf(k) === n; });
    return picante.length > 0;
  }
  function initStatement(category){
    var s = state.statement, same = s.category === category && s.currentIndex !== null, now = same && s.pool[s.currentIndex], key = s.storeKey;
    var hot = fillPool(category);
    if (same && s.storeKey === key && s.pool.indexOf(now) !== -1){ // volver del menú: sigue la misma frase
      s.currentIndex = s.pool.indexOf(now);
      showStatementProgress(false);
      return;
    }
    state.statement.lastHot = false;
    statementTitleEl.textContent = category === 'yoNunca' ? 'Yo nunca nunca' : 'Quién es más probable';
    statementCardEl.setAttribute('data-category', category);
    // Recién encendido el Fueguito, la primera carta ya es picante
    pickNextStatement(hot);
  }

  function pickNextStatement(forceHot){
    var s = state.statement;
    function left(from, to){
      var out = [];
      for (var i = from; i < to; i++) if (s.shownIndices.indexOf(i) === -1) out.push(i);
      return out;
    }
    // Las propias que faltan salen seguido, cerca de una de cada tres
    var bucket = forceHot === true ? [] : left(s.hotEnd, s.pool.length), reset = false;
    if (!bucket.length || Math.random() > 0.35){
      // Después de una normal casi siempre toca picante; dos picantes seguidas, de vez en cuando
      var hot = s.hotEnd > s.baseLen && (forceHot === true || Math.random() < (s.lastHot ? 0.2 : 0.85));
      var from = hot ? s.baseLen : 0, to = hot ? s.hotEnd : s.baseLen;
      bucket = left(from, to);
      if (!bucket.length){ // se acabó ese grupo: se rebaraja solo él (y las propias, con las del juego)
        s.shownIndices = s.shownIndices.filter(function(k){ return hot ? k < from || k >= to : k >= s.baseLen && k < s.hotEnd; });
        bucket = left(from, to);
        reset = true;
      }
    }
    var pick = bucket[Math.floor(Math.random() * bucket.length)];
    s.currentIndex = pick;
    s.lastHot = pick >= s.baseLen && pick < s.hotEnd;
    s.shownIndices.push(pick);
    saveShown(s.storeKey, s.shownIndices.map(function(k){ return s.pool[k]; }));

    statementTextEl.textContent = s.pool[pick];
    window.TinkiPlay.sound.play('carta');
    statementCardEl.classList.toggle('is-hot', s.lastHot);
    statementCardEl.classList.remove('is-dealt'); void statementCardEl.offsetWidth; statementCardEl.classList.add('is-dealt');
    showStatementProgress(reset);
  }
  function showStatementProgress(reset){
    var s = state.statement;
    statementProgressEl.textContent = (reset ? 'Nueva ronda de frases. ' : '') +
      s.shownIndices.length + ' de ' + s.pool.length + ' mostradas';
  }
  function playingStatement(){
    var active = document.querySelector('.screen.active');
    return active && active.id === 'screen-statement' && state.statement.category;
  }

  // Fueguito o interruptor del menú: si se está jugando, cambia el mazo al toque
  document.addEventListener('tinki:picante', function(){
    if (playingStatement()) initStatement(state.statement.category);
  });
  // Frases nuevas a media partida: entran al mazo sin cambiar la carta que se está viendo
  document.addEventListener('tinki:frases', function(){
    if (!playingStatement()) return;
    var s = state.statement, now = s.pool[s.currentIndex];
    fillPool(s.category);
    s.currentIndex = s.pool.indexOf(now);
    showStatementProgress(false);
  });

  btnStatementNext.addEventListener('click', function(){ pickNextStatement(); turnTick(); });
  btnStatementExit.addEventListener('click', function(){ showScreen('screen-menu'); });

  /* ========================================================================
     PANTALLA 5 · CARTA MAYOR
     ======================================================================== */
  var cmRingEl = document.getElementById('cm-ring');
  var cmCurrentPlayerEl = document.getElementById('cm-current-player');
  var cmNumCurrentEl = document.getElementById('cm-num-current');
  var cmNumNextEl = document.getElementById('cm-num-next');
  var cmNumNextWrapperEl = document.getElementById('cm-num-next-wrapper');
  var cmStreakEl = document.getElementById('cm-streak');
  var cmStatusEl = document.getElementById('cm-status');
  var cmResultEl = document.getElementById('cm-result');
  var cmGiveEl = document.getElementById('cm-give');
  var cmGuessButtonsEl = document.getElementById('cm-guess-buttons');
  var cmDecideButtonsEl = document.getElementById('cm-decide-buttons');
  var btnCmNext = document.getElementById('btn-cm-next');

  // Reglas: números del 1 al 100. Fallar en el primer intento = 1 sorbo.
  // Tras acertar se puede pasar el turno (a salvo) o seguir la racha:
  // fallar en racha = 2 sorbos; 3 aciertos seguidos = mandas 2 sorbos.
  // Adivinar "Igual" y acertar = mandas 2 sorbos al toque.
  var CM_STREAK_GOAL = 3;
  function randomNumber(){ return 1 + Math.floor(Math.random() * 100); }

  function initCartaMayor(){
    var old = state.cartaMayor;
    if (old.started && state.players[old.currentIndex]) return; // volver del menú no reinicia
    state.cartaMayor = {
      started: true,
      currentIndex: 0,
      current: randomNumber(),
      streak: 0,
      phase: 'guess',          // guess | decide | give | done
      awaitingGuess: true
    };
    renderCartaMayorTurn();
  }

  function setNumber(el, n){
    el.classList.remove('is-back');
    el.textContent = String(n);
    el.removeAttribute('aria-label');
  }

  function renderStreak(){
    var dots = cmStreakEl.children;
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('is-on', i < state.cartaMayor.streak);
  }

  function showCmPhase(phase){
    var cm = state.cartaMayor;
    cm.phase = phase;
    cm.awaitingGuess = phase === 'guess';
    cmGuessButtonsEl.classList.toggle('hidden', phase !== 'guess');
    cmDecideButtonsEl.classList.toggle('hidden', phase !== 'decide');
    cmGiveEl.classList.toggle('hidden', phase !== 'give');
    btnCmNext.classList.toggle('hidden', phase !== 'done');
  }

  // Nueva adivinanza del mismo jugador (inicio de turno o seguir la racha)
  function renderCmGuess(){
    var cm = state.cartaMayor;
    var name = state.players[cm.currentIndex];
    cmCurrentPlayerEl.textContent = name;
    renderTurnRing(cmRingEl, state.players.length, cm.currentIndex);
    setNumber(cmNumCurrentEl, cm.current);
    cmNumNextEl.textContent = '';
    cmNumNextEl.classList.add('is-back');
    cmNumNextEl.setAttribute('aria-label', 'Número tapado');
    cmNumNextWrapperEl.classList.add('is-waiting');
    renderStreak();
    cmStatusEl.textContent = cm.streak > 0
      ? name + ', vas ' + cm.streak + ' de ' + CM_STREAK_GOAL + '. Si fallas ahora, son 2 sorbos.'
      : name + ', ¿el siguiente número será mayor o menor que ' + cm.current + '?';
    cmResultEl.classList.add('hidden');
    showCmPhase('guess');
  }

  function renderCartaMayorTurn(){
    state.cartaMayor.streak = 0;
    renderCmGuess();
  }

  function cmResult(r){ window.TinkiPlay.showResult(cmResultEl, r); }

  function openCmGive(){
    var cm = state.cartaMayor;
    var name = state.players[cm.currentIndex];
    cmGiveEl.innerHTML = '';
    state.players.forEach(function(p, idx){
      if (idx === cm.currentIndex) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = p;
      b.addEventListener('click', function(){ giveCm(idx); });
      cmGiveEl.appendChild(b);
    });
    cmStatusEl.textContent = name + ', elige a quién le mandas 2 sorbos.';
    showCmPhase('give');
  }

  function giveCm(idx){
    var cm = state.cartaMayor;
    if (cm.phase !== 'give' || idx === cm.currentIndex || !state.players[idx]) return;
    var name = state.players[cm.currentIndex];
    cmResult({ who: state.players[idx], what: 'toma 2 sorbos', note: 'Se los manda ' + name, drink: true });
    cmStatusEl.textContent = '¡Racha cumplida!';
    cm.streak = 0;
    renderStreak();
    showCmPhase('done');
  }

  function guessCartaMayor(direction){
    var cm = state.cartaMayor;
    if (cm.phase !== 'guess') return;
    var next = randomNumber();
    setNumber(cmNumNextEl, next);
    cmNumNextWrapperEl.classList.remove('is-waiting');

    var name = state.players[cm.currentIndex];
    var correct = direction === 'equal' ? next === cm.current
      : next === cm.current ? false
      : direction === 'higher' ? next > cm.current : next < cm.current;
    var prev = cm.current;
    cm.current = next; // el número revelado pasa a ser el actual

    if (!correct){
      var sips = cm.streak > 0 ? 2 : 1;
      cmResult({ who: name, what: 'toma ' + sips + (sips === 1 ? ' sorbo' : ' sorbos'), note: next === prev ? 'Salió igual' : 'Falló', drink: true });
      cmStatusEl.textContent = 'Salió ' + next + '.';
      cm.streak = 0;
      renderStreak();
      showCmPhase('done');
      return;
    }

    window.TinkiPlay.sound.play('bien');
    if (direction === 'equal'){
      cmResult({ text: '¡Le atinaste al ' + next + '! ' + name + ' manda 2 sorbos.' });
      openCmGive();
      return;
    }

    cm.streak++;
    renderStreak();
    if (cm.streak >= CM_STREAK_GOAL){
      cmResult({ text: '¡' + CM_STREAK_GOAL + ' seguidas! Salió ' + next + '.' });
      openCmGive();
      return;
    }
    cmResult({ text: '¡Acertaste! Salió ' + next + '. Racha ' + cm.streak + ' de ' + CM_STREAK_GOAL + '.' });
    cmStatusEl.textContent = name + ', ¿te salvas o sigues? Si sigues y fallas, son 2 sorbos.';
    showCmPhase('decide');
  }

  function nextCmPlayer(){
    var cm = state.cartaMayor;
    cm.currentIndex = leftOf(cm.currentIndex);
    turnTick();
    renderCartaMayorTurn();
  }

  document.getElementById('btn-cm-lower').addEventListener('click', function(){ guessCartaMayor('lower'); });
  document.getElementById('btn-cm-higher').addEventListener('click', function(){ guessCartaMayor('higher'); });
  document.getElementById('btn-cm-equal').addEventListener('click', function(){ guessCartaMayor('equal'); });
  document.getElementById('btn-cm-pass').addEventListener('click', function(){
    if (state.cartaMayor.phase === 'decide') nextCmPlayer();
  });
  document.getElementById('btn-cm-continue').addEventListener('click', function(){
    if (state.cartaMayor.phase === 'decide') renderCmGuess();
  });
  btnCmNext.addEventListener('click', nextCmPlayer);

  /* ========================================================================
     INICIO
     ======================================================================== */
  function init(){
    loadPlayers();
    renderPlayers();
    showScreen('screen-players');
  }

  document.addEventListener('DOMContentLoaded', init);

  // API mínima para multiplayer.js (estado compartido y acciones de jugadores)
  window.TinkiPlay = window.TinkiPlay || {};
  window.TinkiPlay.state = state;
  window.TinkiPlay.addPlayer = addPlayer;
  window.TinkiPlay.setPlayers = setPlayers;
  window.TinkiPlay.renderPlayers = renderPlayers;
  window.TinkiPlay.showScreen = showScreen;
  window.TinkiPlay.icon = icon;
  window.TinkiPlay.renderTurnRing = renderTurnRing;
})();