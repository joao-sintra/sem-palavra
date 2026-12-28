// Interface: cada ecrã é uma função que devolve os elementos a mostrar.
const STORAGE_KEY = 'sem-palavra';

const PLAYER_COLORS = [
  '#ffd23f', '#ff9cc2', '#7ccbff', '#ff9b4a', '#c3aeff',
  '#c9ec4e', '#ff8b7b', '#58dcd2', '#f6e3b4', '#8ff0b5',
];

const LEVELS = {
  facil: { label: 'Fácil', info: 'Coisas do dia a dia, em pares fáceis de distinguir.' },
  medio: { label: 'Médio', info: 'Palavras mais específicas, em pares parecidos.' },
  dificil: { label: 'Difícil', info: 'Ideias abstratas, em pares quase iguais.' },
  mistura: { label: 'Mistura', info: 'Palavras de todas as dificuldades.' },
};

const ROLE_LABEL = { civil: 'Civil', infiltrado: 'Infiltrado', semPalavra: 'Sem Palavra' };
const WINNER_LABEL = { civis: 'Ganharam os civis', impostores: 'Ganharam os impostores' };

const ICON = {
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M4 13l5 5L20 6',
  remove: 'M5 5l14 14M19 5L5 19',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
};

const state = loadState();

// --- Estado guardado no telemóvel ---

function defaultState() {
  return {
    settings: { names: [], level: 'facil', roles: Game.recommendedRoles(0), customRoles: false },
    profiles: [],
    usedPairs: [],
    game: null,
    view: { name: 'setup' },
  };
}

function loadState() {
  try {
    return migrate({ ...defaultState(), ...JSON.parse(localStorage.getItem(STORAGE_KEY)) });
  } catch {
    return defaultState();
  }
}

// As primeiras versões só guardavam os pontos de cada nome.
function migrate({ scores = {}, ...saved }) {
  for (const [name, points] of Object.entries(scores)) saved.profiles.push({ ...newProfile(name), points });
  return saved;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Sem armazenamento, o jogo funciona na mesma; só não fica guardado.
  }
}

// --- Perfis: quem já jogou neste telemóvel ---

function newProfile(name) {
  return { name, games: 0, wins: 0, points: 0 };
}

const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
const findProfile = (name) => state.profiles.find((profile) => sameName(profile.name, name));
const isPlaying = (name) => state.settings.names.some((other) => sameName(other, name));

function ensureProfiles(names) {
  for (const name of names) if (!findProfile(name)) state.profiles.push(newProfile(name));
}

function recordGame(game) {
  ensureProfiles(game.players.map((player) => player.name));
  for (const player of game.players) {
    const profile = findProfile(player.name);
    const points = Game.pointsWon(game, player);
    profile.games += 1;
    profile.wins += points > 0 ? 1 : 0;
    profile.points += points;
  }
}

function removeProfile(name) {
  state.profiles = state.profiles.filter((profile) => profile.name !== name);
  const index = state.settings.names.indexOf(name);
  if (index >= 0) state.settings.names.splice(index, 1);
  updateRoles();
  render({ keepScroll: true });
}

// --- Ajudas para criar elementos ---

function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
    else if (key === 'color') element.style.setProperty('--player', value);
    else if (value === true) element.setAttribute(key, '');
    else if (value !== false && value != null) element.setAttribute(key, value);
  }
  element.append(...children.flat().filter((child) => child != null && child !== false));
  return element;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<path d="${ICON[name]}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  return svg;
}

const button = (label, onclick, props = {}) =>
  h('button', { type: 'button', class: 'button', onclick, ...props }, label);

const quietButton = (label, onclick) => button(label, onclick, { class: 'button button-quiet' });

const content = (...children) => h('div', { class: 'content' }, ...children);
const actions = (...children) => h('div', { class: 'actions' }, ...children);

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const colorOf = (index) => PLAYER_COLORS[index % PLAYER_COLORS.length];

