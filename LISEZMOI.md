# Mes fiches · version 0.1

Fiches de révision lues à voix haute, avec répétition espacée et agenda des contrôles.
Toutes les données restent sur l'iPhone. Rien n'est envoyé sur Internet.

## Ce que fait cette version
- Créer des fiches question-réponse (dictée avec le micro du clavier, photo possible).
- Réviser : la question est lue à voix haute avec le mot surligné, puis la réponse ; 3 boutons « À revoir », « Presque », « Je savais ».
- Répétition espacée (boîtes de Leitner : 1, 2, 4, 8, 16 jours).
- Agenda des contrôles : séances courtes prévues sur plusieurs jours, et toutes les fiches du chapitre ajoutées les 3 derniers jours.
- Réglages DYS : taille, interligne, espacement, police, couleur du fond, voix et vitesse.
- Sauvegarde vers Fichiers ou iCloud Drive, et restauration.
- Marche sans réseau une fois installée.

## Mettre une nouvelle version en ligne
1. Remplacer les fichiers dans le dépôt GitHub (bouton « Add file » › « Upload files »).
2. Dans `sw.js`, changer le numéro de `VERSION` (par exemple v0.1.1).
3. Sur l'iPhone, ouvrir l'appli deux fois : la nouvelle version arrive à la deuxième ouverture.

## Tests automatiques
`node tests/logic.test.js` (nécessite Node.js sur le Mac, facultatif).
