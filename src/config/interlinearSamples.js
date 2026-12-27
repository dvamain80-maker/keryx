/**
 * Prototipos integrados de Biblia Interlineal alineados a BHS (Antiguo Testamento
 * en Hebreo con segmentación morfológica de prefijos, RTL) y SBLGNT/NA28
 * (Nuevo Testamento en Griego Koiné, LTR).
 *
 * Incluye códigos de prefijos hebreos BHS (9001–9006), léxico Strong bilingüe
 * ES/EN y decodificador de etiquetas morfológicas para tooltips interactivos.
 */

export const STRONG_LEXICON = {
  // === PREFIJOS HEBREOS BHS (9001–9006, estilo LogosKLogos) ===
  H9001: { lemma: 'בְּ', tr: 'bə', pron: 'be', derivEs: 'prefijo inseparable (abreviación de raíz preposicional).', derivEn: 'inseparable prepositional prefix.', pos: 'PREP', es: 'En, con, por medio de (prefijo preposicional inseparable).', en: 'In, with, by (inseparable prepositional prefix).', rv: 'En', kjv: 'in, with, by' },
  H9002: { lemma: 'כְּ', tr: 'kə', pron: 'ke', derivEs: 'prefijo comparativo inseparable.', derivEn: 'inseparable comparative prefix.', pos: 'PREP', es: 'Como, según, conforme a (prefijo comparativo inseparable).', en: 'As, like, according to (inseparable prefix).', rv: 'como', kjv: 'as, like' },
  H9003: { lemma: 'לְ', tr: 'lə', pron: 'le', derivEs: 'prefijo preposicional inseparable.', derivEn: 'inseparable prepositional prefix.', pos: 'PREP', es: 'A, para, de, hacia (prefijo preposicional inseparable).', en: 'To, for, of, toward (inseparable prefix).', rv: 'a / para', kjv: 'to, for, of' },
  H9004: { lemma: 'מִ', tr: 'mi', pron: 'mi', derivEs: 'prefijo inseparable derivado de H4480 (min).', derivEn: 'inseparable prefix from H4480 (min).', pos: 'PREP', es: 'De, desde (prefijo preposicional inseparable).', en: 'From, out of (inseparable prefix).', rv: 'de / desde', kjv: 'from, out of' },
  H9005: { lemma: 'וְ', tr: 'wə', pron: 've / we', derivEs: 'conjunción copulativa inseparable.', derivEn: 'inseparable copulative conjunction.', pos: 'CONJ', es: 'Y, pero, entonces (conjunción inseparable).', en: 'And, but, then (inseparable conjunction).', rv: 'y', kjv: 'and, but, then' },
  H9006: { lemma: 'הַ', tr: 'ha', pron: 'ha', derivEs: 'artículo definido prefijado.', derivEn: 'prefixed definite article.', pos: 'ART', es: 'El, la, los, las (artículo definido hebreo).', en: 'The (Hebrew definite article).', rv: 'el / la / los / las', kjv: 'the' },

  // === HEBREO (Antiguo Testamento — BHS) ===
  H1: { lemma: 'אָב', tr: 'ab', pron: 'ab', derivEs: 'palabra prim.', derivEn: 'primitive word.', pos: 'SUBS.M.SG.A', es: 'Padre en aplicación lit. e inmed., o fig., y remota.', en: 'Father, in a literal and immediate, or figurative and remote application.', rv: 'abuelo, antepasado, descendencia, padre, paterno, patrimonio, principal. Comparar nombres en «Abi».', kjv: 'father, ancestor, chief, patrimony, principal.' },
  H7225: { lemma: 'רֵאשִׁית', tr: 'reshit', pron: 're-shít', derivEs: 'de lo mismo que H7218 (rosh); primero en lugar, tiempo, orden o rango.', derivEn: 'from the same as H7218 (rosh); first in place, time, order, or rank.', pos: 'SUBS.F.SG.A', es: 'Principio, comienzo, lo primero o primicia.', en: 'Beginning, first, chief, firstfruits.', rv: 'principio, comienzo, primicia, primero.', kjv: 'beginning, chief, first, firstfruits.' },
  H1254: { lemma: 'בָּרָא', tr: 'bara', pron: 'ba-rá', derivEs: 'raíz prim.; (absolutamente) crear, dar forma.', derivEn: 'primitive root; (absolutely) to create.', pos: 'VERBO.QAL.PERF.P3.M.SG', es: 'Crear (acción exclusiva de Dios en el AT), traer a existencia.', en: 'To create, shape, bring into being (exclusively divine in OT).', rv: 'creó, crear, criador, hacer.', kjv: 'create, make, shape.' },
  H430: { lemma: 'אֱלֹהִים', tr: 'Elohim', pron: 'e-lo-jím', derivEs: 'plural de H433 (eloah); usado para el Dios supremo.', derivEn: 'plural of H433 (eloah); used of the supreme God.', pos: 'SUBS.M.PL.A', es: 'Dios; plural de majestad usado para el único Dios creador.', en: 'God; plural of majesty referring to the one Creator God.', rv: 'Dios, dioses, jueces.', kjv: 'God, gods, judges.' },
  H853: { lemma: 'אֵת', tr: 'et', pron: 'et', derivEs: 'probablemente de H226 (ot); marcador del objeto directo definido.', derivEn: 'probably from H226 (oth); marker of the definite direct object.', pos: 'PREP', es: 'Marcador gramatical de objeto directo definido.', en: 'Untranslated direct object marker.', rv: '[como tal no aparece en español]', kjv: '[untranslated object marker]' },
  H8064: { lemma: 'שָׁמַיִם', tr: 'shamayim', pron: 'sha-má-yim', derivEs: 'dual de una raíz no usada que significa ser alto o elevado.', derivEn: 'dual of an unused singular meaning to be lofty.', pos: 'SUBS.M.PL.A', es: 'Cielos, firmamento, morada celestial.', en: 'Heavens, sky, celestial realm.', rv: 'cielos, cielo, celestial.', kjv: 'heaven, heavens, sky.' },
  H776: { lemma: 'אֶרֶץ', tr: 'erets', pron: 'é-rets', derivEs: 'de raíz no usada que probablemente significa ser firme.', derivEn: 'from an unused root probably meaning to be firm.', pos: 'SUBS.U.SG.A', es: 'Tierra, mundo, país o territorio.', en: 'Earth, land, ground, world.', rv: 'tierra, mundo, país, región, suelo.', kjv: 'earth, land, ground, country.' },
  H1961: { lemma: 'הָיָה', tr: 'hayah', pron: 'ha-yá', derivEs: 'raíz prim.; existir, ser o llegar a ser.', derivEn: 'primitive root; to exist, be, or become.', pos: 'VERBO.QAL.PERF.P3.F.SG', es: 'Ser, estar, llegar a ser, acontecer.', en: 'To be, become, exist, happen.', rv: 'estaba, fue, acontecer, ser, estar.', kjv: 'be, become, come to pass.' },
  H8414: { lemma: 'תֹּהוּ', tr: 'tohu', pron: 'tó-ju', derivEs: 'de raíz no usada que significa yacer desolado.', derivEn: 'from an unused root meaning to lie waste.', pos: 'SUBS.M.SG.A', es: 'Desordenada, sin forma, desolación, vacío informe.', en: 'Formlessness, wasteland, unformed void.', rv: 'desordenada, confusión, desolación, nada, vano.', kjv: 'without form, confusion, wilderness.' },
  H922: { lemma: 'בֹּהוּ', tr: 'bohu', pron: 'bó-ju', derivEs: 'de raíz no usada que significa estar vacío.', derivEn: 'from an unused root meaning to be empty.', pos: 'SUBS.M.SG.A', es: 'Vacía, deshabitada, falta de orden.', en: 'Emptiness, void.', rv: 'vacía, vacío.', kjv: 'void, emptiness.' },
  H2822: { lemma: 'חֹשֶׁךְ', tr: 'choshek', pron: 'jó-shej', derivEs: 'de H2821 (chashak); lo oscuro.', derivEn: 'from H2821 (chashak); the dark.', pos: 'SUBS.M.SG.A', es: 'Tinieblas, oscuridad.', en: 'Darkness, obscurity.', rv: 'tinieblas, oscuridad, sombrío.', kjv: 'darkness, obscurity.' },
  H5921: { lemma: 'עַל', tr: 'al', pron: 'al', derivEs: 'lo mismo que H5920 (al), usado como preposición.', derivEn: 'properly the same as H5920 used as a preposition.', pos: 'PREP', es: 'Sobre, encima de, junto a.', en: 'Upon, on, over, above.', rv: 'sobre, encima, en, junto a.', kjv: 'upon, above, over, on.' },
  H6440: { lemma: 'פָּנִים', tr: 'panim', pron: 'pa-ním', derivEs: 'plural (pero siempre como singular) de un sustantivo no usado (paneh).', derivEn: 'plural of an unused noun; face, front.', pos: 'SUBS.M.PL.C', es: 'Faz, rostro, superficie.', en: 'Face, surface, presence.', rv: 'faz, rostro, cara, delante, presencia.', kjv: 'face, presence, surface.' },
  H8415: { lemma: 'תְּהוֹם', tr: 'tehom', pron: 'te-jóm', derivEs: 'de H1949 (hum); abismo o masa agitada de agua.', derivEn: 'from H1949; an abyss (as a surging mass of water).', pos: 'SUBS.U.SG.A', es: 'Abismo, profundidades del mar primordial.', en: 'Deep, abyss, primordial sea.', rv: 'abismo, profundidad, mar.', kjv: 'deep, abyss, depths.' },
  H7307: { lemma: 'רוּחַ', tr: 'ruach', pron: 'rú-aj', derivEs: 'de H7306 (ruach); viento, aliento, espíritu.', derivEn: 'from H7306; wind, breath, spirit.', pos: 'SUBS.U.SG.C', es: 'Espíritu, aliento, viento.', en: 'Spirit, breath, wind.', rv: 'Espíritu, aliento, ánimo, viento.', kjv: 'Spirit, spirit, breath, wind.' },
  H7363: { lemma: 'רָחַף', tr: 'rachaf', pron: 'ra-jáf', derivEs: 'raíz prim.; empollar, cernerse o moverse suavemente.', derivEn: 'primitive root; to brood, hover, flutter.', pos: 'VERBO.PIEL.PART.F.SG', es: 'Moverse, cernerse o aletear con cuidado protector.', en: 'To hover, brood, flutter protectively.', rv: 'se movía, aletea.', kjv: 'hover, move, flutter.' },
  H4325: { lemma: 'מַיִם', tr: 'mayim', pron: 'má-yim', derivEs: 'dual de un sustantivo primitivo.', derivEn: 'dual of a primitive noun.', pos: 'SUBS.M.PL.A', es: 'Aguas, corrientes de agua.', en: 'Waters.', rv: 'agua, aguas.', kjv: 'water, waters.' },
  H559: { lemma: 'אָמַר', tr: 'amar', pron: 'a-már', derivEs: 'raíz prim.; decir, hablar.', derivEn: 'primitive root; to say.', pos: 'VERBO.QAL.WAYQ.P3.M.SG', es: 'Decir, hablar, mandar.', en: 'To say, speak, command.', rv: 'dijo, decir, hablar, responder.', kjv: 'say, speak, answer.' },
  H216: { lemma: 'אוֹר', tr: 'or', pron: 'or', derivEs: 'de H215 (or); iluminación o luminaria.', derivEn: 'from H215; illumination or luminary.', pos: 'SUBS.M.SG.A', es: 'Luz, claridad, iluminación.', en: 'Light, daylight, illumination.', rv: 'luz, lumbrera, claridad, día.', kjv: 'light, daylight.' },
  H7200: { lemma: 'רָאָה', tr: 'raah', pron: 'ra-á', derivEs: 'raíz prim.; ver, contemplar.', derivEn: 'primitive root; to see.', pos: 'VERBO.QAL.WAYQ.P3.M.SG', es: 'Ver, contemplar, discernir.', en: 'To see, behold, perceive.', rv: 'vio, ver, mirar, contemplar.', kjv: 'see, behold, look.' },
  H3588: { lemma: 'כִּי', tr: 'ki', pron: 'ki', derivEs: 'partícula primaria que indica relación causal o declarativa.', derivEn: 'primitive particle indicating causal or declarative relation.', pos: 'CONJ', es: 'Que, porque, ciertamente.', en: 'That, for, because, indeed.', rv: 'que, porque, pues, ciertamente.', kjv: 'for, that, because, indeed.' },
  H2896: { lemma: 'טוֹב', tr: 'tov', pron: 'tov', derivEs: 'de H2895 (tov); bueno en el sentido más amplio.', derivEn: 'from H2895; good in the widest sense.', pos: 'ADJ.M.SG.A', es: 'Bueno, agradable, recto, conforme al propósito.', en: 'Good, pleasing, right, fitting.', rv: 'bueno, buena, bien, agradable.', kjv: 'good, pleasant, better.' },
  H914: { lemma: 'בָּדַל', tr: 'badal', pron: 'ba-dál', derivEs: 'raíz prim.; dividir, separar.', derivEn: 'primitive root; to divide, separate.', pos: 'VERBO.HIF.WAYQ.P3.M.SG', es: 'Separar, dividir, distinguir.', en: 'To separate, divide, distinguish.', rv: 'separó, apartar, dividir, distinguir.', kjv: 'separate, divide, distinguish.' },
  H996: { lemma: 'בֵּין', tr: 'beyn', pron: 'beyn', derivEs: 'lo mismo que H995 (bin) en sentido de intervalo.', derivEn: 'properly the same as H995, interval.', pos: 'PREP', es: 'Entre.', en: 'Between.', rv: 'entre, en medio de.', kjv: 'between, among.' },
  H7121: { lemma: 'קָרָא', tr: 'qara', pron: 'ka-rá', derivEs: 'raíz prim.; clamar, llamar, nombrar.', derivEn: 'primitive root; to call out, name.', pos: 'VERBO.QAL.WAYQ.P3.M.SG', es: 'Llamar, proclamar, nombrar.', en: 'To call, name, proclaim.', rv: 'llamó, clamar, invocar, nombrar.', kjv: 'call, name, proclaim.' },
  H3117: { lemma: 'יוֹם', tr: 'yom', pron: 'yom', derivEs: 'de raíz no usada que significa ser caliente; día.', derivEn: 'from an unused root meaning to be hot.', pos: 'SUBS.M.SG.A', es: 'Día, jornada, periodo de tiempo.', en: 'Day, daylight, time period.', rv: 'día, días, tiempo, hoy.', kjv: 'day, time, age.' },
  H3915: { lemma: 'לַיְלָה', tr: 'laylah', pron: 'lái-la', derivEs: 'de la misma raíz que H3883; oscuridad nocturna.', derivEn: 'from the same root as H3883; properly a twist away of light.', pos: 'SUBS.M.SG.A', es: 'Noche.', en: 'Night.', rv: 'noche, noches.', kjv: 'night.' },
  H6153: { lemma: 'עֶרֶב', tr: 'erev', pron: 'é-rev', derivEs: 'de H6150 (arab); ocaso, atardecer.', derivEn: 'from H6150; dusk, evening.', pos: 'SUBS.M.SG.A', es: 'Tarde, anochecer.', en: 'Evening, dusk.', rv: 'tarde, atardecer, noche.', kjv: 'evening, dusk.' },
  H1242: { lemma: 'בֹּקֶר', tr: 'boqer', pron: 'bó-ker', derivEs: 'de H1239 (baqar); amanecer, alborada.', derivEn: 'from H1239; properly dawn, morning.', pos: 'SUBS.M.SG.A', es: 'Mañana, amanecer.', en: 'Morning, dawn.', rv: 'mañana, amanecer.', kjv: 'morning, dawn.' },
  H259: { lemma: 'אֶחָד', tr: 'echad', pron: 'e-jád', derivEs: 'numeral de H258 (achad); unido, uno.', derivEn: 'numeral from H258; properly united, one.', pos: 'ADJ.M.SG.A', es: 'Uno, primero, único.', en: 'One, first, united.', rv: 'un, uno, una, primero, único.', kjv: 'one, first, alone.' },
  H4210: { lemma: 'מִזְמוֹר', tr: 'mizmor', pron: 'miz-mór', derivEs: 'de H2167 (zamar); poema instrumental.', derivEn: 'from H2167; instrumental music, psalm.', pos: 'SUBS.M.SG.A', es: 'Salmo, cántico con acompañamiento musical.', en: 'Psalm, song sung with instruments.', rv: 'Salmo, cántico.', kjv: 'psalm, song.' },
  H1732: { lemma: 'דָּוִד', tr: 'Dawid', pron: 'da-víd', derivEs: 'de la misma raíz que H1730 (dod); amado.', derivEn: 'from the same as H1730; loving, beloved.', pos: 'NOMP', es: 'David (lit. amado).', en: 'David (lit. beloved).', rv: 'David.', kjv: 'David.' },
  H3068: { lemma: 'יְהוָה', tr: 'YHWH', pron: 'Ya-wé / A-do-nái', derivEs: 'de H1961 (hayah); el Existente o Eterno.', derivEn: 'from H1961; the Self-Existent or Eternal.', pos: 'NOMP', es: 'El Señor, nombre del pacto de Dios (Tetragrámaton).', en: 'The LORD, covenant name of God (Tetragrammaton).', rv: 'Jehová, Señor.', kjv: 'LORD, Jehovah.' },
  H7462: { lemma: 'רָעָה', tr: 'raah', pron: 'ra-á', derivEs: 'raíz prim.; apacentar, pastorear.', derivEn: 'primitive root; to tend a flock, shepherd.', pos: 'VERBO.QAL.PART.M.SG', es: 'Pastorear; pastor que guía, alimenta y protege.', en: 'To shepherd, tend; shepherd who guides and feeds.', rv: 'pastor, apacentar, pastorear.', kjv: 'shepherd, feed, pasture.' },
  H3808: { lemma: 'לֹא', tr: 'lo', pron: 'lo', derivEs: 'partícula primitiva de negación.', derivEn: 'primitive particle of negation.', pos: 'NEG', es: 'No (negación absoluta).', en: 'Not, no.', rv: 'no, nada, ninguno.', kjv: 'not, no, never.' },
  H2637: { lemma: 'חָסֵר', tr: 'chaser', pron: 'ja-sér', derivEs: 'raíz prim.; faltar, carecer.', derivEn: 'primitive root; to lack, need.', pos: 'VERBO.QAL.IMPF.P1.SG', es: 'Faltar, carecer, tener necesidad.', en: 'To lack, want, be in need.', rv: 'faltar, carecer, menguar.', kjv: 'lack, want, decrease.' },
  H4999: { lemma: 'נָוָה', tr: 'navah', pron: 'na-vá', derivEs: 'de H5115 (navah); morada o prado.', derivEn: 'from H5115; home, pasture, meadow.', pos: 'SUBS.F.PL.C', es: 'Prado, lugar de pastos verdes.', en: 'Pasture, meadow, dwelling place.', rv: 'lugares de pastos, prados, morada.', kjv: 'pasture, meadow, habitation.' },
  H1877: { lemma: 'דֶּשֶׁא', tr: 'deshe', pron: 'dé-she', derivEs: 'de H1876 (dasha); brote nuevo, hierba tierna.', derivEn: 'from H1876; sprout, tender green grass.', pos: 'SUBS.M.SG.A', es: 'Hierba fresca, pastos tiernos.', en: 'Fresh grass, green pasture.', rv: 'delicados pastos, hierba verde.', kjv: 'tender grass, green pastures.' },
  H7257: { lemma: 'רָבַץ', tr: 'rabats', pron: 'ra-váts', derivEs: 'raíz prim.; recostarse, descansar.', derivEn: 'primitive root; to stretch out, lie down.', pos: 'VERBO.HIF.IMPF.P3.M.SG', es: 'Hacer descansar, recostar en reposo.', en: 'To make lie down, rest peacefully.', rv: 'descansar, recostar, echarse.', kjv: 'lie down, rest.' },
  H4496: { lemma: 'מְנוּחָה', tr: 'menuchah', pron: 'me-nu-já', derivEs: 'de H5117 (nuach); reposo o lugar de quietud.', derivEn: 'from H5117; repose, quietness.', pos: 'SUBS.F.PL.A', es: 'Reposo, aguas tranquilas, quietud.', en: 'Rest, quietness, still waters.', rv: 'reposo, descanso, quietud.', kjv: 'rest, still, quiet.' },
  H5095: { lemma: 'נָהַל', tr: 'nahal', pron: 'na-jál', derivEs: 'raíz prim.; conducir con suavidad a un abrevadero.', derivEn: 'primitive root; to lead gently to a watering place.', pos: 'VERBO.PIEL.IMPF.P3.M.SG', es: 'Conducir suavemente, guiar con cuidado.', en: 'To lead gently, guide with care.', rv: 'pastoreará, guiar, conducir.', kjv: 'lead gently, guide.' },
  H5315: { lemma: 'נֶפֶשׁ', tr: 'nefesh', pron: 'né-fesh', derivEs: 'de H5314 (nafash); ser que respira, alma.', derivEn: 'from H5314; properly a breathing creature, soul.', pos: 'SUBS.F.SG.C', es: 'Alma, vida, ser interior.', en: 'Soul, life, inner being.', rv: 'alma, vida, persona, ser.', kjv: 'soul, life, self.' },
  H7725: { lemma: 'שׁוּב', tr: 'shuv', pron: 'shuv', derivEs: 'raíz prim.; volverse, regresar, restaurar.', derivEn: 'primitive root; to turn back, restore.', pos: 'VERBO.POLEL.IMPF.P3.M.SG', es: 'Restaurar, confortar, hacer volver.', en: 'To restore, refresh, bring back.', rv: 'confortará, volver, restaurar.', kjv: 'restore, return, turn back.' },
  H5148: { lemma: 'נָחָה', tr: 'nachah', pron: 'na-já', derivEs: 'raíz prim.; guiar, conducir.', derivEn: 'primitive root; to guide, lead.', pos: 'VERBO.HIF.IMPF.P3.M.SG', es: 'Guiar por el camino correcto.', en: 'To lead, guide along a path.', rv: 'guiará, conducir, llevar.', kjv: 'lead, guide.' },
  H4570: { lemma: 'מַעְגָּל', tr: 'magal', pron: 'ma-gál', derivEs: 'de lo mismo que H5696; huella o senda.', derivEn: 'from the same as H5696; a track, path.', pos: 'SUBS.M.PL.C', es: 'Sendas, caminos trazados.', en: 'Paths, tracks.', rv: 'sendas, caminos, veredas.', kjv: 'paths, tracks, ways.' },
  H6664: { lemma: 'צֶדֶק', tr: 'tsedeq', pron: 'tsé-dek', derivEs: 'de H6663 (tsadaq); lo recto, justicia.', derivEn: 'from H6663; the right, righteousness.', pos: 'SUBS.M.SG.A', es: 'Justicia, rectitud, fidelidad.', en: 'Righteousness, justice.', rv: 'justicia, rectitud, justo.', kjv: 'righteousness, justice.' },
  H4616: { lemma: 'לְמַעַן', tr: 'lemaan', pron: 'le-má-an', derivEs: 'de H6030 (anah); con el propósito de.', derivEn: 'from H6030; properly heed, for the sake of.', pos: 'PREP', es: 'Por amor de, a causa de.', en: 'For the sake of.', rv: 'por amor de, a fin de, para.', kjv: 'for the sake of, because of.' },
  H8034: { lemma: 'שֵׁם', tr: 'shem', pron: 'shem', derivEs: 'palabra prim.; apelativo, nombre, carácter.', derivEn: 'primitive word; an appellation, honor, character.', pos: 'SUBS.M.SG.C', es: 'Nombre, carácter, reputación.', en: 'Name, character, renown.', rv: 'nombre, fama, reputación.', kjv: 'name, renown.' },
  H1571: { lemma: 'גַּם', tr: 'gam', pron: 'gam', derivEs: 'por contracción de raíz que significa reunir; también.', derivEn: 'adverb of addition; also, even.', pos: 'ADV', es: 'Aunque, también, aun.', en: 'Even, also, though.', rv: 'aunque, también, aun.', kjv: 'even, also, yea.' },
  H1980: { lemma: 'הָלַךְ', tr: 'halak', pron: 'ha-láj', derivEs: 'raíz prim.; caminar, andar.', derivEn: 'primitive root; to go, walk.', pos: 'VERBO.QAL.IMPF.P1.SG', es: 'Andar, caminar, vivir.', en: 'To walk, go, live.', rv: 'ande, andar, caminar, ir.', kjv: 'walk, go, follow.' },
  H1516: { lemma: 'גַּיְא', tr: 'gay', pron: 'gay', derivEs: 'probablemente de raíz no usada; hondonada, valle.', derivEn: 'probably from an unused root; a gorge, valley.', pos: 'SUBS.U.SG.C', es: 'Valle profundo, quebrada.', en: 'Valley, ravine.', rv: 'valle, quebrada.', kjv: 'valley, ravine.' },
  H6757: { lemma: 'צַלְמָוֶת', tr: 'tsalmavet', pron: 'tsal-má-vet', derivEs: 'de H6738 (tsel) y H4194 (mavet); sombra de muerte.', derivEn: 'from H6738 and H4194; shade of death.', pos: 'SUBS.M.SG.A', es: 'Sombra de muerte, densa oscuridad.', en: 'Shadow of death, deep darkness.', rv: 'sombra de muerte, tinieblas.', kjv: 'shadow of death, deep darkness.' },
  H3372: { lemma: 'יָרֵא', tr: 'yare', pron: 'ya-ré', derivEs: 'raíz prim.; temer, reverenciar.', derivEn: 'primitive root; to fear, revere.', pos: 'VERBO.QAL.IMPF.P1.SG', es: 'Temer, tener miedo.', en: 'To fear, be afraid.', rv: 'temeré, temer, reverenciar.', kjv: 'fear, be afraid, revere.' },
  H7451: { lemma: 'רַע', tr: 'ra', pron: 'ra', derivEs: 'de H7489 (raa); malo, adversidad.', derivEn: 'from H7489; bad, evil, adversity.', pos: 'SUBS.M.SG.A', es: 'Mal, adversidad, daño.', en: 'Evil, harm, calamity.', rv: 'mal, maldad, daño, calamidad.', kjv: 'evil, harm, adversity.' },
  H859: { lemma: 'אַתָּה', tr: 'attah', pron: 'a-tá', derivEs: 'pronombre primitivo de 2.ª persona.', derivEn: 'primitive pronoun of 2nd person.', pos: 'PRON', es: 'Tú (2.ª pers. masc. sing.).', en: 'You (2nd pers. masc. sg.).', rv: 'tú, ti, contigo.', kjv: 'thou, you.' },
  H5973: { lemma: 'עִם', tr: 'im', pron: 'im', derivEs: 'de H6004 (amam); en compañía de.', derivEn: 'from H6004; adverbially or prepos., with.', pos: 'PREP', es: 'Con, junto a.', en: 'With.', rv: 'con, conmigo, junto a.', kjv: 'with, together with.' },
  H7626: { lemma: 'שֵׁבֶט', tr: 'shevet', pron: 'shé-vet', derivEs: 'de raíz no usada que significa ramificarse; vara o cetro.', derivEn: 'from an unused root meaning to branch off; a rod, staff, tribe.', pos: 'SUBS.M.SG.C', es: 'Vara de pastor (defensa y autoridad).', en: 'Rod (protection and authority).', rv: 'vara, cetro, tribu.', kjv: 'rod, scepter, tribe.' },
  H4938: { lemma: 'מִשְׁעֶנֶת', tr: 'mishenet', pron: 'mish-é-net', derivEs: 'de H8172 (shaan); apoyo, bastón.', derivEn: 'from H8172; support, staff.', pos: 'SUBS.F.SG.C', es: 'Cayado, bastón de apoyo.', en: 'Staff, support.', rv: 'cayado, bordón, apoyo.', kjv: 'staff, support.' },
  H1992: { lemma: 'הֵם', tr: 'hem', pron: 'jem', derivEs: 'pronombre primitivo de 3.ª persona plural.', derivEn: 'primitive pronoun of 3rd person plural.', pos: 'PRON', es: 'Ellos, ellas.', en: 'They.', rv: 'ellos, ellas.', kjv: 'they, them.' },
  H5162: { lemma: 'נָחַם', tr: 'nacham', pron: 'na-jám', derivEs: 'raíz prim.; suspirar, consolar, compadecerse.', derivEn: 'primitive root; to sigh, comfort, console.', pos: 'VERBO.PIEL.IMPF.P3.M.PL', es: 'Confortar, consolar, dar ánimo.', en: 'To comfort, console.', rv: 'consolar, infundir aliento, confortar.', kjv: 'comfort, console.' },

  // === GRIEGO KOINÉ (Nuevo Testamento — SBLGNT / NA28) ===
  G1: { lemma: 'Α', tr: 'alfa', pron: 'ál-fa', derivEs: 'primera letra del alfabeto griego (fig. el primero).', derivEn: 'first letter of the Greek alphabet (fig. the first).', pos: 'N-LI', es: 'Alfa; símbolo del principio eterno y supremacía de Cristo (Ap. 1:8).', en: 'Alpha; symbol of the eternal beginning and supremacy of Christ (Rev. 1:8).', rv: 'Alfa.', kjv: 'Alpha.' },
  G1722: { lemma: 'ἐν', tr: 'en', pron: 'en', derivEs: 'preposición primaria que denota posición fija.', derivEn: 'primary preposition denoting fixed position.', pos: 'PREP', es: 'En, dentro de, con.', en: 'In, within, among.', rv: 'en, dentro de, con, por.', kjv: 'in, by, with, among.' },
  G746: { lemma: 'ἀρχή', tr: 'archē', pron: 'ar-jé', derivEs: 'de G756 (archomai); comienzo, origen.', derivEn: 'from G756; commencement, origin.', pos: 'N-DSF', es: 'Principio, origen, comienzo.', en: 'Beginning, origin, first.', rv: 'principio, comienzo, potestad, gobierno.', kjv: 'beginning, origin, rule.' },
  G1510: { lemma: 'εἰμί', tr: 'eimi', pron: 'ei-mí', derivEs: 'primera persona singular presente indicativo; raíz prim.', derivEn: 'first person singular present indicative; primitive root.', pos: 'V-IAI-3S', es: 'Ser, existir, estar.', en: 'To be, exist.', rv: 'era, es, ser, estar, existir.', kjv: 'be, am, was, exist.' },
  G3588: { lemma: 'ὁ, ἡ, τό', tr: 'ho / hē / to', pron: 'jo / je / to', derivEs: 'artículo definido en sus tres géneros.', derivEn: 'definite article in all three genders.', pos: 'T-NSM', es: 'El, la, lo (artículo definido griego).', en: 'The (Greek definite article).', rv: 'el, la, lo, los, las.', kjv: 'the.' },
  G3056: { lemma: 'λόγος', tr: 'logos', pron: 'ló-gos', derivEs: 'de G3004 (lego); dicho, pensamiento expresado, Verbo.', derivEn: 'from G3004; something said, divine expression, Word.', pos: 'N-NSM', es: 'Palabra, Verbo, razón eterna, mensaje.', en: 'Word, Logos, message, divine reason.', rv: 'Verbo, palabra, discurso, mensaje.', kjv: 'Word, word, saying, message.' },
  G2532: { lemma: 'καί', tr: 'kai', pron: 'kai', derivEs: 'conjunción primaria copulativa o enfática.', derivEn: 'apparently a primary particle with copulative force.', pos: 'CONJ', es: 'Y, también, incluso.', en: 'And, also, even.', rv: 'y, también, aun, pero.', kjv: 'and, also, even.' },
  G4314: { lemma: 'πρός', tr: 'pros', pron: 'pros', derivEs: 'preposición de dirección; hacia, junto a.', derivEn: 'preposition of direction; toward, with.', pos: 'PREP', es: 'Junto a, cara a cara con, hacia.', en: 'With, toward, face to face with.', rv: 'con, hacia, a, para.', kjv: 'with, to, toward, unto.' },
  G2316: { lemma: 'θεός', tr: 'theos', pron: 'the-ós', derivEs: 'de afinidad incierta; deidad, el Dios supremo.', derivEn: 'of uncertain affinity; a deity, the supreme God.', pos: 'N-NSM', es: 'Dios.', en: 'God.', rv: 'Dios, divino.', kjv: 'God.' },
  G3778: { lemma: 'οὗτος', tr: 'houtos', pron: 'jú-tos', derivEs: 'de G3588 y G846; pronombre demostrativo.', derivEn: 'from G3588 and G846; demonstrative pronoun.', pos: 'D-NSM', es: 'Este, esta, esto.', en: 'This, he, she.', rv: 'este, esta, esto, aquel.', kjv: 'this, he, she, it.' },
  G3956: { lemma: 'πᾶς', tr: 'pas', pron: 'pas', derivEs: 'incluye todas las formas de declinación; todo.', derivEn: 'apparently a primary word; all, every.', pos: 'A-NPN', es: 'Todo, toda, cada uno.', en: 'All, every, whole.', rv: 'todo, toda, todos, cada uno.', kjv: 'all, every, whole.' },
  G1223: { lemma: 'διά', tr: 'dia', pron: 'di-á', derivEs: 'preposición primaria que denota el canal o medio.', derivEn: 'primary preposition denoting the channel of an act.', pos: 'PREP', es: 'Por medio de, a través de.', en: 'Through, by means of.', rv: 'por, por medio de, a través de.', kjv: 'through, by, by means of.' },
  G846: { lemma: 'αὐτός', tr: 'autos', pron: 'au-tós', derivEs: 'del adverbio αὖ; pronombre de 3.ª persona e intensivo.', derivEn: 'from the particle au; reflexive/personal pronoun.', pos: 'P-GSM', es: 'Él, ella, mismo.', en: 'He, him, self.', rv: 'él, ella, mismo, suyo.', kjv: 'he, him, self, same.' },
  G1096: { lemma: 'γίνομαι', tr: 'ginomai', pron: 'guí-no-mai', derivEs: 'prolongación de raíz primaria (gen-); llegar a ser.', derivEn: 'prolongation of a primary verb; to come into being.', pos: 'V-2ADI-3S', es: 'Llegar a ser, ser hecho, existir.', en: 'To become, come into being, be made.', rv: 'hecho, ser hecho, acontecer, llegar a ser.', kjv: 'become, be made, come to pass.' },
  G5565: { lemma: 'χωρίς', tr: 'chōris', pron: 'jo-rís', derivEs: 'adverbio de G5561 (chora); aparte de.', derivEn: 'adverb from G5561; at a space, apart from.', pos: 'PREP', es: 'Sin, aparte de.', en: 'Without, apart from.', rv: 'sin, aparte de, fuera de.', kjv: 'without, apart from.' },
  G3761: { lemma: 'οὐδέ', tr: 'oude', pron: 'u-dé', derivEs: 'de G3756 (ou) y G1161 (de); ni siquiera.', derivEn: 'from G3756 and G1161; not even, neither.', pos: 'CONJ', es: 'Ni, tampoco.', en: 'Nor, not even.', rv: 'ni, tampoco, ni siquiera.', kjv: 'neither, nor, not even.' },
  G1520: { lemma: 'εἷς', tr: 'heis', pron: 'jeis', derivEs: 'numeral primario; uno.', derivEn: 'primary numeral; one.', pos: 'A-NSN', es: 'Uno, una sola cosa.', en: 'One.', rv: 'uno, una, único.', kjv: 'one, single.' },
  G3739: { lemma: 'ὅς', tr: 'hos', pron: 'jos', derivEs: 'pronombre relativo primario.', derivEn: 'probably a primary word; relative pronoun.', pos: 'R-NSN', es: 'Que, quien, el cual.', en: 'Who, which, that.', rv: 'que, quien, el cual, lo cual.', kjv: 'who, which, that.' },
  G2222: { lemma: 'ζωή', tr: 'zōē', pron: 'dzo-é', derivEs: 'de G2198 (zao); vida (física y espiritual).', derivEn: 'from G2198; life (literal and spiritual).', pos: 'N-NSF', es: 'Vida (física y espiritual plena).', en: 'Life (full physical and spiritual life).', rv: 'vida.', kjv: 'life.' },
  G5457: { lemma: 'φῶς', tr: 'phōs', pron: 'fos', derivEs: 'de G5337 (phao); luz, resplandor.', derivEn: 'from an obsolete phao; luminousness, light.', pos: 'N-NSN', es: 'Luz, resplandor, verdad revelada.', en: 'Light, radiance, revealed truth.', rv: 'luz, lumbrera, claridad.', kjv: 'light.' },
  G444: { lemma: 'ἄνθρωπος', tr: 'anthrōpos', pron: 'án-thro-pos', derivEs: 'de G435 (aner) y ὤψ (rostro); ser humano.', derivEn: 'from G435 and ops (face); human being.', pos: 'N-GPM', es: 'Hombre, ser humano, humanidad.', en: 'Human being, person, mankind.', rv: 'hombre, hombres, humano, persona.', kjv: 'man, mankind, person.' },
  G4653: { lemma: 'σκοτία', tr: 'skotia', pron: 'sko-tí-a', derivEs: 'de G4655 (skotos); oscuridad, tinieblas.', derivEn: 'from G4655; dimness, obscurity.', pos: 'N-DSF', es: 'Tinieblas, oscuridad.', en: 'Darkness.', rv: 'tinieblas, oscuridad.', kjv: 'darkness.' },
  G5316: { lemma: 'φαίνω', tr: 'phainō', pron: 'fái-no', derivEs: 'prolongación de raíz primitiva; hacer brillar.', derivEn: 'prolongation of a primary verb; to lighten, shine.', pos: 'V-PAI-3S', es: 'Brillar, resplandecer, iluminar.', en: 'To shine, give light.', rv: 'resplandece, alumbrar, aparecer, brillar.', kjv: 'shine, appear, give light.' },
  G3756: { lemma: 'οὐ', tr: 'ou', pron: 'u', derivEs: 'palabra primaria de negación absoluta.', derivEn: 'primary word of absolute negation.', pos: 'NEG', es: 'No.', en: 'Not, no.', rv: 'no, nunca.', kjv: 'no, not.' },
  G2638: { lemma: 'καταλαμβάνω', tr: 'katalambanō', pron: 'ka-ta-lam-bá-no', derivEs: 'de G2596 (kata) y G2983 (lambano); asir, vencer.', derivEn: 'from G2596 and G2983; to seize eagerly, overcome.', pos: 'V-2AAI-3S', es: 'Vencer, apagar, prevalecer o comprender.', en: 'To overcome, seize, comprehend.', rv: 'prevalecieron, alcanzar, comprender, apoderarse.', kjv: 'overcome, apprehend, comprehend.' },
  G3779: { lemma: 'οὕτως', tr: 'houtōs', pron: 'jú-tos', derivEs: 'adverbio de G3778 (houtos); de esta manera.', derivEn: 'adverb from G3778; in this way.', pos: 'ADV', es: 'De tal manera, así.', en: 'In this way, so, thus.', rv: 'de tal manera, así.', kjv: 'so, thus, in this manner.' },
  G1063: { lemma: 'γάρ', tr: 'gar', pron: 'gar', derivEs: 'partícula primaria de asignación causal o explicativa.', derivEn: 'primary particle; properly assigning a reason.', pos: 'CONJ', es: 'Porque, pues.', en: 'For, because.', rv: 'porque, pues.', kjv: 'for, because.' },
  G25: { lemma: 'ἀγαπάω', tr: 'agapaō', pron: 'a-ga-pá-o', derivEs: 'quizá de ἄγαν (mucho); amar en sentido social o moral.', derivEn: 'perhaps from agan (much); to love in a moral/sacrificial sense.', pos: 'V-AAI-3S', es: 'Amar con amor abnegado y decidido (ágape).', en: 'To love unconditionally, sacrificially (agape).', rv: 'amó, amar, amado.', kjv: 'love, beloved.' },
  G2889: { lemma: 'κόσμος', tr: 'kosmos', pron: 'kós-mos', derivEs: 'probablemente de la base de G2865; arreglo ordenado, mundo.', derivEn: 'probably from G2865; orderly arrangement, the world.', pos: 'N-ASM', es: 'Mundo, orden creado, humanidad.', en: 'World, created order, humanity.', rv: 'mundo, atavío, universo.', kjv: 'world, adorning.' },
  G5620: { lemma: 'ὥστε', tr: 'hōste', pron: 'jós-te', derivEs: 'de G5613 (hos) y G5037 (te); de modo que.', derivEn: 'from G5613 and G5037; so that, therefore.', pos: 'CONJ', es: 'De modo que, tanto que.', en: 'So that, therefore.', rv: 'que, de modo que, así que.', kjv: 'so that, therefore.' },
  G5207: { lemma: 'υἱός', tr: 'huios', pron: 'jui-ós', derivEs: 'palabra primaria; hijo (lit. o fig.).', derivEn: 'apparently a primary word; a son.', pos: 'N-ASM', es: 'Hijo.', en: 'Son.', rv: 'Hijo, hijo.', kjv: 'Son, son.' },
  G3439: { lemma: 'μονογενής', tr: 'monogenēs', pron: 'mo-no-gue-nés', derivEs: 'de G3441 (monos) y G1096 (ginomai); único nacido.', derivEn: 'from G3441 and G1096; only-born, one and only.', pos: 'A-ASM', es: 'Unigénito, único en su género.', en: 'Only begotten, one and only.', rv: 'unigénito, único.', kjv: 'only begotten, one and only.' },
  G1325: { lemma: 'δίδωμι', tr: 'didōmi', pron: 'dí-do-mi', derivEs: 'forma prolongada de un verbo primario; dar.', derivEn: 'prolonged form of a primary verb; to give.', pos: 'V-AAI-3S', es: 'Dar, entregar, conceder.', en: 'To give, grant.', rv: 'dio, ha dado, dar, entregar.', kjv: 'give, grant, deliver.' },
  G2443: { lemma: 'ἵνα', tr: 'hina', pron: 'jí-na', derivEs: 'probablemente del mismo origen que G3739; a fin de que.', derivEn: 'probably from the same as G3739; in order that.', pos: 'CONJ', es: 'Para que, a fin de que.', en: 'So that, in order that.', rv: 'para que, a fin de que, que.', kjv: 'that, so that, in order that.' },
  G4100: { lemma: 'πιστεύω', tr: 'pisteuō', pron: 'pis-teú-o', derivEs: 'de G4102 (pistis); tener fe, confiar en.', derivEn: 'from G4102; to have faith, entrust.', pos: 'V-PAP-NSM', es: 'Creer, confiar plenamente, tener fe.', en: 'To believe, trust, have faith.', rv: 'cree, creer, confiar, creyente.', kjv: 'believe, trust, commit.' },
  G1519: { lemma: 'εἰς', tr: 'eis', pron: 'eis', derivEs: 'preposición primaria; hacia adentro, en.', derivEn: 'primary preposition; to or into.', pos: 'PREP', es: 'En, hacia, con destino a.', en: 'Into, toward, unto.', rv: 'en, a, hacia, para.', kjv: 'into, unto, to, in.' },
  G3361: { lemma: 'μή', tr: 'mē', pron: 'me', derivEs: 'partícula primaria de negación calificada.', derivEn: 'primary particle of qualified negation.', pos: 'NEG', es: 'No (negación en subjuntivo/imperativo).', en: 'Not (used with subjunctive/imperative).', rv: 'no, ni, nunca.', kjv: 'not, lest, never.' },
  G622: { lemma: 'ἀπόλλυμι', tr: 'apollymi', pron: 'a-pól-lu-mi', derivEs: 'de G575 (apo) y ὄλλυμι (destruir).', derivEn: 'from G575 and base of olethros; to destroy fully.', pos: 'V-2AMS-3S', es: 'Perecer, perderse, ser destruido.', en: 'To perish, be lost, be destroyed.', rv: 'se pierda, perecer, perder, destruir.', kjv: 'perish, lose, destroy.' },
  G235: { lemma: 'ἀλλά', tr: 'alla', pron: 'a-lá', derivEs: 'neutro plural de G243 (allos); pero, sino.', derivEn: 'neuter plural of G243; properly other things, i.e. contrariwise.', pos: 'CONJ', es: 'Sino, mas, antes bien.', en: 'But, rather.', rv: 'mas, sino, pero, antes bien.', kjv: 'but, rather.' },
  G2192: { lemma: 'ἔχω', tr: 'echō', pron: 'é-jo', derivEs: 'verbo primario; sostener, poseer.', derivEn: 'primary verb; to hold, possess.', pos: 'V-PAS-3S', es: 'Tener, poseer.', en: 'To have, hold, possess.', rv: 'tenga, tener, poseer, guardar.', kjv: 'have, hold, possess.' },
  G166: { lemma: 'αἰώνιος', tr: 'aiōnios', pron: 'ai-ó-nios', derivEs: 'de G165 (aion); perpetuo, eterno.', derivEn: 'from G165; perpetual, eternal.', pos: 'A-ASF', es: 'Eterno, perdurable, sin fin.', en: 'Eternal, everlasting.', rv: 'eterna, eterno, sempiterno.', kjv: 'eternal, everlasting.' },
  G649: { lemma: 'ἀποστέλλω', tr: 'apostellō', pron: 'a-pos-té-lo', derivEs: 'de G575 (apo) y G4724 (stello); enviar con autoridad.', derivEn: 'from G575 and G4724; to set apart and send out.', pos: 'V-AAI-3S', es: 'Enviar con comisión o propósito.', en: 'To send forth on a mission.', rv: 'envió, enviar, despachar.', kjv: 'send, send forth.' },
  G2919: { lemma: 'κρίνω', tr: 'krinō', pron: 'krí-no', derivEs: 'verbo primario; distinguir, juzgar.', derivEn: 'primary verb; properly to distinguish, decide, judge.', pos: 'V-PAS-3S', es: 'Juzgar, condenar.', en: 'To judge, condemn.', rv: 'condenar, juzgar, decidir.', kjv: 'judge, condemn, decide.' },
  G4982: { lemma: 'σῴζω', tr: 'sōzō', pron: 'só-dzo', derivEs: 'de un primario σῶς (sano, salvo); librar, rescatar.', derivEn: 'from a primary sos (safe); to save, heal, preserve.', pos: 'V-APS-3S', es: 'Salvar, librar, restaurar.', en: 'To save, rescue, make whole.', rv: 'sea salvo, salvar, sanar, librar.', kjv: 'save, heal, make whole.' },
  G2784: { lemma: 'κηρύσσω', tr: 'kēryssō', pron: 'ke-rús-so', derivEs: 'de G2783 (kēryx, heraldo — raíz del nombre Keryx); proclamar públicamente.', derivEn: 'from G2783 (kēryx, herald — root of Keryx); to herald, proclaim publicly.', pos: 'V-AAM-2S', es: 'Proclamar, predicar como heraldo (raíz de Keryx).', en: 'To proclaim, preach as a herald (root of Keryx).', rv: 'prediques, proclama, pregonar.', kjv: 'preach, proclaim, herald.' },
  G2186: { lemma: 'ἐφίστημι', tr: 'ephistēmi', pron: 'e-fís-te-mi', derivEs: 'de G1909 (epi) y G2476 (histemi); estar al lado o firme.', derivEn: 'from G1909 and G2476; to stand upon, be ready.', pos: 'V-2AAM-2S', es: 'Estar dispuesto, insistir con diligencia.', en: 'Be ready, stand by, persist.', rv: 'insta, estar presente, sobrevenir.', kjv: 'be instant, be ready, stand by.' },
  G2122: { lemma: 'εὐκαίρως', tr: 'eukairōs', pron: 'eu-kái-ros', derivEs: 'de G2121 (eukairos); en buen tiempo.', derivEn: 'adverb from G2121; opportunely, in season.', pos: 'ADV', es: 'A tiempo, en momento oportuno.', en: 'In season, at a convenient time.', rv: 'a tiempo, oportunamente.', kjv: 'in season, conveniently.' },
  G171: { lemma: 'ἀκαίρως', tr: 'akairōs', pron: 'a-kái-ros', derivEs: 'de α (neg.) y G2540 (kairos); fuera de ocasión.', derivEn: 'from alpha (neg.) and G2540; inopportunely.', pos: 'ADV', es: 'Fuera de tiempo, en momento inoportuno.', en: 'Out of season, inconveniently.', rv: 'fuera de tiempo.', kjv: 'out of season.' },
  G1651: { lemma: 'ἐλέγχω', tr: 'elenchō', pron: 'e-lén-jo', derivEs: 'de afinidad incierta; refutar, convencer, redargüir.', derivEn: 'of uncertain affinity; to confute, convict, reprove.', pos: 'V-AAM-2S', es: 'Redargüir, convencer con verdad.', en: 'To reprove, correct, convict.', rv: 'redarguye, convencer, reprender.', kjv: 'reprove, rebuke, convict.' },
  G2008: { lemma: 'ἐπιτιμάω', tr: 'epitimaō', pron: 'e-pi-ti-má-o', derivEs: 'de G1909 (epi) y G5091 (timao); amonestar o censurar.', derivEn: 'from G1909 and G5091; to tax upon, rebuke.', pos: 'V-AAM-2S', es: 'Reprender con autoridad.', en: 'To rebuke.', rv: 'reprende, amonestar.', kjv: 'rebuke, charge.' },
  G3870: { lemma: 'παρακαλέω', tr: 'parakaleō', pron: 'pa-ra-ka-lé-o', derivEs: 'de G3844 (para) y G2564 (kaleo); llamar al lado para animar.', derivEn: 'from G3844 and G2564; to call near, exhort, encourage.', pos: 'V-AAM-2S', es: 'Exhortar, animar, consolar.', en: 'To exhort, encourage, urge.', rv: 'exhorta, consolar, rogar, animar.', kjv: 'exhort, comfort, encourage.' },
  G3115: { lemma: 'μακροθυμία', tr: 'makrothymia', pron: 'ma-kro-thu-mí-a', derivEs: 'de G3116 (makrothymos); paciencia constante.', derivEn: 'from the same as G3116; longsuffering, forbearance.', pos: 'N-DSF', es: 'Paciencia, longanimidad.', en: 'Patience, longsuffering.', rv: 'paciencia, longanimidad, tolerancia.', kjv: 'longsuffering, patience.' },
  G1322: { lemma: 'διδαχή', tr: 'didachē', pron: 'di-da-jé', derivEs: 'de G1321 (didasko); instrucción, enseñanza.', derivEn: 'from G1321; instruction, doctrine.', pos: 'N-DSF', es: 'Doctrina, enseñanza.', en: 'Teaching, doctrine.', rv: 'doctrina, enseñanza.', kjv: 'doctrine, teaching.' }
};

