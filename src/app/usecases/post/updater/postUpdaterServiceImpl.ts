import { PostUpdaterRepository, type IUpdatePostData } from "../../../repositories/post/postUpdaterRepository";
import { PostGetterRepository } from "../../../repositories/post/postGetterRepository";
import { sanitizeRichHtml } from "../../../validators/htmlSanitizer";
import type { IPostProps } from "../../../models/iPostProps";
import type PostUpdaterService from "./postUpdaterService";

export default class PostUpdaterServiceImpl implements PostUpdaterService {
    public constructor(
        private postUpdaterRepository: Pick<PostUpdaterRepository, "updatePost" | "togglePublish"> = new PostUpdaterRepository(),
        private postGetterRepository: Pick<PostGetterRepository, "postsGetById"> = new PostGetterRepository()
    ) {}

    public async update(id: string, data: IUpdatePostData): Promise<IPostProps | null> {
        const existing = await this.postGetterRepository.postsGetById(id);
        if (!existing) {
            throw new Error("Post não encontrado.");
        }

        const sanitizedData: IUpdatePostData = {
            ...data,
            ...(data.content !== undefined ? { content: sanitizeRichHtml(data.content) } : {}),
            ...(typeof data.excerpt === "string" ? { excerpt: sanitizeRichHtml(data.excerpt) } : {}),
        };

        return await this.postUpdaterRepository.updatePost(id, sanitizedData);
    }

    public async togglePublish(id: string): Promise<IPostProps | null> {
        const existing = await this.postGetterRepository.postsGetById(id);
        if (!existing) {
            throw new Error("Post não encontrado.");
        }
        return await this.postUpdaterRepository.togglePublish(id);
    }
}
