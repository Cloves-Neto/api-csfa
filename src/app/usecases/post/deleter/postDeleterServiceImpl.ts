import { PostDeleterRepository } from "../../../repositories/post/postDeleterRepository";
import { PostGetterRepository } from "../../../repositories/post/postGetterRepository";
import { uploadService } from "../../upload/UploadService";
import type PostDeleterService from "./postDeleterService";

export default class PostDeleterServiceImpl implements PostDeleterService {
    public constructor(
        private postDeleterRepository: Pick<PostDeleterRepository, "deletePost"> = new PostDeleterRepository(),
        private postGetterRepository: Pick<PostGetterRepository, "postsGetById"> = new PostGetterRepository(),
        private cleanupStorageFn: (url?: string | null) => Promise<boolean> = uploadService.deleteByUrl.bind(uploadService)
    ) {}

    public async delete(id: string): Promise<boolean> {
        const existing = await this.postGetterRepository.postsGetById(id);
        const deleted = await this.postDeleterRepository.deletePost(id);

        if (deleted && existing?.coverImageId) {
            await this.cleanupStorageFn(existing.coverImageId);
        }

        return deleted;
    }
}
