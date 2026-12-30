# Recette des tickets NEWOTEG sur Epson TM-T20II

## Sur le poste Windows de la caisse

1. Terminer la vente en cours, puis choisir « Actualiser l’application » (ou fermer puis rouvrir NEWOTEG). Dans Paramètres → Imprimante tickets, vérifier la mention « Ticket V4 ».
2. Lancer QZ Tray, sélectionner la file USB de la TM-T20II et choisir la largeur du rouleau installé. Vérifier dans Epson TM-T20II Utility que la largeur du papier correspond. Aligner aussi le pilote Windows pour l’impression de secours. Si le guide 58 mm a été installé et utilisé, consulter le SAV Epson avant toute conversion inverse.
3. Si la droite du ticket est coupée (ex. « NEWOTEG S » ou total tronqué) alors qu’un rouleau de 80 mm est chargé, la mémoire interne de l’Epson est encore réglée sur 58 mm (420 points). Cliquer une seule fois sur « Débloquer & centrer l’Epson en 80 mm » depuis un ticket (ou « Débloquer la mémoire Epson en 80 mm et tester » dans Paramètres → Imprimante tickets). Cette action envoie la séquence ESC/POS officielle `GS ( E` (`fn=1 "IN"`, `fn=5 a=3`, `fn=2 "OUT"`) pour basculer la mémoire NV de 58 mm (420 points) vers 80 mm (576 points), puis réimprime le ticket centré.
4. Cliquer sur « Imprimer un test ». La ligne « TEST V4 » doit indiquer la largeur choisie. Le réglage 80 mm imprime directement sur 62 mm (marges symétriques d’environ 8,8 mm sur un rouleau de 79,5 mm) et le réglage 58 mm sur 44 mm. Comparer au PDF correspondant. Vérifier les deux marges, le téléphone, les accents, les traits et la coupe. Les montants 1 234 560 et 3 000 doivent être alignés à droite et le total de 1 237 560 FCFA doit tenir sur une seule ligne.
5. Si le pilote Windows bloque l’écriture `GS ( E` et que la droite reste coupée, utiliser le bouton physique **FEED** de l’Epson TM-T20II : éteindre l’imprimante → maintenir **FEED** en rallumant jusqu’à l’auto-test → maintenir **FEED** 1 s (*Mode Selection*) → appuyer 3 fois brièvement puis maintenir 1 s (*Customize Value Settings*) → sélectionner *Paper Width* → **80 mm** → valider 1 s pour enregistrer et redémarrer. Alternative : **Epson TM-T20II Utility** → *Paper Width* → 80 mm → *Set*.
6. Pour passer de 62 à 66 mm sur un rouleau de 80 mm, imprimer la règle. Cocher la confirmation uniquement si les deux barres épaisses sont visibles. Vérifier la mention « TEST V4 - 80 mm large » sur le test suivant. Décocher pour revenir au format standard. Ce choix est propre à la file et au poste.
7. Pour réimprimer une vente existante, ouvrir Encaissements du jour → Imprimer. Le sélecteur « Rouleau » permet de corriger un ancien réglage 58 mm et mémorise la largeur sur le poste. Vérifier le numéro, les articles, le total et la mention DUPLICATA avant de cliquer sur Imprimer.
8. Une réussite QZ indique que le travail a été transmis. Contrôler la sortie sur papier et vérifier la file Windows avant toute nouvelle tentative.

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
