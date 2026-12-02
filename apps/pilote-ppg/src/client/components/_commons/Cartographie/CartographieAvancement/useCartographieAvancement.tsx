import { ReactNode, useMemo } from "react";
import { CartographieDonnées } from "@/components/_commons/Cartographie/Cartographie.interface";
import { CartographieÉlémentsDeLégende } from "@/client/components/_commons/Cartographie/Légende/CartographieLégende.interface";
import { useTerritoireHabilitation } from "@/client/hooks/useTerritoireHabilitation";
import { CartographieDonnéesAvancement } from "./CartographieAvancement.interface";

function déterminerValeurAffichée(
  valeurAnnuelle: number | null,
  estApplicable: boolean | null,
  jalon: number,
): ReactNode {
  if (estApplicable === false) {
    return <span className="font-bold">Non applicable</span>;
  }

  if (valeurAnnuelle === null) {
    return <span className="font-bold">Non renseigné</span>;
  }

  return <>{`TA ${jalon} : ${valeurAnnuelle.toFixed(0)}%`}</>;
}

function déterminerRemplissage(
  valeur: number | null,
  élémentsDeLégende: CartographieÉlémentsDeLégende,
  estApplicable: boolean | null,
) {
  if (estApplicable === false) {
    return élémentsDeLégende.NON_APPLICABLE.remplissage;
  }

  if (valeur === null) return élémentsDeLégende.DÉFAUT.remplissage;

  const valeurArrondie = Number(valeur.toFixed(0));

  if (valeurArrondie >= 0 && valeurArrondie < 10)
    return élémentsDeLégende["0-10"].remplissage;
  else if (valeurArrondie >= 10 && valeurArrondie < 20)
    return élémentsDeLégende["10-20"].remplissage;
  else if (valeurArrondie >= 20 && valeurArrondie < 30)
    return élémentsDeLégende["20-30"].remplissage;
  else if (valeurArrondie >= 30 && valeurArrondie < 40)
    return élémentsDeLégende["30-40"].remplissage;
  else if (valeurArrondie >= 40 && valeurArrondie < 50)
    return élémentsDeLégende["40-50"].remplissage;
  else if (valeurArrondie >= 50 && valeurArrondie < 60)
    return élémentsDeLégende["50-60"].remplissage;
  else if (valeurArrondie >= 60 && valeurArrondie < 70)
    return élémentsDeLégende["60-70"].remplissage;
  else if (valeurArrondie >= 70 && valeurArrondie < 80)
    return élémentsDeLégende["70-80"].remplissage;
  else if (valeurArrondie >= 80 && valeurArrondie < 90)
    return élémentsDeLégende["80-90"].remplissage;
  else if (valeurArrondie >= 90) return élémentsDeLégende["90-100"].remplissage;
  else return élémentsDeLégende.DÉFAUT.remplissage;
}

export default function useCartographieAvancement(
  données: CartographieDonnéesAvancement,
  élémentsDeLégende: CartographieÉlémentsDeLégende,
  jalon: number,
) {
  const { récupérerDétailsSurUnTerritoire } = useTerritoireHabilitation();

  const légende = useMemo(() => {
    const tousApplicables: Boolean = données.every((d) => d.estApplicable);
    const tousNonNull: Boolean = données.every(
      (donnée) => donnée.valeurAnnuelle !== null,
    );

    let légendeAffichée = Object.values(élémentsDeLégende);
    if (tousApplicables) {
      légendeAffichée = légendeAffichée.filter(
        (el) =>
          el.libellé !==
          "Territoire où le chantier prioritaire ne s'applique pas",
      );
    }

    if (tousNonNull) {
      légendeAffichée = légendeAffichée.filter(
        (el) =>
          el.libellé !==
          "Territoire pour lequel la donnée n'est pas renseignée/disponible",
      );
    }

    légendeAffichée = légendeAffichée.map(({ remplissage, libellé }) => ({
      libellé,
      remplissage,
    }));

    return légendeAffichée;
  }, [élémentsDeLégende, données]);

  const donnéesCartographie = données.reduce((acc, val) => {
    const territoireGéographique = récupérerDétailsSurUnTerritoire(
      val.territoireCode,
    );

    return {
      ...acc,
      [val.territoireCode]: {
        contenu: déterminerValeurAffichée(
          val.valeurAnnuelle,
          val.estApplicable,
          jalon,
        ),
        remplissage: déterminerRemplissage(
          val.valeurAnnuelle,
          élémentsDeLégende,
          val.estApplicable,
        ),
        libellé: territoireGéographique.nomAffiché,
        estApplicable: val.estApplicable,
      },
    };
  }, {} as CartographieDonnées);

  return {
    légende,
    donnéesCartographie,
  };
}