/**
 * Decodifica etiquetas morfológicas BHS (Hebreo) y Robinson/SBLGNT (Griego)
 * a una descripción legible en Español o Inglés para el tooltip azul.
 */
export function decodeMorphology(code, uiLang = 'es') {
  const rawOrig = String(code || '').trim();
  const raw = rawOrig.toUpperCase();
  if (!raw) return '';
  const en = uiLang === 'en';

  // Códigos compuestos STEPBible / OpenScriptures separados por '/' (ej. HTd/Ncmpa)
  if (rawOrig.includes('/')) {
    return rawOrig
      .split('/')
      .filter(Boolean)
      .map((part) => decodeMorphology(part, uiLang))
      .join(' + ');
  }

  const simpleMap = {
    PREP: en ? 'Preposition' : 'Preposición',
    ART: en ? 'Definite article' : 'Artículo definido',
    CONJ: en ? 'Conjunction' : 'Conjunción',
    ADV: en ? 'Adverb' : 'Adverbio',
    NEG: en ? 'Negative particle' : 'Partícula negativa',
    PRON: en ? 'Pronoun' : 'Pronombre',
    NOMP: en ? 'Proper noun' : 'Nombre propio'
  };
  if (simpleMap[raw]) return simpleMap[raw];

  // Códigos OpenScriptures / STEPBible Hebreo/Arameo (con o sin prefijo H/A, ej. HNcmpa, Ncfsa, Vqw3ms, Aomsa, Sd, Rd, R, C, Td)
  const hebSimpleTokens = {
    C: en ? 'Conjunction' : 'Conjunción',
    c: en ? 'Consecutive conj.' : 'Conj. consecutiva',
    R: en ? 'Preposition' : 'Preposición',
    Rd: en ? 'Preposition + article' : 'Preposición + artículo',
    Td: en ? 'Definite article' : 'Artículo definido',
    Ti: en ? 'Interrogative' : 'Partícula interrogativa',
    Tr: en ? 'Relative particle' : 'Partícula relativa',
    To: en ? 'Direct object marker' : 'Marcador de objeto directo',
    Tn: en ? 'Negative particle' : 'Partícula negativa',
    Tm: en ? 'Affirmative particle' : 'Partícula afirmativa',
    Te: en ? 'Exhortation particle' : 'Partícula exhortativa',
    Tj: en ? 'Interjection' : 'Interjección',
    D: en ? 'Adverb' : 'Adverbio',
    Sd: en ? 'Directional suffix' : 'Sufijo direccional',
    Sh: en ? 'Paragogic he' : 'He paragógica',
    Sn: en ? 'Paragogic nun' : 'Nun paragógica',
    Sp: en ? 'Pronominal suffix' : 'Sufijo pronominal'
  };
  const isPrefixedHeb = /^[HA][A-Z]/.test(rawOrig) && !rawOrig.includes('-') && !rawOrig.includes('.');
  const isBareHeb =
    !isPrefixedHeb &&
    !rawOrig.includes('-') &&
    !rawOrig.includes('.') &&
    (Object.prototype.hasOwnProperty.call(hebSimpleTokens, rawOrig) ||
      /^(?:N[cgp][mfbsc][spd][acd]?|Np[lmg]?|V[qNpPhHtoOeA][pqwijvrsac][123]?[mfbsc]?[spd]?|A[acgo][mfbsc][spd][acd]?|P[pdri][123]?[mfbsc]?[spd]?|S[pdhn][123]?[mfbsc]?[spd]?)$/.test(rawOrig));

  if (isPrefixedHeb || isBareHeb) {
    const langTag = isPrefixedHeb && rawOrig[0] === 'A' ? (en ? 'Aramaic' : 'Arameo') : '';
    const body = isPrefixedHeb ? rawOrig.slice(1) : rawOrig;
    if (hebSimpleTokens[body]) {
      return langTag ? `${langTag} · ${hebSimpleTokens[body]}` : hebSimpleTokens[body];
    }
    const gMap = { m: 'Masc.', f: 'Fem.', b: en ? 'Both' : 'Común', c: en ? 'Common' : 'Común' };
    const nMap = { s: 'Sg.', p: 'Pl.', d: 'Dual' };
    const stMap = { a: en ? 'Absolute' : 'Absoluto', c: en ? 'Construct' : 'Constructo', d: en ? 'Determined' : 'Determinado' };

    if (body[0] === 'N' && body.length >= 2) {
      const sub = body[1] === 'p' ? (en ? 'Proper noun' : 'Nombre propio') : body[1] === 'g' ? (en ? 'Gentilic noun' : 'Gentilicio') : en ? 'Noun' : 'Sustantivo';
      const out = langTag ? [langTag, sub] : [sub];
      if (body[1] === 'p' && body[2] && !gMap[body[2]]) {
        const npSub = { l: en ? 'Location' : 'Lugar', m: en ? 'Person' : 'Persona', g: en ? 'People' : 'Pueblo' };
        if (npSub[body[2]]) out.push(npSub[body[2]]);
      } else {
        if (body[2] && gMap[body[2]]) out.push(gMap[body[2]]);
        if (body[3] && nMap[body[3]]) out.push(nMap[body[3]]);
        if (body[4] && stMap[body[4]]) out.push(stMap[body[4]]);
      }
      return out.join(' · ');
    }
    if (body[0] === 'V' && body.length >= 3) {
      const stemMap = { q: 'Qal', N: 'Nifal', p: 'Piel', P: 'Pual', h: 'Hifil', H: 'Hofal', t: 'Hitpael', o: 'Polel', O: 'Polal', e: 'Peal', A: 'Afel' };
      const conjMap = { p: en ? 'Perfect' : 'Perfecto', q: en ? 'Seq. perfect' : 'Perf. consecutivo', i: en ? 'Imperfect' : 'Imperfecto', w: 'Wayyiqtol', j: en ? 'Jussive' : 'Yusivo', v: en ? 'Imperative' : 'Imperativo', r: en ? 'Active part.' : 'Part. activo', s: en ? 'Passive part.' : 'Part. pasivo', a: en ? 'Inf. absolute' : 'Inf. absoluto', c: en ? 'Inf. construct' : 'Inf. constructo' };
      const out = langTag ? [langTag, en ? 'Verb' : 'Verbo'] : [en ? 'Verb' : 'Verbo'];
      if (stemMap[body[1]]) out.push(stemMap[body[1]]);
      if (conjMap[body[2]]) out.push(conjMap[body[2]]);
      if (body[3] && ['1', '2', '3'].includes(body[3])) out.push(en ? `${body[3]}p` : `${body[3]}.ª p.`);
      if (body[4] && gMap[body[4]]) out.push(gMap[body[4]]);
      if (body[5] && nMap[body[5]]) out.push(nMap[body[5]]);
      return out.join(' · ');
    }
    if (body[0] === 'A') {
      const out = langTag ? [langTag, en ? 'Adjective' : 'Adjetivo'] : [en ? 'Adjective' : 'Adjetivo'];
      if (body[2] && gMap[body[2]]) out.push(gMap[body[2]]);
      if (body[3] && nMap[body[3]]) out.push(nMap[body[3]]);
      if (body[4] && stMap[body[4]]) out.push(stMap[body[4]]);
      return out.join(' · ');
    }
    if (body[0] === 'P') {
      const out = langTag ? [langTag, en ? 'Pronoun' : 'Pronombre'] : [en ? 'Pronoun' : 'Pronombre'];
      if (body[2] && ['1', '2', '3'].includes(body[2])) out.push(en ? `${body[2]}p` : `${body[2]}.ª p.`);
      if (body[3] && gMap[body[3]]) out.push(gMap[body[3]]);
      if (body[4] && nMap[body[4]]) out.push(nMap[body[4]]);
      return out.join(' · ');
    }
    if (body[0] === 'S') {
      const out = langTag ? [langTag, en ? 'Suffix' : 'Sufijo'] : [en ? 'Suffix' : 'Sufijo'];
      if (body[1] === 'p' && body[2] && ['1', '2', '3'].includes(body[2])) out.push(en ? `${body[2]}p` : `${body[2]}.ª p.`);
      if (body[3] && gMap[body[3]]) out.push(gMap[body[3]]);
      if (body[4] && nMap[body[4]]) out.push(nMap[body[4]]);
      return out.join(' · ');
    }
  }

  // Etiquetas BHS con puntos: SUBS.M.PL.A | VERBO.QAL.PERF.P3.M.SG | ADJ.M.SG.A
  if (raw.includes('.')) {
    const tokenMap = {
      SUBS: en ? 'Noun' : 'Sustantivo',
      VERBO: en ? 'Verb' : 'Verbo',
      ADJ: en ? 'Adjective' : 'Adjetivo',
      QAL: 'Qal',
      PIEL: 'Piel',
      HIF: 'Hifil',
      POLEL: 'Polel',
      PERF: en ? 'Perfect' : 'Perfecto',
      IMPF: en ? 'Imperfect' : 'Imperfecto',
      WAYQ: en ? 'Wayyiqtol (narrative)' : 'Wayyiqtol (narrativo)',
      JUSS: en ? 'Jussive' : 'Yusivo',
      PART: en ? 'Participle' : 'Participio',
      M: en ? 'Masculine' : 'Masculino',
      F: en ? 'Feminine' : 'Femenino',
      U: en ? 'Common gender' : 'Género común',
      SG: en ? 'Singular' : 'Singular',
      PL: en ? 'Plural' : 'Plural',
      A: en ? 'Absolute' : 'Absoluto',
      C: en ? 'Construct' : 'Constructo',
      P1: en ? '1st person' : '1.ª persona',
      P2: en ? '2nd person' : '2.ª persona',
      P3: en ? '3rd person' : '3.ª persona'
    };
    return raw
      .split('.')
      .map((part) => tokenMap[part] || part)
      .join(' · ');
  }

  // Etiquetas Griego Koiné: V-AAI-3S | N-ASM | T-NSM | A-ASF | P-GSM
  const parts = raw.split('-');
  const posMap = {
    V: en ? 'Verb' : 'Verbo',
    N: en ? 'Noun' : 'Sustantivo',
    T: en ? 'Article' : 'Artículo',
    A: en ? 'Adjective' : 'Adjetivo',
    P: en ? 'Personal pronoun' : 'Pronombre personal',
    D: en ? 'Demonstrative pronoun' : 'Pronombre demostrativo',
    R: en ? 'Relative pronoun' : 'Pronombre relativo'
  };
  const caseMap = {
    N: en ? 'Nominative' : 'Nominativo',
    G: en ? 'Genitive' : 'Genitivo',
    D: en ? 'Dative' : 'Dativo',
    A: en ? 'Accusative' : 'Acusativo',
    V: en ? 'Vocative' : 'Vocativo'
  };
  const numMap = { S: 'Singular', P: 'Plural' };
  const genMap = {
    M: en ? 'Masculine' : 'Masculino',
    F: en ? 'Feminine' : 'Femenino',
    N: en ? 'Neuter' : 'Neutro'
  };

  if (parts[0] === 'V' && parts.length >= 2) {
    const tvm = parts[1].replace(/^\d/, '');
    const tenseMap = {
      P: en ? 'Present' : 'Presente',
      I: en ? 'Imperfect' : 'Imperfecto',
      A: en ? 'Aorist' : 'Aoristo',
      F: en ? 'Future' : 'Futuro',
      R: en ? 'Perfect' : 'Perfecto'
    };
    const voiceMap = {
      A: en ? 'Active' : 'Activa',
      M: en ? 'Middle' : 'Media',
      P: en ? 'Passive' : 'Pasiva',
      D: en ? 'Deponent' : 'Deponente'
    };
    const moodMap = {
      I: en ? 'Indicative' : 'Indicativo',
      S: en ? 'Subjunctive' : 'Subjuntivo',
      M: en ? 'Imperative' : 'Imperativo',
      P: en ? 'Participle' : 'Participio',
      N: en ? 'Infinitive' : 'Infinitivo'
    };
    const out = [posMap.V];
    if (tvm[0] && tenseMap[tvm[0]]) out.push(tenseMap[tvm[0]]);
    if (tvm[1] && voiceMap[tvm[1]]) out.push(voiceMap[tvm[1]]);
    if (tvm[2] && moodMap[tvm[2]]) out.push(moodMap[tvm[2]]);
    if (parts[2]) {
      if (parts[2].length === 2 && (parts[2][0] === '1' || parts[2][0] === '2' || parts[2][0] === '3')) {
        out.push(en ? `${parts[2][0]} pers.` : `${parts[2][0]}.ª pers.`);
        if (numMap[parts[2][1]]) out.push(numMap[parts[2][1]]);
      } else if (parts[2].length === 3) {
        if (caseMap[parts[2][0]]) out.push(caseMap[parts[2][0]]);
        if (numMap[parts[2][1]]) out.push(numMap[parts[2][1]]);
        if (genMap[parts[2][2]]) out.push(genMap[parts[2][2]]);
      }
    }
    return out.join(' · ');
  }

  if (posMap[parts[0]] && parts[1] && parts[1].length === 3) {
    const [c, n, g] = parts[1];
    return [posMap[parts[0]], caseMap[c], numMap[n], genMap[g]].filter(Boolean).join(' · ');
  }

  return raw;
}

