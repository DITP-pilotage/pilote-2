import { LienInterneAssistant } from "@/components/_commons/ChatUI/AssistantMessageText";
import {
  lienPageChantier,
  libelleIndicateur,
  libelleTerritoire,
  NON_RENSEIGNE,
  NON_RENSEIGNEE,
  phraseProposition,
} from "@/components/_commons/ChatUI/detailPvaEnCours";
import type { LignePvaDetail } from "@/server/albert/tools/sortiePvaEnCours";

const Texte = ({ texte, absent }: { texte: string | null; absent: string }) =>
  texte ? (
    <dd className="mb-0 max-w-[70ch] whitespace-pre-line pl-0">{texte}</dd>
  ) : (
    <dd className="mb-0 pl-0 italic text-dsfr-mention-grey">{absent}</dd>
  );

/**
 * Ce que la ligne ne montre pas : le motif, la source et méthode de calcul,
 * qui a proposé et quand, et le lien vers l'indicateur. Les valeurs restent
 * sur la ligne, sans être répétées ici.
 */
export const DetailLignePva = ({ ligne }: { ligne: LignePvaDetail }) => (
  <div className="mb-3 ml-6 mr-2 border-l-2 border-dsfr-blue-france-sun-113 bg-dsfr-grey-975 px-4 pb-3 pt-3 text-sm/[22px] text-dsfr-grey-50">
    <dl className="mb-0 pl-0">
      <dt className="mb-0.5 text-[13px]/5 font-bold">Motif</dt>
      <Texte absent={NON_RENSEIGNE} texte={ligne.motif} />
      <dt className="mb-0.5 mt-3 text-[13px]/5 font-bold">
        Source et méthode de calcul
      </dt>
      <Texte
        absent={NON_RENSEIGNEE}
        texte={ligne.source_donnee_et_methode_calcul}
      />
    </dl>
    <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-t border-dsfr-grey-900 pt-2.5 text-[13px]/5 text-dsfr-grey-200">
      <p className="mb-0 text-[13px]/5">{phraseProposition(ligne)}</p>
      {/* Comme les liens des réponses : le plein écran passe en fenêtre pour laisser voir la page. */}
      <LienInterneAssistant
        className="text-[13px]/5 font-medium text-dsfr-blue-france-sun-113"
        href={lienPageChantier(ligne)}
        libelle={`Voir l'indicateur sur la page chantier : ${libelleIndicateur(ligne)} · ${libelleTerritoire(ligne)}`}
      >
        Voir l&apos;indicateur sur la page chantier
      </LienInterneAssistant>
    </div>
  </div>
);
