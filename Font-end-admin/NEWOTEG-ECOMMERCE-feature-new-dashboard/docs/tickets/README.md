# Recette des tickets NEWOTEG sur Epson TM-T20II

## Sur le poste Windows de la caisse

1. Terminer la vente en cours. Dans Newoteg Admin connecté au réseau, choisir « Actualiser l’application ». Dans Paramètres → Imprimante tickets, vérifier la présence de « Ticket graphique V2 ».
2. Lancer QZ Tray et sélectionner la file USB de la TM-T20II. Dans Epson TM-T20II Utility, lire la largeur papier et le mode de colonnes de l'imprimante. Pour un rouleau de 80 mm, la cible est 80 mm et mode standard. Aligner le format du pilote Windows pour l’impression de secours. Si un guide 58 mm a été installé et utilisé, consulter le SAV Epson avant toute conversion inverse.
3. Sélectionner le rouleau physique. Pour 80 mm, imprimer la règle. Elle doit mesurer environ 70 mm, avec deux barres épaisses, une à chaque extrémité. Si la partie droite manque, laisser la case décochée et vérifier les paramètres matériels. Le format réduit évite de placer des montants en dehors de la zone disponible. La validation reste locale à la file et au poste.
4. Si les deux barres sont visibles, cocher la confirmation. Cliquer sur « Imprimer un test ». Comparer le papier au PDF correspondant à la largeur validée. Les deux montants 1 234 560 et 3 000 doivent se terminer sur le même axe. Le total doit être 1 237 560 FCFA en une seule ligne. Vérifier le téléphone, les accents, la continuité des traits, les deux marges et la coupe.
5. Au prochain encaissement réel, contrôler le premier ticket puis ouvrir le même numéro depuis Encaissements du jour → Imprimer. Vérifier le duplicata, le numéro, les articles, les quantités et le compteur. Ne pas créer une seconde vente. Après une interruption, contrôler la file Windows avant de relancer.
6. Pour revenir en largeur réduite sur un poste 80 mm, décocher la confirmation. Une réussite QZ indique que le travail a été transmis, sans attester la sortie physique.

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
