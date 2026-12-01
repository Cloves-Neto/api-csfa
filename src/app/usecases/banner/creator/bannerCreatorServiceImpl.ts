import { BannerCreatorRepository } from "../../../repositories/banner/bannerCreatorRepository";
import { uploadService } from "../../upload/UploadService";
import type { IBannerProps, IBannerCreateData } from "../../../models/iBannerProps";
import type BannerCreatorService from "./bannerCreatorService";

export default class BannerCreatorServiceImpl implements BannerCreatorService {
    public constructor(
        private bannerCreatorRepository: Pick<BannerCreatorRepository, "createBanner"> = new BannerCreatorRepository(),
        private cleanupStorageFn: (url?: string | null) => Promise<boolean> = uploadService.deleteByUrl.bind(uploadService)
    ) {}

    public async create(data: IBannerCreateData): Promise<IBannerProps | null> {
        try {
            const created = await this.bannerCreatorRepository.createBanner(data);
            if (!created && data.imageUrl) {
                await this.cleanupStorageFn(data.imageUrl);
            }
            return created;
        } catch (err) {
            if (data.imageUrl) {
                await this.cleanupStorageFn(data.imageUrl);
            }
            throw err;
        }
    }
}
