-- Première saisie tronquée de chaque cellule, pour les individus donnés sur un
-- indicateur : le premier bucket de la cellule et, dans ce bucket, la saisie la
-- plus récente (même règle que getValeursTronqueesForIndividus).
-- Suffit à la lecture du premier point d'une série : celui d'une série dérivée ne
-- dépend que de la première saisie de chaque cellule.
-- $3 = unité de troncature : 'day' | 'week' | 'month' | 'quarter' | 'year'.
-- $4 = combinaisons visées : la vide seule pour un indicateur sans axe, NULL pour
--      toutes (indicateur à axes).
-- @param $4:combinaisonIds?
SELECT DISTINCT ON (individu_id, combinaison_id)
  individu_id                                                  AS "individuId",
  combinaison_id                                               AS "combinaisonId",
  to_char(date_trunc($3::text, date::timestamp), 'YYYY-MM-DD') AS "bucket",
  date                                                         AS "dateOrigine",
  valeur
FROM valeur_avancement
WHERE indicateur_id = $1
  AND individu_id = ANY($2)
  AND ($4::uuid[] IS NULL OR combinaison_id = ANY($4::uuid[]))
ORDER BY individu_id, combinaison_id, date_trunc($3::text, date::timestamp), date DESC, id DESC;