// --- Texto que enche a linha: a letra alarga ou aperta conforme a palavra ---

const CONNECTORS = /\s(?=(?:de|da|do|os|a)\s)|(?<!\s(?:de|da|do|os|a))\s/i;

// "Parque de diversões" passa a duas linhas: "Parque" e "de diversões".
const splitLines = (text) => text.split(CONNECTORS);

function fitted(lines, size, tag = 'div') {
  const spans = lines.map((line) => h('span', {}, line));
  return h(tag, { class: 'fitted', 'data-size': size, 'aria-label': lines.join(' ') }, spans);
}

function fitLine(line, size, width) {
  const setWidth = (stretch) => { line.style.fontStretch = `${stretch}%`; };
  line.style.fontSize = `${size}px`;
  let [low, high] = [50, 150];
  for (let i = 0; i < 7; i++) {
    const middle = (low + high) / 2;
    setWidth(middle);
    if (line.offsetWidth <= width) low = middle;
    else high = middle;
  }
  setWidth(low);
  if (line.offsetWidth > width) line.style.fontSize = `${Math.floor((size * width) / line.offsetWidth)}px`;
}

function fitAll() {
  for (const block of document.querySelectorAll('.fitted')) {
    for (const line of block.children) fitLine(line, Number(block.dataset.size), block.clientWidth);
  }
}

// --- Navegação ---

const VIEWS = {
  setup: setupView,
  profiles: profilesView,
  reveal: revealView,
  clues: cluesView,
  peek: peekView,
  vote: voteView,
  out: outView,
  result: resultView,
};

function go(name, params = {}) {
  state.view = { name, ...params };
  render();
}

function render({ keepScroll = false } = {}) {
  const screen = document.getElementById('screen');
  const scrollTop = keepScroll ? screen.querySelector('.content')?.scrollTop : 0;
  setFlood(null);
  screen.replaceChildren(...VIEWS[state.view.name](state.view));
  fitAll();
  screen.querySelector('.content').scrollTop = scrollTop || 0;
  saveState();
}

function setFlood(color) {
  document.body.classList.toggle('flood', Boolean(color));
  document.body.style.setProperty('--flood', color || 'transparent');
  window.Android?.setLightBackground(Boolean(color));
}

const link = (label, onclick) => h('button', { type: 'button', class: 'link', onclick }, label);
const quitButton = () => link('Sair', () => openDialog('quit'));
const topBar = (label) => h('div', { class: 'top-bar' }, h('span', { class: 'pass' }, label), quitButton());

// --- Ecrã inicial ---

function setupView({ error }) {
  const { names } = state.settings;
  const missing = Game.MIN_PLAYERS - names.length;
  const note = missing > 0 && h('p', { class: 'actions-note' }, missing === 1 ? 'Falta 1 jogador' : `Faltam ${missing} jogadores`);
  return [
    content(
      fitted(['Sem', 'Palavra'], 60, 'h1'),
      h('p', { class: 'lead' }, 'Todos recebem uma palavra.', h('br'), 'Quase todos.'),
      h('div', { class: 'links' },
        link('Como se joga', () => openDialog('help')),
        state.profiles.length > 0 && link('Perfis e pontos', () => go('profiles'))),
      playersSection(names, error),
      levelSection(),
      names.length >= Game.MIN_PLAYERS && rolesSection(names.length),
    ),
    actions(note, button('Começar', startGame, { disabled: missing > 0 })),
  ];
}

function playersSection(names, error) {
  const chips = names.map((name, index) =>
    h('div', { class: 'chip', color: colorOf(index) },
      h('span', {}, name),
      h('button', { type: 'button', 'aria-label': `Tirar ${name}`, onclick: () => removePlayer(index) }, icon('remove'))));
  const input = h('input', {
    name: 'player', placeholder: 'Nome do jogador', maxlength: 16,
    autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', 'aria-label': 'Nome do jogador',
  });
  const form = h('form', { class: 'add-player', onsubmit: (event) => { event.preventDefault(); addPlayer(input.value); } },
    input, h('button', { class: 'button' }, 'Juntar'));
  return h('section', { class: 'section' },
    h('h2', {}, 'Jogadores'),
    chips.length > 0 && h('div', { class: 'chips' }, chips),
    names.length < Game.MAX_PLAYERS && form,
    error && h('p', { class: 'error', role: 'alert' }, error),
    names.length < Game.MAX_PLAYERS && savedPlayers());
}

