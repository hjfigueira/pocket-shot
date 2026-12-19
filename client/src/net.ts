import type { ClientMsg, ServerMsg } from '../../shared/protocol';

/** WebSocket with automatic reconnect. `onOpen` runs on every (re)connection, so the caller re-sends its join. */
export class Connection {
  private ws?: WebSocket;
  private retry = 0;
  private closed = false;
  private pingTimer?: number;
  online = false;

  constructor(private onMsg: (m: ServerMsg) => void, private onOpen: () => void, private onStatus: (online: boolean) => void) {
    this.connect();
    addEventListener('online', this.kick);
    document.addEventListener('visibilitychange', this.kick);
  }

  private kick = () => { if (!this.closed && !this.online && document.visibilityState === 'visible') { this.retry = 0; this.ws?.close(); this.connect(); } };

  private connect() {
    if (this.closed) return;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = (this.ws = new WebSocket(`${proto}://${location.host}/ws`));
    ws.onopen = () => {
      this.retry = 0; this.online = true; this.onStatus(true); this.onOpen();
      clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => this.send({ t: 'ping' }), 25_000);
    };
    ws.onmessage = (e) => { try { this.onMsg(JSON.parse(e.data)); } catch {} };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      clearInterval(this.pingTimer);
      if (this.online) { this.online = false; this.onStatus(false); }
      if (!this.closed) setTimeout(() => this.connect(), Math.min(10_000, 500 * 2 ** this.retry++));
    };
  }

  send(m: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) { this.ws.send(JSON.stringify(m)); return true; }
    return false;
  }

  close() {
    this.closed = true;
    clearInterval(this.pingTimer);
    removeEventListener('online', this.kick);
    document.removeEventListener('visibilitychange', this.kick);
    this.ws?.close();
  }
}
