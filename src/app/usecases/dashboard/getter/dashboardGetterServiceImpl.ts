import { DashboardGetterRepository } from "../../../repositories/dashboard/dashboardGetterRepository";
import type { IDashboardStatsProps } from "../../../models/iDashboardProps";
import type DashboardGetterService from "./dashboardGetterService";

const DASHBOARD_CACHE_TTL_MS = 30_000;

export default class DashboardGetterServiceImpl implements DashboardGetterService {
    private static cache: { data: IDashboardStatsProps; expiresAt: number } | null = null;

    public constructor(
        private dashboardGetterRepository: Pick<DashboardGetterRepository, "getMetrics"> = new DashboardGetterRepository()
    ) {}

    public static invalidateCache() {
        DashboardGetterServiceImpl.cache = null;
    }

    public async getMetrics(): Promise<IDashboardStatsProps> {
        const now = Date.now();
        if (DashboardGetterServiceImpl.cache && now < DashboardGetterServiceImpl.cache.expiresAt) {
            return DashboardGetterServiceImpl.cache.data;
        }

        const metrics = await this.dashboardGetterRepository.getMetrics();
        DashboardGetterServiceImpl.cache = {
            data: metrics,
            expiresAt: now + DASHBOARD_CACHE_TTL_MS,
        };
        return metrics;
    }
}
