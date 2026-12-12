# Index des Missions

> Une Mission est le contrat d'exécution d'un Intent ambitieux : l'Intent dit POURQUOI (écrit par un humain), la Mission dit COMMENT l'exécuter, dans des bornes fixées avant de commencer.
> Format : `MISSION-NNN-[nom-court]/` contenant `mission.json` (contrat et état) et `journal.md` (une ligne horodatée par événement).

| ID | Titre | Intent | Lots | Statut |
|----|-------|--------|------|--------|
| | | | | |

## Ce que porte une mission

- des **lots** : chaque lot est une SPEC, avec ses dépendances ; ils s'exécutent par **vagues** (la vague 1 réunit les lots sans dépendance) ;
- un **budget** (tokens, durée, coût : au moins une dimension) et un nombre d'échecs consécutifs au-delà duquel on s'arrête ;
- des **points humains** : des vagues après lesquelles un humain revoit le travail avant que la suite ne démarre.

## Statuts

| Statut | Signification |
|--------|---------------|
| `brouillon` | Contrat en rédaction, pas encore approuvé |
| `approuvee` | Contrat approuvé par un humain, rien de lancé |
| `en-cours` | Au moins un lot démarré |
| `terminee` | Tous les lots sont vérifiés |
| `suspendue` | Arrêtée ; seul un humain la reprend |
| `abandonnee` | Abandonnée par un humain, définitivement |

## Trois règles

1. **L'humain décide** : il approuve le contrat et franchit les points humains, depuis son terminal, jamais depuis une session d'agent. Modifier le budget, les lots ou les arrêts invalide l'approbation.
2. **Chaque SPEC garde sa Gate** : la mission n'ouvre aucune Gate ; un lot n'est prêt que si la Gate de sa SPEC a été ouverte par un humain.
3. **Un lot n'est vérifié que par une preuve** : l'état d'avancement est recalculé à partir de la Gate et de la preuve d'exécution ; ce qu'un agent écrit dans `mission.json` n'y change rien.
