-- Objectifs bucketisés (un par indicateur, individu et bucket) pour les individus donnés
-- sur des indicateurs. Plusieurs indicateurs en une requête : une lecture groupée lit
-- le sous-arbre pour tous les indicateurs qui en ont besoin.
-- En cas de plusieurs objectifs dans le même bucket, on garde le plus récent
-- (date_cible DESC, id DESC pour départager ceux du même jour).
-- $3 = unité de troncature : 'day' | 'week' | 'month' | 'quarter' | 'year'.
-- @param $1:indicateurIds
-- @param $2:individuIds
SELECT DISTINCT ON (indicateur_id, individu_id, date_trunc($3::text, date_cible::timestamp))
  indicateur_id                                                                  AS "indicateurId",
  individu_id                                                                    AS "individuId",
  to_char(date_trunc($3::text, date_cible::timestamp), 'YYYY-MM-DD')            AS "bucket",
  valeur_cible                                                                   AS "valeurCible"
FROM objectif_indicateur_individu
WHERE indicateur_id = ANY($1)
  AND individu_id = ANY($2)
ORDER BY indicateur_id, individu_id, date_trunc($3::text, date_cible::timestamp), date_cible DESC, id DESC;
