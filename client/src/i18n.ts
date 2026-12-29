import rulesPt from './content/rules.pt.json';
import rulesEn from './content/rules.en.json';
import type { ErrorCode } from '../../shared/protocol';

export type Lang = 'pt' | 'en';
const KEY = 'pocket-shot:lang';

const pt = {
  pageTitle: 'Pocket Shot: ficha, dados e salas para One Page RPG',
  pageDescription:
    'Ficha de personagem, regras e dados 3D para One Page RPG. Crie uma sala, compartilhe o código e role com o grupo. Grátis e sem cadastro.',
  appTag: 'Ficha, salas e rolagens para One Page RPG',
  install: 'Instalar app',
  installIos: 'No iPhone ou iPad: toque em Compartilhar e depois em “Adicionar à Tela de Início”.',
  siteQrShow: 'Mostrar QR do app',
  siteQr: 'QR code do Pocket Shot',
  scanToOpen: 'Aponte a câmera para abrir o Pocket Shot',
  yourName: 'Seu nome',
  yourNamePh: 'Como os outros vão te ver',
  createARoom: 'Criar uma sala',
  rules: 'Regras',
  rulesPath: '/regras',
  joinARoom: 'Entrar numa sala',
  createAs: 'Criar como',
  createRoom: 'Criar sala',
  recentRooms: 'Salas recentes',
  otherOptions: 'Outras opções',
  player: 'Jogador',
  gm: 'Narrador',
  playerHint: 'Vê e edita só a própria ficha.',
  gmHint: 'Vê as fichas de todos os jogadores.',
  joinRoomCode: (code: string) => `Entrar na sala ${code}`,
  roomCode: 'Código da sala',
  userId: 'ID do usuário',
  whatIsThis: 'O que é isto?',
  forgetUserId: 'Esquecer este ID',
  forgetUserIdWarn:
    'Este aparelho esquece seu ID do usuário e as salas recentes. Sem o ID anotado você não consegue voltar. Esquecer?',
  userIdInvalid: 'Este não é um ID do usuário válido.',
  join: 'Entrar',
  asPlayer: 'jogador',
  asGm: 'narrador',
  forget: 'Esquecer',
  needName: 'Escreva seu nome para continuar.',
  otherIdCreates: 'Para usar outro ID, primeiro entre em uma das salas dele.',
  needCode: 'O código tem 8 caracteres (ou 6, em salas antigas).',
  connecting: 'Conectando…',
  offline: 'Sem conexão. As alterações ficam salvas e serão enviadas ao reconectar.',
  errors: {
    room_not_found: 'Sala não encontrada. Confira o código.',
    room_full: 'A sala já está cheia de jogadores.',
    bad_request: 'Algo deu errado. Tente de novo.',
    not_joined: 'Você não está numa sala.',
    forbidden: 'Ação não permitida.',
    rate_limited: 'Muitas ações seguidas. Espere um pouco.',
    create_failed: 'Não deu para criar a sala agora.',
    narrator_key: 'O link de narrador não vale mais. Você entrou como jogador.',
    key_invalid: 'Esta chave não é mais válida.',
    access_revoked: 'O narrador removeu seu acesso a esta sala.',
    id_changed: 'Seu ID do usuário foi trocado em outro aparelho. Digite o novo para continuar.',
  } satisfies Record<ErrorCode | 'create_failed', string>,
  kicked: 'Você foi removido da sala pelo narrador.',
  gmInvite: 'Link de narrador',
  gmInviteText: 'Link para entrar como narrador (o anterior deixa de valer)',
  gmInviteCopied: 'Link de narrador copiado. O anterior não vale mais.',
  inviteNarrator: 'Convidar o narrador',
  inviteNarratorText: 'Link para entrar como narrador',
  inviteNarratorCopied: 'Link de narrador copiado.',
  sheet: 'Ficha',
  name: 'Nome',
  desc: 'Descrição',
  theme: 'Tema',
  items: 'Itens',
  notes: 'Notas',
  mind: 'Mente',
  body: 'Corpo',
  attrs: ['Memória', 'Argúcia', 'Volição', 'Autoridade', 'Vigilância', 'Cinestesia', 'Fortitude', 'Potência'],
  cndLabel: 'CND, metade do Corpo arredondada para cima',
  dec: 'Diminuir',
  inc: 'Aumentar',
  pickRoll: 'Escolher para rolar',
  clearPick: 'Limpar escolha',
  rolling: 'Rolando…',
  hits: (n: number) => `${n} ${Math.abs(n) === 1 ? 'acerto' : 'acertos'}`,
  lucky: 'Sorte',
  menuSaved: 'Sua ficha fica salva nesta sala e neste aparelho.',
  roomQr: 'QR code da sala',
  scanToJoin: 'Aponte a câmera para entrar na sala',
  share: 'Compartilhar código',
  copied: 'Código copiado',
  rolls: 'Rolagens da sala',
  noRolls: 'Ninguém rolou ainda.',
  clearTemp: 'Limpar caixas temporárias',
  leave: 'Sair da sala',
  leaveShort: 'Sair',
  entering: (code: string) => `Entrando na sala ${code}…`,
  enteringSlow: 'Está demorando. Confira sua conexão; o app continua tentando.',
  goToRoom: 'Ir para a sala',
  leaveDelete: 'Sair e apagar minha ficha',
  tapAgain: 'Toque de novo para confirmar',
  language: 'Idioma',
  close: 'Fechar',
  online: 'online',
  offlineNow: 'offline',
  viewSheet: 'Ver ficha',
  waiting: 'Aguardando jogadores',
  waitingHint: 'Passe o código da sala para os jogadores entrarem:',
  emptySheet: 'Ficha vazia',
  you: 'você',
  code: 'Sala',
  yourUserId: 'Seu ID do usuário',
  myAccount: 'Minha conta',
  myUserId: 'Meu ID do usuário',
  changeUserId: 'Trocar meu ID do usuário',
  keyWarn: 'Este ID abre todas as suas salas. Não compartilhe. Anote para usar em outro aparelho.',
  idMoved:
    'Agora seu ID do usuário é o mesmo em todas as salas. Anote. Os IDs que você anotou para cada sala deixam de funcionar conforme cada sala muda.',
  copy: 'Copiar',
  idCopied: 'ID copiado',
  confirm: 'Confirmar',
  cancel: 'Cancelar',
  changeUserIdWarn:
    'Seu ID atual deixa de funcionar em todas as suas salas, em outros aparelhos e onde estiver anotado. Criar um novo?',
  keyOffline: 'Sem conexão. Tente de novo quando estiver online.',
  createSheet: 'Criar minha ficha',
  notFoundHere: 'Seu personagem nesta sala não foi encontrado.',
  usePreviousId: 'Usar meu ID anterior',
  noSheetYet: 'Sem ficha ainda',
  revokeAccess: 'Revogar acesso',
  restoreAccess: 'Devolver acesso',
  deleteCharacter: 'Apagar personagem',
  removeNarrator: 'Remover narrador',
  makeNarrator: 'Tornar narrador',
  makePlayer: 'Tornar jogador',
  roleFull: 'Não há mais vaga para esse papel na sala.',
  noAccess: 'Sem acesso',
  joinedOn: (date: string) => `Entrou em ${date}`,
  lastOnline: (when: string) => `Online pela última vez em ${when}`,
  connectionsOnline: (n: number) => `Online: ${n} ${n === 1 ? 'conexão' : 'conexões'}`,
  shakeToRoll: 'Agite para rolar',
  roll: 'Rolar',
  threeDDice: 'Dados 3D',
  threeDDiceHint: 'Ao selecionar, mostra dados 3D.',
  noMotion: 'Toque em Rolar para lançar os dados',
  rollNotSent: 'Sem conexão. Esta rolagem não foi enviada à sala.',
};
type Dict = typeof pt;
const en: Dict = {
  pageTitle: 'Pocket Shot: character sheet, dice and rooms for One Page RPG',
  pageDescription:
    'Character sheet, rules and 3D dice for One Page RPG. Create a room, share the code and roll with your group. Free, no sign-up.',
  appTag: 'Sheets, rooms and rolls for One Page RPG',
  install: 'Install app',
  installIos: 'On iPhone or iPad: tap Share, then “Add to Home Screen”.',
  siteQrShow: 'Show app QR',
  siteQr: 'Pocket Shot QR code',
  scanToOpen: 'Point a camera here to open Pocket Shot',
  yourName: 'Your name',
  yourNamePh: 'How others will see you',
  createARoom: 'Create a room',
  rules: 'Rules',
  rulesPath: '/rules',
  joinARoom: 'Join a room',
  createAs: 'Create as',
  createRoom: 'Create room',
  recentRooms: 'Recent rooms',
  otherOptions: 'Other options',
  player: 'Player',
  gm: 'Narrator',
  playerHint: 'Sees and edits only their own sheet.',
  gmHint: 'Sees every player’s sheet.',
  joinRoomCode: (code: string) => `Join room ${code}`,
  roomCode: 'Room code',
  userId: 'User ID',
  whatIsThis: 'What is this?',
  forgetUserId: 'Forget this User ID',
  forgetUserIdWarn:
    'This device forgets your User ID and its Recent rooms. Without the ID written down you cannot get back in. Forget it?',
  userIdInvalid: 'This is not a valid User ID.',
  join: 'Join',
  asPlayer: 'player',
  asGm: 'narrator',
  forget: 'Forget',
  needName: 'Type your name to continue.',
  otherIdCreates: 'To use another ID, first join one of its rooms.',
  needCode: 'The code has 8 characters (or 6 for older rooms).',
  connecting: 'Connecting…',
  offline: 'Offline. Your changes are saved and will be sent when you reconnect.',
  errors: {
    room_not_found: 'Room not found. Check the code.',
    room_full: 'The room is full of players.',
    bad_request: 'Something went wrong. Try again.',
    not_joined: 'You are not in a room.',
    forbidden: 'Not allowed.',
    rate_limited: 'Too many actions. Wait a moment.',
    create_failed: 'Could not create a room right now.',
    narrator_key: 'The narrator link no longer works. You joined as a player.',
    key_invalid: 'This key is no longer valid.',
    access_revoked: 'The narrator removed your access to this room.',
    id_changed: 'Your User ID was changed on another device. Type the new one to continue.',
  },
  kicked: 'The narrator removed you from the room.',
  gmInvite: 'Narrator link',
  gmInviteText: 'Link to join as narrator (the previous one stops working)',
  gmInviteCopied: 'Narrator link copied. The previous one no longer works.',
  inviteNarrator: 'Invite the narrator',
  inviteNarratorText: 'Link to join as narrator',
  inviteNarratorCopied: 'Narrator link copied.',
  sheet: 'Sheet',
  name: 'Name',
  desc: 'Description',
  theme: 'Theme',
  items: 'Items',
  notes: 'Notes',
  mind: 'Mind',
  body: 'Body',
  attrs: ['Recollection', 'Acuity', 'Volition', 'Authority', 'Vigilance', 'Kinesthesia', 'Fortitude', 'Might'],
  cndLabel: 'CND, half of Body rounded up',
  dec: 'Decrease',
  inc: 'Increase',
  pickRoll: 'Pick to roll',
  clearPick: 'Clear selection',
  rolling: 'Rolling…',
  hits: (n: number) => `${n} ${Math.abs(n) === 1 ? 'hit' : 'hits'}`,
  lucky: 'Lucky',
  menuSaved: 'Your sheet is saved in this room and on this device.',
  roomQr: 'Room QR code',
  scanToJoin: 'Point a camera here to join the room',
  share: 'Share code',
  copied: 'Code copied',
  rolls: 'Room rolls',
  noRolls: 'Nobody has rolled yet.',
  clearTemp: 'Clear temporary boxes',
  leave: 'Leave room',
  leaveShort: 'Leave',
  entering: (code: string) => `Entering room ${code}…`,
  enteringSlow: 'This is taking a while. Check your connection; the app keeps trying.',
  goToRoom: 'Go to the room',
  leaveDelete: 'Leave and delete my sheet',
  tapAgain: 'Tap again to confirm',
  language: 'Language',
  close: 'Close',
  online: 'online',
  offlineNow: 'offline',
  viewSheet: 'View sheet',
  waiting: 'Waiting for players',
  waitingHint: 'Give the players this room code:',
  emptySheet: 'Empty sheet',
  you: 'you',
  code: 'Room',
  yourUserId: 'Your User ID',
  myAccount: 'My account',
  myUserId: 'My User ID',
  changeUserId: 'Change my User ID',
  keyWarn: 'This ID opens all your rooms. Don’t share it. Write it down to use on another device.',
  idMoved:
    'Your User ID is now the same in every room. Write it down. The IDs you wrote down for single rooms stop working as each room moves.',
  copy: 'Copy',
  idCopied: 'ID copied',
  confirm: 'Confirm',
  cancel: 'Cancel',
  changeUserIdWarn:
    'Your current User ID will stop working in all your rooms, on other devices and wherever it is written down. Create a new one?',
  keyOffline: 'No connection. Try again when you are online.',
  createSheet: 'Create my character sheet',
  notFoundHere: 'Your character in this room was not found.',
  usePreviousId: 'Use my previous ID',
  noSheetYet: 'No sheet yet',
  revokeAccess: 'Revoke access',
  restoreAccess: 'Restore access',
  deleteCharacter: 'Delete character',
  removeNarrator: 'Remove narrator',
  makeNarrator: 'Make narrator',
  makePlayer: 'Make player',
  roleFull: 'The room has no free place for that role.',
  noAccess: 'No access',
  joinedOn: (date: string) => `Joined ${date}`,
  lastOnline: (when: string) => `Last online ${when}`,
  connectionsOnline: (n: number) => `Online: ${n} ${n === 1 ? 'connection' : 'connections'}`,
  shakeToRoll: 'Shake to roll',
  roll: 'Roll',
  threeDDice: '3D Dice',
  threeDDiceHint: 'Selecting shows 3D dice.',
  noMotion: 'Tap Roll to throw the dice',
  rollNotSent: 'Offline. This roll was not sent to the room.',
};

