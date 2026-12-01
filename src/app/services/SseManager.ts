import type { Response } from "express";

export class SseManager {
  // Map of userId to a Set of their active Response connections
  // A single user might have multiple tabs open
  private static clients: Map<string, Set<Response>> = new Map();
  private static heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private static readonly HEARTBEAT_INTERVAL_MS = 25_000;

  /**
   * Adiciona um novo cliente (conexão SSE) para o usuário especificado e inicia o heartbeat.
   */
  static addClient(userId: string, res: Response) {
    if (!this.clients.has(userId)) {
      this.clients.set(userId, new Set());
    }
    this.clients.get(userId)?.add(res);

    res.on("close", () => {
      this.removeClient(userId, res);
    });

    this.safeWrite(userId, res, ": connected\n\n");
    this.ensureHeartbeat();
  }

  /**
   * Remove uma conexão SSE específica de um usuário e encerra o heartbeat quando ocioso.
   */
  static removeClient(userId: string, res: Response) {
    const userClients = this.clients.get(userId);
    if (userClients) {
      userClients.delete(res);
      if (userClients.size === 0) {
        this.clients.delete(userId);
      }
    }

    if (this.clients.size === 0 && this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  /**
   * Retorna o total de conexões SSE ativas (para observabilidade e testes).
   */
  static getActiveConnectionsCount(): number {
    let total = 0;
    this.clients.forEach((userClients) => {
      total += userClients.size;
    });
    return total;
  }

  /**
   * Envia comentário SSE periódico (`: ping\n\n`) para evitar queda por idle timeout em proxies.
   */
  static sendHeartbeat() {
    this.clients.forEach((userClients, userId) => {
      Array.from(userClients).forEach((res) => {
        this.safeWrite(userId, res, ": ping\n\n");
      });
    });
  }

  /**
   * Envia um evento de notificação em tempo real para os usuários apropriados.
   */
  static notifyUsers(notification: any, targetUserIds?: string[]) {
    const eventData = `data: ${JSON.stringify(notification)}\n\n`;

    if (!targetUserIds) {
      this.clients.forEach((userClients, userId) => {
        Array.from(userClients).forEach((res) => {
          this.safeWrite(userId, res, eventData);
        });
      });
      return;
    }

    targetUserIds.forEach((userId) => {
      const userClients = this.clients.get(userId);
      if (userClients) {
        Array.from(userClients).forEach((res) => {
          this.safeWrite(userId, res, eventData);
        });
      }
    });
  }

  private static ensureHeartbeat() {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      this.sendHeartbeat();
    }, this.HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref?.();
  }

  private static safeWrite(userId: string, res: Response, payload: string) {
    if ((res as any).writableEnded || (res as any).destroyed) {
      this.removeClient(userId, res);
      return;
    }

    try {
      res.write(payload);
    } catch {
      this.removeClient(userId, res);
    }
  }
}
