# INTENT-040-v2-etat-de-l-art-plateforme

**Auteur** : Steeve Evers
**Date** : 2026-12-12
**Statut** : active

> Transcription des mots de l'auteur, recueillis le 2026-12-12 en une seule consigne. Les champs que l'auteur n'a pas formulés sont laissés vides ; aucun n'a été rédigé par l'agent. Fautes de frappe corrigées, mots inchangés.

**Titre** : AIAD, SDD Mode et le site en 2.0 à l'état de l'art — des intentions de plus grande ambition, et un outil pour le Product Engineer

---

## POURQUOI MAINTENANT

« L'usage d'un harness très performant doit permettre désormais de produire des intentions de plus grande ambition via aiad et sdd mode. »

## POUR QUI

« la nouvelle appli […] sera l'outil pour le product engineer. »

*(Pour la méthode et le framework, le destinataire n'est pas formulé par l'auteur au-delà de l'orientation « réglementaire européen, en particulier pour la bancaire/finance ».)*

## OBJECTIF

« je souhaite que www.aiad.ovh et le npx aiad-sdd init (et autres commandes npx liées à sdd mode) exposent une version 2.0 digne de l'état de l'art. »

« Génère tout ce qui est nécessaire pour mettre à jour AIAD et SDD Mode dans ce sens puis génère une nouvelle version du site www.aiad.ovh avec les meilleures features dont tu disposes pour faire un site web de haute qualité. »

« Comme nouveauté majeure, propose une plateforme agentique équivalente à kilocode, claude code (étudie toutes les fonctionnalités du marché) permettant d'outiller complètement la démarche. »

« AIAD devient la méthode (orientée réglementaire européen, en particulier pour la bancaire/finance), sdd mode le framework de dev permettant de tracer et générer l'intention, et la nouvelle appli (tu lui trouveras un nom) qui sera l'outil pour le product engineer. »

## CONTRAINTES

- « Pour cet outil, peut-être que de partir d'un fork de kilocode et d'enrichir avec d'autres features du marché peut être une solution. » *(piste ouverte par l'auteur, non imposée)*

## CRITÈRE DE DRIFT

*(non formulé par l'auteur — à écrire par lui)*

---

## Contexte factuel (relevé par l'agent — ne fait pas partie de l'intention)

- Cet Intent prolonge INTENT-039 (2.0 « prod-ready », 2026-11-17) sans le remplacer : les constats encore ouverts de son plan (enregistrement humain de la Gate, exécuteur de preuves, séparation des tâches, extension bancaire) restent dus.
- Au 2026-12-12 : npm sert `aiad-sdd` 1.21.0 sur `latest` ; la branche `release/2.0` porte la candidate `2.0.0-rc.1` ; www.aiad.ovh est servi depuis `site/` par GitHub Pages.
- L'orientation passe de « milieu bancaire français » (INTENT-039) à « réglementaire européen, en particulier banque/finance ».
- Le nom de l'outil est délégué par l'auteur à l'agent (« tu lui trouveras un nom ») ; le choix reste soumis à sa décision.

## Cycle SDD — ce qui a été fait et ce qui ne l'a pas été

- **Research** : études du 2026-12-12 (plateformes agentiques de code, état de l'art SDD et harness, réglementaire financier européen), consignées dans `.aiad/research/`.
- **Execution Gate** : non tenue par un humain à la date de création. Les SPEC sont rédigées par l'agent ; leur statut reste `draft` jusqu'à validation de l'auteur.

## Contrôle Human Authorship (skill `human-authorship-check`, 2026-12-12)

```
⚠️ HUMAN AUTHORSHIP — partiel
Auteur : Steeve Evers
Intent : INTENT-040
Note : POURQUOI MAINTENANT, OBJECTIF et CONTRAINTES sont les mots de l'auteur.
POUR QUI n'est formulé que pour l'outil ; CRITÈRE DE DRIFT est absent et laissé vide par l'agent.
```
