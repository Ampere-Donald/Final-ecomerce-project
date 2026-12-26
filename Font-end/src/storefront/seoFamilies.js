// Public category and subcategory identifiers verified against the live catalogue.
// Slugs are stable editorial destinations; prices and stock remain API data.
export const seoFamilies = [
  // ── 11 existing subcategory families (keep slug, category & subcategory intact) ──
  {
    slug: 'condensateurs', category: '4412d73b-1cbd-4996-a5ad-993101657e74', subcategory: '66b0437b-5863-4527-8088-6b4833fdc033',
    fr: 'Condensateurs', en: 'Capacitors',
    descriptionFr: 'Comparez les condensateurs du catalogue X-Electronic à Douala, Cameroun : références, caractéristiques, prix et disponibilité à vérifier avant votre choix.',
    descriptionEn: 'Compare capacitors from X-Electronic in Douala, Cameroon: references, specifications, prices and availability to check before choosing.',
  },
  {
    slug: 'transistors', category: '4412d73b-1cbd-4996-a5ad-993101657e74', subcategory: '2131b777-869a-4f06-83be-f7e62b1f9bad',
    fr: 'Transistors', en: 'Transistors',
    descriptionFr: 'Retrouvez les transistors proposés par X-Electronic à Douala, Cameroun. Vérifiez la référence complète et les caractéristiques de votre montage avant de commander.',
    descriptionEn: 'Find transistors offered by X-Electronic in Douala, Cameroon. Check the complete reference and your circuit requirements before ordering.',
  },
  {
    slug: 'circuits-integres-audio', category: '69e8ab9e-bf6a-41de-9093-028170405f55', subcategory: '4aab0f26-c07a-4102-bc78-82fe24ba5e02',
    fr: 'Circuits intégrés audio et TV', en: 'Audio and TV integrated circuits',
    descriptionFr: 'Retrouvez les circuits intégrés audio et TV de X-Electronic au Cameroun. Identifiez la fonction et la référence complète de chaque circuit avant de comparer ses caractéristiques.',
    descriptionEn: 'Find audio and TV integrated circuits at X-Electronic in Cameroon. Identify each circuit’s function and complete reference before comparing its specifications.',
  },
  {
    slug: 'alimentations-stabilisees', category: 'e8df4ded-9ae1-47ce-b733-41c2dda3158c', subcategory: 'dbf79a9a-4474-4de8-81ce-753f9937452b',
    fr: 'Alimentations stabilisées', en: 'Regulated power supplies',
    descriptionFr: 'Consultez les alimentations stabilisées de X-Electronic à Douala, Cameroun. Comparez les caractéristiques annoncées et faites confirmer la référence adaptée à votre besoin.',
    descriptionEn: 'Browse regulated power supplies at X-Electronic in Douala, Cameroon. Compare listed specifications and confirm the reference suited to your needs.',
  },
  {
    slug: 'multimetres', category: '773bcbec-0100-4ea0-88d2-2df52d528a47', subcategory: 'b3d91692-18ae-4085-80b3-38b59616f992',
    fr: 'Multimètres', en: 'Multimeters',
    descriptionFr: 'Découvrez les multimètres du catalogue X-Electronic à Douala, Cameroun. Examinez leurs fonctions, accessoires, prix et disponibilité avant votre achat.',
    descriptionEn: 'Discover multimeters in the X-Electronic catalogue in Douala, Cameroon. Check functions, accessories, prices and availability before buying.',
  },
  {
    slug: 'cartes-tv', category: '7d9e521c-7a37-414b-9a55-2770ffd3e6f2', subcategory: 'dfbb7ff0-1063-4dd3-bcc1-f950ffd56777',
    fr: 'Cartes et modules TV', en: 'TV boards and modules',
    descriptionFr: 'Cartes et modules pour la réparation de téléviseurs à Douala, Cameroun. Comparez le code de la carte, sa révision et ses connecteurs avant de commander.',
    descriptionEn: 'TV repair boards and modules in Douala, Cameroon. Compare the board code, revision and connectors before ordering.',
  },
  {
    slug: 'potentiometres', category: '4412d73b-1cbd-4996-a5ad-993101657e74', subcategory: '3d1aa7db-6d2b-4534-9cff-f1ad6257dc10',
    fr: 'Potentiomètres', en: 'Potentiometers',
    descriptionFr: 'Trouvez un potentiomètre pour réparer un appareil ou monter un circuit à Douala, Cameroun. Comparez la valeur, l’axe et les cosses. Retrait possible à Akwa.',
    descriptionEn: 'Find a potentiometer for equipment repair or a circuit project in Douala, Cameroon. Compare resistance, shaft and terminals. Pickup available in Akwa.',
  },
  {
    slug: 'diodes-ponts-redresseurs', category: '4412d73b-1cbd-4996-a5ad-993101657e74', subcategory: '8d045ae9-4097-4619-a1b5-384310318d2f',
    fr: 'Diodes et ponts redresseurs', en: 'Diodes and bridge rectifiers',
    descriptionFr: 'Diodes et ponts redresseurs pour l’électronique et la réparation à Douala, Cameroun. Comparez les références, la polarité et le boîtier avant achat.',
    descriptionEn: 'Diodes and bridge rectifiers for electronics and repair in Douala, Cameroon. Compare part numbers, polarity and packages before buying.',
  },
  {
    slug: 'fusibles-protections', category: '4412d73b-1cbd-4996-a5ad-993101657e74', subcategory: 'e3ac6599-5a5a-456e-b289-3b1dff16760c',
    fr: 'Fusibles et protections', en: 'Fuses and protection',
    descriptionFr: 'Fusibles et protections électroniques à Douala, Cameroun. Relevez le calibre, la tension, les dimensions et le type de fusible sur la pièce à remplacer.',
    descriptionEn: 'Electronic fuses and protection parts in Douala, Cameroon. Check the current rating, voltage, dimensions and fuse type of the original part.',
  },
  {
    slug: 'adaptateurs', category: 'd47b23aa-2d48-4281-a161-de79cb32e821', subcategory: 'f92a070e-4d46-4ee4-82cf-6cf4658dda0c',
    fr: 'Adaptateurs et connectique', en: 'Adapters and connectivity',
    descriptionFr: 'Adaptateurs pour relier vos appareils et accessoires à Douala, Cameroun. Comparez les prises et vérifiez le sens du raccordement ou de la conversion.',
    descriptionEn: 'Adapters for connecting devices and accessories in Douala, Cameroon. Compare the connectors and check the signal or conversion direction.',
  },
  {
    slug: 'tournevis-pinces', category: '7172768e-7aa1-41cf-9afe-bf319a064666', subcategory: '5bea755d-b9aa-4db1-a863-9baee2de8415',
    fr: 'Tournevis et pinces', en: 'Screwdrivers and pliers',
    descriptionFr: 'Tournevis et pinces pour l’atelier et la réparation à Douala, Cameroun. Consultez les articles et jeux disponibles et comparez les empreintes ou les mâchoires.',
    descriptionEn: 'Screwdrivers and pliers for workshop and repair in Douala, Cameroon. Browse individual tools and sets, and compare tips or jaw profiles.',
  },

  // ── 15 top-level category families (subcategory: null) ──
  {
    slug: 'composants-electroniques', category: '4412d73b-1cbd-4996-a5ad-993101657e74', subcategory: null,
    fr: 'Composants électroniques', en: 'Electronic components',
    descriptionFr: 'Plus de mille composants électroniques disponibles à Douala, Cameroun : condensateurs, transistors, résistances, diodes, fusibles, relais et potentiomètres.',
    descriptionEn: 'Over a thousand electronic components available in Douala, Cameroon: capacitors, transistors, resistors, diodes, fuses, relays and potentiometers.',
  },
  {
    slug: 'audio-son', category: '69e8ab9e-bf6a-41de-9093-028170405f55', subcategory: null,
    fr: 'Audio et son', en: 'Audio and sound',
    descriptionFr: 'Pièces et circuits audio et son disponibles à Akwa, Douala : circuits intégrés d’amplification, haut-parleurs et accessoires de réparation.',
    descriptionEn: 'Audio and sound parts available in Akwa, Douala: amplifier ICs, speakers and repair accessories.',
  },
  {
    slug: 'cables-connectique', category: 'd47b23aa-2d48-4281-a161-de79cb32e821', subcategory: null,
    fr: 'Câbles et connectique', en: 'Cables and connectors',
    descriptionFr: 'Câbles HDMI, VGA, RCA, USB, cordons et adaptateurs en stock à Douala, Cameroun pour relier TV, PC, audio et équipements électroniques.',
    descriptionEn: 'HDMI, VGA, RCA, USB cables, cords and adapters in stock in Douala, Cameroon for TV, PC, audio and electronics.',
  },
  {
    slug: 'satellite-tv', category: '7d9e521c-7a37-414b-9a55-2770ffd3e6f2', subcategory: null,
    fr: 'Satellite et TV', en: 'Satellite and TV',
    descriptionFr: 'Pièces de réparation TV et accessoires satellite à Douala, Cameroun : cartes mères TV, rétroéclairage LED, décodeurs et antennes.',
    descriptionEn: 'TV repair parts and satellite accessories in Douala, Cameroon: TV boards, LED backlights, decoders and antennas.',
  },
  {
    slug: 'outillage', category: '7172768e-7aa1-41cf-9afe-bf319a064666', subcategory: null,
    fr: 'Outillage électronique', en: 'Electronics tools',
    descriptionFr: 'Outillage d’atelier électronique à Douala, Cameroun : fers à souder, étain, tournevis, pinces de précision et consommables de réparation.',
    descriptionEn: 'Electronics workshop tools in Douala, Cameroon: soldering irons, solder, screwdrivers, precision pliers and repair consumables.',
  },
  {
    slug: 'alimentation-energie', category: 'e8df4ded-9ae1-47ce-b733-41c2dda3158c', subcategory: null,
    fr: 'Alimentation et énergie', en: 'Power and energy',
    descriptionFr: 'Alimentations stabilisées, blocs secteur et modules de conversion disponibles à Douala, Cameroun pour vos montages et appareils électroniques.',
    descriptionEn: 'Regulated power supplies, AC adapters and conversion modules in Douala, Cameroon for your circuits and equipment.',
  },
  {
    slug: 'chargeurs-power-banks', category: '797cbd97-708e-43c7-890d-b62fdfd6f899', subcategory: null,
    fr: 'Chargeurs et power banks', en: 'Chargers and power banks',
    descriptionFr: 'Chargeurs USB-C, blocs secteur, chargeurs PC et power banks disponibles à Akwa, Douala avec retrait gratuit ou livraison moto.',
    descriptionEn: 'USB-C chargers, wall adapters, laptop chargers and power banks available in Akwa, Douala with free pickup or moto delivery.',
  },
  {
    slug: 'accessoires-electriques', category: '22822148-a030-49ef-acc1-28a90ee83b8e', subcategory: null,
    fr: 'Accessoires électriques', en: 'Electrical accessories',
    descriptionFr: 'Ampoules, éclairage, interrupteurs, commutateurs et petits accessoires électriques disponibles chez X-Electronic à Douala, Cameroun.',
    descriptionEn: 'Bulbs, lighting, switches and small electrical accessories available at X-Electronic in Douala, Cameroon.',
  },
  {
    slug: 'piles-batteries', category: 'ec593ebd-142a-46e9-b0da-de134274c59b', subcategory: null,
    fr: 'Piles et batteries', en: 'Batteries and cells',
    descriptionFr: 'Piles AA, AAA, 9V, accus rechargeables 18650 et chargeurs de batteries en stock à Douala, Cameroun pour télécommandes, multimètres et appareils.',
    descriptionEn: 'AA, AAA, 9V batteries, rechargeable 18650 cells and battery chargers in stock in Douala, Cameroon.',
  },
  {
    slug: 'informatique-reseaux', category: '1682f10c-1720-4e46-90f7-ce87b0e295db', subcategory: null,
    fr: 'Informatique et réseaux', en: 'IT and networking',
    descriptionFr: 'Accessoires informatiques, stockage, réseaux RJ45 et vidéosurveillance disponibles à Akwa, Douala, Cameroun.',
    descriptionEn: 'Computer accessories, storage, RJ45 networking and CCTV parts available in Akwa, Douala, Cameroon.',
  },
  {
    slug: 'ventilateurs', category: '68a98815-6f90-4bee-a527-428585b54732', subcategory: null,
    fr: 'Ventilateurs et refroidissement', en: 'Fans and cooling',
    descriptionFr: 'Ventilateurs de refroidissement 12V/24V/220V et pièces de rechange pour appareils et ateliers à Douala, Cameroun.',
    descriptionEn: '12V/24V/220V cooling fans and replacement parts for appliances and workshops in Douala, Cameroon.',
  },
  {
    slug: 'mesure-test', category: '773bcbec-0100-4ea0-88d2-2df52d528a47', subcategory: null,
    fr: 'Mesure et test', en: 'Measurement and testing',
    descriptionFr: 'Multimètres numériques, pinces ampèremétriques, testeurs de LED et cordons de mesure en stock à Douala, Cameroun.',
    descriptionEn: 'Digital multimeters, clamp meters, LED testers and test leads in stock in Douala, Cameroon.',
  },
  {
    slug: 'telecommandes', category: '8074992d-7d8f-41c5-9854-5fdf3ac07266', subcategory: null,
    fr: 'Télécommandes', en: 'Remote controls',
    descriptionFr: 'Télécommandes TV, satellite, audio et universelles disponibles chez X-Electronic à Akwa, Douala, Cameroun.',
    descriptionEn: 'TV, satellite, audio and universal remote controls available at X-Electronic in Akwa, Douala, Cameroon.',
  },
  {
    slug: 'loupe-optique', category: '7bb85343-512a-4a58-8977-8f4f57ec5cc9', subcategory: null,
    fr: 'Loupes et optique', en: 'Magnifiers and optics',
    descriptionFr: 'Loupes éclairantes à LED et optique de précision pour soudure et inspection électronique à Douala, Cameroun.',
    descriptionEn: 'Illuminated LED magnifiers and precision optics for soldering and electronics inspection in Douala, Cameroon.',
  },
  {
    slug: 'accessoires-divers', category: 'de90cc71-54aa-4451-bb13-fb293ca128c2', subcategory: null,
    fr: 'Accessoires divers', en: 'Miscellaneous accessories',
    descriptionFr: 'Sélection d’accessoires et pièces diverses pour la réparation, l’électronique et le quotidien à Douala, Cameroun.',
    descriptionEn: 'Assorted accessories and parts for repair, electronics and everyday use in Douala, Cameroon.',
  },

  // ── 11 additional high-demand subcategories (verified live count >= 4) ──
  {
    slug: 'cables-audio-video', category: 'd47b23aa-2d48-4281-a161-de79cb32e821', subcategory: '60780d5b-192e-479a-8bf9-24189e26ff59',
    fr: 'Câbles audio et vidéo HDMI, VGA, RCA', en: 'HDMI, VGA and RCA audio/video cables',
    descriptionFr: 'Câbles HDMI, VGA, Péritel, RCA et audio jack disponibles à Douala, Cameroun. Vérifiez les connecteurs et la longueur utile avant de commander.',
    descriptionEn: 'HDMI, VGA, SCART, RCA and audio jack cables in Douala, Cameroon. Check connector types and required length before ordering.',
  },
  {
    slug: 'fers-stations-souder', category: '7172768e-7aa1-41cf-9afe-bf319a064666', subcategory: 'd845321e-2c0d-4711-a3b7-2d4063380a15',
    fr: 'Fers et stations à souder', en: 'Soldering irons and stations',
    descriptionFr: 'Fers à souder et stations de soudage pour techniciens électroniques à Douala, Cameroun. Comparez la puissance et les pannes compatibles.',
    descriptionEn: 'Soldering irons and stations for electronics technicians in Douala, Cameroon. Compare wattage and compatible tips.',
  },
  {
    slug: 'piles', category: 'ec593ebd-142a-46e9-b0da-de134274c59b', subcategory: 'e068e12e-e2cf-4ce4-ac78-1e13dce0a917',
    fr: 'Piles AA, AAA, 9V et bouton', en: 'AA, AAA, 9V and button batteries',
    descriptionFr: 'Piles alcalines et saline R6 AA, R3 AAA, 9V 6F22 et piles bouton en stock à Douala, Cameroun (Duracell, Hi-Watt, Kodak, Varta, Stargold).',
    descriptionEn: 'AA, AAA, 9V and button cell batteries in stock in Douala, Cameroon (Duracell, Hi-Watt, Kodak, Varta, Stargold).',
  },
  {
    slug: 'batteries-rechargeables', category: 'ec593ebd-142a-46e9-b0da-de134274c59b', subcategory: 'ca451b93-c3c4-42a0-a723-7942a46f65f2',
    fr: 'Batteries rechargeables 18650 et accus', en: 'Rechargeable 18650 batteries and cells',
    descriptionFr: 'Accus rechargeables Li-Ion 18650 et piles rechargeables disponibles à Douala, Cameroun. Vérifiez la tension, la capacité et le chargeur adapté.',
    descriptionEn: 'Rechargeable 18650 Li-Ion and NiMH cells in Douala, Cameroon. Check voltage, capacity and compatible charger.',
  },
  {
    slug: 'relais', category: '4412d73b-1cbd-4996-a5ad-993101657e74', subcategory: '2748fd9e-e442-46d0-9544-b814cc4b2309',
    fr: 'Relais électroniques', en: 'Electronic relays',
    descriptionFr: 'Relais de commande 5V, 12V et 24V disponibles à Douala, Cameroun pour cartes électroniques, automatismes et réparations.',
    descriptionEn: '5V, 12V and 24V control relays in Douala, Cameroon for PCBs, automation and repairs.',
  },
  {
    slug: 'resistances', category: '4412d73b-1cbd-4996-a5ad-993101657e74', subcategory: '4496de43-bdc4-44c5-93bc-e88671a4a4cd',
    fr: 'Résistances électroniques', en: 'Electronic resistors',
    descriptionFr: 'Résistances de puissance et résistances carbone/métal en stock à Douala, Cameroun. Vérifiez la valeur ohmique, la tolérance et la puissance.',
    descriptionEn: 'Power and film resistors in stock in Douala, Cameroon. Check resistance value, tolerance and wattage.',
  },
  {
    slug: 'bobines-transformateurs', category: '4412d73b-1cbd-4996-a5ad-993101657e74', subcategory: '15164e5b-dd13-4f45-b85a-78656f8dac06',
    fr: 'Bobines et transformateurs', en: 'Coils and transformers',
    descriptionFr: 'Transformateurs, selfs et bobines électroniques disponibles à Douala, Cameroun pour alimentations et dépannage.',
    descriptionEn: 'Transformers, inductors and coils in Douala, Cameroon for power supplies and repair.',
  },
  {
    slug: 'ampoules-eclairage', category: '22822148-a030-49ef-acc1-28a90ee83b8e', subcategory: '7d6dc475-8fee-48a7-b2a4-742b87da85ed',
    fr: 'Ampoules et éclairage', en: 'Bulbs and lighting',
    descriptionFr: 'Ampoules LED, voyants et solutions d’éclairage disponibles chez X-Electronic à Akwa, Douala, Cameroun.',
    descriptionEn: 'LED bulbs, indicator lamps and lighting solutions at X-Electronic in Akwa, Douala, Cameroon.',
  },
  {
    slug: 'interrupteurs-commutateurs', category: '22822148-a030-49ef-acc1-28a90ee83b8e', subcategory: 'bc49b460-e4dc-4407-921a-23ea462934b5',
    fr: 'Interrupteurs et commutateurs', en: 'Switches and toggles',
    descriptionFr: 'Interrupteurs à bascule, poussoirs et commutateurs électroniques disponibles à Douala, Cameroun. Comparez le courant admissible et le montage.',
    descriptionEn: 'Rocker, push-button and toggle switches in Douala, Cameroon. Compare current rating and mounting format.',
  },
  {
    slug: 'pieces-ventilateurs', category: '68a98815-6f90-4bee-a527-428585b54732', subcategory: '0b96c762-6862-41d5-88ee-5d828d961b45',
    fr: 'Pièces de ventilateurs', en: 'Fan replacement parts',
    descriptionFr: 'Condensateurs, moteurs, axes et pièces de rechange pour ventilateurs disponibles à Douala, Cameroun.',
    descriptionEn: 'Capacitors, motors, shafts and spare parts for fans available in Douala, Cameroon.',
  },
  {
    slug: 'retroeclairage-led', category: '7d9e521c-7a37-414b-9a55-2770ffd3e6f2', subcategory: 'c8a8a08b-81fb-473c-812b-196525d8a9f6',
    fr: 'Rétroéclairage LED TV', en: 'TV LED backlight strips',
    descriptionFr: 'Barres et kits de rétroéclairage LED pour la réparation de téléviseurs plats à Douala, Cameroun. Vérifiez le code exact de la dalle et des barres.',
    descriptionEn: 'LED backlight strips and kits for flat-screen TV repair in Douala, Cameroon. Check the exact panel and strip code.',
  },
];

