import { $Enums, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { getPrisma } from "@/server/framework/persistence/PrismaTransaction";
import { ContenuRapport } from "@/server/rapports-hebdomadaires/infrastructure/adapters/PrismaRapportRepository";

/**
 * Test fixtures - Simple composable building blocks for integration tests.
 *
 * Usage:
 *   const utilisateur = await f.utilisateur();
 *   const rattachement = await f.rattachement();
 *   const fiche = await f.fiche({ rattachement_code: rattachement.code });
 */

// Identifiants RDV-SP (motifs, séances) : un compteur par processus de test, parti d'un
// point tiré au hasard pour que deux fichiers lancés en parallèle n'insèrent pas les mêmes.
let prochainIdRdvSp = BigInt(Math.floor(Math.random() * 1e12) + 1e9);
const nouvelIdRdvSp = () => prochainIdRdvSp++;

export const fixtures = {
  async utilisateur(
    overrides: Partial<Prisma.utilisateurUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    return prisma.utilisateur.create({
      data: {
        id: randomUUID(),
        email: `user-${randomUUID().slice(0, 8)}@example.com`,
        nom: "Test",
        prenom: "User",
        date_creation: new Date(),
        profilCode: "DITP_ADMIN",
        ...overrides,
      },
    });
  },

  async rattachementGroupe(
    overrides: Partial<Prisma.referentiel_rattachement_groupeUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const code = overrides.code || `GRP-${randomUUID().slice(0, 6)}`;
    return prisma.referentiel_rattachement_groupe.create({
      data: {
        code,
        ordre: 1,
        libelle: `Groupe ${code}`,
        ...overrides,
      },
    });
  },

  async rattachement(
    overrides: Partial<Prisma.referentiel_rattachementUncheckedCreateInput> & {
      groupe?: string;
    } = {},
  ) {
    const prisma = getPrisma();
    const code = overrides.code || `REG-${randomUUID().slice(0, 6)}`;
    const groupe =
      overrides.groupe == null
        ? (await fixtures.rattachementGroupe()).code
        : overrides.groupe;

    return prisma.referentiel_rattachement.create({
      data: {
        code,
        ordre: 0,
        libelle: `Rattachement ${code}`,
        ...overrides,
        groupe,
      },
    });
  },

  async critere(
    overrides: Partial<Prisma.referentiel_critereUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    return prisma.referentiel_critere.create({
      data: {
        id: randomUUID(),
        libelle: "Critère test",
        descriptif: "Description",
        ...overrides,
      },
    });
  },

  async sousCritere(
    overrides: Partial<Prisma.referentiel_sous_critereUncheckedCreateInput> & {
      parent_id?: string;
    } = {},
  ) {
    const prisma = getPrisma();
    const parent_id =
      overrides.parent_id == null
        ? (await fixtures.critere()).id
        : overrides.parent_id;

    return prisma.referentiel_sous_critere.create({
      data: {
        id: randomUUID(),
        libelle: "Sous-critère test",
        descriptif: "Description",
        ...overrides,
        parent_id,
      },
    });
  },

  async objectif(
    overrides: Partial<Prisma.referentiel_objectifUncheckedCreateInput> & {
      rattachement_code?: string;
    } = {},
  ) {
    const prisma = getPrisma();
    const rattachement_code =
      overrides.rattachement_code == null
        ? (await fixtures.rattachement()).code
        : overrides.rattachement_code;

    return prisma.referentiel_objectif.create({
      data: {
        id: randomUUID(),
        libelle: "Objectif test",
        descriptif: "Description",
        jalon: 2025,
        ...overrides,
        rattachement_code,
      },
    });
  },

  async fiche(
    overrides: Partial<Prisma.fiche_evaluationUncheckedCreateInput> & {
      rattachement_code?: string;
    } = {},
  ) {
    const prisma = getPrisma();
    const rattachement_code =
      overrides.rattachement_code == null
        ? (await fixtures.rattachement()).code
        : overrides.rattachement_code;

    return prisma.fiche_evaluation.create({
      data: {
        id: randomUUID(),
        jalon: 2025,
        etape_courante: "AUTO_EVALUATION",
        ...overrides,
        rattachement_code,
      },
    });
  },

  async etapeEvaluation(
    overrides: Partial<Prisma.etape_evaluationUncheckedCreateInput> & {
      fiche_evaluation_id?: string;
      fiche?: Partial<Prisma.fiche_evaluationUncheckedCreateInput>;
    } = {},
  ) {
    const prisma = getPrisma();
    const { fiche, ...rest } = overrides;

    const fiche_evaluation_id =
      rest.fiche_evaluation_id == null
        ? (await fixtures.fiche(fiche ?? {})).id
        : rest.fiche_evaluation_id;

    return prisma.etape_evaluation.create({
      data: {
        id: randomUUID(),
        type: "AUTO_EVALUATION",
        ...rest,
        fiche_evaluation_id,
      },
    });
  },

  async evaluationObjectif(
    overrides: Partial<Prisma.evaluation_objectifUncheckedCreateInput> & {
      etape_evaluation_id: string;
      objectif_id?: string;
      auteur_id: string;
    },
  ) {
    const prisma = getPrisma();
    const objectif_id =
      overrides.objectif_id == null
        ? (await fixtures.objectif()).id
        : overrides.objectif_id;

    return prisma.evaluation_objectif.create({
      data: {
        id: randomUUID(),
        note: null,
        commentaire: "",
        ...overrides,
        objectif_id,
      },
    });
  },

  async evaluationCritere(
    overrides: Partial<Prisma.evaluation_critereUncheckedCreateInput> & {
      etape_evaluation_id: string;
      critere_id?: string;
      auteur_id: string;
    },
  ) {
    const prisma = getPrisma();
    const critere_id =
      overrides.critere_id == null
        ? (await fixtures.critere()).id
        : overrides.critere_id;

    return prisma.evaluation_critere.create({
      data: {
        id: randomUUID(),
        note: null,
        commentaire: "",
        ...overrides,
        critere_id,
      },
    });
  },

  async rattachementUtilisateurEtapeJalon(
    overrides: Partial<Prisma.rattachement_utilisateur_etape_jalonUncheckedCreateInput> & {
      utilisateur_id: string;
      rattachement_code: string;
      etape: $Enums.etape_evaluation_enum;
    },
  ) {
    const prisma = getPrisma();
    return prisma.rattachement_utilisateur_etape_jalon.create({
      data: {
        id: randomUUID(),
        jalon: 2025,
        ...overrides,
      },
    });
  },

  async instructionObjectif(
    overrides: Partial<Prisma.instruction_objectifUncheckedCreateInput> & {
      rattachement_utilisateur_etape_jalon_id: string;
      objectif_id: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.instruction_objectif.create({
      data: {
        id: randomUUID(),
        ...overrides,
      },
    });
  },

  async instructionCritere(
    overrides: Partial<Prisma.instruction_critereUncheckedCreateInput> & {
      rattachement_utilisateur_etape_jalon_id: string;
      critere_id: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.instruction_critere.create({
      data: {
        id: randomUUID(),
        ...overrides,
      },
    });
  },

  async tutelle(
    overrides: Partial<Prisma.referentiel_tutelleUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    return prisma.referentiel_tutelle.create({
      data: {
        id: randomUUID(),
        nom: "Tutelle test",
        ...overrides,
      },
    });
  },

  async chantierIdentite(
    overrides: Partial<Prisma.chantier_identiteUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const id = overrides.id || `CH-${randomUUID().slice(0, 6)}`;
    return prisma.chantier_identite.create({
      data: {
        nom: `Chantier ${id}`,
        ...overrides,
        id,
      },
    });
  },

  async chantierTerritoire(
    overrides: Partial<Prisma.chantier_territoireUncheckedCreateInput> & {
      id: string;
      territoire_code: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.chantier_territoire.create({
      data: {
        code_insee: "75",
        maille: "DEPT",
        zone_id: "zone-1",
        ...overrides,
      },
    });
  },

  async chantierTerritoireJalon(
    overrides: Partial<Prisma.chantier_territoire_jalonUncheckedCreateInput> & {
      id: string;
      territoire_code: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.chantier_territoire_jalon.create({
      data: {
        code_insee: "75",
        maille: "DEPT",
        zone_id: "zone-1",
        jalon: 2025,
        taux_avancement: null,
        ...overrides,
      },
    });
  },

  async chantierEvaluation(
    overrides: Partial<Prisma.chantier_evaluationUncheckedCreateInput> & {
      id: string;
      territoire_code: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.chantier_evaluation.create({
      data: {
        code_insee: "75",
        maille: "DEPT",
        zone_id: "zone-1",
        jalon: 2025,
        taux_avancement: null,
        date_calcul: new Date(),
        ...overrides,
      },
    });
  },

  async indicateurIdentite(
    overrides: Partial<Prisma.indicateur_identiteUncheckedCreateInput> & {
      chantier_id: string;
    },
  ) {
    const prisma = getPrisma();
    const id = overrides.id || `IND-${randomUUID().slice(0, 6)}`;
    return prisma.indicateur_identite.create({
      data: {
        nom: `Indicateur ${id}`,
        type_id: "IMPACT",
        ...overrides,
        id,
      },
    });
  },

  async indicateurTerritoire(
    overrides: Partial<Prisma.indicateur_territoireUncheckedCreateInput> & {
      id: string;
      chantier_id: string;
      territoire_code: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.indicateur_territoire.create({
      data: {
        code_insee: "FR",
        maille: "NAT",
        zone_id: "FRANCE",
        ...overrides,
      },
    });
  },

  async indicateurTerritoireJalon(
    overrides: Partial<Prisma.indicateur_territoire_jalonUncheckedCreateInput> & {
      id: string;
      territoire_code: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.indicateur_territoire_jalon.create({
      data: {
        code_insee: "FR",
        maille: "NAT",
        zone_id: "FRANCE",
        jalon: 2025,
        ...overrides,
      },
    });
  },

  async indicateurTerritoireValeurEvenement(
    overrides: Partial<Prisma.indicateur_territoire_valeur_evenementUncheckedCreateInput> & {
      indic_id: string;
      territoire_code: string;
      id_auteur_modification: string;
      type_evenement: $Enums.type_evenement;
    },
  ) {
    const prisma = getPrisma();
    return prisma.indicateur_territoire_valeur_evenement.create({
      data: {
        id: randomUUID(),
        type_valeur: "VALEUR_AVANCEMENT",
        donnees_complementaires: {},
        date_valeur: new Date(),
        ordre: 1,
        date_modification: new Date(),
        date_creation: new Date(),
        correlation_id: randomUUID(),
        valeur: 100,
        ...overrides,
      },
    });
  },

  async metadataParametrageIndicateurs(
    overrides: Partial<Prisma.metadata_parametrage_indicateursUncheckedCreateInput> & {
      indic_id: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.metadata_parametrage_indicateurs.create({
      data: {
        ...overrides,
      },
    });
  },

  async actionCompteInactif(
    overrides: Partial<Prisma.action_compte_inactifUncheckedCreateInput> & {
      utilisateur_id: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.action_compte_inactif.create({
      data: {
        id: randomUUID(),
        type_action: "PREMIERE_RELANCE",
        ...overrides,
      },
    });
  },

  async habilitation(
    overrides: Partial<Prisma.habilitationUncheckedCreateInput> & {
      utilisateurId: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.habilitation.create({
      data: {
        scopeCode: "lecture",
        territoires: [],
        perimetres: [],
        chantiers: [],
        ...overrides,
      },
    });
  },

  async rapportHebdomadaireCoordinateur(
    overrides: Partial<Prisma.rapport_hebdomadaire_coordinateurUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const coordinateur_id =
      overrides.coordinateur_id ??
      (
        await fixtures.utilisateur({
          profilCode: "COORDINATEUR_REGION",
        })
      ).id;

    return prisma.rapport_hebdomadaire_coordinateur.create({
      data: {
        id: randomUUID(),
        coordinateur_id,
        date_debut_periode: new Date(),
        date_fin_periode: new Date(),
        contenu_rapport: {
          coordinateur: {
            id: coordinateur_id,
            email: "coordinateur@example.com",
            nom: "Coordinateur",
            prenom: "Test",
            profil: "COORDINATEUR_REGION",
            territoires: [
              {
                code: "REG-11",
                nom: "Île-de-France",
                maille: "REG",
                enfants: [],
              },
            ],
          },
          sectionActiviteComptes: {
            comptesCrees: [],
            comptesDesactives: [],
          },
          sectionActiviteChantiers: [],
        } satisfies ContenuRapport,
        statut_envoi: "CREE",
        ...overrides,
      },
    });
  },

  async rapportPropositionsAvancement(
    overrides: Partial<Prisma.rapport_propositions_avancementUncheckedCreateInput> & {
      utilisateur_id: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.rapport_propositions_avancement.create({
      data: {
        id: randomUUID(),
        contenu_rapport: {
          chantiers: [],
          conseillerEmail: "",
          texteIntro: "",
        },
        statut_envoi: "CREE",
        ...overrides,
      },
    });
  },

  async rapportResponsableDonnees(
    overrides?: Partial<Prisma.rapport_responsable_donneesUncheckedCreateInput>,
  ) {
    const prisma = getPrisma();
    return prisma.rapport_responsable_donnees.create({
      data: {
        id: randomUUID(),
        email_responsable: "responsable@test.com",
        contenu_rapport: {
          chantiers: [],
        },
        statut_envoi: "CREE",
        ...overrides,
      },
    });
  },

  async commentaire(
    overrides: Partial<Prisma.commentaireUncheckedCreateInput> & {
      chantier_id: string;
      territoire_code: string;
      maille: string;
      code_insee: string;
      type: string;
    },
  ) {
    const prisma = getPrisma();
    const auteur = overrides.auteur_creation_id
      ? { id: overrides.auteur_creation_id }
      : await fixtures.utilisateur();
    const now = new Date();
    const contenu = overrides.contenu ?? "Commentaire de test";
    return prisma.commentaire.create({
      data: {
        id: randomUUID(),
        contenu,
        statut: $Enums.statut_publication.PUBLIE,
        auteur_creation_id: auteur.id,
        date_creation: now,
        auteur_modification_id: auteur.id,
        date_modification: now,
        ...overrides,
      },
    });
  },

  async objectifChantier(
    overrides: Partial<Prisma.objectifUncheckedCreateInput> & {
      chantier_id: string;
      type: Prisma.objectifUncheckedCreateInput["type"];
    },
  ) {
    const prisma = getPrisma();
    const auteur = overrides.auteur_creation_id
      ? { id: overrides.auteur_creation_id }
      : await fixtures.utilisateur();
    const now = new Date();
    const contenu = overrides.contenu ?? "Objectif de test";
    return prisma.objectif.create({
      data: {
        id: randomUUID(),
        contenu,
        statut: $Enums.statut_publication.PUBLIE,
        auteur_creation_id: auteur.id,
        date_creation: now,
        auteur_modification_id: auteur.id,
        date_modification: now,
        ...overrides,
      },
    });
  },

  async syntheseDesResultats(
    overrides: Partial<Prisma.synthese_des_resultatsUncheckedCreateInput> & {
      chantier_id: string;
      territoire_code: string;
      maille: string;
      code_insee: string;
    },
  ) {
    const prisma = getPrisma();
    const auteur = overrides.auteur_creation_id
      ? { id: overrides.auteur_creation_id }
      : await fixtures.utilisateur();
    const now = new Date();
    const commentaire = overrides.commentaire ?? "Synthèse de test";
    return prisma.synthese_des_resultats.create({
      data: {
        id: randomUUID(),
        commentaire,
        meteo: "SOLEIL",
        auteur_creation_id: auteur.id,
        date_creation: now,
        auteur_modification_id: auteur.id,
        date_modification: now,
        ...overrides,
      },
    });
  },

  async decisionStrategique(
    overrides: Partial<Prisma.decision_strategiqueUncheckedCreateInput> & {
      chantier_id: string;
    },
  ) {
    const prisma = getPrisma();
    const auteur = overrides.auteur_creation_id
      ? { id: overrides.auteur_creation_id }
      : await fixtures.utilisateur();
    const now = new Date();
    const contenu = overrides.contenu ?? "Décision stratégique de test";
    return prisma.decision_strategique.create({
      data: {
        id: randomUUID(),
        type: "suivi_des_decisions",
        contenu,
        statut: $Enums.statut_publication.PUBLIE,
        auteur_creation_id: auteur.id,
        date_creation: now,
        auteur_modification_id: auteur.id,
        date_modification: now,
        ...overrides,
      },
    });
  },

  async mesureIndicateur(
    overrides: Partial<Prisma.mesure_indicateurUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    return prisma.mesure_indicateur.create({
      data: {
        id: randomUUID(),
        indic_id: "IND-001",
        zone_id: "D75",
        metric_date: "2024-01-01",
        metric_type: "vi",
        metric_value: "100",
        date_import: new Date(),
        ...overrides,
      },
    });
  },

  async historisationModification(
    overrides: Partial<Prisma.historisation_modificationUncheckedCreateInput> & {
      id_auteur: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.historisation_modification.create({
      data: {
        id: randomUUID(),
        id_objet_modifie: "",
        type_de_modification: "creation",
        date_de_modification: "",
        table_modifie_id: "metadata_indicateurs",
        ...overrides,
      },
    });
  },

  async rapportImportMesureIndicateur(
    overrides: Partial<Prisma.rapport_import_mesure_indicateurUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const utilisateur = overrides.utilisateurEmail
      ? { email: overrides.utilisateurEmail }
      : await fixtures.utilisateur();
    return prisma.rapport_import_mesure_indicateur.create({
      data: {
        id: randomUUID(),
        utilisateurEmail: utilisateur.email,
        date_creation: new Date(),
        ...overrides,
      },
    });
  },

  async metadataPpg(
    overrides: Partial<Prisma.metadata_ppgsUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const ppgId = overrides.ppg_id ?? `PPG-${randomUUID().slice(0, 6)}`;
    return prisma.metadata_ppgs.create({
      data: {
        ppg_id: ppgId,
        ppg_nom: `PPG test ${ppgId}`,
        ...overrides,
      },
    });
  },

  async metadataAxe(
    overrides: Partial<Prisma.metadata_axesUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const axeId = overrides.axe_id ?? `AXE-${randomUUID().slice(0, 6)}`;
    return prisma.metadata_axes.create({
      data: {
        axe_id: axeId,
        axe_name: `Axe test ${axeId}`,
        ...overrides,
      },
    });
  },

  async metadataEngagement(
    overrides: Partial<Prisma.metadata_engagementUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const engagementId =
      overrides.engagement_id ??
      String(Math.floor(Math.random() * 90000) + 10000);
    return prisma.metadata_engagement.create({
      data: {
        engagement_id: engagementId,
        engagement_short: `ENG-${engagementId}`,
        engagement_name: `Engagement test ${engagementId}`,
        ...overrides,
      },
    });
  },

  async metadataPerimetre(
    overrides: Partial<Prisma.metadata_perimetresUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const perimetreId =
      overrides.perimetre_id ?? `PER-${randomUUID().slice(0, 6)}`;
    return prisma.metadata_perimetres.create({
      data: {
        perimetre_id: perimetreId,
        per_nom: `Périmètre test ${perimetreId}`,
        ...overrides,
      },
    });
  },

  async metadataPorteur(
    overrides: Partial<Prisma.metadata_porteursUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const porteurId =
      overrides.porteur_id ?? String(Math.floor(Math.random() * 90000) + 10000);
    return prisma.metadata_porteurs.create({
      data: {
        porteur_id: porteurId,
        porteur_short: `PORT-${porteurId}`,
        porteur_name: `Porteur test ${porteurId}`,
        porteur_type: "MIN",
        ...overrides,
      },
    });
  },

  async formationMotif(
    overrides: Partial<Prisma.formation_motifUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const motifId = overrides.id ?? nouvelIdRdvSp();
    return prisma.formation_motif.create({
      data: {
        id: motifId,
        nom: `Motif test ${motifId}`,
        ...overrides,
      },
    });
  },

  async formationSeance(
    overrides: Partial<Prisma.formation_seanceUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const motifId = overrides.motif_id ?? (await fixtures.formationMotif()).id;
    const dansSeptJours = new Date();
    dansSeptJours.setDate(dansSeptJours.getDate() + 7);
    return prisma.formation_seance.create({
      data: {
        id: nouvelIdRdvSp(),
        motif_id: motifId,
        date_debut: dansSeptJours,
        duree_minutes: 45,
        nombre_inscrits: 0,
        url_inscription:
          "https://rdv.anct.gouv.fr/prendre_rdv?public_link_organisation_id=1453",
        ...overrides,
      },
    });
  },

  async formationPeriodeInformation({
    motifIds = [],
    ...overrides
  }: Partial<Prisma.formation_periode_informationUncheckedCreateInput> & {
    motifIds?: bigint[];
  } = {}) {
    const prisma = getPrisma();
    const periode = await prisma.formation_periode_information.create({
      data: {
        date_debut: new Date("2026-12-01T00:00:00Z"),
        date_fin: new Date("2026-12-31T00:00:00Z"),
        ...overrides,
      },
    });
    await prisma.formation_periode_information_motif.createMany({
      data: motifIds.map((motifId) => ({
        periode_id: periode.id,
        motif_id: motifId,
      })),
    });
    return periode;
  },

  async metadataZonegroup(
    overrides: Partial<Prisma.metadata_zonegroupUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const zoneGroupId =
      overrides.zone_group_id ?? `ZG-${randomUUID().slice(0, 6)}`;
    return prisma.metadata_zonegroup.create({
      data: {
        zone_group_id: zoneGroupId,
        zg_name: `Zone group test ${zoneGroupId}`,
        zg_zones: ["FRANCE"],
        ...overrides,
      },
    });
  },

  async metadataIndicateur(
    overrides: Partial<Prisma.metadata_indicateursUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const indicId = overrides.indic_id ?? `IND-${randomUUID().slice(0, 6)}`;
    return prisma.metadata_indicateurs.create({
      data: {
        indic_id: indicId,
        indic_parent_ch:
          overrides.indic_parent_ch ?? `CH-${randomUUID().slice(0, 6)}`,
        indic_nom: `Indicateur test ${indicId}`,
        ...overrides,
      },
    });
  },

  async metadataIndicateurHidden(
    overrides: Partial<Prisma.metadata_indicateurs_hiddenUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const indicId = overrides.indic_id ?? `IND-${randomUUID().slice(0, 6)}`;
    return prisma.metadata_indicateurs_hidden.create({
      data: {
        indic_id: indicId,
        indic_parent_ch:
          overrides.indic_parent_ch ?? `CH-${randomUUID().slice(0, 6)}`,
        indic_nom: `Indicateur test ${indicId}`,
        ...overrides,
      },
    });
  },

  async metadataIndicateurComplementaire(
    overrides: Partial<Prisma.metadata_indicateurs_complementaireUncheckedCreateInput> & {
      indic_id: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.metadata_indicateurs_complementaire.create({
      data: {
        maille_pilotage: "NAT",
        couverture_temporelle: "",
        ...overrides,
      },
    });
  },

  async metadataChantier(
    overrides: Partial<Prisma.metadata_chantiersUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    const ppg = overrides.ch_ppg
      ? { ppg_id: overrides.ch_ppg }
      : await fixtures.metadataPpg();
    const perimetre = overrides.ch_per
      ? { perimetre_id: overrides.ch_per }
      : await fixtures.metadataPerimetre();
    const porteur = overrides.porteur_id_principal
      ? { porteur_id: overrides.porteur_id_principal }
      : await fixtures.metadataPorteur();
    const chantierId =
      overrides.chantier_id ?? `CH-${randomUUID().slice(0, 6)}`;
    return prisma.metadata_chantiers.create({
      data: {
        chantier_id: chantierId,
        ch_nom: `Chantier test ${chantierId}`,
        ch_ppg: ppg.ppg_id,
        ch_per: perimetre.perimetre_id,
        ch_state: $Enums.type_statut.BROUILLON,
        maille_applicable: ["NAT", "REG", "DEPT"],
        ch_territo: false,
        ch_hidden_pilote: false,
        ch_cible_attendue: false,
        porteur_id_principal: porteur.porteur_id,
        porteur_ids_secondaires: [],
        porteur_ids_DAC: [],
        ...overrides,
      },
    });
  },

  async mesureSondeAlbert(
    overrides: Partial<Prisma.mesure_sonde_albertUncheckedCreateInput> = {},
  ) {
    const prisma = getPrisma();
    return prisma.mesure_sonde_albert.create({
      data: {
        model: "openweight-large",
        duration_ms: 4000,
        time_to_first_output_ms: 300,
        output_tokens: 622,
        status: $Enums.sonde_albert_status.NORMAL,
        ...overrides,
      },
    });
  },

  async gestionContenu(overrides: Prisma.gestion_contenuUncheckedCreateInput) {
    const prisma = getPrisma();
    return prisma.gestion_contenu.create({ data: overrides });
  },
};