export const INTERLINEAR_PROTOTYPE_DATASETS = [
  {
    id: 'proto-ot-he',
    type: 'interlinear',
    testament: 'OT',
    lang: 'he',
    dir: 'rtl',
    title: 'BHS / WLC (Hebreo — Prototipo)',
    books: {
      Génesis: {
        '1': {
          // Exactamente los 11 morfemas en orden RTL de BHS / LogosKLogos
          '1': [
            { w: 'בְּ', tr: 'bə', s: 'H9001', m: 'PREP', es: 'En', en: 'In' },
            { w: 'רֵאשִׁית', tr: 'rēšîṯ', s: 'H7225', m: 'SUBS.F.SG.A', es: 'principio', en: 'beginning' },
            { w: 'בָּרָא', tr: 'bārāʾ', s: 'H1254', m: 'VERBO.QAL.PERF.P3.M.SG', es: 'creó', en: 'created' },
            { w: 'אֱלֹהִים', tr: 'ʾĕlōhîm', s: 'H430', m: 'SUBS.M.PL.A', es: 'Dios', en: 'God' },
            { w: 'אֵת', tr: 'ʾēṯ', s: 'H853', m: 'PREP', es: '[marcador de objeto]', en: '[object marker]' },
            { w: 'הַ', tr: 'ha', s: 'H9006', m: 'ART', es: 'los', en: 'the' },
            { w: 'שָּׁמַיִם', tr: 'šāmayim', s: 'H8064', m: 'SUBS.M.PL.A', es: 'cielos', en: 'heavens' },
            { w: 'וְ', tr: 'wə', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'אֵת', tr: 'ʾēṯ', s: 'H853', m: 'PREP', es: '[marcador de objeto]', en: '[object marker]' },
            { w: 'הָ', tr: 'hā', s: 'H9006', m: 'ART', es: 'la', en: 'the' },
            { w: 'אָרֶץ׃', tr: 'ʾāreṣ', s: 'H776', m: 'SUBS.U.SG.A', es: 'tierra', en: 'earth' }
          ],
          '2': [
            { w: 'וְ', tr: 'wə', s: 'H9005', m: 'CONJ', es: 'Y', en: 'And' },
            { w: 'הָ', tr: 'hā', s: 'H9006', m: 'ART', es: 'la', en: 'the' },
            { w: 'אָרֶץ', tr: 'ʾāreṣ', s: 'H776', m: 'SUBS.U.SG.A', es: 'tierra', en: 'earth' },
            { w: 'הָיְתָה', tr: 'hāyəṯāh', s: 'H1961', m: 'VERBO.QAL.PERF.P3.F.SG', es: 'estaba', en: 'was' },
            { w: 'תֹהוּ', tr: 'ṯōhû', s: 'H8414', m: 'SUBS.M.SG.A', es: 'desordenada', en: 'formless' },
            { w: 'וָ', tr: 'wā', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'בֹהוּ', tr: 'ḇōhû', s: 'H922', m: 'SUBS.M.SG.A', es: 'vacía', en: 'void' },
            { w: 'וְ', tr: 'wə', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'חֹשֶׁךְ', tr: 'ḥōšeḵ', s: 'H2822', m: 'SUBS.M.SG.A', es: 'tinieblas', en: 'darkness' },
            { w: 'עַל', tr: 'ʿal', s: 'H5921', m: 'PREP', es: 'sobre', en: 'over' },
            { w: 'פְּנֵי', tr: 'pənê', s: 'H6440', m: 'SUBS.M.PL.C', es: 'faz de', en: 'face of' },
            { w: 'תְהוֹם', tr: 'ṯəhôm', s: 'H8415', m: 'SUBS.U.SG.A', es: 'abismo', en: 'deep' },
            { w: 'וְ', tr: 'wə', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'רוּחַ', tr: 'rûaḥ', s: 'H7307', m: 'SUBS.U.SG.C', es: 'Espíritu de', en: 'Spirit of' },
            { w: 'אֱלֹהִים', tr: 'ʾĕlōhîm', s: 'H430', m: 'SUBS.M.PL.A', es: 'Dios', en: 'God' },
            { w: 'מְרַחֶפֶת', tr: 'məraḥep̄eṯ', s: 'H7363', m: 'VERBO.PIEL.PART.F.SG', es: 'se movía', en: 'hovering' },
            { w: 'עַל', tr: 'ʿal', s: 'H5921', m: 'PREP', es: 'sobre', en: 'over' },
            { w: 'פְּנֵי', tr: 'pənê', s: 'H6440', m: 'SUBS.M.PL.C', es: 'faz de', en: 'face of' },
            { w: 'הַ', tr: 'ha', s: 'H9006', m: 'ART', es: 'las', en: 'the' },
            { w: 'מָּיִם׃', tr: 'māyim', s: 'H4325', m: 'SUBS.M.PL.A', es: 'aguas', en: 'waters' }
          ],
          '3': [
            { w: 'וַ', tr: 'wa', s: 'H9005', m: 'CONJ', es: 'Y', en: 'And' },
            { w: 'יֹּאמֶר', tr: 'yōʾmer', s: 'H559', m: 'VERBO.QAL.WAYQ.P3.M.SG', es: 'dijo', en: 'said' },
            { w: 'אֱלֹהִים', tr: 'ʾĕlōhîm', s: 'H430', m: 'SUBS.M.PL.A', es: 'Dios', en: 'God' },
            { w: 'יְהִי', tr: 'yəhî', s: 'H1961', m: 'VERBO.QAL.JUSS.P3.M.SG', es: 'Sea', en: 'Let there be' },
            { w: 'אוֹר', tr: 'ʾôr', s: 'H216', m: 'SUBS.M.SG.A', es: 'luz', en: 'light' },
            { w: 'וַ', tr: 'wa', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'יְהִי', tr: 'yəhî', s: 'H1961', m: 'VERBO.QAL.WAYQ.P3.M.SG', es: 'fue', en: 'there was' },
            { w: 'אוֹר׃', tr: 'ʾôr', s: 'H216', m: 'SUBS.M.SG.A', es: 'luz', en: 'light' }
          ],
          '4': [
            { w: 'וַ', tr: 'wa', s: 'H9005', m: 'CONJ', es: 'Y', en: 'And' },
            { w: 'יַּרְא', tr: 'yarʾ', s: 'H7200', m: 'VERBO.QAL.WAYQ.P3.M.SG', es: 'vio', en: 'saw' },
            { w: 'אֱלֹהִים', tr: 'ʾĕlōhîm', s: 'H430', m: 'SUBS.M.PL.A', es: 'Dios', en: 'God' },
            { w: 'אֶת', tr: 'ʾeṯ', s: 'H853', m: 'PREP', es: '[marcador de objeto]', en: '[object marker]' },
            { w: 'הָ', tr: 'hā', s: 'H9006', m: 'ART', es: 'la', en: 'the' },
            { w: 'אוֹר', tr: 'ʾôr', s: 'H216', m: 'SUBS.M.SG.A', es: 'luz', en: 'light' },
            { w: 'כִּי', tr: 'kî', s: 'H3588', m: 'CONJ', es: 'que', en: 'that' },
            { w: 'טוֹב', tr: 'ṭôḇ', s: 'H2896', m: 'ADJ.M.SG.A', es: 'buena', en: 'good' },
            { w: 'וַ', tr: 'wa', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'יַּבְדֵּל', tr: 'yaḇdēl', s: 'H914', m: 'VERBO.HIF.WAYQ.P3.M.SG', es: 'separó', en: 'separated' },
            { w: 'אֱלֹהִים', tr: 'ʾĕlōhîm', s: 'H430', m: 'SUBS.M.PL.A', es: 'Dios', en: 'God' },
            { w: 'בֵּין', tr: 'bên', s: 'H996', m: 'PREP', es: 'entre', en: 'between' },
            { w: 'הָ', tr: 'hā', s: 'H9006', m: 'ART', es: 'la', en: 'the' },
            { w: 'אוֹר', tr: 'ʾôr', s: 'H216', m: 'SUBS.M.SG.A', es: 'luz', en: 'light' },
            { w: 'וּ', tr: 'û', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'בֵין', tr: 'ḇên', s: 'H996', m: 'PREP', es: 'entre', en: 'between' },
            { w: 'הַ', tr: 'ha', s: 'H9006', m: 'ART', es: 'las', en: 'the' },
            { w: 'חֹשֶׁךְ׃', tr: 'ḥōšeḵ', s: 'H2822', m: 'SUBS.M.SG.A', es: 'tinieblas', en: 'darkness' }
          ],
          '5': [
            { w: 'וַ', tr: 'wa', s: 'H9005', m: 'CONJ', es: 'Y', en: 'And' },
            { w: 'יִּקְרָא', tr: 'yiqrāʾ', s: 'H7121', m: 'VERBO.QAL.WAYQ.P3.M.SG', es: 'llamó', en: 'called' },
            { w: 'אֱלֹהִים', tr: 'ʾĕlōhîm', s: 'H430', m: 'SUBS.M.PL.A', es: 'Dios', en: 'God' },
            { w: 'לָ', tr: 'lā', s: 'H9003', m: 'PREP', es: 'a la', en: 'to the' },
            { w: 'אוֹר', tr: 'ʾôr', s: 'H216', m: 'SUBS.M.SG.A', es: 'luz', en: 'light' },
            { w: 'יוֹם', tr: 'yôm', s: 'H3117', m: 'SUBS.M.SG.A', es: 'Día', en: 'Day' },
            { w: 'וְ', tr: 'wə', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'לַ', tr: 'la', s: 'H9003', m: 'PREP', es: 'a las', en: 'to the' },
            { w: 'חֹשֶׁךְ', tr: 'ḥōšeḵ', s: 'H2822', m: 'SUBS.M.SG.A', es: 'tinieblas', en: 'darkness' },
            { w: 'קָרָא', tr: 'qārāʾ', s: 'H7121', m: 'VERBO.QAL.PERF.P3.M.SG', es: 'llamó', en: 'called' },
            { w: 'לָיְלָה', tr: 'lāyəlāh', s: 'H3915', m: 'SUBS.M.SG.A', es: 'Noche', en: 'Night' },
            { w: 'וַ', tr: 'wa', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'יְהִי', tr: 'yəhî', s: 'H1961', m: 'VERBO.QAL.WAYQ.P3.M.SG', es: 'fue', en: 'was' },
            { w: 'עֶרֶב', tr: 'ʿereḇ', s: 'H6153', m: 'SUBS.M.SG.A', es: 'tarde', en: 'evening' },
            { w: 'וַ', tr: 'wa', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'יְהִי', tr: 'yəhî', s: 'H1961', m: 'VERBO.QAL.WAYQ.P3.M.SG', es: 'fue', en: 'was' },
            { w: 'בֹקֶר', tr: 'ḇōqer', s: 'H1242', m: 'SUBS.M.SG.A', es: 'mañana', en: 'morning' },
            { w: 'יוֹם', tr: 'yôm', s: 'H3117', m: 'SUBS.M.SG.A', es: 'día', en: 'day' },
            { w: 'אֶחָד׃', tr: 'ʾeḥāḏ', s: 'H259', m: 'ADJ.M.SG.A', es: 'uno', en: 'one' }
          ]
        }
      },
      Salmos: {
        '23': {
          '1': [
            { w: 'מִזְמוֹר', tr: 'mizmôr', s: 'H4210', m: 'SUBS.M.SG.A', es: 'Salmo', en: 'Psalm' },
            { w: 'לְ', tr: 'lə', s: 'H9003', m: 'PREP', es: 'de', en: 'of' },
            { w: 'דָוִד', tr: 'ḏāwiḏ', s: 'H1732', m: 'NOMP', es: 'David', en: 'David' },
            { w: 'יְהוָה', tr: 'YHWH', s: 'H3068', m: 'NOMP', es: 'Señor', en: 'LORD' },
            { w: 'רֹעִי', tr: 'rōʿî', s: 'H7462', m: 'VERBO.QAL.PART.M.SG', es: 'mi pastor', en: 'my shepherd' },
            { w: 'לֹא', tr: 'lōʾ', s: 'H3808', m: 'NEG', es: 'nada', en: 'not' },
            { w: 'אֶחְסָר׃', tr: 'ʾeḥsār', s: 'H2637', m: 'VERBO.QAL.IMPF.P1.SG', es: 'me faltará', en: 'I shall want' }
          ],
          '2': [
            { w: 'בִּ', tr: 'bi', s: 'H9001', m: 'PREP', es: 'En', en: 'In' },
            { w: 'נְאוֹת', tr: 'nəʾôṯ', s: 'H4999', m: 'SUBS.F.PL.C', es: 'lugares de', en: 'pastures of' },
            { w: 'דֶּשֶׁא', tr: 'dešeʾ', s: 'H1877', m: 'SUBS.M.SG.A', es: 'pastos verdes', en: 'green grass' },
            { w: 'יַרְבִּיצֵנִי', tr: 'yarbîṣēnî', s: 'H7257', m: 'VERBO.HIF.IMPF.P3.M.SG', es: 'me hará descansar', en: 'He makes me lie down' },
            { w: 'עַל', tr: 'ʿal', s: 'H5921', m: 'PREP', es: 'junto a', en: 'beside' },
            { w: 'מֵי', tr: 'mê', s: 'H4325', m: 'SUBS.M.PL.C', es: 'aguas de', en: 'waters of' },
            { w: 'מְנֻחוֹת', tr: 'mənūḥôṯ', s: 'H4496', m: 'SUBS.F.PL.A', es: 'reposo', en: 'stillness' },
            { w: 'יְנַהֲלֵנִי׃', tr: 'yənahălēnî', s: 'H5095', m: 'VERBO.PIEL.IMPF.P3.M.SG', es: 'me pastoreará', en: 'He leads me' }
          ],
          '3': [
            { w: 'נַפְשִׁי', tr: 'nap̄šî', s: 'H5315', m: 'SUBS.F.SG.C', es: 'Mi alma', en: 'My soul' },
            { w: 'יְשׁוֹבֵב', tr: 'yəšôḇēḇ', s: 'H7725', m: 'VERBO.POLEL.IMPF.P3.M.SG', es: 'confortará', en: 'He restores' },
            { w: 'יַנְחֵנִי', tr: 'yanḥēnî', s: 'H5148', m: 'VERBO.HIF.IMPF.P3.M.SG', es: 'me guiará', en: 'He guides me' },
            { w: 'בְ', tr: 'ḇə', s: 'H9001', m: 'PREP', es: 'por', en: 'in' },
            { w: 'מַעְגְּלֵי', tr: 'maʿgəlê', s: 'H4570', m: 'SUBS.M.PL.C', es: 'sendas de', en: 'paths of' },
            { w: 'צֶדֶק', tr: 'ṣeḏeq', s: 'H6664', m: 'SUBS.M.SG.A', es: 'justicia', en: 'righteousness' },
            { w: 'לְמַעַן', tr: 'ləmaʿan', s: 'H4616', m: 'PREP', es: 'por amor de', en: 'for sake of' },
            { w: 'שְׁמוֹ׃', tr: 'šəmô', s: 'H8034', m: 'SUBS.M.SG.C', es: 'su nombre', en: 'His name' }
          ],
          '4': [
            { w: 'גַּם', tr: 'gam', s: 'H1571', m: 'ADV', es: 'Aunque', en: 'Even though' },
            { w: 'כִּי', tr: 'kî', s: 'H3588', m: 'CONJ', es: 'cuando', en: 'when' },
            { w: 'אֵלֵךְ', tr: 'ʾēlēḵ', s: 'H1980', m: 'VERBO.QAL.IMPF.P1.SG', es: 'ande', en: 'I walk' },
            { w: 'בְּ', tr: 'bə', s: 'H9001', m: 'PREP', es: 'en', en: 'in' },
            { w: 'גֵיא', tr: 'ḡêʾ', s: 'H1516', m: 'SUBS.U.SG.C', es: 'valle de', en: 'valley of' },
            { w: 'צַלְמָוֶת', tr: 'ṣalmāweṯ', s: 'H6757', m: 'SUBS.M.SG.A', es: 'sombra de muerte', en: 'shadow of death' },
            { w: 'לֹא', tr: 'lōʾ', s: 'H3808', m: 'NEG', es: 'no', en: 'not' },
            { w: 'אִירָא', tr: 'ʾîrāʾ', s: 'H3372', m: 'VERBO.QAL.IMPF.P1.SG', es: 'temeré', en: 'I will fear' },
            { w: 'רָע', tr: 'rāʿ', s: 'H7451', m: 'SUBS.M.SG.A', es: 'mal', en: 'evil' },
            { w: 'כִּי', tr: 'kî', s: 'H3588', m: 'CONJ', es: 'porque', en: 'for' },
            { w: 'אַתָּה', tr: 'ʾattāh', s: 'H859', m: 'PRON', es: 'tú', en: 'You' },
            { w: 'עִמָּדִי', tr: 'ʿimmāḏî', s: 'H5973', m: 'PREP', es: 'conmigo', en: 'with me' },
            { w: 'שִׁבְטְךָ', tr: 'šiḇṭəḵā', s: 'H7626', m: 'SUBS.M.SG.C', es: 'tu vara', en: 'Your rod' },
            { w: 'וּ', tr: 'û', s: 'H9005', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'מִשְׁעַנְתֶּךָ', tr: 'mišʿanteḵā', s: 'H4938', m: 'SUBS.F.SG.C', es: 'tu cayado', en: 'Your staff' },
            { w: 'הֵמָּה', tr: 'hēmmāh', s: 'H1992', m: 'PRON', es: 'ellos', en: 'they' },
            { w: 'יְנַחֲמֻנִי׃', tr: 'yənaḥămunî', s: 'H5162', m: 'VERBO.PIEL.IMPF.P3.M.PL', es: 'me consolarán', en: 'comfort me' }
          ]
        }
      }
    }
  },
  {
    id: 'proto-nt-grc',
    type: 'interlinear',
    testament: 'NT',
    lang: 'grc',
    dir: 'ltr',
    title: 'NT Griego Koiné (SBLGNT — Prototipo)',
    books: {
      Juan: {
        '1': {
          '1': [
            { w: 'Ἐν', tr: 'En', s: 'G1722', m: 'PREP', es: 'En', en: 'In' },
            { w: 'ἀρχῇ', tr: 'archē', s: 'G746', m: 'N-DSF', es: 'principio', en: 'beginning' },
            { w: 'ἦν', tr: 'ēn', s: 'G1510', m: 'V-IAI-3S', es: 'era', en: 'was' },
            { w: 'ὁ', tr: 'ho', s: 'G3588', m: 'T-NSM', es: 'el', en: 'the' },
            { w: 'λόγος', tr: 'logos', s: 'G3056', m: 'N-NSM', es: 'Verbo', en: 'Word' },
            { w: 'καὶ', tr: 'kai', s: 'G2532', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'ὁ', tr: 'ho', s: 'G3588', m: 'T-NSM', es: 'el', en: 'the' },
            { w: 'λόγος', tr: 'logos', s: 'G3056', m: 'N-NSM', es: 'Verbo', en: 'Word' },
            { w: 'ἦν', tr: 'ēn', s: 'G1510', m: 'V-IAI-3S', es: 'era', en: 'was' },
            { w: 'πρὸς', tr: 'pros', s: 'G4314', m: 'PREP', es: 'con', en: 'with' },
            { w: 'τὸν', tr: 'ton', s: 'G3588', m: 'T-ASM', es: '[el]', en: '[the]' },
            { w: 'θεόν', tr: 'theon', s: 'G2316', m: 'N-ASM', es: 'Dios', en: 'God' },
            { w: 'καὶ', tr: 'kai', s: 'G2532', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'θεὸς', tr: 'theos', s: 'G2316', m: 'N-NSM', es: 'Dios', en: 'God' },
            { w: 'ἦν', tr: 'ēn', s: 'G1510', m: 'V-IAI-3S', es: 'era', en: 'was' },
            { w: 'ὁ', tr: 'ho', s: 'G3588', m: 'T-NSM', es: 'el', en: 'the' },
            { w: 'λόγος', tr: 'logos', s: 'G3056', m: 'N-NSM', es: 'Verbo', en: 'Word' }
          ],
          '2': [
            { w: 'οὗτος', tr: 'houtos', s: 'G3778', m: 'D-NSM', es: 'Este', en: 'He' },
            { w: 'ἦν', tr: 'ēn', s: 'G1510', m: 'V-IAI-3S', es: 'era', en: 'was' },
            { w: 'ἐν', tr: 'en', s: 'G1722', m: 'PREP', es: 'en', en: 'in' },
            { w: 'ἀρχῇ', tr: 'archē', s: 'G746', m: 'N-DSF', es: 'principio', en: 'beginning' },
            { w: 'πρὸς', tr: 'pros', s: 'G4314', m: 'PREP', es: 'con', en: 'with' },
            { w: 'τὸν', tr: 'ton', s: 'G3588', m: 'T-ASM', es: '[el]', en: '[the]' },
            { w: 'θεόν', tr: 'theon', s: 'G2316', m: 'N-ASM', es: 'Dios', en: 'God' }
          ],
          '3': [
            { w: 'πάντα', tr: 'panta', s: 'G3956', m: 'A-NPN', es: 'todas las cosas', en: 'all things' },
            { w: 'διʼ', tr: 'diʼ', s: 'G1223', m: 'PREP', es: 'por', en: 'through' },
            { w: 'αὐτοῦ', tr: 'autou', s: 'G846', m: 'P-GSM', es: 'él', en: 'Him' },
            { w: 'ἐγένετο', tr: 'egeneto', s: 'G1096', m: 'V-2ADI-3S', es: 'fueron hechas', en: 'were made' },
            { w: 'καὶ', tr: 'kai', s: 'G2532', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'χωρὶς', tr: 'chōris', s: 'G5565', m: 'PREP', es: 'sin', en: 'without' },
            { w: 'αὐτοῦ', tr: 'autou', s: 'G846', m: 'P-GSM', es: 'él', en: 'Him' },
            { w: 'ἐγένετο', tr: 'egeneto', s: 'G1096', m: 'V-2ADI-3S', es: 'fue hecho', en: 'was made' },
            { w: 'οὐδὲ', tr: 'oude', s: 'G3761', m: 'CONJ', es: 'ni', en: 'not even' },
            { w: 'ἕν', tr: 'hen', s: 'G1520', m: 'A-NSN', es: 'una cosa', en: 'one thing' }
          ],
          '4': [
            { w: 'ἐν', tr: 'en', s: 'G1722', m: 'PREP', es: 'En', en: 'In' },
            { w: 'αὐτῷ', tr: 'autō', s: 'G846', m: 'P-DSM', es: 'él', en: 'Him' },
            { w: 'ζωὴ', tr: 'zōē', s: 'G2222', m: 'N-NSF', es: 'vida', en: 'life' },
            { w: 'ἦν', tr: 'ēn', s: 'G1510', m: 'V-IAI-3S', es: 'estaba', en: 'was' },
            { w: 'καὶ', tr: 'kai', s: 'G2532', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'ἡ', tr: 'hē', s: 'G3588', m: 'T-NSF', es: 'la', en: 'the' },
            { w: 'ζωὴ', tr: 'zōē', s: 'G2222', m: 'N-NSF', es: 'vida', en: 'life' },
            { w: 'ἦν', tr: 'ēn', s: 'G1510', m: 'V-IAI-3S', es: 'era', en: 'was' },
            { w: 'τὸ', tr: 'to', s: 'G3588', m: 'T-NSN', es: 'la', en: 'the' },
            { w: 'φῶς', tr: 'phōs', s: 'G5457', m: 'N-NSN', es: 'luz', en: 'light' },
            { w: 'τῶν', tr: 'tōn', s: 'G3588', m: 'T-GPM', es: 'de los', en: 'of' },
            { w: 'ἀνθρώπων', tr: 'anthrōpōn', s: 'G444', m: 'N-GPM', es: 'hombres', en: 'men' }
          ],
          '5': [
            { w: 'καὶ', tr: 'kai', s: 'G2532', m: 'CONJ', es: 'Y', en: 'And' },
            { w: 'τὸ', tr: 'to', s: 'G3588', m: 'T-NSN', es: 'la', en: 'the' },
            { w: 'φῶς', tr: 'phōs', s: 'G5457', m: 'N-NSN', es: 'luz', en: 'light' },
            { w: 'ἐν', tr: 'en', s: 'G1722', m: 'PREP', es: 'en', en: 'in' },
            { w: 'τῇ', tr: 'tē', s: 'G3588', m: 'T-DSF', es: 'las', en: 'the' },
            { w: 'σκοτίᾳ', tr: 'skotia', s: 'G4653', m: 'N-DSF', es: 'tinieblas', en: 'darkness' },
            { w: 'φαίνει', tr: 'phainei', s: 'G5316', m: 'V-PAI-3S', es: 'resplandece', en: 'shines' },
            { w: 'καὶ', tr: 'kai', s: 'G2532', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'ἡ', tr: 'hē', s: 'G3588', m: 'T-NSF', es: 'las', en: 'the' },
            { w: 'σκοτία', tr: 'skotia', s: 'G4653', m: 'N-NSF', es: 'tinieblas', en: 'darkness' },
            { w: 'αὐτὸ', tr: 'auto', s: 'G846', m: 'P-ASN', es: 'la', en: 'it' },
            { w: 'οὐ', tr: 'ou', s: 'G3756', m: 'NEG', es: 'no', en: 'not' },
            { w: 'κατέλαβεν', tr: 'katelaben', s: 'G2638', m: 'V-2AAI-3S', es: 'prevalecieron', en: 'overcame' }
          ]
        },
        '3': {
          '16': [
            { w: 'οὕτως', tr: 'houtōs', s: 'G3779', m: 'ADV', es: 'De tal manera', en: 'For so' },
            { w: 'γὰρ', tr: 'gar', s: 'G1063', m: 'CONJ', es: 'porque', en: 'indeed' },
            { w: 'ἠγάπησεν', tr: 'ēgapēsen', s: 'G25', m: 'V-AAI-3S', es: 'amó', en: 'loved' },
            { w: 'ὁ', tr: 'ho', s: 'G3588', m: 'T-NSM', es: '[el]', en: '[the]' },
            { w: 'θεὸς', tr: 'theos', s: 'G2316', m: 'N-NSM', es: 'Dios', en: 'God' },
            { w: 'τὸν', tr: 'ton', s: 'G3588', m: 'T-ASM', es: 'al', en: 'the' },
            { w: 'κόσμον', tr: 'kosmon', s: 'G2889', m: 'N-ASM', es: 'mundo', en: 'world' },
            { w: 'ὥστε', tr: 'hōste', s: 'G5620', m: 'CONJ', es: 'que', en: 'that' },
            { w: 'τὸν', tr: 'ton', s: 'G3588', m: 'T-ASM', es: 'a su', en: 'His' },
            { w: 'υἱὸν', tr: 'huion', s: 'G5207', m: 'N-ASM', es: 'Hijo', en: 'Son' },
            { w: 'τὸν', tr: 'ton', s: 'G3588', m: 'T-ASM', es: 'el', en: 'the' },
            { w: 'μονογενῆ', tr: 'monogenē', s: 'G3439', m: 'A-ASM', es: 'unigénito', en: 'only begotten' },
            { w: 'ἔδωκεν', tr: 'edōken', s: 'G1325', m: 'V-AAI-3S', es: 'dio', en: 'He gave' },
            { w: 'ἵνα', tr: 'hina', s: 'G2443', m: 'CONJ', es: 'para que', en: 'so that' },
            { w: 'πᾶς', tr: 'pas', s: 'G3956', m: 'A-NSM', es: 'todo', en: 'everyone' },
            { w: 'ὁ', tr: 'ho', s: 'G3588', m: 'T-NSM', es: 'el que', en: 'who' },
            { w: 'πιστεύων', tr: 'pisteuōn', s: 'G4100', m: 'V-PAP-NSM', es: 'cree', en: 'believes' },
            { w: 'εἰς', tr: 'eis', s: 'G1519', m: 'PREP', es: 'en', en: 'in' },
            { w: 'αὐτὸν', tr: 'auton', s: 'G846', m: 'P-ASM', es: 'él', en: 'Him' },
            { w: 'μὴ', tr: 'mē', s: 'G3361', m: 'NEG', es: 'no', en: 'not' },
            { w: 'ἀπόληται', tr: 'apolētai', s: 'G622', m: 'V-2AMS-3S', es: 'se pierda', en: 'perish' },
            { w: 'ἀλλʼ', tr: 'allʼ', s: 'G235', m: 'CONJ', es: 'sino', en: 'but' },
            { w: 'ἔχῃ', tr: 'echē', s: 'G2192', m: 'V-PAS-3S', es: 'tenga', en: 'have' },
            { w: 'ζωὴν', tr: 'zōēn', s: 'G2222', m: 'N-ASF', es: 'vida', en: 'life' },
            { w: 'αἰώνιον', tr: 'aiōnion', s: 'G166', m: 'A-ASF', es: 'eterna', en: 'eternal' }
          ],
          '17': [
            { w: 'οὐ', tr: 'ou', s: 'G3756', m: 'NEG', es: 'No', en: 'Not' },
            { w: 'γὰρ', tr: 'gar', s: 'G1063', m: 'CONJ', es: 'porque', en: 'for' },
            { w: 'ἀπέστειλεν', tr: 'apesteilen', s: 'G649', m: 'V-AAI-3S', es: 'envió', en: 'sent' },
            { w: 'ὁ', tr: 'ho', s: 'G3588', m: 'T-NSM', es: '[el]', en: '[the]' },
            { w: 'θεὸς', tr: 'theos', s: 'G2316', m: 'N-NSM', es: 'Dios', en: 'God' },
            { w: 'τὸν', tr: 'ton', s: 'G3588', m: 'T-ASM', es: 'al', en: 'the' },
            { w: 'υἱὸν', tr: 'huion', s: 'G5207', m: 'N-ASM', es: 'Hijo', en: 'Son' },
            { w: 'εἰς', tr: 'eis', s: 'G1519', m: 'PREP', es: 'al', en: 'into' },
            { w: 'τὸν', tr: 'ton', s: 'G3588', m: 'T-ASM', es: 'el', en: 'the' },
            { w: 'κόσμον', tr: 'kosmon', s: 'G2889', m: 'N-ASM', es: 'mundo', en: 'world' },
            { w: 'ἵνα', tr: 'hina', s: 'G2443', m: 'CONJ', es: 'para', en: 'to' },
            { w: 'κρίνῃ', tr: 'krinē', s: 'G2919', m: 'V-PAS-3S', es: 'condenar', en: 'condemn' },
            { w: 'τὸν', tr: 'ton', s: 'G3588', m: 'T-ASM', es: 'al', en: 'the' },
            { w: 'κόσμον', tr: 'kosmon', s: 'G2889', m: 'N-ASM', es: 'mundo', en: 'world' },
            { w: 'ἀλλʼ', tr: 'allʼ', s: 'G235', m: 'CONJ', es: 'sino', en: 'but' },
            { w: 'ἵνα', tr: 'hina', s: 'G2443', m: 'CONJ', es: 'para que', en: 'so that' },
            { w: 'σωθῇ', tr: 'sōthē', s: 'G4982', m: 'V-APS-3S', es: 'sea salvo', en: 'be saved' },
            { w: 'ὁ', tr: 'ho', s: 'G3588', m: 'T-NSM', es: 'el', en: 'the' },
            { w: 'κόσμος', tr: 'kosmon', s: 'G2889', m: 'N-ASM', es: 'mundo', en: 'world' },
            { w: 'διʼ', tr: 'diʼ', s: 'G1223', m: 'PREP', es: 'por', en: 'through' },
            { w: 'αὐτοῦ', tr: 'autou', s: 'G846', m: 'P-GSM', es: 'él', en: 'Him' }
          ]
        }
      },
      '2 Timoteo': {
        '4': {
          '2': [
            { w: 'κήρυξον', tr: 'kēryxon', s: 'G2784', m: 'V-AAM-2S', es: 'Proclama', en: 'Preach' },
            { w: 'τὸν', tr: 'ton', s: 'G3588', m: 'T-ASM', es: 'la', en: 'the' },
            { w: 'λόγον', tr: 'logon', s: 'G3056', m: 'N-ASM', es: 'palabra', en: 'word' },
            { w: 'ἐπίστηθι', tr: 'epistēthi', s: 'G2186', m: 'V-2AAM-2S', es: 'insta', en: 'be ready' },
            { w: 'εὐκαίρως', tr: 'eukairōs', s: 'G2122', m: 'ADV', es: 'a tiempo', en: 'in season' },
            { w: 'ἀκαίρως', tr: 'akairōs', s: 'G171', m: 'ADV', es: 'fuera de tiempo', en: 'out of season' },
            { w: 'ἔλεγξον', tr: 'elenxon', s: 'G1651', m: 'V-AAM-2S', es: 'redarguye', en: 'reprove' },
            { w: 'ἐπιτίμησον', tr: 'epitimēson', s: 'G2008', m: 'V-AAM-2S', es: 'reprende', en: 'rebuke' },
            { w: 'παρακάλεσον', tr: 'parakaleson', s: 'G3870', m: 'V-AAM-2S', es: 'exhorta', en: 'exhort' },
            { w: 'ἐν', tr: 'en', s: 'G1722', m: 'PREP', es: 'con', en: 'with' },
            { w: 'πάσῃ', tr: 'pasē', s: 'G3956', m: 'A-DSF', es: 'toda', en: 'all' },
            { w: 'μακροθυμίᾳ', tr: 'makrothymia', s: 'G3115', m: 'N-DSF', es: 'paciencia', en: 'patience' },
            { w: 'καὶ', tr: 'kai', s: 'G2532', m: 'CONJ', es: 'y', en: 'and' },
            { w: 'διδαχῇ', tr: 'didachē', s: 'G1322', m: 'N-DSF', es: 'doctrina', en: 'teaching' }
          ]
        }
      }
    }
  }
];