function savedPlayers() {
  const available = state.profiles.filter((profile) => !isPlaying(profile.name));
  if (available.length === 0) return null;
  const chips = available.map(({ name }) =>
    h('button', { type: 'button', class: 'chip saved', 'aria-label': `Juntar ${name}`, onclick: () => joinPlayer(name) },
      h('span', {}, name), icon('plus')));
  return h('div', { class: 'saved-players' }, h('p', { class: 'quiet' }, 'Já jogaram aqui'), h('div', { class: 'chips' }, chips));
}

function joinPlayer(name) {
  state.settings.names.push(name);
  state.view.error = null;
  updateRoles();
  render({ keepScroll: true });
}

function addPlayer(rawName) {
  const typed = rawName.trim();
  if (!typed) return;
  const name = findProfile(typed)?.name || typed;
  if (isPlaying(name)) {
    state.view.error = `Já há alguém com o nome ${name}. Junta uma inicial.`;
    render({ keepScroll: true });
  } else {
    joinPlayer(name);
  }
  document.querySelector('[name=player]')?.focus();
}

function removePlayer(index) {
  state.settings.names.splice(index, 1);
  state.view.error = null;
  updateRoles();
  render({ keepScroll: true });
}

function levelSection() {
  const { level } = state.settings;
  const options = Object.entries(LEVELS).map(([id, { label }]) =>
    h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === level), onclick: () => setLevel(id) }, label));
  return h('section', { class: 'section' },
    h('h2', { id: 'level-title' }, 'Dificuldade das palavras'),
    h('div', { class: 'levels', role: 'radiogroup', 'aria-labelledby': 'level-title' }, options),
    h('p', { class: 'level-info quiet' }, LEVELS[level].info));
}

function setLevel(level) {
  state.settings.level = level;
  render({ keepScroll: true });
}

function rolesSection(playerCount) {
  const { roles } = state.settings;
  const civils = playerCount - roles.infiltrado - roles.semPalavra;
  return h('section', { class: 'section' },
    h('h2', {}, 'Impostores'),
    roleRow('infiltrado', 'Infiltrados', 'Têm uma palavra parecida'),
    roleRow('semPalavra', 'Sem Palavra', 'Não têm palavra nenhuma'),
    h('p', { class: 'quiet' }, `Os outros ${civils} são civis.`));
}

function roleRow(role, label, info) {
  const { roles, names } = state.settings;
  const total = roles.infiltrado + roles.semPalavra;
  const step = (delta, iconName, action, disabled) =>
    h('button', { type: 'button', 'aria-label': `${action} ${label}`, disabled, onclick: () => changeRole(role, delta) }, icon(iconName));
  return h('div', { class: 'role-row' },
    h('div', {}, h('strong', {}, label), h('small', {}, info)),
    h('div', { class: 'stepper' },
      step(-1, 'minus', 'Menos', roles[role] === 0 || total === 1),
      h('output', {}, String(roles[role])),
      step(1, 'plus', 'Mais', total >= Game.maxImpostors(names.length))));
}

function changeRole(role, delta) {
  state.settings.roles[role] += delta;
  state.settings.customRoles = true;
  render({ keepScroll: true });
}

function updateRoles() {
  const { settings } = state;
  const count = settings.names.length;
  settings.roles = settings.customRoles
    ? Game.clampRoles(settings.roles, count)
    : Game.recommendedRoles(count);
}

// --- Perfis e pontos ---

