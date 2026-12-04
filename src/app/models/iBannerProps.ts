export interface IBannerProps {
    id: string;
    title: string;
    imageUrl: string;
    targetUrl?: string | null;
    publishDate?: Date | string | null;
    order: number;
    isActive: boolean;
    createdAt: Date | string;
    updatedAt: Date | string;
}

export type IBannerCreateData = Omit<IBannerProps, "id" | "createdAt" | "updatedAt">;

export interface IBannerFilterProps {
    isActive?: boolean;
    onlyPublished?: boolean;
}

/**
 * Converte datas nos formatos DD/MM/YYYY, YYYY-MM-DD ou ISO para Date UTC seguro.
 */
export function parseBannerDate(val?: string | Date | null): Date | null {
    if (!val) return null;
    if (val instanceof Date) {
        return Number.isNaN(val.getTime()) ? null : val;
    }

    const trimmed = String(val).trim();
    if (!trimmed) return null;

    const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
    if (brMatch) {
        const [, dd, mm, yyyy] = brMatch;
        const parsed = new Date(`${yyyy}-${mm}-${dd}T12:00:00Z`);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        const parsed = new Date(`${trimmed}T12:00:00Z`);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}