const dicts = { pt, en };
const rules = { pt: rulesPt, en: rulesEn };
const sectionLabels = ['1 · 2', '3', '3.1', '3.2', '4'];

/** The language chosen on this device, if any. */
function savedLang(): Lang | undefined {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'pt' || v === 'en') return v;
  } catch {
    /* storage blocked: nothing is saved */
  }
  return undefined;
}
const browserLang = (): Lang => (navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en');

let lang = savedLang() ?? browserLang();
const listeners = new Set<() => void>();

export const t = () => dicts[lang];
export const getLang = () => lang;

/** The text for an error code from the server; a code this build does not know (a newer server) gets the generic one. */
export function errorText(code: string): string {
  const texts: Partial<Record<string, string>> = t().errors;
  return texts[code] ?? t().errors.bad_request;
}
export const rulePanels = () => rules[lang];
export const ruleLabels = () => sectionLabels;
/** The user chose this language: it is saved on the device. */
export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* storage blocked: the choice lasts until the page closes */
  }
  showLang(l);
}
/** Takes the language of the rules page the user came from, unless one is already chosen. */
export function suggestLang(l: Lang) {
  if (!savedLang()) setLang(l);
}
function showLang(l: Lang) {
  lang = l;
  document.documentElement.lang = l === 'pt' ? 'pt-BR' : 'en';
  document.title = t().pageTitle;
  document.querySelector('meta[name="description"]')?.setAttribute('content', t().pageDescription);
  document.documentElement.style.setProperty('--ex-label', l === 'pt' ? '"Exemplo "' : '"Example "');
  listeners.forEach((f) => f());
}
export const onLang = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

const locale = () => (lang === 'pt' ? 'pt-BR' : 'en-GB');
/** "19 de dezembro de 2026" / "19 December 2026". */
export const formatDate = (ms: number) =>
  new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
/** Date and time, for "last online". */
export const formatDateTime = (ms: number) =>
  new Date(ms).toLocaleString(locale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
// not saved: the browser's language is a guess, not a choice
showLang(lang);
