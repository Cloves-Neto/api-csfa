import { BannerDeleterRepository } from "../../../repositories/banner/bannerDeleterRepository";
import { BannerGetterRepository } from "../../../repositories/banner/bannerGetterRepository";
import { uploadService } from "../../upload/UploadService";
import type BannerDeleterService from "./bannerDeleterService";

export default class BannerDeleterServiceImpl implements BannerDeleterService {
    public constructor(
        private bannerDeleterRepository: Pick<BannerDeleterRepository, "deleteBanner"> = new BannerDeleterRepository(),
        private bannerGetterRepository: Pick<BannerGetterRepository, "bannersGetById"> = new BannerGetterRepository(),
        private cleanupStorageFn: (url?: string | null) => Promise<boolean> = uploadService.deleteByUrl.bind(uploadService)
    ) {}

    public async delete(id: string): Promise<boolean> {
        const existing = await this.bannerGetterRepository.bannersGetById(id);
        const deleted = await this.bannerDeleterRepository.deleteBanner(id);

        if (deleted && existing?.imageUrl) {
            await this.cleanupStorageFn(existing.imageUrl);
        }

        return deleted;
    }
}
