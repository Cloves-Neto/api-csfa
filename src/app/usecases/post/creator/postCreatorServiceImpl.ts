import { PostGetterRepository } from "../../../repositories/post/postGetterRepository";
import { PostCreatorRepository } from "../../../repositories/post/postCreatorRepository";
import { sanitizeRichHtml } from "../../../validators/htmlSanitizer";
import type { IPostProps } from "../../../models/iPostProps";
import type PostCreatorService from "./postCreatorService";
import type { ICreatePostDTO } from "./postCreatorService";

export default class PostCreatorServiceImpl implements PostCreatorService {
    public constructor(
        private postGetterRepository: Pick<PostGetterRepository, "postsGetBySlug"> = new PostGetterRepository(),
        private postCreatorRepository: Pick<PostCreatorRepository, "createPost"> = new PostCreatorRepository()
    ) {}

    private generateSlug(title: string): string {
        return title
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)+/g, "");
    }

    public async create(data: ICreatePostDTO): Promise<IPostProps | null> {
        let slug = data.slug && data.slug.trim().length > 0 ? data.slug : this.generateSlug(data.title);

        const existing = await this.postGetterRepository.postsGetBySlug(slug);
        if (existing) {
            slug = `${slug}-${Date.now().toString().slice(-4)}`;
        }

        const sanitizedContent = sanitizeRichHtml(data.content);
        const sanitizedExcerpt = data.excerpt ? sanitizeRichHtml(data.excerpt) : null;

        const post = await this.postCreatorRepository.createPost({
            title: data.title,
            content: sanitizedContent,
            slug,
            excerpt: sanitizedExcerpt,
            coverImageId: data.coverImageId ?? null,
            isEvent: data.isEvent ?? false,
            albumId: data.albumId ?? null,
            authorId: data.authorId,
            published: data.published ?? false,
            publishedAt: data.published ? new Date() : null,
            tagIds: data.tagIds,
        });

        return post;
    }
}
