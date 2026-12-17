

-- Taux précédent et tendance de chaque {chantier-zone-jalon}
-- (dernière évolution). Le point actuel est le TA du jalon
-- (compute_ta_ch_jalon). Le point précédent est le même TA recalculé
-- à la date de VA précédente, sur les VC du même jalon.

WITH
point_actuel AS (
    SELECT
        chantier_id,
        zone_id,
        jalon,
        taa_courant_ch,
        date_ta
    FROM "dev_pilote__6230"."df3"."compute_ta_ch_jalon"
),

-- VA des seuls indicateurs qui comptent dans le TA (pondération réelle > 0) :
-- la VA d'un indicateur de poids nul ne doit pas fixer une date de comparaison.
va_ponderees AS (
    SELECT
        indicateurs.chantier_id,
        ta_indic.indic_id,
        ta_indic.zone_id,
        ta_indic.metric_date,
        ta_indic.vaca,
        ta_indic.vig,
        ponderation.poids_zone_reel
    FROM "dev_pilote__6230"."df3"."compute_ta_indic" AS ta_indic
    INNER JOIN
        "dev_pilote__6230"."raw_data"."stg_ppg_metadata__indicateurs" AS indicateurs
        ON ta_indic.indic_id = indicateurs.id
    INNER JOIN
        "dev_pilote__6230"."marts"."int_ponderation_reelle" AS ponderation
        ON
            ta_indic.indic_id = ponderation.indic_id
            AND ta_indic.zone_id = ponderation.zone_id
    WHERE
        ta_indic.vaca IS NOT NULL
        AND ponderation.poids_zone_reel > 0
),

-- Date de VA la plus récente strictement antérieure à la date du point actuel
date_precedente AS (
    SELECT
        point_actuel.chantier_id,
        point_actuel.zone_id,
        point_actuel.jalon,
        MAX(va_ponderees.metric_date) AS date_precedente
    FROM point_actuel
    INNER JOIN
        va_ponderees
        ON
            point_actuel.chantier_id = va_ponderees.chantier_id
            AND point_actuel.zone_id = va_ponderees.zone_id
            AND point_actuel.date_ta > va_ponderees.metric_date
    GROUP BY
        point_actuel.chantier_id,
        point_actuel.zone_id,
        point_actuel.jalon
),

-- Dernière VA de chaque indicateur à la date précédente
va_a_la_date_precedente AS (
    SELECT DISTINCT ON (
        date_precedente.chantier_id,
        date_precedente.zone_id,
        date_precedente.jalon,
        va_ponderees.indic_id
    )
        date_precedente.chantier_id,
        date_precedente.zone_id,
        date_precedente.jalon,
        va_ponderees.indic_id,
        va_ponderees.metric_date,
        va_ponderees.vaca,
        va_ponderees.vig,
        va_ponderees.poids_zone_reel
    FROM date_precedente
    INNER JOIN
        va_ponderees
        ON
            date_precedente.chantier_id = va_ponderees.chantier_id
            AND date_precedente.zone_id = va_ponderees.zone_id
            AND date_precedente.date_precedente >= va_ponderees.metric_date
    ORDER BY
        date_precedente.chantier_id ASC,
        date_precedente.zone_id ASC,
        date_precedente.jalon ASC,
        va_ponderees.indic_id ASC,
        va_ponderees.metric_date DESC
),

