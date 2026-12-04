export const explicationDerniereEvolution = (jalonParDefaut: number) => (
  <>
    <p className="text-sm print:text-base">
      La dernière évolution compare les deux derniers taux d'avancement du
      chantier sur ce territoire, à ses deux dernières dates de mise à jour.
    </p>
    <p className="text-sm print:text-base">
      Les deux taux sont calculés sur les taux d'avancement {jalonParDefaut} des
      indicateurs, quel que soit le jalon sélectionné.
    </p>
    <p className="text-sm print:text-base">
      Elle est en hausse si le taux arrondi a gagné au moins 1 point, en baisse
      s'il en a perdu au moins 1, stable sinon.
    </p>
    <p className="text-sm print:text-base mb-0">
      Selon la fréquence de mise à jour des indicateurs, les deux dates peuvent
      être séparées de quelques jours à plusieurs mois.
    </p>
  </>
);