function profilesView() {
  const ranking = [...state.profiles].sort((a, b) => b.points - a.points || b.wins - a.wins);
  return [
    content(
      h('h1', {}, 'Perfis'),
      h('p', { class: 'lead' }, ranking.length ? 'Ficam guardados neste telemóvel.' : 'Ainda não há perfis. São criados quando começa uma partida.'),
      h('ul', { class: 'profiles' }, ranking.map(profileRow))),
    actions(button('Voltar', () => go('setup'))),
  ];
}

function profileRow({ name, games, wins, points }) {
  const stats = `${plural(games, 'jogo', 'jogos')}, ${plural(wins, 'vitória', 'vitórias')}`;
  return h('li', { class: 'role-row' },
    h('div', { class: 'name' }, h('strong', {}, name), h('small', {}, stats)),
    h('span', { class: 'points' }, plural(points, 'ponto', 'pontos')),
    h('button', { type: 'button', class: 'icon-button', 'aria-label': `Apagar o perfil de ${name}`, onclick: () => askToRemove(name) }, icon('remove')));
}

function askToRemove(name) {
  document.getElementById('remove-title').textContent = `Apagar o perfil de ${name}?`;
  document.getElementById('remove-confirm').onclick = () => {
    document.getElementById('remove').close();
    removeProfile(name);
  };
  openDialog('remove');
}

// --- Partida ---

function startGame() {
  const { names, roles, level } = state.settings;
  const pairs = level === 'mistura' ? Object.values(WORDS).flat() : WORDS[level];
  const pair = Game.pickPair(pairs, state.usedPairs);
  rememberPair(pairs, pair);
  ensureProfiles(names);
  state.game = Game.create({ names: [...names], roles, pair });
  go('reveal', { index: 0, seen: false });
}

function rememberPair(pairs, pair) {
  const allUsed = pairs.every((other) => state.usedPairs.includes(Game.pairId(other)));
  if (allUsed) {
    const ids = pairs.map(Game.pairId);
    state.usedPairs = state.usedPairs.filter((id) => !ids.includes(id));
  }
  state.usedPairs.push(Game.pairId(pair));
}

function quitGame() {
  state.game = null;
  go('setup');
}

function revealView({ index, seen }) {
  const { players } = state.game;
  const player = players[index];
  const next = players[index + 1];
  setFlood(colorOf(player.id));
  const advance = () => (next ? go('reveal', { index: index + 1, seen: false }) : go('clues'));
  const nextButton = button(next ? `Já vi, passar a ${next.name}` : 'Já vi, começar as pistas', advance, { disabled: !seen, id: 'next' });
  const markSeen = () => { state.view.seen = true; nextButton.disabled = false; saveState(); };
  return [
    content(topBar('Passa o telemóvel a'), fitted([player.name], 52, 'h1'), wordCard(player, markSeen)),
    actions(nextButton),
  ];
}

function peekView({ playerId }) {
  const player = state.game.players[playerId];
  setFlood(colorOf(player.id));
  return [
    content(topBar('Só pode ver'), fitted([player.name], 52, 'h1'), wordCard(player)),
    actions(button('Voltar às pistas', () => go('clues'))),
  ];
}

function wordCard(player, onSeen = () => {}) {
  const face = player.word
    ? [fitted(splitLines(player.word), 76), h('p', {}, 'É a tua palavra. Não a digas a ninguém.')]
    : [fitted(['Sem', 'palavra'], 76), h('p', {}, 'Finge que tens uma e tenta descobrir a dos outros.')];
  const grip = h('span', { class: 'word-grip' }, 'Carrega e segura para espreitar');
  const card = h('button', { type: 'button', class: 'word-card' },
    h('span', { class: 'word-face' }, face),
    h('span', { class: 'word-cover' }, h('i')),
    grip);
  const setOpen = (open) => {
    card.classList.toggle('open', open);
    grip.textContent = open ? 'Larga para esconder' : 'Carrega e segura para espreitar';
    if (open) onSeen();
  };
  bindHold(card, setOpen);
  return card;
}

