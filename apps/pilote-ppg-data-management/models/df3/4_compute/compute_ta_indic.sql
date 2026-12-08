WITH get_unbounded_ta AS (
    SELECT
        computed_values.*,
        {{ compute_ta('computed_values.vig', 'computed_values.vca_courant', 'computed_values.vaca', 'parametre_indic.tendance') }} AS unbounded_taa_courant, -- noqa: LT05
        {{ compute_ta('computed_values.vig', 'computed_values.vca_adate', 'computed_values.vaca', 'parametre_indic.tendance') }} AS unbounded_taa_adate -- noqa: LT05
    FROM {{ ref('merge_computed_values') }} AS computed_values
    LEFT OUTER JOIN
        {{ source('ppg_metadata', 'metadata_parametrage_indicateurs') }} -- noqa: LT05
            AS parametre_indic
        ON computed_values.indic_id = parametre_indic.indic_id
    WHERE parametre_indic.tendance IS NOT NULL
),

get_bounded_ta AS (
    SELECT
        *,
        CASE
            WHEN unbounded_taa_courant IS NULL THEN NULL ELSE
                GREATEST(LEAST(unbounded_taa_courant, 100), 0)::NUMERIC
        END AS taa_courant,
        CASE
            WHEN unbounded_taa_adate IS NULL THEN NULL ELSE
                GREATEST(LEAST(unbounded_taa_adate, 100), 0)::NUMERIC
        END AS taa_adate
    FROM get_unbounded_ta
)

SELECT * FROM get_bounded_ta
