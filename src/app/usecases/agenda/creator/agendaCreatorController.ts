import type { Request, Response } from "express";
import type AgendaCreatorService from "./agendaCreatorService";
import AgendaCreatorServiceImpl from "./agendaCreatorServiceImpl";

export default class AgendaCreatorController {
    private service: AgendaCreatorService;

    public constructor() {
        this.service = new AgendaCreatorServiceImpl();
    }

    public async create(req: Request, res: Response) {
        try {
            const { title, date, time, type, status, location, description } = req.body;

            if (!title || !date) {
                return res.status(400).json({ message: "Título e data são obrigatórios." });
            }

            const normalizedDateStr = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
                ? `${date.trim()}T12:00:00`
                : date;

            const eventDate = new Date(normalizedDateStr);
            const now = new Date();
            
            // Zera as horas para comparar apenas os dias
            const compareEventDate = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate());
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            
            if (compareEventDate < today) {
                return res.status(400).json({ message: "Não é permitido cadastrar eventos em datas passadas." });
            }
            
            if (eventDate.getFullYear() > now.getFullYear() + 1) {
                return res.status(400).json({ message: "Não é permitido cadastrar eventos para além do próximo ano." });
            }

            const event = await this.service.create({
                title,
                date: normalizedDateStr,
                time,
                type: type || "EVENTO",
                status: status || "CONFIRMADO",
                location,
                description,
            });

            if (event) {
                return res.status(201).json({
                    message: "Evento criado com sucesso!",
                    data: event,
                });
            }
            return res.status(400).json({ message: "Falha ao criar evento." });
        } catch (e: any) {
            return res.status(500).json({ message: e.message || "Erro ao criar evento." });
        }
    }
}
