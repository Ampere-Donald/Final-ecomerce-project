// Practical buyer-intent SEO guides tailored to electronics repair and projects in Cameroon.
// Pure module with zero external imports so routing, metadata, and sitemap stay lightweight.
export const seoGuides = [
  {
    slug: 'quel-multimetre-choisir-cameroun',
    themeKey: 'mesure',
    themeFr: 'Mesure & Test',
    themeEn: 'Measurement & Testing',
    readMinutes: 4,
    image: '/design-e/multimetre.webp',
    titleFr: 'Quel multimètre choisir au Cameroun : usages, modèles & sécurité',
    titleEn: 'Which multimeter to choose in Cameroon: uses, models & safety',
    excerptFr: 'Multimètre compact, modèle de dépannage ou pince ampèremétrique UNI-T / Epica : comparez les fonctions utiles avant d’acheter à Douala.',
    excerptEn: 'Compact meter, repair bench DMM or UNI-T / Epica clamp meter: compare useful functions before buying in Douala.',
    descriptionFr: 'Guide pratique pour choisir un multimètre au Cameroun (Douala, Yaoundé) : tensions AC/DC, continuité, pince ampèremétrique, marques UNI-T et Epica.',
    descriptionEn: 'Practical guide to choosing a multimeter in Cameroon: AC/DC voltage, continuity, clamp meters, UNI-T and Epica models available in Douala.',
    shelfPath: '/produits?categoryId=773bcbec-0100-4ea0-88d2-2df52d528a47&inStock=true&limit=8&sort=price_asc',
    checklistFr: [
      'Définir si vous mesurez surtout la basse tension (DC, cartes électroniques) ou le secteur 220V AC.',
      'Vérifier la présence du bip de continuité rapide et du test de diode pour diagnostiquer vite.',
      'Prévoir une pile 9V (6F22) de rechange et vérifier l’état des cordons de mesure.',
      'Contrôler la catégorie de sécurité (CAT II / CAT III) inscrite sur la notice avant toute mesure secteur.',
    ],
    checklistEn: [
      'Decide whether you mainly test low-voltage DC boards or 220V AC mains.',
      'Look for a fast continuity buzzer and diode test mode for quick diagnostics.',
      'Keep a spare 9V (6F22) battery and inspect test leads before measuring.',
      'Check the safety category (CAT II / CAT III) rating in the manual before mains work.',
    ],
    sections: [
      {
        headingFr: '1. Multimètre numérique de poche ou modèle d’atelier ?',
        headingEn: '1. Pocket digital meter or workbench model?',
        bodyFr: 'Pour débuter en électronique, vérifier des piles, des chargeurs 12V ou la continuité d’un câble, un multimètre numérique compact suffit largement. En atelier de réparation TV, audio ou alimentation à découpage, un modèle offrant la mesure de capacité, de fréquence et un rétroéclairage lisible fait gagner beaucoup de temps.',
        bodyEn: 'For beginners checking batteries, 12V adapters or cable continuity, a compact digital multimeter is enough. On a TV, audio or SMPS repair bench, capacitance, frequency and a backlit display save valuable time.',
      },
      {
        headingFr: '2. Quand privilégier une pince ampèremétrique ?',
        headingEn: '2. When to choose a clamp meter?',
        bodyFr: 'Si vous intervenez sur des tableaux électriques, des climatiseurs, des groupes électrogènes ou des pompes, une pince ampèremétrique (comme la UNI-T UT200+) permet de mesurer le courant sans couper le circuit ni risquer de griller le fusible interne d’un multimètre classique.',
        bodyEn: 'For electrical panels, AC units, generators or pumps, a clamp meter (such as the UNI-T UT200+) measures current safely without breaking the circuit.',
      },
      {
        headingFr: '3. Pourquoi ne pas négliger les piles et les cordons',
        headingEn: '3. Why batteries and leads matter',
        bodyFr: 'Une pile 9V fatiguée fausse souvent les lectures de tension ou de résistance. Pensez à associer votre multimètre à une pile 9V (Hi-Watt ou Duracell) dans le même panier et à remplacer immédiatement des cordons fissurés.',
        bodyEn: 'A weak 9V battery can skew voltage or resistance readings. Add a spare 9V battery (Hi-Watt or Duracell) to your order and replace cracked test leads immediately.',
      },
    ],
    faq: [
      {
        qFr: 'Peut-on utiliser un multimètre d’entrée de gamme sur le 220V ?',
        qEn: 'Can an entry-level meter measure 220V mains?',
        aFr: 'Vérifiez toujours la catégorie de mesure (CAT) et la tension maximale indiquées dans la notice et sur la façade de l’appareil. Utilisez des cordons intacts et sélectionnez le bon calibre avant de toucher les bornes.',
        aEn: 'Always check the CAT rating and maximum voltage printed on the meter and manual. Use intact probes and set the proper range before touching terminals.',
      },
      {
        qFr: 'Où acheter un multimètre UNI-T ou Epica à Douala ?',
        qEn: 'Where can I buy a UNI-T or Epica multimeter in Douala?',
        aFr: 'Les modèles en stock sont disponibles au retrait gratuit à Akwa (Camp Yabassi) ou en livraison moto à Douala via X-Electronic.',
        aEn: 'In-stock models are available for free pickup in Akwa (Camp Yabassi) or moto delivery across Douala at X-Electronic.',
      },
    ],
    relatedLinks: [
      { to: '/catalogue/multimetres', labelFr: 'Voir les multimètres', labelEn: 'Browse multimeters' },
      { to: '/marques/uni-t', labelFr: 'Marque UNI-T', labelEn: 'UNI-T brand' },
      { to: '/marques/epica', labelFr: 'Marque Epica', labelEn: 'Epica brand' },
      { to: '/catalogue/piles', labelFr: 'Piles 9V & AA', labelEn: '9V & AA batteries' },
    ],
  },
  {
    slug: 'convertisseur-hdmi-vers-vga-vs-vga-vers-hdmi',
    themeKey: 'cables',
    themeFr: 'Câbles & Connectique',
    themeEn: 'Cables & Connectors',
    readMinutes: 3,
    image: '/design-e/hdmi-5m.webp',
    titleFr: 'Convertisseur HDMI vers VGA vs VGA vers HDMI : ne pas se tromper',
    titleEn: 'HDMI to VGA vs VGA to HDMI converter: avoid the costly mistake',
    excerptFr: 'Les convertisseurs vidéo sont unidirectionnels. Voici comment identifier la source, l’écran et choisir le bon câble ou adaptateur.',
    excerptEn: 'Video converters are directional. Here is how to identify source vs display and pick the right cable or adapter.',
    descriptionFr: 'Différence entre HDMI vers VGA et VGA vers HDMI, gestion du son et alimentation USB : guide simple pour ne pas se tromper d’adaptateur au Cameroun.',
    descriptionEn: 'HDMI to VGA vs VGA to HDMI explained clearly, including audio and USB power tips, before buying cables or adapters in Douala.',
    shelfPath: '/produits?categoryId=d47b23aa-2d48-4281-a161-de79cb32e821&inStock=true&limit=8&sort=price_asc',
    checklistFr: [
      'Identifier l’appareil SOURCE (celui qui envoie l’image : PC, décodeur, console, boîtier TV).',
      'Identifier l’ÉCRAN ou projecteur (celui qui reçoit l’image).',
      'Vérifier si le son doit être transmis séparément (VGA ne transporte jamais l’audio).',
      'Mesurer la distance réelle pour éviter un câble trop court ou tendu sur la prise.',
    ],
    checklistEn: [
      'Identify the SOURCE device sending the signal (laptop, decoder, console, TV box).',
      'Identify the DISPLAY or projector receiving the image.',
      'Check if audio must travel separately (VGA never carries sound).',
      'Measure the real distance to avoid stressing connectors with a short cable.',
    ],
    sections: [
      {
        headingFr: '1. Pourquoi le sens est-il obligatoire ?',
        headingEn: '1. Why direction matters',
        bodyFr: 'Le HDMI transporte un signal numérique tandis que le VGA transporte un signal analogique. La puce intégrée dans un adaptateur fonctionne dans un seul sens : « HDMI → VGA » relie un PC ou décodeur récent à un ancien écran VGA. À l’inverse, « VGA → HDMI » relie un ancien PC à une TV HDMI récente.',
        bodyEn: 'HDMI carries a digital signal while VGA is analog. The active chip inside works one way only: HDMI-to-VGA connects a modern source to an older VGA monitor, while VGA-to-HDMI connects an older PC to an HDMI TV.',
      },
      {
        headingFr: '2. Penser au câble audio jack 3,5 mm et à l’alimentation USB',
        headingEn: '2. Do not forget 3.5 mm audio and USB power',
        bodyFr: 'Un convertisseur VGA → HDMI nécessite presque toujours un petit câble USB pour alimenter la puce active et un câble jack 3,5 mm pour récupérer le son. Vérifiez ces deux points avant de brancher un vidéoprojecteur en réunion ou en classe.',
        bodyEn: 'A VGA-to-HDMI converter usually needs USB power for its chip and a 3.5 mm audio cable for sound. Double-check both before a meeting or classroom presentation.',
      },
      {
        headingFr: '3. Astuce en cas de doute sur vos ports',
        headingEn: '3. Tip if you are unsure about your ports',
        bodyFr: 'Prenez une photo nette des deux prises (sortie de l’appareil et entrée de l’écran) et envoyez-la à notre équipe sur WhatsApp ou utilisez la recherche par photo pour trouver la référence exacte.',
        bodyEn: 'Take a clear photo of both ports and send it to our team on WhatsApp or use photo search to match the exact adapter.',
      },
    ],
    faq: [
      {
        qFr: 'Un simple câble HDMI-VGA sans boîtier fonctionne-t-il ?',
        qEn: 'Does a passive HDMI-to-VGA cable without a chip work?',
        aFr: 'Non dans la grande majorité des cas : il faut une conversion active numérique/analogique intégrée à l’adaptateur ou au boîtier.',
        aEn: 'Usually no: an active digital-to-analog conversion chip is required inside the adapter or box.',
      },
      {
        qFr: 'Le signal HDMI de mon décodeur fonctionne-t-il avec un câble de 5 m ?',
        qEn: 'Does a 5 m HDMI cable work with a TV decoder?',
        aFr: 'Oui pour la plupart des usages HD courants. Évitez de plier brutalement le câble et vérifiez que les deux prises s’enclenchent bien.',
        aEn: 'Yes for most standard HD setups. Avoid sharp bends and confirm both plugs seat firmly.',
      },
    ],
    relatedLinks: [
      { to: '/catalogue/cables-audio-video', labelFr: 'Câbles HDMI, VGA, RCA', labelEn: 'HDMI, VGA, RCA cables' },
      { to: '/catalogue/adaptateurs', labelFr: 'Adaptateurs & convertisseurs', labelEn: 'Adapters & converters' },
      { to: '/catalogue/cables-connectique', labelFr: 'Tout Câbles & connectique', labelEn: 'All Cables & connectors' },
    ],
  },
  {
    slug: 'identifier-remplacer-transistor-tda-audio',
    themeKey: 'composants',
    themeFr: 'Composants & Audio',
    themeEn: 'Components & Audio',
    readMinutes: 5,
    image: '/design-e/category-v2-components.webp',
    titleFr: 'Identifier et remplacer un transistor ou un circuit intégré TDA audio',
    titleEn: 'How to identify and replace a transistor or TDA audio IC',
    excerptFr: 'Boîtier, brochage, suffixes et dissipation thermique : les vérifications indispensables avant de remplacer un semi-conducteur.',
    excerptEn: 'Package, pinout, suffixes and heatsinking: essential checks before swapping a semiconductor.',
    descriptionFr: 'Méthode pratique pour identifier un transistor ou circuit intégré audio TDA/AN/STK et trouver un équivalent fiable à Douala, Cameroun.',
    descriptionEn: 'Practical checklist to identify transistors or TDA/AN/STK audio ICs and find reliable equivalents in Douala, Cameroon.',
    shelfPath: '/produits?categoryId=69e8ab9e-bf6a-41de-9093-028170405f55&inStock=true&limit=8&sort=price_asc',
    checklistFr: [
      'Recopier l’intégralité du marquage (lettres, chiffres et suffixes, ex. AQ, N, D).',
      'Relever la forme du boîtier (TO-92, TO-220, TO-3P, SIP, DIP) et le nombre de broches.',
      'Pour un étage de puissance, vérifier le couplage NPN/PNP (ex. 2SC5198 / 2SA1941).',
      'Nettoyer l’ancien dissipateur et prévoir un isolant et de la pâte thermique si nécessaire.',
    ],
    checklistEn: [
      'Copy the full engraved marking (prefix, number and suffixes like AQ, N, D).',
      'Check package style (TO-92, TO-220, TO-3P, SIP, DIP) and pin count.',
      'For power stages, verify complementary NPN/PNP pairs (e.g. 2SC5198 / 2SA1941).',
      'Clean the heatsink and check mica insulator and thermal paste requirements.',
    ],
    sections: [
      {
        headingFr: '1. Lire le marquage complet sans ignorer les suffixes',
        headingEn: '1. Read the complete marking including suffixes',
        bodyFr: 'Deux circuits portant presque le même numéro (par exemple TDA2030 et TDA2050, ou un transistor avec suffixe différent) peuvent avoir une tension maximale ou un gain distincts. Notez toujours la ligne complète gravée sur la pièce ou utilisez notre recherche par photo.',
        bodyEn: 'Two parts with similar numbers (such as TDA2030 vs TDA2050) can have different voltage ratings or power limits. Always read the full engraved line or try photo search.',
      },
      {
        headingFr: '2. Vérifier le rôle du circuit avant toute substitution',
        headingEn: '2. Confirm the circuit role before substituting',
        bodyFr: 'Certains préfixes comme AN ou LA couvrent aussi bien de l’audio que du traitement TV. Avant de remplacer un circuit par un équivalent, vérifiez la fonction exacte, le brochage et les tensions d’alimentation autour de la carte.',
        bodyEn: 'Prefixes like AN or LA span both audio and TV circuits. Always verify exact function, pinout and surrounding supply rails before substituting.',
      },
      {
        headingFr: '3. Contrôler les composants voisins après une panne',
        headingEn: '3. Test surrounding parts after a failure',
        bodyFr: 'Si un transistor de puissance ou un TDA a claqué, vérifiez les résistances de faible valeur, les diodes de protection et les condensateurs de filtrage voisins avant de remettre sous tension pour éviter de détruire la pièce neuve.',
        bodyEn: 'When a power transistor or TDA fails, check nearby low-ohm resistors, protection diodes and filter capacitors before powering up the new part.',
      },
    ],
    faq: [
      {
        qFr: 'Comment trouver un équivalent si ma référence exacte n’est plus en stock ?',
        qEn: 'How can I find an equivalent if my exact part is out of stock?',
        aFr: 'Utilisez notre outil /equivalences ou envoyez une photo lisible de la pièce sur WhatsApp pour préparer une vérification avec la boutique.',
        aEn: 'Use our /equivalences tool or send a clear photo on WhatsApp to confirm a suitable candidate with our team.',
      },
      {
        qFr: 'Faut-il changer la paire complète sur un amplificateur audio ?',
        qEn: 'Should I replace both transistors of an audio output pair?',
        aFr: 'Il est généralement recommandé de contrôler l’ensemble de la paire complémentaire (NPN + PNP) ainsi que les transistors pilotes.',
        aEn: 'It is good practice to test the full complementary pair (NPN + PNP) and driver transistors together.',
      },
    ],
    relatedLinks: [
      { to: '/catalogue/circuits-integres-audio', labelFr: 'Circuits intégrés audio', labelEn: 'Audio ICs' },
      { to: '/catalogue/transistors', labelFr: 'Transistors', labelEn: 'Transistors' },
      { to: '/catalogue/diodes-ponts-redresseurs', labelFr: 'Diodes & ponts redresseurs', labelEn: 'Diodes & rectifiers' },
      { to: '/equivalences', labelFr: 'Outil d’équivalence', labelEn: 'Equivalence finder' },
    ],
  },
  {
    slug: 'choisir-alimentation-chargeur-securite',
    themeKey: 'alimentation',
    themeFr: 'Alimentation & Énergie',
    themeEn: 'Power & Energy',
    readMinutes: 4,
    image: '/design-e/category-v2-power.webp',
    titleFr: 'Choisir son alimentation stabilisée ou chargeur en toute sécurité',
    titleEn: 'Choosing a regulated power supply or charger safely',
    excerptFr: 'Tension (V), ampérage (A), polarité et fiche DC : évitez de griller votre équipement lors d’un remplacement.',
    excerptEn: 'Voltage (V), current (A), polarity and DC barrel tip: avoid damaging your device during replacement.',
    descriptionFr: 'Comment choisir une alimentation 12V/24V, un chargeur PC ou une batterie 18650 au Cameroun sans erreur de tension ni de polarité.',
    descriptionEn: 'How to pick a 12V/24V power supply, laptop charger or 18650 battery safely in Cameroon without voltage or polarity mistakes.',
    shelfPath: '/produits?categoryId=e8df4ded-9ae1-47ce-b733-41c2dda3158c&inStock=true&limit=8&sort=price_asc',
    checklistFr: [
      'Respecter la TENSION (V) exacte demandée par l’appareil (tolérance quasi nulle).',
      'Choisir un COURANT (A) égal ou supérieur à celui de l’ancien bloc (jamais inférieur).',
      'Vérifier le type de sortie (DC continu ou AC alternatif) et la polarité du connecteur (+ au centre ?).',
      'Mesurer le diamètre extérieur/intérieur de la fiche pour un contact franc sans jeu.',
    ],
    checklistEn: [
      'Match the exact VOLTAGE (V) required by the device.',
      'Choose a CURRENT (A) rating equal to or higher than the original adapter.',
      'Verify output type (DC vs AC) and connector polarity (center positive?).',
      'Measure outer/inner barrel plug diameter for a snug, reliable connection.',
    ],
    sections: [
      {
        headingFr: '1. La règle d’or : même tension, courant suffisant',
        headingEn: '1. Golden rule: exact voltage, sufficient current',
        bodyFr: 'Alimenter un appareil 12V avec un bloc 19V risque de détruire sa carte mère instantanément. En revanche, un bloc 12V 5A peut remplacer sans risque un bloc 12V 2A : l’appareil ne consomme que le courant dont il a besoin, et l’alimentation chauffe moins.',
        bodyEn: 'Powering a 12V device with 19V can damage it instantly. However, a 12V 5A supply safely replaces a 12V 2A adapter because the device draws only the current it needs.',
      },
      {
        headingFr: '2. Protéger les installations face aux variations secteur',
        headingEn: '2. Accounting for mains fluctuations and ventilation',
        bodyFr: 'En atelier ou pour des caméras CCTV / bandeaux LED fonctionnant longtemps, laissez une marge de puissance de 20 à 30 % sur votre alimentation stabilisée et placez-la dans un espace ventilé à l’abri de la poussière et de l’humidité.',
        bodyEn: 'For continuous CCTV or LED strip loads, leave 20–30% power headroom on your regulated supply and mount it with proper ventilation away from dust and moisture.',
      },
      {
        headingFr: '3. Batteries rechargeables 18650 et chargeurs',
        headingEn: '3. 18650 rechargeable cells and chargers',
        bodyFr: 'Utilisez toujours un chargeur conçu pour la chimie exacte de votre accu (Li-Ion 3,7 V type 18650 ou NiMH 1,2 V AA/AAA). Ne tentez jamais de recharger une pile alcaline ou saline jetable.',
        bodyEn: 'Always pair rechargeable cells with a charger designed for their chemistry (3.7 V Li-Ion 18650 or 1.2 V NiMH). Never recharge disposable alkaline cells.',
      },
    ],
    faq: [
      {
        qFr: 'Puis-je brancher plusieurs appareils sur une seule alimentation 12V 10A ?',
        qEn: 'Can I power multiple devices from one 12V 10A supply?',
        aFr: 'Oui tant que la somme des courants consommés reste inférieure à 8 A environ (marge de sécurité) et que chaque ligne est correctement protégée par un fusible adapté.',
        aEn: 'Yes, provided total draw stays under roughly 8 A for headroom and each branch is properly fused.',
      },
      {
        qFr: 'Comment vérifier la fiche de mon chargeur PC avant de commander ?',
        qEn: 'How do I check my laptop charger plug before ordering?',
        aFr: 'Notez la marque et le modèle du PC, la tension/ampérage sous le chargeur d’origine et envoyez une photo nette de l’embout sur WhatsApp.',
        aEn: 'Note your laptop model, original voltage/amperage rating and send a clear photo of the plug tip on WhatsApp.',
      },
    ],
    relatedLinks: [
      { to: '/catalogue/alimentations-stabilisees', labelFr: 'Alimentations stabilisées', labelEn: 'Regulated power supplies' },
      { to: '/catalogue/chargeurs-power-banks', labelFr: 'Chargeurs & power banks', labelEn: 'Chargers & power banks' },
      { to: '/catalogue/batteries-rechargeables', labelFr: 'Batteries 18650 & accus', labelEn: '18650 rechargeable cells' },
      { to: '/catalogue/fusibles-protections', labelFr: 'Fusibles & protections', labelEn: 'Fuses & protection' },
    ],
  },
  {
    slug: 'bien-choisir-fer-a-souder-atelier-douala',
    themeKey: 'outillage',
    themeFr: 'Outillage & Soudure',
    themeEn: 'Tools & Soldering',
    readMinutes: 4,
    image: '/design-e/category-v2-tools.webp',
    titleFr: 'Bien choisir son fer à souder et son kit d’atelier à Douala',
    titleEn: 'Choosing the right soldering iron and workbench kit in Douala',
    excerptFr: '30 W, 40 W, 60 W ou station réglable : sélectionnez l’outil, l’étain, les pinces et la loupe adaptés à vos réparations.',
    excerptEn: '30 W, 40 W, 60 W or temperature-controlled station: pick the right iron, solder, pliers and magnifier.',
    descriptionFr: 'Guide pour équiper son atelier électronique à Douala : fers à souder GOOT, tournevis Epica, loupes éclairantes Zhongdi et consommables.',
    descriptionEn: 'How to equip your electronics repair bench in Douala: GOOT soldering irons, Epica tools, Zhongdi LED magnifiers and consumables.',
    shelfPath: '/produits?categoryId=7172768e-7aa1-41cf-9afe-bf319a064666&inStock=true&limit=8&sort=price_asc',
    checklistFr: [
      'Choisir 30–40 W pour les circuits fins ou 60 W pour les soudures sur plans de masse et connecteurs.',
      'Vérifier la disponibilité des pannes et résistances chauffantes de rechange (ex. GOOT).',
      'Associer des outils complémentaires : pince coupante fine, tournevis de précision et loupe LED.',
      'Travailler sur un plan dégagé et ventilé avec un support adapté pour poser le fer chaud.',
    ],
    checklistEn: [
      'Choose 30–40 W for fine PCB traces or 60 W for ground planes and larger connectors.',
      'Check availability of spare tips and heating elements (e.g. GOOT).',
      'Pair with flush cutters, precision screwdrivers and an LED magnifier.',
      'Work in a ventilated area with a proper heat-resistant stand.',
    ],
    sections: [
      {
        headingFr: '1. Quelle puissance pour vos réparations courantes ?',
        headingEn: '1. Which wattage for everyday repairs?',
        bodyFr: 'Un fer de 30 à 40 W convient très bien aux petits composants traversants et aux fils fins. Pour les cartes mères d’alimentation, les gros condensateurs ou les fiches audio, un fer de 60 W (ou une station réglable) évite de chauffer le circuit trop longtemps et limite le risque de décoller les pistes.',
        bodyEn: 'A 30–40 W iron works well for small through-hole parts and thin wires. For power supply boards, large capacitors or heavy jacks, 60 W or a temperature-controlled station prevents overheating pads.',
      },
      {
        headingFr: '2. Les indispensables pour travailler vite et proprement',
        headingEn: '2. Must-have companions for clean work',
        bodyFr: 'Une loupe éclairante LED (Zhongdi) soulage les yeux lors de la lecture des références CMS minuscules. Un jeu de tournevis de précision et une pince à sertir RJ45 (Epica) complètent idéalement un atelier polyvalent.',
        bodyEn: 'A Zhongdi LED magnifier makes reading tiny SMD markings effortless. A precision screwdriver set and Epica RJ45 crimper round out a versatile repair bench.',
      },
    ],
    faq: [
      {
        qFr: 'Peut-on remplacer uniquement la résistance chauffante d’un fer GOOT ?',
        qEn: 'Can I replace just the heating element on a GOOT iron?',
        aFr: 'Oui lorsque le modèle est compatible : relevez la référence exacte gravée sur le manche (ex. KS/KX-40H) avant de commander la pièce.',
        aEn: 'Yes on compatible models: check the exact reference on the handle (e.g. KS/KX-40H) before ordering.',
      },
    ],
    relatedLinks: [
      { to: '/catalogue/fers-stations-souder', labelFr: 'Fers & stations à souder', labelEn: 'Soldering irons' },
      { to: '/catalogue/tournevis-pinces', labelFr: 'Tournevis & pinces', labelEn: 'Screwdrivers & pliers' },
      { to: '/marques/goot', labelFr: 'Marque GOOT', labelEn: 'GOOT brand' },
      { to: '/marques/zhongdi', labelFr: 'Loupes Zhongdi', labelEn: 'Zhongdi magnifiers' },
    ],
  },
  {
    slug: 'reparer-tv-carte-mere-retroeclairage-led',
    themeKey: 'tv',
    themeFr: 'Satellite & TV',
    themeEn: 'Satellite & TV',
    readMinutes: 4,
    image: '/design-e/category-v2-video.webp',
    titleFr: 'Réparer une TV écran plat : identifier la carte mère ou les barres LED',
    titleEn: 'Flat-screen TV repair: identifying mainboards and LED backlight strips',
    excerptFr: 'Son sans image, écran noir ou carte endommagée : les codes exacts à relever avant d’acheter une pièce TV à Douala.',
    excerptEn: 'Sound with no picture, dark screen or faulty board: exact codes to record before buying TV parts in Douala.',
    descriptionFr: 'Guide dépannage TV au Cameroun : différencier une panne de rétroéclairage LED d’une panne de carte mère et identifier la bonne référence.',
    descriptionEn: 'TV repair guide in Cameroon: distinguish LED backlight failures from mainboard faults and verify exact replacement codes.',
    shelfPath: '/produits?categoryId=7d9e521c-7a37-414b-9a55-2770ffd3e6f2&inStock=true&limit=8&sort=price_asc',
    checklistFr: [
      'Tester d’abord le rétroéclairage avec une lampe torche plaquée sur la dalle (image visible faiblement = LED HS).',
      'Relever le code EXACT imprimé sur le circuit imprimé de la carte ou des barres LED.',
      'Comparer le nombre de LED, leur tension (3V ou 6V) et la position des connecteurs.',
      'Vérifier la compatibilité du connecteur LVDS/eDP si vous remplacez la carte mère.',
    ],
    checklistEn: [
      'Shining a flashlight onto the screen reveals whether the image is present behind dead LED backlights.',
      'Record the EXACT code printed on the PCB or LED strip.',
      'Compare LED count, voltage (3V or 6V) and connector layout.',
      'Confirm LVDS/eDP connector compatibility when replacing a mainboard.',
    ],
    sections: [
      {
        headingFr: '1. Son présent mais écran noir : pensez au rétroéclairage LED',
        headingEn: '1. Sound works but screen is black: check LED backlights',
        bodyFr: 'Avant de suspecter la carte mère, éclairez la dalle de près dans une pièce sombre. Si vous devinez les menus ou logos, le rétroéclairage est en cause. Un testeur de LED permet de confirmer sans risque la barre défectueuse.',
        bodyEn: 'Before blaming the mainboard, shine a flashlight close to the screen in a dim room. If faint menus appear, the LED backlight is faulty. An LED tester pinpoints the bad strip safely.',
      },
      {
        headingFr: '2. Ne jamais commander uniquement d’après la marque du téléviseur',
        headingEn: '2. Never order solely by TV brand name',
        bodyFr: 'Un même modèle commercial Samsung, Panasonic ou Sony peut utiliser plusieurs dalles et révisions de cartes selon les lots. Photographiez la carte entière, la référence dalle et les connecteurs pour éviter toute erreur.',
        bodyEn: 'The same TV model line can ship with different panels and board revisions. Photograph the full board, panel sticker and connectors to avoid mismatches.',
      },
    ],
    faq: [
      {
        qFr: 'Dois-je remplacer une seule barre LED ou le kit complet ?',
        qEn: 'Should I replace one LED strip or the full kit?',
        aFr: 'Changer l’ensemble du jeu évite un écart de luminosité et réduit le risque de nouvelle panne rapide sur les barres déjà fatiguées.',
        aEn: 'Replacing the full set ensures even brightness and avoids repeat failures from aged companion strips.',
      },
    ],
    relatedLinks: [
      { to: '/catalogue/cartes-tv', labelFr: 'Cartes & modules TV', labelEn: 'TV boards & modules' },
      { to: '/catalogue/retroeclairage-led', labelFr: 'Rétroéclairage LED TV', labelEn: 'TV LED backlights' },
      { to: '/catalogue/satellite-tv', labelFr: 'Tout Satellite & TV', labelEn: 'All Satellite & TV' },
      { to: '/catalogue/telecommandes', labelFr: 'Télécommandes', labelEn: 'Remote controls' },
    ],
  },
];

export const guidePath = guide => `/guides/${guide.slug}`;

export function seoGuide(pathname) {
  const normalized = String(pathname).toLowerCase().replace(/\/+$/, '');
  return seoGuides.find(guide => guidePath(guide) === normalized) || null;
}

export function guideMetadata(guide, lang = 'fr') {
  const origin = 'https://newoteg.com';
  const url = origin + guidePath(guide);
  const title = lang === 'en' ? guide.titleEn : guide.titleFr;
  const description = lang === 'en' ? guide.descriptionEn : guide.descriptionFr;
  const image = origin + guide.image;
  return {
    title: `${title} — X-Electronic`,
    description,
    canonical: url,
    robots: 'index, follow',
    private: false,
    type: 'article',
    image,
    breadcrumb: [
      { name: lang === 'en' ? 'Home' : 'Accueil', item: origin + '/' },
      { name: lang === 'en' ? 'Guides' : 'Guides', item: origin + '/guides' },
      { name: title, item: url },
    ],
    article: {
      headline: title,
      description,
      url,
      image,
    },
  };
}
