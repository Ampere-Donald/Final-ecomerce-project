# Recette des tickets NEWOTEG sur Epson TM-T20II

## Sur le poste Windows de la caisse

1. Terminer la vente en cours, puis choisir « Actualiser l’application » (ou fermer puis rouvrir NEWOTEG). Dans Paramètres → Imprimante tickets, vérifier la mention « Ticket V5 ».
2. Par défaut sur un rouleau 80 mm, **Ticket V5** imprime sur 352 points (44 mm) avec un décalage gauche de 64 points (fin à `416 <= 420` points) et 5 polices bitmap natives nettes (DejaVu Sans Mono). Toutes les lignes (`NEWOTEG SARL`, `X-electronic`, téléphone, `TICKET DE CAISSE`, montants d’articles et `TOTAL`) sortent entières et centrées **même si la mémoire interne de l’Epson TM-T20II est encore limitée à 58 mm (420 points)**.
3. Lancer QZ Tray, sélectionner la file USB de la TM-T20II et choisir la largeur du rouleau installé. Cliquer sur « Imprimer un test ». La ligne « TEST V5 » doit indiquer la largeur choisie. Vérifier les deux marges, le téléphone, les accents, les traits, les montants alignés à droite (`1 234 560` et `3 000`) et le total de `1 237 560 FCFA` sur une seule ligne.
4. Optionnel (pour passer de 44 mm sûrs à 66 mm larges sur un rouleau 80 mm) : utiliser « Débloquer la mémoire Epson en 80 mm et tester » dans Paramètres → Imprimante tickets (ou la procédure manuelle **FEED** ci-dessous), imprimer la règle 560 points, puis cocher la confirmation uniquement si les deux barres épaisses sont visibles. Vérifier la mention « TEST V5 - 80 mm large » sur le test suivant. Décocher pour revenir au format sûr sans coupure.
5. Si la mémoire Epson doit être basculée manuellement en 80 mm : éteindre l’imprimante → maintenir **FEED** en rallumant jusqu’à l’auto-test → maintenir **FEED** 1 s (*Mode Selection*) → appuyer 3 fois brièvement puis maintenir 1 s (*Customize Value Settings*) → sélectionner *Paper Width* → **80 mm** → valider 1 s pour enregistrer et redémarrer. Alternative : **Epson TM-T20II Utility** → *Paper Width* → 80 mm → *Set*.
6. Pour réimprimer une vente existante, ouvrir Encaissements du jour → Imprimer. Le sélecteur « Rouleau » permet de corriger un ancien réglage 58 mm et mémorise la largeur sur le poste. Vérifier le numéro, les articles, le total et la mention DUPLICATA avant de cliquer sur Imprimer.
7. Une réussite QZ indique que le travail a été transmis. Contrôler la sortie sur papier et vérifier la file Windows avant toute nouvelle tentative.

## Essai USB direct sur Linux

Lancer depuis le dossier Admin, avec le pilote usblp et les droits du compte local sur le périphérique. La détection est limitée à 04b8:0e15. Les commandes de test ne modifient aucun réglage permanent.

- `python3 scripts/calibrer-epson.py` imprime une règle texte et quatre règles en points. Photographier les deux bords du papier. Le repère final à 576 points doit être visible pour le profil standard 80 mm.
- `node --import tsx scripts/test-ticket-epson.mjs 80` imprime un seul diagnostic graphique du profil 80. Utiliser 58 pour le profil réduit.
- `node --import tsx scripts/preview-ticket.mjs` régénère les spécimens PDF sans imprimer.

L'essai direct ne teste pas le spouleur Windows. Le contrôle sur le poste de caisse reste indispensable.

## Références

- [Guide technique TM-T20II, zones imprimables et changement de largeur](https://files.support.epson.com/pdf/pos/bulk/tm-t20ii_trg_en_revd.pdf)
- [Epson ESC/POS, chargement des bandes graphiques](https://download4.epson.biz/sec_pubs/pos/reference_en/escpos/gs_lparen_cl_fn112.html)
- [Epson ESC/POS, impression du tampon graphique](https://download4.epson.biz/sec_pubs/pos/reference_en/escpos/gs_lparen_cl_fn50.html)