function bindHold(element, setOpen) {
  const isHoldKey = (event) => event.key === ' ' || event.key === 'Enter';
  // Evita a lupa do iPhone ao manter o dedo no ecrã.
  element.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
  element.addEventListener('pointerdown', () => setOpen(true));
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) {
    element.addEventListener(type, () => setOpen(false));
  }
  element.addEventListener('keydown', (event) => { if (isHoldKey(event)) setOpen(true); });
  element.addEventListener('keyup', (event) => { if (isHoldKey(event)) setOpen(false); });
}

function cluesView() {
  const order = Game.speakingOrder(state.game);
  const rows = order.map((player, position) =>
    h('li', {}, h('button', {
      type: 'button', class: 'player', color: colorOf(player.id),
      'aria-label': `${position + 1}. ${player.name}, rever a palavra`,
      onclick: () => go('peek', { playerId: player.id }),
    }, h('span', { class: 'order' }, String(position + 1)), h('span', { class: 'name' }, player.name), icon('eye'))));
  return [
    content(
      topBar(remainingImpostors()),
      h('h1', {}, `Ronda ${state.game.round}`),
      h('p', { class: 'lead' }, 'Cada um dá uma pista curta sobre a sua palavra, por esta ordem.'),
      h('ol', { class: 'players' }, rows),
      h('p', { class: 'lead quiet' }, 'Esqueceste-te da palavra? Toca no teu nome.')),
    actions(button('Votar', () => go('vote'))),
  ];
}

function remainingImpostors() {
  const infiltrators = Game.countAlive(state.game, Game.ROLE.INFILTRATOR);
  const wordless = Game.countAlive(state.game, Game.ROLE.WORDLESS);
  const parts = [
    infiltrators && plural(infiltrators, 'infiltrado', 'infiltrados'),
    wordless && `${wordless} sem palavra`,
  ].filter(Boolean);
  return `Em jogo: ${parts.join(' e ')}`;
}

function voteView({ chosenId }) {
  const chosen = state.game.players[chosenId];
  const rows = Game.alivePlayers(state.game).map((player) =>
    h('button', {
      type: 'button', role: 'radio', class: 'player', color: colorOf(player.id),
      'aria-checked': String(player.id === chosenId),
      onclick: () => { state.view.chosenId = player.id; render({ keepScroll: true }); },
    }, h('span', { class: 'name' }, player.name), player.id === chosenId && icon('check')));
  return [
    content(
      topBar(`Ronda ${state.game.round}`),
      h('h1', {}, 'Quem sai?'),
      h('p', { class: 'lead' }, 'Discutam, votem e escolham aqui quem teve mais votos.'),
      h('div', { class: 'players voting', role: 'radiogroup', 'aria-label': 'Quem sai?' }, rows)),
    actions(
      button(chosen ? `Eliminar ${chosen.name}` : 'Escolhe um jogador', () => eliminatePlayer(chosenId), { disabled: !chosen }),
      quietButton('Houve empate, ninguém sai', nextRound)),
  ];
}

function eliminatePlayer(playerId) {
  Game.eliminate(state.game, playerId);
  go('out', { playerId, guess: null });
}

function nextRound() {
  Game.nextRound(state.game);
  go('clues');
}

function outView({ playerId, guess }) {
  const player = state.game.players[playerId];
  const canGuess = player.role === Game.ROLE.WORDLESS && guess === null;
  setFlood(colorOf(player.id));
  return [
    content(
      topBar('Saiu do jogo'),
      fitted([player.name], 52, 'h1'),
      h('div', { class: 'result-card' }, h('p', {}, 'O seu papel era'), fitted(splitLines(ROLE_LABEL[player.role]), 60)),
      canGuess ? guessForm(player) : h('p', { class: 'lead' }, outMessage(player, guess))),
    canGuess ? '' : actions(state.game.winner ? button('Ver o resultado', finishGame) : button('Próxima ronda', nextRound)),
  ];
}

