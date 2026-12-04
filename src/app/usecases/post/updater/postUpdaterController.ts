import type { Request, Response } from "express";
import type PostUpdaterService from "./postUpdaterService";
import PostUpdaterServiceImpl from "./postUpdaterServiceImpl";
import { PostGetterRepository } from "../../../repositories/post/postGetterRepository";

export default class PostUpdaterController {
  private service: PostUpdaterService;
  private getterRepo: Pick<PostGetterRepository, "postsGetById">;

  public constructor(
    service: PostUpdaterService = new PostUpdaterServiceImpl(),
    getterRepo: Pick<PostGetterRepository, "postsGetById"> = new PostGetterRepository()
  ) {
    this.service = service;
    this.getterRepo = getterRepo;
  }

  public async update(req: Request, res: Response) {
    try {
      const id = String(req.params.id || req.params.postId || "");
      if (!id) {
        return res.status(400).json({ message: "ID do post é obrigatório." });
      }

      const actor = (req as any).user;
      const existing = await this.getterRepo.postsGetById(id);
      if (!existing) {
        return res.status(404).json({ message: "Postagem não encontrada." });
      }

      if (actor?.role === "PROFESSOR" && existing.authorId !== actor.id) {
        return res.status(403).json({
          message: "Acesso negado: professores só podem editar suas próprias postagens.",
          code: "FORBIDDEN_OWNERSHIP",
        });
      }

      const { title, content, slug, excerpt, coverImageId, isEvent, albumId, published, tagIds } = req.body;
      const isProfessor = actor?.role === "PROFESSOR";
      const finalPublished = isProfessor ? false : published;

      const updated = await this.service.update(id, {
        title,
        content,
        slug,
        excerpt,
        coverImageId,
        isEvent,
        albumId,
        published: finalPublished,
        tagIds,
      });

      return res.status(200).json({
        message: "Postagem atualizada com sucesso!",
        data: updated,
      });
    } catch (e: any) {
      const statusCode = e.message.includes("não encontrado") ? 404 : 500;
      return res.status(statusCode).json({ message: e.message || "Erro ao atualizar post." });
    }
  }

  public async togglePublish(req: Request, res: Response) {
    try {
      const id = String(req.params.id || req.params.postId || "");
      if (!id) {
        return res.status(400).json({ message: "ID do post é obrigatório." });
      }

      const updated = await this.service.togglePublish(id);
      if (!updated) {
        return res.status(404).json({ message: "Post não encontrado." });
      }

      return res.status(200).json({
        message: `Postagem ${updated.published ? "publicada" : "despublicada"} com sucesso!`,
        data: updated,
      });
    } catch (e: any) {
      return res.status(500).json({ message: e.message || "Erro ao alternar publicação." });
    }
  }
}
