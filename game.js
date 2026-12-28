// Regras do jogo. Sem interface: só recebe e altera dados simples.
const Game = (() => {
  const ROLE = { CIVIL: 'civil', INFILTRATOR: 'infiltrado', WORDLESS: 'semPalavra' };
  const WINNER = { CIVILS: 'civis', IMPOSTORS: 'impostores', WORDLESS: 'semPalavra' };
  const POINTS = { [ROLE.CIVIL]: 1, [ROLE.INFILTRATOR]: 3, [ROLE.WORDLESS]: 4 };
  const MIN_PLAYERS = 3;
  const MAX_PLAYERS = 16;

  const randomIndex = (length) => Math.floor(Math.random() * length);

  function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = randomIndex(i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // --- Papéis ---

  // Os civis começam sempre em maioria.
  const maxImpostors = (playerCount) => Math.max(1, Math.floor((playerCount - 1) / 2));

  function recommendedRoles(playerCount) {
    if (playerCount < 5) return { infiltrado: 0, semPalavra: 1 };
    if (playerCount < 7) return { infiltrado: 1, semPalavra: 1 };
    if (playerCount < 10) return { infiltrado: 2, semPalavra: 1 };
    return { infiltrado: 3, semPalavra: 1 };
  }

  function clampRoles(roles, playerCount) {
    const max = maxImpostors(playerCount);
    const semPalavra = Math.min(roles.semPalavra, max);
    const infiltrado = Math.min(roles.infiltrado, max - semPalavra);
    return { infiltrado, semPalavra };
  }

  function dealRoles(roles, playerCount) {
    const impostors = [
      ...Array(roles.infiltrado).fill(ROLE.INFILTRATOR),
      ...Array(roles.semPalavra).fill(ROLE.WORDLESS),
    ];
    const civils = Array(playerCount - impostors.length).fill(ROLE.CIVIL);
    return shuffle([...impostors, ...civils]);
  }

  // --- Palavras ---

  const pairId = (pair) => pair.join('/');

  // Só repete um par quando já saíram todos os dessa dificuldade.
  function pickPair(pairs, usedIds) {
    const unused = pairs.filter((pair) => !usedIds.includes(pairId(pair)));
    const pool = unused.length ? unused : pairs;
    return pool[randomIndex(pool.length)];
  }

  function normalize(text) {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/^(os?|as?|uma?) (?=.)/, '')
      .replace(/s\b/g, '')
      .replace(/ /g, '');
  }

  // --- Partida ---

  function create({ names, roles, pair }) {
    const [civilWord, infiltratorWord] = shuffle(pair);
    const wordFor = {
      [ROLE.CIVIL]: civilWord,
      [ROLE.INFILTRATOR]: infiltratorWord,
      [ROLE.WORDLESS]: null,
    };
    const dealt = dealRoles(roles, names.length);
    const game = {
      players: names.map((name, id) => ({
        id,
        name,
        role: dealt[id],
        word: wordFor[dealt[id]],
        alive: true,
      })),
      civilWord,
      infiltratorWord,
      round: 1,
      starterId: 0,
      winner: null,
    };
    game.starterId = pickStarter(game);
    return game;
  }

  const alivePlayers = (game) => game.players.filter((player) => player.alive);
  const countAlive = (game, role) => alivePlayers(game).filter((p) => p.role === role).length;

  // Começar é muito duro para quem não tem palavra, por isso sorteia-se segunda vez.
  // Continua a ser possível: quem começa nunca fica automaticamente ilibado.
  function pickStarter(game) {
    const alive = alivePlayers(game);
    const first = alive[randomIndex(alive.length)];
    const starter = first.role === ROLE.WORDLESS ? alive[randomIndex(alive.length)] : first;
    return starter.id;
  }

  function speakingOrder(game) {
    const alive = alivePlayers(game);
    const start = alive.findIndex((player) => player.id === game.starterId);
    return [...alive.slice(start), ...alive.slice(0, start)];
  }

  function findWinner(game) {
    const civils = countAlive(game, ROLE.CIVIL);
    const impostors = alivePlayers(game).length - civils;
    if (impostors === 0) return WINNER.CIVILS;
    if (civils <= 1) return WINNER.IMPOSTORS;
    return null;
  }

  // Quem não tem palavra ainda pode adivinhar, por isso o resultado fica em aberto.
  function eliminate(game, playerId) {
    const player = game.players[playerId];
    player.alive = false;
    if (player.role !== ROLE.WORDLESS) game.winner = findWinner(game);
    return player;
  }

  function guess(game, playerId, text) {
    const correct = normalize(text) === normalize(game.civilWord);
    game.winner = correct ? WINNER.WORDLESS : findWinner(game);
    if (correct) game.guesserId = playerId;
    return correct;
  }

  function nextRound(game) {
    game.round += 1;
    game.starterId = pickStarter(game);
  }

  function winningPlayers(game) {
    if (game.winner === WINNER.CIVILS) return game.players.filter((p) => p.role === ROLE.CIVIL);
    if (game.winner === WINNER.IMPOSTORS) return alivePlayers(game).filter((p) => p.role !== ROLE.CIVIL);
    if (game.winner === WINNER.WORDLESS) return [game.players[game.guesserId]];
    return [];
  }

  const pointsWon = (game, player) => (winningPlayers(game).includes(player) ? POINTS[player.role] : 0);

  return {
    ROLE, WINNER, POINTS, MIN_PLAYERS, MAX_PLAYERS,
    maxImpostors, recommendedRoles, clampRoles, pairId, pickPair, normalize,
    create, alivePlayers, countAlive, speakingOrder, eliminate, guess, nextRound,
    winningPlayers, pointsWon,
  };
})();

if (typeof module !== 'undefined') module.exports = Game;