-- TA de chaque indicateur à la date précédente, sur la VC du jalon, pondéré
ta_indic_precedent AS (
    SELECT
        va_precedente.chantier_id,
        va_precedente.zone_id,
        va_precedente.jalon,
        va_precedente.indic_id,
        va_precedente.metric_date,
        GREATEST(
            LEAST(
                

CASE
    WHEN parametre_indic.tendance IN ('HAUSSE', 'STABLE')
        THEN 
            CASE
                -- VI<=VC
                WHEN va_precedente.vig >= vca_jalon.vca AND va_precedente.vaca >= vca_jalon.vca
                    THEN 100
                WHEN va_precedente.vig >= vca_jalon.vca AND va_precedente.vaca < vca_jalon.vca
                    THEN 0
                ELSE ROUND((100 * (va_precedente.vaca - va_precedente.vig) / (vca_jalon.vca - va_precedente.vig))::NUMERIC, 2) 
            END
    WHEN parametre_indic.tendance IN ('BAISSE')
        THEN 
            CASE
                -- VI<=VC
                WHEN va_precedente.vig <= vca_jalon.vca AND va_precedente.vaca <= vca_jalon.vca
                    THEN 100
                WHEN va_precedente.vig <= vca_jalon.vca AND va_precedente.vaca > vca_jalon.vca
                    THEN 0
                ELSE ROUND((100 * (va_precedente.vaca - va_precedente.vig) / (vca_jalon.vca - va_precedente.vig))::NUMERIC, 2) 
            END
    ELSE NULL
END
, -- noqa: LT05
                100
            ),
            0
        )
        * 0.01
        * va_precedente.poids_zone_reel AS taux_avancement_pond
    FROM va_a_la_date_precedente AS va_precedente
    INNER JOIN
        "dev_pilote__6230"."raw_data"."metadata_parametrage_indicateurs"
            AS parametre_indic
        ON
            va_precedente.indic_id = parametre_indic.indic_id
            AND parametre_indic.tendance IS NOT NULL
    LEFT JOIN
        "dev_pilote__6230"."df3"."get_vca_jalon" AS vca_jalon
        ON
            va_precedente.indic_id = vca_jalon.indic_id
            AND va_precedente.zone_id = vca_jalon.zone_id
            AND va_precedente.jalon = vca_jalon.jalon
),

-- TA chantier à la date précédente, agrégé comme dans compute_ta_ch_jalon
ta_ch_precedent AS (
    SELECT
        chantier_id,
        zone_id,
        jalon,
        COUNT(indic_id) AS n_indic_in_ta,
        CASE
            WHEN BOOL_OR(taux_avancement_pond IS NULL) THEN NULL
            ELSE ROUND(
                LEAST(GREATEST(SUM(taux_avancement_pond)::NUMERIC, 0), 100),
                3
            )
        END AS taux_avancement_precedent_int,
        MAX(metric_date) AS date_taux_avancement_precedent_int
    FROM ta_indic_precedent
    GROUP BY
        chantier_id,
        zone_id,
        jalon
),

-- Le TA précédent n'existe que si tous les indicateurs attendus y contribuent
precedent AS (
    SELECT
        ta_ch_precedent.chantier_id,
        ta_ch_precedent.zone_id,
        ta_ch_precedent.jalon,
        CASE
            WHEN
                ta_ch_precedent.n_indic_in_ta
                = n_indic_in_ta_expected.n_indic_in_ta_expected
                THEN ta_ch_precedent.taux_avancement_precedent_int
        END AS taux_avancement_precedent
    FROM ta_ch_precedent
    LEFT JOIN
        "dev_pilote__6230"."df3"."get_n_indic_in_ta_expected" AS n_indic_in_ta_expected
        ON
            ta_ch_precedent.chantier_id = n_indic_in_ta_expected.chantier_id
            AND ta_ch_precedent.zone_id = n_indic_in_ta_expected.zone_id
)

SELECT
    point_actuel.chantier_id,
    point_actuel.zone_id,
    point_actuel.jalon,
    precedent.taux_avancement_precedent,
    CASE
        WHEN precedent.taux_avancement_precedent IS NOT NULL
            THEN ta_ch_precedent.date_taux_avancement_precedent_int
    END::DATE AS date_taux_avancement_precedent,
    -- Comparaison des arrondis : ce sont les taux affichés par l'app
    CASE
        WHEN
            point_actuel.taa_courant_ch IS NULL
            OR precedent.taux_avancement_precedent IS NULL
            THEN NULL
        WHEN
            ROUND(point_actuel.taa_courant_ch)
            > ROUND(precedent.taux_avancement_precedent)
            THEN 'HAUSSE'
        WHEN
            ROUND(point_actuel.taa_courant_ch)
            < ROUND(precedent.taux_avancement_precedent)
            THEN 'BAISSE'
        ELSE 'STAGNATION'
    END::TEXT AS tendance
FROM point_actuel
LEFT JOIN
    precedent
    ON
        point_actuel.chantier_id = precedent.chantier_id
        AND point_actuel.zone_id = precedent.zone_id
        AND point_actuel.jalon = precedent.jalon
LEFT JOIN
    ta_ch_precedent
    ON
        point_actuel.chantier_id = ta_ch_precedent.chantier_id
        AND point_actuel.zone_id = ta_ch_precedent.zone_id
        AND point_actuel.jalon = ta_ch_precedent.jalon