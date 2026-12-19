import type { ClientMsg, ServerMsg } from '../../shared/protocol';

const wsUrl = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

/** WebSocket with automatic reconnect. `onOpen` runs on every (re)connection, so the caller re-sends its join. */
export class Connection {
  private ws?: WebSocket;
  private retry = 0;
  private closed = false;
  private pingTimer?: number;
  online = false;

  constructor(
    private onMsg: (m: ServerMsg) => void,
    private onOpen: () => void,
    private onStatus: (online: boolean) => void,
  ) {
    this.connect();
    addEventListener('online', this.kick);
    document.addEventListener('visibilitychange', this.kick);
  }

  private kick = () => {
    if (!this.closed && !this.online && document.visibilityState === 'visible') {
      this.retry = 0;
      this.ws?.close();
      this.connect();
    }
  };

  private connect() {
    if (this.closed) return;
    const ws = (this.ws = new WebSocket(wsUrl()));
    ws.onopen = () => {
      this.retry = 0;
      this.online = true;
      this.onStatus(true);
      this.onOpen();
      clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => this.send({ t: 'ping' }), 25_000);
    };
    // the server is ours, so a message that parses is a ServerMsg; one that does not is dropped
    ws.onmessage = (e) => {
      try {
        this.onMsg(JSON.parse(e.data as string) as ServerMsg);
      } catch {
        /* dropped, see above */
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      clearInterval(this.pingTimer);
      if (this.online) {
        this.online = false;
        this.onStatus(false);
      }
      if (!this.closed) setTimeout(() => this.connect(), Math.min(10_000, 500 * 2 ** this.retry++));
    };
  }

  send(m: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(m));
      return true;
    }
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

export type IdentifyReply = Extract<ServerMsg, { t: 'identity' } | { t: 'error' }>;

/**
 * Asks the server who a recovery key belongs to, over a short-lived socket of its own (one question, no reconnect).
 * Rejects when the server cannot be reached within 10 s.
 */
export function identifyKey(code: string, token: string): Promise<IdentifyReply> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl());
    const timer = setTimeout(() => {
      reject(new Error('timeout'));
      ws.close();
    }, 10_000);
    const ask: ClientMsg = { t: 'identify', code, token };
    ws.onopen = () => ws.send(JSON.stringify(ask));
    ws.onmessage = (e) => {
      let m: ServerMsg;
      try {
        m = JSON.parse(e.data as string) as ServerMsg;
      } catch {
        return;
      }
      if (m.t !== 'identity' && m.t !== 'error') return;
      clearTimeout(timer);
      resolve(m);
      ws.close();
    };
    // after a reply this does nothing: a settled promise ignores later calls
    ws.onclose = () => {
      clearTimeout(timer);
      reject(new Error('closed'));
    };
  });
}
