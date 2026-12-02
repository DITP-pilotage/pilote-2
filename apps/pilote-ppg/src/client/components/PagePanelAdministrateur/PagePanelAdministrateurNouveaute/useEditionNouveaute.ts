import { useState, useCallback, useEffect } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/server/framework/trpc/api";
import { ItemListe } from "@/components/_commons/EditeurContenu3Colonnes/EditeurContenu3Colonnes";

const templateInitial = `
<h4>Nouvelles fonctionnalités</h4>
<ul>
  <li>Nouveautés 1</li>
  <li>Nouveautés 2</li>
</ul>
<h4>Correctifs</h4>
<ul>
  <li>Correctif 1</li>
  <li>Correctif 2</li>
</ul>
<h4>Mise à jour du centre d'aide</h4>
<ul>
  <li>Mise à jour du centre d'aide 1</li>
  <li>Mise à jour du centre d'aide 2</li>
</ul>
`;

export const calculerProchaineVersion = (versionActuelle: string): string => {
  const segments = versionActuelle.split(".");
  if (segments.length !== 3) {
    return versionActuelle;
  }

  const [major, minor, patchStr] = segments;
  const patch = Number(patchStr);

  if (!Number.isInteger(patch)) {
    return versionActuelle;
  }

  return [major, minor, String(patch + 1)].join(".");
};

// La version Albert de référence : la dernière renseignée parmi les nouveautés
// plus anciennes que celle en cours d'édition (toutes, pour une création). La
// liste arrive de la plus récente à la plus ancienne.
export const trouverVersionAlbertPrecedente = ({
  nouveautes,
  nouveauteId,
}: {
  nouveautes: { id: string; versionAlbert: string | null }[];
  nouveauteId: string | null;
}): string | null => {
  const index =
    nouveauteId === null
      ? -1
      : nouveautes.findIndex((nouveaute) => nouveaute.id === nouveauteId);
  return (
    nouveautes
      .slice(index + 1)
      .find((nouveaute) => nouveaute.versionAlbert !== null)?.versionAlbert ??
    null
  );
};

const PREMIERE_VERSION_ALBERT = "0.1.0";

const normaliserDateEnYYYYMMDD = (date: string): string => {
  return date.split("T")[0];
};

export const useEditionNouveaute = () => {
  const {
    data: listeNouveautes,
    isLoading: estChargement,
    refetch: refetchListe,
  } = api.parametrageNouveautes.lister.useQuery(undefined, {
    placeholderData: keepPreviousData,
  });

  const [itemSelectionneId, setItemSelectionneId] = useState<string | null>(
    null,
  );
  const [contenu, setContenu] = useState(templateInitial);
  const [version, setVersion] = useState("");
  const [versionAlbert, setVersionAlbert] = useState("");
  const [date, setDate] = useState(
    () => new Date().toISOString().split("T")[0],
  );
  const [estCreation, setEstCreation] = useState(true);

  const prochaineVersion = calculerProchaineVersion(
    listeNouveautes?.[0]?.version || "1.0.0",
  );

  const versionAlbertPrecedente = trouverVersionAlbertPrecedente({
    nouveautes: listeNouveautes ?? [],
    nouveauteId: estCreation ? null : itemSelectionneId,
  });

  const passerALaVersionAlbertSuivante = useCallback(() => {
    setVersionAlbert(
      versionAlbertPrecedente
        ? calculerProchaineVersion(versionAlbertPrecedente)
        : PREMIERE_VERSION_ALBERT,
    );
  }, [versionAlbertPrecedente]);

  useEffect(() => {
    if (estCreation && version === "") {
      setVersion(prochaineVersion);
    }
  }, [estCreation, version, prochaineVersion]);

  const items: ItemListe[] = (listeNouveautes || []).map((nouveaute) => ({
    id: nouveaute.id,
    label: `Version ${nouveaute.version}`,
    sousTitre: new Date(nouveaute.date).toLocaleDateString("fr-FR"),
  }));

  const selectionnerItem = useCallback(
    (id: string) => {
      const nouveaute = listeNouveautes?.find((item) => item.id === id);
      if (!nouveaute) return;

      setItemSelectionneId(id);
      setContenu(nouveaute.contenu);
      setVersion(nouveaute.version);
      setVersionAlbert(nouveaute.versionAlbert ?? "");
      setDate(normaliserDateEnYYYYMMDD(nouveaute.date));
      setEstCreation(false);
    },
    [listeNouveautes],
  );

  const creer = useCallback(() => {
    setItemSelectionneId(null);
    setContenu(templateInitial);
    setVersion(prochaineVersion);
    setVersionAlbert("");
    setDate(new Date().toISOString().split("T")[0]);
    setEstCreation(true);
  }, [prochaineVersion]);

  const mutationCreer = api.parametrageNouveautes.creer.useMutation({
    onSuccess: (_data, variables) => {
      refetchListe();
      setItemSelectionneId(variables.id);
      setEstCreation(false);
      toast.success("Nouveauté créée avec succès", {
        duration: 3000,
        position: "top-right",
        richColors: true,
      });
    },
  });

  const mutationModifier = api.parametrageNouveautes.modifier.useMutation({
    onSuccess: () => {
      refetchListe();
      toast.success("Nouveauté modifiée avec succès", {
        duration: 3000,
        position: "top-right",
        richColors: true,
      });
    },
  });

  const sauvegarder = useCallback(() => {
    const versionAlbertSaisie = versionAlbert.trim() || null;
    if (estCreation) {
      const id = crypto.randomUUID();
      mutationCreer.mutate({
        id,
        contenu,
        version,
        date,
        versionAlbert: versionAlbertSaisie,
      });
    } else if (itemSelectionneId) {
      mutationModifier.mutate({
        id: itemSelectionneId,
        contenu,
        version,
        date,
        versionAlbert: versionAlbertSaisie,
      });
    }
  }, [
    estCreation,
    itemSelectionneId,
    contenu,
    version,
    versionAlbert,
    date,
    mutationCreer,
    mutationModifier,
  ]);

  return {
    items,
    itemSelectionneId,
    selectionnerItem,
    creer,
    estChargement,
    contenu,
    setContenu,
    version,
    setVersion,
    versionAlbert,
    setVersionAlbert,
    versionAlbertPrecedente,
    passerALaVersionAlbertSuivante,
    date,
    setDate,
    sauvegarder,
  };
};
