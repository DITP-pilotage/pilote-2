import { ArticleCentreAideRepository } from "@/server/parametrage-centre-aide/domain/ports/ArticleCentreAideRepository";
import {
  pagesVisibles,
  urlPageCentreAide,
} from "@/server/parametrage-centre-aide/domain/pagesVisibles";
import {
  convertirHtmlEnMarkdown,
  extraireIntertitres,
} from "@/server/parametrage-centre-aide/app/convertirHtmlEnMarkdown";

export type EntreeSommaireCentreAide = {
  id: string;
  titre: string;
  chemin: string[];
  intertitres: string[];
  url: string;
  /** Le contenu publié de la page : l'appelant y lit les pages qu'il retient. */
  contenuMarkdown: string;
};

/**
 * Lu à chaque appel, sans cache : une page republiée est prise en compte
 * immédiatement. Une trentaine de lignes, la lecture ne coûte rien. Le
 * contenu vient avec le sommaire : une seule lecture sert à choisir les
 * pages puis à y répondre (PIL-2081).
 */
export class GetSommaireCentreAideQuery {
  private articleCentreAideRepository: ArticleCentreAideRepository;

  constructor({
    articleCentreAideRepository,
  }: {
    articleCentreAideRepository: ArticleCentreAideRepository;
  }) {
    this.articleCentreAideRepository = articleCentreAideRepository;
  }

  async execute(): Promise<EntreeSommaireCentreAide[]> {
    const pages = pagesVisibles(
      await this.articleCentreAideRepository.lister(),
    );

    return pages.map((page) => {
      const contenuMarkdown = convertirHtmlEnMarkdown(page.contenu);
      return {
        id: page.id,
        titre: page.titre,
        chemin: page.chemin,
        intertitres: extraireIntertitres(contenuMarkdown),
        url: urlPageCentreAide(page.id),
        contenuMarkdown,
      };
    });
  }
}
