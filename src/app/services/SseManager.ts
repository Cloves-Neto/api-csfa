import { Response } from "express";

export class SseManager {
    // Map of userId to a Set of their active Response connections
    // A single user might have multiple tabs open
    private static clients: Map<string, Set<Response>> = new Map();

    /**
     * Adiciona um novo cliente (conexão SSE) para o usuário especificado.
     */
    static addClient(userId: string, res: Response) {
        if (!this.clients.has(userId)) {
            this.clients.set(userId, new Set());
        }
        this.clients.get(userId)?.add(res);
        
        // Remove on close
        res.on('close', () => {
            this.removeClient(userId, res);
        });
    }

    /**
     * Remove uma conexão SSE específica de um usuário.
     */
    static removeClient(userId: string, res: Response) {
        const userClients = this.clients.get(userId);
        if (userClients) {
            userClients.delete(res);
            if (userClients.size === 0) {
                this.clients.delete(userId);
            }
        }
    }

    /**
     * Envia um evento de notificação em tempo real para os usuários apropriados.
     */
    static notifyUsers(notification: any, targetUserIds?: string[]) {
        const eventData = `data: ${JSON.stringify(notification)}\n\n`;

        if (!targetUserIds) {
            // Broadcast (Global)
            this.clients.forEach(userClients => {
                userClients.forEach(res => {
                    res.write(eventData);
                });
            });
            return;
        }

        // Targeted to specific users
        targetUserIds.forEach(userId => {
            const userClients = this.clients.get(userId);
            if (userClients) {
                userClients.forEach(res => {
                    res.write(eventData);
                });
            }
        });
    }
}
