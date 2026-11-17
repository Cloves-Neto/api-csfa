import { AgendaGetterRepository, type IFindAgendaFilters } from "../../../repositories/agenda/agendaGetterRepository";
import type { IAgendaProps } from "../../../models/iAgendaProps";
import type AgendaGetterService from "./agendaGetterService";

export default class AgendaGetterServiceImpl implements AgendaGetterService {
    private agendaGetterRepository: AgendaGetterRepository;

    public constructor() {
        this.agendaGetterRepository = new AgendaGetterRepository();
    }

    public async getAll(filters: IFindAgendaFilters = {}): Promise<IAgendaProps[]> {
        const events = await this.agendaGetterRepository.agendaGetAll(filters);
        
        // Feriados Nacionais e Estaduais (SP)
        // Usamos require dinâmico porque é commonjs ou evitamos se der erro
        try {
            const Holidays = require("date-holidays");
            const hd = new Holidays('BR', 'SP');
            
            // Feriados do ano atual e próximo ano
            const currentYear = new Date().getFullYear();
            const holidaysThisYear = hd.getHolidays(currentYear);
            const holidaysNextYear = hd.getHolidays(currentYear + 1);
            
            const allHolidays = [...holidaysThisYear, ...holidaysNextYear];
            
            let holidayEvents: IAgendaProps[] = allHolidays.map((h: any) => ({
                id: `holiday-${h.date}`,
                title: h.name,
                description: h.type === 'public' ? 'Feriado Nacional/Estadual' : 'Data Comemorativa',
                date: new Date(h.date),
                time: "00:00",
                location: "Nacional/Estadual",
                status: "CONFIRMADO" as any,
                type: h.type === 'public' ? ("FERIADO" as any) : ("EVENTO" as any), // mapeia p/ FERIADO
                createdAt: new Date(),
                updatedAt: new Date()
            }));

            if (filters?.search) {
                const term = filters.search.trim().toLowerCase();
                holidayEvents = holidayEvents.filter((h) =>
                    h.title.toLowerCase().includes(term) ||
                    (h.location && h.location.toLowerCase().includes(term)) ||
                    (h.description && h.description.toLowerCase().includes(term))
                );
            }

            if (filters?.type) {
                holidayEvents = holidayEvents.filter((h) => h.type === filters.type);
            }

            if (filters?.status) {
                holidayEvents = holidayEvents.filter((h) => h.status === filters.status);
            }

            // Combinar e ordenar
            const combined = [...events, ...holidayEvents].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
            return combined;
        } catch (error) {
            console.error("Erro ao carregar feriados: ", error);
            return events;
        }
    }

    public async getById(id: string): Promise<IAgendaProps | null> {
        return await this.agendaGetterRepository.agendaGetById(id);
    }
}
