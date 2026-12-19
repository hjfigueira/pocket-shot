import rulesPt from './content/rules.pt.json';
import rulesEn from './content/rules.en.json';

export type Lang = 'pt' | 'en';
const KEY = 'pocket-shot:lang';

const pt = {
  appTag: 'Ficha, salas e rolagens para o One Page RPG',
  install: 'Instalar app', installIos: 'No iPhone ou iPad: toque em Compartilhar e depois em “Adicionar à Tela de Início”.',
  siteQrShow: 'Mostrar QR do app', siteQrHide: 'Esconder QR', siteQr: 'QR code do Pocket Shot', scanToOpen: 'Aponte a câmera para abrir o Pocket Shot',
  yourName: 'Seu nome', yourNamePh: 'Como os outros vão te ver',
  iAm: 'Eu sou', player: 'Jogador', gm: 'Narrador',
  playerHint: 'Vê e edita só a própria ficha.', gmHint: 'Vê as fichas de todos os jogadores.',
  createRoom: 'Criar sala', or: 'ou', roomCode: 'Código da sala', join: 'Entrar',
  recent: 'Salas recentes', asPlayer: 'jogador', asGm: 'narrador', forget: 'Esquecer',
  needName: 'Escreva seu nome para continuar.', needCode: 'O código tem 8 caracteres (ou 6, em salas antigas).',
  connecting: 'Conectando…', offline: 'Sem conexão. As alterações ficam salvas e serão enviadas ao reconectar.',
  errors: {
    room_not_found: 'Sala não encontrada. Confira o código.', room_full: 'A sala já está cheia de jogadores.',
    bad_request: 'Algo deu errado. Tente de novo.', not_joined: 'Você não está numa sala.', forbidden: 'Ação não permitida.',
    rate_limited: 'Muitas ações seguidas. Espere um pouco.', create_failed: 'Não deu para criar a sala agora.',
    narrator_key: 'Para entrar como narrador, use o link de narrador que outro narrador da sala gerou.',
  } as Record<string, string>,
  kicked: 'Você foi removido da sala pelo narrador.',
  gmInvite: 'Link de narrador', gmInviteText: 'Link para entrar como narrador (o anterior deixa de valer)', gmInviteCopied: 'Link de narrador copiado. O anterior não vale mais.',
  sheet: 'Ficha', name: 'Nome', desc: 'Descrição', theme: 'Tema', items: 'Itens', notes: 'Notas',
  mind: 'Mente', body: 'Corpo',
  attrs: ['Memória', 'Argúcia', 'Volição', 'Autoridade', 'Vigilância', 'Cinestesia', 'Fortitude', 'Potência'],
  cndLabel: 'CND, metade do Corpo arredondada para cima',
  dec: 'Diminuir', inc: 'Aumentar', pickRoll: 'Escolher para rolar', clearPick: 'Limpar escolha',
  rolling: 'Rolando…', hits: (n: number) => `${n} ${Math.abs(n) === 1 ? 'acerto' : 'acertos'}`, lucky: 'Sorte',
  menuSaved: 'Sua ficha fica salva nesta sala e neste aparelho.',
  roomQr: 'QR code da sala', scanToJoin: 'Aponte a câmera para entrar na sala', share: 'Compartilhar código', copied: 'Código copiado', rolls: 'Rolagens da sala', noRolls: 'Ninguém rolou ainda.',
  clearTemp: 'Limpar caixas temporárias', leave: 'Sair da sala', leaveDelete: 'Sair e apagar minha ficha', tapAgain: 'Toque de novo para confirmar',
  language: 'Idioma', close: 'Fechar', online: 'online', offlineNow: 'offline', viewSheet: 'Ver ficha', kick: 'Remover da sala',
  waiting: 'Aguardando jogadores', waitingHint: 'Passe o código da sala para os jogadores entrarem:',
  emptySheet: 'Ficha vazia', you: 'você', code: 'Sala',
};
type Dict = typeof pt;
const en: Dict = {
  appTag: 'Sheets, rooms and rolls for One Page RPG',
  install: 'Install app', installIos: 'On iPhone or iPad: tap Share, then “Add to Home Screen”.',
  siteQrShow: 'Show app QR', siteQrHide: 'Hide QR', siteQr: 'Pocket Shot QR code', scanToOpen: 'Point a camera here to open Pocket Shot',
  yourName: 'Your name', yourNamePh: 'How others will see you',
  iAm: 'I am the', player: 'Player', gm: 'Narrator',
  playerHint: 'Sees and edits only their own sheet.', gmHint: 'Sees every player’s sheet.',
  createRoom: 'Create room', or: 'or', roomCode: 'Room code', join: 'Join',
  recent: 'Recent rooms', asPlayer: 'player', asGm: 'narrator', forget: 'Forget',
  needName: 'Type your name to continue.', needCode: 'The code has 8 characters (or 6 for older rooms).',
  connecting: 'Connecting…', offline: 'Offline. Your changes are saved and will be sent when you reconnect.',
  errors: {
    room_not_found: 'Room not found. Check the code.', room_full: 'The room is full of players.',
    bad_request: 'Something went wrong. Try again.', not_joined: 'You are not in a room.', forbidden: 'Not allowed.',
    rate_limited: 'Too many actions. Wait a moment.', create_failed: 'Could not create a room right now.',
    narrator_key: 'To join as narrator, use the narrator link another narrator of this room made.',
  },
  kicked: 'The narrator removed you from the room.',
  gmInvite: 'Narrator link', gmInviteText: 'Link to join as narrator (the previous one stops working)', gmInviteCopied: 'Narrator link copied. The previous one no longer works.',
  sheet: 'Sheet', name: 'Name', desc: 'Description', theme: 'Theme', items: 'Items', notes: 'Notes',
  mind: 'Mind', body: 'Body',
  attrs: ['Recollection', 'Acuity', 'Volition', 'Authority', 'Vigilance', 'Kinesthesia', 'Fortitude', 'Might'],
  cndLabel: 'CND, half of Body rounded up',
  dec: 'Decrease', inc: 'Increase', pickRoll: 'Pick to roll', clearPick: 'Clear selection',
  rolling: 'Rolling…', hits: (n: number) => `${n} ${Math.abs(n) === 1 ? 'hit' : 'hits'}`, lucky: 'Lucky',
  menuSaved: 'Your sheet is saved in this room and on this device.',
  roomQr: 'Room QR code', scanToJoin: 'Point a camera here to join the room', share: 'Share code', copied: 'Code copied', rolls: 'Room rolls', noRolls: 'Nobody has rolled yet.',
  clearTemp: 'Clear temporary boxes', leave: 'Leave room', leaveDelete: 'Leave and delete my sheet', tapAgain: 'Tap again to confirm',
  language: 'Language', close: 'Close', online: 'online', offlineNow: 'offline', viewSheet: 'View sheet', kick: 'Remove from room',
  waiting: 'Waiting for players', waitingHint: 'Give the players this room code:',
  emptySheet: 'Empty sheet', you: 'you', code: 'Room',
};

const dicts = { pt, en };
const rules = { pt: rulesPt as string[], en: rulesEn as string[] };
const sectionLabels = ['1 · 2', '3', '3.1', '3.2', '4'];

let lang: Lang = (() => {
  try { const v = localStorage.getItem(KEY); if (v === 'pt' || v === 'en') return v; } catch {}
  return navigator.language?.toLowerCase().startsWith('pt') ? 'pt' : 'en';
})();
const listeners = new Set<() => void>();

export const t = () => dicts[lang];
export const getLang = () => lang;
export const rulePanels = () => rules[lang];
export const ruleLabels = () => sectionLabels;
export function setLang(l: Lang) {
  lang = l;
  try { localStorage.setItem(KEY, l); } catch {}
  document.documentElement.lang = l === 'pt' ? 'pt-BR' : 'en';
  document.documentElement.style.setProperty('--ex-label', l === 'pt' ? '"Exemplo "' : '"Example "');
  listeners.forEach((f) => f());
}
export const onLang = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
setLang(lang);
