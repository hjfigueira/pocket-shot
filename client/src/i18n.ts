import rulesPt from './content/rules.pt.json';
import rulesEn from './content/rules.en.json';
import type { ErrorCode } from '../../shared/protocol';

export type Lang = 'pt' | 'en';
const KEY = 'pocket-shot:lang';

const pt = {
  appTag: 'Ficha, salas e rolagens para o One Page RPG',
  install: 'Instalar app',
  installIos: 'No iPhone ou iPad: toque em Compartilhar e depois em “Adicionar à Tela de Início”.',
  siteQrShow: 'Mostrar QR do app',
  siteQr: 'QR code do Pocket Shot',
  scanToOpen: 'Aponte a câmera para abrir o Pocket Shot',
  yourName: 'Seu nome',
  yourNamePh: 'Como os outros vão te ver',
  iAm: 'Eu sou',
  player: 'Jogador',
  gm: 'Narrador',
  playerHint: 'Vê e edita só a própria ficha.',
  gmHint: 'Vê as fichas de todos os jogadores.',
  createRoom: 'Criar sala',
  or: 'ou',
  roomCode: 'Código da sala',
  userId: 'ID do usuário',
  userIdHint: 'Sua chave de recuperação desta mesa. Não compartilhe.',
  userIdInvalid: 'Este não é um ID do usuário válido.',
  joinNewAsk: (name: string) =>
    `Entrar como novo personagem? ${name} continua na sala, mas este aparelho esquece o ID dele.`,
  join: 'Entrar',
  recent: 'Salas recentes',
  asPlayer: 'jogador',
  asGm: 'narrador',
  forget: 'Esquecer',
  needName: 'Escreva seu nome para continuar.',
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
    narrator_key: 'Para entrar como narrador, use o link de narrador que outro narrador da sala gerou.',
    key_invalid: 'Esta chave não é mais válida.',
  } satisfies Record<ErrorCode | 'create_failed', string>,
  kicked: 'Você foi removido da sala pelo narrador.',
  gmInvite: 'Link de narrador',
  gmInviteText: 'Link para entrar como narrador (o anterior deixa de valer)',
  gmInviteCopied: 'Link de narrador copiado. O anterior não vale mais.',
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
  recoveryKey: 'Chave de recuperação',
  yourRecoveryKey: 'Sua chave de recuperação',
  keyWarn:
    'Não compartilhe seu ID do usuário. Ele é sua chave de recuperação desta mesa: anote e guarde em um lugar seguro.',
  keyHolder: (name: string) => `Quem tiver este ID pode entrar na sala como ${name}.`,
  keyCreated: (date: string) => `Chave criada em ${date}`,
  copy: 'Copiar',
  idCopied: 'ID copiado',
  newKey: 'Nova chave',
  confirm: 'Confirmar',
  cancel: 'Cancelar',
  newKeyWarn:
    'Seu ID atual deixa de funcionar em todos os lugares: outros aparelhos e onde estiver anotado. Criar um novo?',
  switchAsk: (from: string, to: string) => `Este aparelho já é ${from} nesta sala. Trocar para ${to}?`,
  switch: 'Trocar',
  joinNew: 'Entrar como novo personagem',
  keyOffline: 'Sem conexão. Tente de novo quando estiver online.',
  revokeAccess: 'Revogar acesso',
  deleteCharacter: 'Apagar personagem',
  removeNarrator: 'Remover narrador',
  noAccess: 'Sem acesso',
  lastOnline: (when: string) => `Online pela última vez em ${when}`,
  connectionsOnline: (n: number) => `Online: ${n} ${n === 1 ? 'conexão' : 'conexões'}`,
  issuedTitle: (name: string) => `Nova chave de ${name}`,
  issuedHint: (name: string) => `Entregue este ID só para quem joga ${name}. Ele aparece só agora.`,
  issuedOnce: 'Ele funciona uma vez: ao digitá-lo, a pessoa recebe o próprio ID.',
  keyRecovered: 'Este é um novo ID do usuário. O antigo não funciona mais.',
  shakeToRoll: 'Agite para rolar',
  roll: 'Rolar',
  threeDDice: 'Dados 3D',
  threeDDiceHint: 'Ao selecionar, mostra dados 3D.',
  noMotion: 'Toque para rolar',
};
type Dict = typeof pt;
const en: Dict = {
  appTag: 'Sheets, rooms and rolls for One Page RPG',
  install: 'Install app',
  installIos: 'On iPhone or iPad: tap Share, then “Add to Home Screen”.',
  siteQrShow: 'Show app QR',
  siteQr: 'Pocket Shot QR code',
  scanToOpen: 'Point a camera here to open Pocket Shot',
  yourName: 'Your name',
  yourNamePh: 'How others will see you',
  iAm: 'I am the',
  player: 'Player',
  gm: 'Narrator',
  playerHint: 'Sees and edits only their own sheet.',
  gmHint: 'Sees every player’s sheet.',
  createRoom: 'Create room',
  or: 'or',
  roomCode: 'Room code',
  userId: 'User ID',
  userIdHint: 'Your recovery key for this room. Don’t share it.',
  userIdInvalid: 'This is not a valid User ID.',
  joinNewAsk: (name: string) =>
    `Join as a new character? ${name} stays in the room, but this device forgets their User ID.`,
  join: 'Join',
  recent: 'Recent rooms',
  asPlayer: 'player',
  asGm: 'narrator',
  forget: 'Forget',
  needName: 'Type your name to continue.',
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
    narrator_key: 'To join as narrator, use the narrator link another narrator of this room made.',
    key_invalid: 'This key is no longer valid.',
  },
  kicked: 'The narrator removed you from the room.',
  gmInvite: 'Narrator link',
  gmInviteText: 'Link to join as narrator (the previous one stops working)',
  gmInviteCopied: 'Narrator link copied. The previous one no longer works.',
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
  recoveryKey: 'Recovery key',
  yourRecoveryKey: 'Your recovery key',
  keyWarn: 'Don’t share your User ID. It is your recovery key for this room: write it down and keep it safe.',
  keyHolder: (name: string) => `Anyone holding this ID can enter the room as ${name}.`,
  keyCreated: (date: string) => `Key created ${date}`,
  copy: 'Copy',
  idCopied: 'ID copied',
  newKey: 'New key',
  confirm: 'Confirm',
  cancel: 'Cancel',
  newKeyWarn:
    'Your current User ID will stop working everywhere: other devices and anywhere it is written down. Create a new one?',
  switchAsk: (from: string, to: string) => `This device is already ${from} in this room. Switch to ${to}?`,
  switch: 'Switch',
  joinNew: 'Join as a new character',
  keyOffline: 'No connection. Try again when you are online.',
  revokeAccess: 'Revoke access',
  deleteCharacter: 'Delete character',
  removeNarrator: 'Remove narrator',
  noAccess: 'No access',
  lastOnline: (when: string) => `Last online ${when}`,
  connectionsOnline: (n: number) => `Online: ${n} ${n === 1 ? 'connection' : 'connections'}`,
  issuedTitle: (name: string) => `New key for ${name}`,
  issuedHint: (name: string) => `Give this ID only to the person who plays ${name}. It is shown only now.`,
  issuedOnce: 'It works once: when they enter it, they get their own ID.',
  keyRecovered: 'This is a new User ID. Your old one no longer works.',
  shakeToRoll: 'Shake to roll',
  roll: 'Roll',
  threeDDice: '3D Dice',
  threeDDiceHint: 'Selecting shows 3D dice.',
  noMotion: 'Tap to roll',
};

const dicts = { pt, en };
const rules = { pt: rulesPt, en: rulesEn };
const sectionLabels = ['1 · 2', '3', '3.1', '3.2', '4'];

let lang: Lang = (() => {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'pt' || v === 'en') return v;
  } catch {
    /* storage blocked: fall back to the browser language */
  }
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
})();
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
export function setLang(l: Lang) {
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* storage blocked: the choice lasts until the page closes */
  }
  document.documentElement.lang = l === 'pt' ? 'pt-BR' : 'en';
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
setLang(lang);
