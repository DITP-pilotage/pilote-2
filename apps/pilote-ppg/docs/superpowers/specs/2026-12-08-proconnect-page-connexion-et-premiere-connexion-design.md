# Page de connexion ProConnect et première connexion ProConnect

Date : 2026-12-08 · Taille : petite modification · Base : `dev` · Tickets : PIL-2137 (PR 1), PIL-2018 (PR 2, empilée sur la PR 1) · Épopée : PIL-1737

## Intention

ProConnect est branché à côté de Keycloak, derrière le feature flip `NEXT_PUBLIC_FF_PROCONNECT`, fermé en production. Son ouverture (« ouverture générale » dans les tickets) doit s'accompagner de deux choses :

- **PIL-2137** : la page de connexion explique pourquoi PILOTE propose deux modes de connexion, lequel privilégier et ce que devient le mode habituel, pour que l'utilisateur teste ProConnect sans craindre de perdre l'accès.
- **PIL-2018** : savoir quels comptes ne se sont jamais connectés avec ProConnect depuis l'ouverture, pour préparer leurs relances, et dater la première connexion ProConnect pour suivre l'adoption.

## Constat

- `PageConnexion.tsx` a déjà le titre, le sous-titre « Choisissez votre mode de connexion. » (flip ouvert), le bouton ProConnect, le lien « Qu'est-ce que ProConnect ? », le séparateur « ou », le bouton secondaire `Button` « Se connecter avec mes identifiants PILOTE / (adresse électronique et mot de passe) » et la ligne « Un problème pour vous connecter ? ».
- À chaque connexion réussie, le callback `jwt` de NextAuth appelle `MettreAJourLaDerniereConnexionUseCase`, qui écrit `date_derniere_connexion` et `dernier_provider_connexion`. Cette dernière est écrasée à chaque connexion : elle ne dit pas si l'utilisateur a déjà utilisé ProConnect.
- Les refus ProConnect (double authentification absente, email absent, compte inconnu ou désactivé) s'arrêtent au callback `signIn` et n'atteignent pas le callback `jwt`. Les clics, annulations et échecs n'arrivent donc jamais au cas d'usage.

## Objectifs, non-objectifs, anti-objectifs

- Objectif (PIL-2137) : la page est conforme à la maquette validée (encart de contexte, bouton secondaire retravaillé), flip ouvert.
- Objectif (PIL-2018) : une colonne en base dit si un compte s'est déjà connecté avec ProConnect, et depuis quand.
- Non-objectif : un écran, un filtre ou une colonne d'export pour exploiter cette information. **Décision de Triko : en base seulement**, l'équipe la lit par Metabase.
- Non-objectif : la table d'historique des connexions `log_activity` de PIL-2103 (volume, durée de conservation de données personnelles : un autre sujet).
- Non-objectif : un nouveau taggage Matomo (PIL-1745 trace déjà `login.proconnect` et `login.keycloak`).
- Anti-objectif : toucher au bouton ProConnect, au lien « Qu'est-ce que ProConnect ? » ou au comportement des deux modes de connexion.

## Approches retenues

### Suivi de l'adoption (PIL-2018)

- **A. Colonne dans l'export CSV des utilisateurs.** Écartée par Triko.
- **B. Export + filtre dans l'administration des utilisateurs.** Écartée par Triko.
- **C. La base seule, lue par Metabase (retenue, décision de Triko).** Aucun écran.

### Modèle de données (proposition validée)

Une seule colonne nullable `utilisateur.date_premiere_connexion_proconnect` (`TIMESTAMP(3)`) :

- vide = « A déjà utilisé ProConnect : Non » ; renseignée = « Oui », avec la date de la première connexion ;
- un booléen en plus serait redondant avec la date.

Écartée : réutiliser `dernier_provider_connexion`, qui est écrasée à chaque connexion.

## Ce qui change

### PR 1 — PIL-2137, page de connexion

1. Nouvel encart de contexte au-dessus du bouton ProConnect, **affiché seulement quand le flip est ouvert** (flip fermé, son texte serait faux ; le texte d'attente actuel reste) :
   - `Callout` couleur `blue` (fond `dsfr-alt-blue-france`, filet gauche `primary`, icône info), comme la maquette ;
   - « PILOTE s'appuie désormais sur ProConnect (le service officiel d'authentification de l'État), pour gérer la connexion à votre compte. Il renforce la sécurité de l'accès aux données de PILOTE grâce à une validation en deux étapes, et deviendra prochainement l'unique méthode de connexion à PILOTE. » ; « PILOTE », « ProConnect » et les deux bénéfices en gras bleu, comme la maquette ;
   - « Connectez-vous dès à présent avec cette nouvelle méthode pour vérifier que vous ne rencontrez aucune difficulté ! » en gras bleu ;
   - un bloc blanc « À noter : » à deux puces ; la seconde porte le lien « le centre d'aide » vers https://proconnect.crisp.help/fr/, ouvert dans un nouvel onglet avec le titre « … - nouvelle fenêtre », comme « Qu'est-ce que ProConnect ? ».
2. Bouton secondaire retravaillé, toujours un `<button>` qui appelle `signIn("keycloak")` :
   - pleine largeur, bordure `primary`, fond blanc ;
   - à gauche, une pastille bleu clair avec une icône utilisateur au trait ;
   - « Se connecter avec mes identifiants PILOTE » en `primary`, puis « Adresse électronique et mot de passe » en petit gris, sans parenthèses ;
   - à droite, un chevron.
3. Inchangés : titre, sous-titre, bouton ProConnect, lien, séparateur, ligne d'assistance, alerte de refus.

### PR 2 — PIL-2018, première connexion ProConnect

1. Migration : `ALTER TABLE "public"."utilisateur" ADD COLUMN "date_premiere_connexion_proconnect" TIMESTAMP(3);`, commentée. Pas de reprise : le flip est fermé en production, tout le monde part de « Non », et les nouveaux comptes aussi.
2. `schema.prisma` : `date_premiere_connexion_proconnect DateTime?`, édité à la main.
3. `MettreAJourLaDerniereConnexionUseCase` : quand le provider est ProConnect, renseigne la colonne **seulement si elle est vide**. Une connexion Keycloak n'y touche pas. Toujours dans le `try` : une erreur reste journalisée sans bloquer la connexion.
4. `ConvertirUtilisateurEnUtilisateurModel` : la colonne rejoint la liste des champs omis.
5. Tests d'intégration du cas d'usage, un par critère d'acceptation : première connexion ProConnect, connexion ProConnect suivante (date conservée), connexion Keycloak (« Non » reste « Non », « Oui » reste « Oui »).

## Laissé au constructeur

- Découpage en composants dans `PageConnexion/` (encart, bouton secondaire).
- L'icône utilisateur au trait : aucune icône « user-line » n'existe dans `_commons/Icones`, en ajouter une.
- Conditionner l'écriture (`updateMany` filtré sur la colonne vide, ou `COALESCE` en SQL).
