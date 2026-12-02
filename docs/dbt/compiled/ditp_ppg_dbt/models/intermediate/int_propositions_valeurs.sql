WITH dernier_evenement_proposition AS (
    SELECT DISTINCT ON (indic_id, territoire_code, date_valeur) *
    FROM "dev_pilote__6230"."public"."indicateur_territoire_valeur_evenement"
    WHERE
        type_evenement IN (
            'PROPOSITION_VALEUR_CREEE',
            'PROPOSITION_VALEUR_MODIFIEE',
            'PROPOSITION_VALEUR_SUPPRIMEE',
            'PROPOSITION_VALEUR_REFUSEE',
            'PROPOSITION_VALEUR_ACCUSEE_RECEPTION',
            'PROPOSITION_VALEUR_ACCEPTEE',
            'PROPOSITION_VALEUR_IGNOREE_VALEUR_MODIFIEE',
            'PROPOSITION_VALEUR_IGNOREE_VALEUR_HISTORISEE',
            'PROPOSITION_VALEUR_ACCEPTEE_AVEC_MODIFICATION'
        )
    ORDER BY indic_id ASC, territoire_code ASC, date_valeur ASC, ordre DESC
)

SELECT
    dernier_evenement_proposition.indic_id,
    dernier_evenement_proposition.date_valeur AS date_valeur_avancement,
    territoire.zone_id,
    dernier_evenement_proposition.valeur AS valeur_avancement_proposee,
    dernier_evenement_proposition.territoire_code
FROM dernier_evenement_proposition
LEFT JOIN "dev_pilote__6230"."public"."territoire" AS territoire
    ON dernier_evenement_proposition.territoire_code = territoire.code
LEFT JOIN "dev_pilote__6230"."marts"."int_indicateurs_zones_applicables" AS zones_applicables
    ON
        dernier_evenement_proposition.indic_id = zones_applicables.indic_id
        AND territoire.zone_id = zones_applicables.zone_id
LEFT JOIN
    "dev_pilote__6230"."marts"."int_indicateurs_mailles_applicables" AS mailles_applicables
    ON
        dernier_evenement_proposition.indic_id = mailles_applicables.id
        AND territoire.maille = LOWER(mailles_applicables.maille)::MAILLE
WHERE
    dernier_evenement_proposition.type_evenement IN (
        'PROPOSITION_VALEUR_CREEE',
        'PROPOSITION_VALEUR_MODIFIEE',
        'PROPOSITION_VALEUR_ACCUSEE_RECEPTION'
    )
    -- Même règle que indicateur_territoire.est_applicable : une proposition
    -- sur un territoire où l'indicateur ne s'applique plus n'est plus en cours
    AND COALESCE(zones_applicables.est_applicable, TRUE)
    AND mailles_applicables.maille_est_applicable