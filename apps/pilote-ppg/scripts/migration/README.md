# Scripts de migration SQL

Les fichiers `.sql` sont des scripts à usage unique, hors migrations Prisma :
- des migrations de données ;
- la suppression d'objets que Prisma ne gère pas, comme les relations d'un modèle retiré du dbt (dbt ne les supprime pas). Une migration Prisma ne touche que des objets de `schema.prisma`.

Ils sont lancés via le script [run_migration.sh](run_migration.sh) en lui passant comme premier argument le path de la racine jusqu'au fichier `.sql` de migration

## Lancement des scripts en local:
```
bash scripts/migration/run_migration.sh scripts/migration/YYYYMMDD-migr-script-name.sql
```

## Lancement des scripts sur Scalingo

```
scalingo --app app-name --region osc-secnum-fr1 run "bash scripts/migration/run_migration.sh scripts/migration/YYYYMMDD-migr-script-name.sql"
```