export const familyPath = family => `/catalogue/${family.slug}`;

export function seoFamily(pathname) {
  const normalized = String(pathname).toLowerCase().replace(/\/+$/, '');
  return seoFamilies.find(family => familyPath(family) === normalized) || null;
}

// Additional filters are explicit in the query string; never silently ignore
// them on a dedicated page. Matching locked parameters are harmless aliases.
export function familyParameters(params, family) {
  const next = new URLSearchParams(params);
  if (family) {
    next.set('category', family.category);
    if (family.subcategory) next.set('sub', family.subcategory);
  }
  return next;
}

export const topLevelSeoFamilies = seoFamilies.filter(family => !family.subcategory);
export const subSeoFamilies = seoFamilies.filter(family => Boolean(family.subcategory));

export function seoFamilyByCategory(categoryId) {
  if (!categoryId) return null;
  return seoFamilies.find(family => !family.subcategory && family.category === categoryId) || null;
}

export function seoFamilyBySelection(categoryId, subcategoryId) {
  if (!categoryId) return null;
  if (subcategoryId) {
    const sub = seoFamilies.find(family => family.category === categoryId && family.subcategory === subcategoryId);
    if (sub) return sub;
  }
  return seoFamilyByCategory(categoryId);
}

export function familyMetadata(family, search = '', lang = 'fr') {
  const params = new URLSearchParams(search);
  const allowed = family.subcategory ? new Set(['page', 'category', 'sub']) : new Set(['page', 'category']);
  const validPage = !params.has('page') || /^[1-9]\d*$/.test(params.get('page'));
  const page = validPage ? Number(params.get('page') || 1) : 1;
  const filtered = !validPage || !Number.isSafeInteger(page) ||
    [...params.keys()].some(key => !allowed.has(key) || params.getAll(key).length !== 1) ||
    (params.has('category') && params.get('category') !== family.category) ||
    (family.subcategory && params.has('sub') && params.get('sub') !== family.subcategory);
  const parent = family.subcategory ? seoFamilyByCategory(family.category) : null;
  const origin = 'https://newoteg.com';
  const breadcrumb = [
    { name: lang === 'en' ? 'Home' : 'Accueil', item: origin + '/' },
    { name: 'Catalogue', item: origin + '/catalogue' },
    ...(parent ? [{ name: lang === 'en' ? parent.en : parent.fr, item: origin + familyPath(parent) }] : []),
    { name: lang === 'en' ? family.en : family.fr, item: origin + familyPath(family) },
  ];
  return {
    title: `${lang === 'en' ? family.en + ' in Douala, Cameroon' : family.fr + ' à Douala, Cameroun'} — X-Electronic`,
    description: lang === 'en' ? family.descriptionEn : family.descriptionFr,
    canonical: origin + familyPath(family) + (!filtered && page > 1 ? `?page=${page}` : ''),
    robots: filtered ? 'noindex, follow' : 'index, follow',
    private: false,
    breadcrumb,
  };
}