function outMessage(player, guess) {
  if (guess !== null) return `"${guess}" não é a palavra dos civis.`;
  if (player.role === Game.ROLE.CIVIL) return 'Os impostores agradecem.';
  return 'Bem visto. A palavra dos civis era outra.';
}

function guessForm(player) {
  const input = h('input', {
    name: 'guess', placeholder: 'Palavra dos civis', maxlength: 40,
    autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', 'aria-labelledby': 'guess-label',
  });
  const submit = (event) => {
    event.preventDefault();
    if (input.value.trim()) submitGuess(player.id, input.value.trim());
  };
  return h('form', { class: 'guess', onsubmit: submit },
    h('p', { id: 'guess-label' }, 'Última hipótese: se acertares na palavra dos civis, ganhas.'),
    h('div', { class: 'add-player' }, input, h('button', { class: 'button' }, 'Arriscar')));
}

function submitGuess(playerId, guess) {
  const correct = Game.guess(state.game, playerId, guess);
  if (correct) finishGame();
  else go('out', { playerId, guess });
}

// --- Resultado ---

function finishGame() {
  recordGame(state.game);
  go('result');
}

function resultView() {
  const { game } = state;
  const hasInfiltrators = game.players.some((player) => player.role === Game.ROLE.INFILTRATOR);
  const title = WINNER_LABEL[game.winner] || `${Game.winningPlayers(game)[0].name} acertou na palavra`;
  return [
    content(
      h('h1', {}, title),
      h('div', { class: 'result-card' },
        wordResult('Palavra dos civis', game.civilWord),
        hasInfiltrators && wordResult('Palavra dos infiltrados', game.infiltratorWord)),
      h('ul', { class: 'players' }, game.players.map(resultRow))),
    actions(
      button('Jogar outra vez', startGame),
      quietButton('Mudar definições', quitGame)),
  ];
}

const wordResult = (label, word) => h('div', {}, h('p', {}, label), fitted(splitLines(word), 48));

function resultRow(player) {
  const won = Game.pointsWon(state.game, player);
  const role = ROLE_LABEL[player.role];
  const detail = won ? `${role}, ganhou ${plural(won, 'ponto', 'pontos')}` : role;
  return h('li', { class: 'player', color: colorOf(player.id) },
    h('span', { class: 'name' }, player.name, h('br'), h('span', { class: 'role' }, detail)),
    h('span', { class: 'points' }, `Total ${findProfile(player.name).points}`));
}

// --- Janelas e ligação ao Android ---

const openDialog = (id) => document.getElementById(id).showModal();

// Chamadas pela MainActivity. onBack devolve true quando o jogo tratou do botão "voltar".
window.onBack = () => {
  const dialog = document.querySelector('dialog[open]');
  if (dialog) dialog.close();
  else if (state.view.name === 'setup') return false;
  else if (state.view.name === 'profiles') go('setup');
  else if (state.view.name === 'peek' || state.view.name === 'vote') go('clues');
  else if (state.view.name === 'result') quitGame();
  else openDialog('quit');
  return true;
};

window.setInsets = (top, bottom) => {
  document.documentElement.style.setProperty('--inset-top', `${top}px`);
  document.documentElement.style.setProperty('--inset-bottom', `${bottom}px`);
  document.activeElement?.scrollIntoView?.({ block: 'nearest' });
};

for (const close of document.querySelectorAll('[data-close]')) {
  close.addEventListener('click', () => close.closest('dialog').close());
}
document.getElementById('quit-confirm').addEventListener('click', () => {
  document.getElementById('quit').close();
  quitGame();
});
document.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('resize', fitAll);

render();
// As medidas só batem certo com a fonte carregada, por isso repetem-se quando ela chega.
document.fonts.addEventListener('loadingdone', fitAll);
document.fonts.load('900 60px Anybody').then(fitAll);
