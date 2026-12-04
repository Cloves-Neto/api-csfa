import type { IBannerFilterProps, IBannerProps } from "../../../models/iBannerProps";

export default interface BannerGetterService {
    getAll(filters?: IBannerFilterProps): Promise<IBannerProps[]>;
    getById(id: string): Promise<IBannerProps | null>;
}
