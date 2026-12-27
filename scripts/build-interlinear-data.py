#!/usr/bin/env python3
"""
Descarga y procesa datos oficiales abiertos para Keryx:
  - STEPBible-Data (CC BY 4.0): TAHOT, TAGNT, TBESH, TBESG
  - Open Scriptures Strong's Dictionaries (CC BY-SA 3.0)
  - Reina-Valera 1865 Strong's Concordance (CC0-1.0)
  - Berea Research concordant Spanish headwords (MIT — solo es_concordant + woordsoort)

Genera archivos JSON compactos para carga bajo demanda:
  - src-tauri/resources/interlinear/manifest.json (v2)
  - src-tauri/resources/interlinear/ot-01-genesis.json .. ot-39-malaquias.json
  - src-tauri/resources/interlinear/nt-40-mateo.json .. nt-66-apocalipsis.json
  - src-tauri/resources/interlinear/strong-H.json
  - src-tauri/resources/interlinear/strong-G.json
  - src-tauri/resources/interlinear/occ-H.json
  - src-tauri/resources/interlinear/occ-G.json
  - src-tauri/resources/interlinear/ATTRIBUTION.txt

Tupla Strong v2 (11 elementos, SIN truncar):
  [lemma, tr, pos, pronEn, derivEn, defEn, kjvEn, pronEs, derivEs, defEs, rvEs]

Sin dependencias externas (solo biblioteca estándar de Python 3).
"""

from __future__ import annotations

import json
import re
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / "scripts" / ".cache-stepbible"
OUT_DIR = ROOT / "src-tauri" / "resources" / "interlinear"

RAW_BASE = "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/"

EXTRA_URLS = {
    "strongs-hebrew-dictionary.js": "https://raw.githubusercontent.com/openscriptures/strongs/master/hebrew/strongs-hebrew-dictionary.js",
    "strongs-greek-dictionary.js": "https://raw.githubusercontent.com/openscriptures/strongs/master/greek/strongs-greek-dictionary.js",
    "rv1865_strongs_mappings.tsv": "https://raw.githubusercontent.com/ohneklavier-creator/reina-valera-1865-strongs-concordancia/main/tsv/rv1865_strongs_mappings.tsv",
    "berea-es-H.json": "https://raw.githubusercontent.com/berea-research/godstruegospel/main/claude-skill/Kennis/masters/es/concordant-es-hebreeuws.json",
    "berea-es-G.json": "https://raw.githubusercontent.com/berea-research/godstruegospel/main/claude-skill/Kennis/masters/es/concordant-es-grieks.json",
}

TAHOT_FILES = [
    "Translators Amalgamated OT+NT/TAHOT Gen-Deu - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
    "Translators Amalgamated OT+NT/TAHOT Jos-Est - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
    "Translators Amalgamated OT+NT/TAHOT Job-Sng - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
    "Translators Amalgamated OT+NT/TAHOT Isa-Mal - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
]

TAGNT_FILES = [
    "Translators Amalgamated OT+NT/TAGNT Mat-Jhn - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt",
    "Translators Amalgamated OT+NT/TAGNT Act-Rev - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt",
]

LEX_FILES = {
    "H": "Lexicons/TBESH - Translators Brief lexicon of Extended Strongs for Hebrew - STEPBible.org CC BY.txt",
    "G": "Lexicons/TBESG - Translators Brief lexicon of Extended Strongs for Greek - STEPBible.org CC BY.txt",
}

OT_BOOKS = [
    ("Gen", "Génesis", "ot-01-genesis"),
    ("Exo", "Éxodo", "ot-02-exodo"),
    ("Lev", "Levítico", "ot-03-levitico"),
    ("Num", "Números", "ot-04-numeros"),
    ("Deu", "Deuteronomio", "ot-05-deuteronomio"),
    ("Jos", "Josué", "ot-06-josue"),
    ("Jdg", "Jueces", "ot-07-jueces"),
    ("Rut", "Rut", "ot-08-rut"),
    ("1Sa", "1 Samuel", "ot-09-1-samuel"),
    ("2Sa", "2 Samuel", "ot-10-2-samuel"),
    ("1Ki", "1 Reyes", "ot-11-1-reyes"),
    ("2Ki", "2 Reyes", "ot-12-2-reyes"),
    ("1Ch", "1 Crónicas", "ot-13-1-cronicas"),
    ("2Ch", "2 Crónicas", "ot-14-2-cronicas"),
    ("Ezr", "Esdras", "ot-15-esdras"),
    ("Neh", "Nehemías", "ot-16-nehemias"),
    ("Est", "Ester", "ot-17-ester"),
    ("Job", "Job", "ot-18-job"),
    ("Psa", "Salmos", "ot-19-salmos"),
    ("Pro", "Proverbios", "ot-20-proverbios"),
    ("Ecc", "Eclesiastés", "ot-21-eclesiastes"),
    ("Sng", "Cantares", "ot-22-cantares"),
    ("Isa", "Isaías", "ot-23-isaias"),
    ("Jer", "Jeremías", "ot-24-jeremias"),
    ("Lam", "Lamentaciones", "ot-25-lamentaciones"),
    ("Ezk", "Ezequiel", "ot-26-ezequiel"),
    ("Dan", "Daniel", "ot-27-daniel"),
    ("Hos", "Oseas", "ot-28-oseas"),
    ("Jol", "Joel", "ot-29-joel"),
    ("Amo", "Amós", "ot-30-amos"),
    ("Oba", "Abdías", "ot-31-abdias"),
    ("Jon", "Jonás", "ot-32-jonas"),
    ("Mic", "Miqueas", "ot-33-miqueas"),
    ("Nam", "Nahúm", "ot-34-nahum"),
    ("Hab", "Habacuc", "ot-35-habacuc"),
    ("Zep", "Sofonías", "ot-36-sofonias"),
    ("Hag", "Hageo", "ot-37-hageo"),
    ("Zec", "Zacarías", "ot-38-zacarias"),
    ("Mal", "Malaquías", "ot-39-malaquias"),
]

NT_BOOKS = [
    ("Mat", "Mateo", "nt-40-mateo"),
    ("Mrk", "Marcos", "nt-41-marcos"),
    ("Luk", "Lucas", "nt-42-lucas"),
    ("Jhn", "Juan", "nt-43-juan"),
    ("Act", "Hechos", "nt-44-hechos"),
    ("Rom", "Romanos", "nt-45-romanos"),
    ("1Co", "1 Corintios", "nt-46-1-corintios"),
    ("2Co", "2 Corintios", "nt-47-2-corintios"),
    ("Gal", "Gálatas", "nt-48-galatas"),
    ("Eph", "Efesios", "nt-49-efesios"),
    ("Php", "Filipenses", "nt-50-filipenses"),
    ("Col", "Colosenses", "nt-51-colosenses"),
    ("1Th", "1 Tesalonicenses", "nt-52-1-tesalonicenses"),
    ("2Th", "2 Tesalonicenses", "nt-53-2-tesalonicenses"),
    ("1Ti", "1 Timoteo", "nt-54-1-timoteo"),
    ("2Ti", "2 Timoteo", "nt-55-2-timoteo"),
    ("Tit", "Tito", "nt-56-tito"),
    ("Phm", "Filemón", "nt-57-filemon"),
    ("Heb", "Hebreos", "nt-58-hebreos"),
    ("Jas", "Santiago", "nt-59-santiago"),
    ("1Pe", "1 Pedro", "nt-60-1-pedro"),
    ("2Pe", "2 Pedro", "nt-61-2-pedro"),
    ("1Jn", "1 Juan", "nt-62-1-juan"),
    ("2Jn", "2 Juan", "nt-63-2-juan"),
    ("3Jn", "3 Juan", "nt-64-3-juan"),
    ("Jud", "Judas", "nt-65-judas"),
    ("Rev", "Apocalipsis", "nt-66-apocalipsis"),
]

OT_MAP = {code: (idx, name, slug) for idx, (code, name, slug) in enumerate(OT_BOOKS)}
NT_MAP = {code: (len(OT_BOOKS) + idx, name, slug) for idx, (code, name, slug) in enumerate(NT_BOOKS)}

ES_STOPWORDS = {
    "el", "la", "los", "las", "un", "una", "unos", "unas",
    "de", "del", "en", "a", "al", "y", "e", "o", "u", "que",
    "con", "por", "para", "su", "sus", "mi", "mis", "tu", "tus",
    "se", "le", "les", "lo", "nos", "me", "te", "es", "son", "era", "fue",
}

FUNC_POS_HINTS = (
    "prep", "art", "conj", "pron", "part", "neg", "hc", "hr", "ht", "t-", "p-", "d-", "r-", "c", "r",
    "preposicion", "preposición", "articulo", "artículo", "conjuncion", "conjunción", "pronombre", "particula", "partícula",
    "lw", "vn", "vw",
)

POS_ES_MAP = {
    "sustantivo": "Sustantivo",
    "sustantivo-arameo": "Sustantivo (arameo)",
    "nombre-propio": "Nombre propio",
    "nombre-propio-arameo": "Nombre propio (arameo)",
    "verbo": "Verbo",
    "verbo-arameo": "Verbo (arameo)",
    "adjetivo": "Adjetivo",
    "adverbio": "Adverbio",
    "preposicion": "Preposición",
    "conjuncion": "Conjunción",
    "conjuncion-prefijo": "Conjunción (prefijo)",
    "pronombre": "Pronombre",
    "particula": "Partícula",
    "interjeccion": "Interjección",
    "numeral": "Numeral",
    "articulo": "Artículo",
    "zn": "Sustantivo",
    "ww": "Verbo",
    "bn": "Adjetivo",
    "bw": "Adverbio",
    "vz": "Preposición",
    "vw": "Conjunción",
    "vn": "Pronombre",
    "lw": "Artículo",
    "tw": "Numeral",
    "tw-tel": "Numeral",
    "part": "Partícula",
    "prep": "Preposición",
    "conj": "Conjunción",
    "adv": "Adverbio",
    "adj": "Adjetivo",
    "neg": "Partícula negativa",
    "pron": "Pronombre",
    "art": "Artículo definido",
    "nomp": "Nombre propio",
}

# Prefijos hebreos STEPBible (H9001–H9009)
HEBREW_PREFIX_LEXICON = {
    "H9001": ["וַ", "wa", "HC", "wa", "Consecutive conjunction prefix.", "Consecutive conjunction 'and' (waw consecutive prefix).", "and", "wa", "Prefijo de conjunción consecutiva.", "Conjunción consecutiva 'y' (prefijo waw consecutivo).", "y"],
    "H9002": ["וְ", "we", "HC", "we", "Inseparable copulative conjunction prefix.", "Copulative conjunction 'and', 'but', 'then' (inseparable prefix).", "and, but, then", "ve / we", "Prefijo de conjunción copulativa inseparable.", "Conjunción copulativa 'y', 'pero', 'entonces' (prefijo inseparable).", "y, pero, entonces"],
    "H9003": ["בְּ", "be", "HR", "be", "Inseparable prepositional prefix.", "Inseparable preposition 'in', 'with', 'by'.", "in, with, by", "be", "Prefijo preposicional inseparable.", "Preposición inseparable 'en', 'con', 'por'.", "en, con, por"],
    "H9004": ["כְּ", "ke", "HR", "ke", "Inseparable comparative prefix.", "Inseparable comparative preposition 'as', 'like', 'according to'.", "as, like, according to", "ke", "Prefijo comparativo inseparable.", "Preposición inseparable comparativa 'como', 'según', 'conforme a'.", "como, según"],
    "H9005": ["לְ", "le", "HR", "le", "Inseparable prepositional prefix.", "Inseparable preposition 'to', 'for', 'of', 'toward'.", "to, for, of, toward", "le", "Prefijo preposicional inseparable.", "Preposición inseparable 'a', 'para', 'de', 'hacia'.", "a, para, de, hacia"],
    "H9006": ["מִ", "mi", "HR", "mi", "Inseparable prepositional prefix from H4480 (min).", "Inseparable preposition 'from', 'out of'.", "from, out of", "mi", "Prefijo preposicional inseparable de H4480 (min).", "Preposición inseparable 'de', 'desde'.", "de, desde"],
    "H9007": ["הֲ", "ha", "HTi", "ha", "Interrogative particle prefix.", "Interrogative particle prefix.", "whether, ?", "ha", "Prefijo de partícula interrogativa.", "Partícula interrogativa prefijada.", "¿"],
    "H9008": ["שֶׁ", "she", "HTr", "she", "Relative particle prefix.", "Relative particle prefix 'that', 'which'.", "that, which", "she", "Prefijo de partícula relativa.", "Partícula relativa prefijada 'que', 'el cual'.", "que, el cual"],
    "H9009": ["הַ", "ha", "HTd", "ha", "Prefixed definite article.", "Hebrew definite article 'the'.", "the", "ha", "Artículo definido prefijado.", "Artículo definido hebreo 'el', 'la', 'los', 'las'.", "el, la, los, las"],
}

# Overrides curados de alta frecuencia en español (mismo rigor que interlinearSamples.js)
CURATED_ES = {
    "H1": ("ab", "palabra primitiva.", "Padre en aplicación literal e inmediata, o figurada y remota.", "abuelo, antepasado, descendencia, padre, paterno, patrimonio, principal. Comparar nombres en «Abi»."),
    "H2": ("ab", "(Arameo) correspondiente a H1.", "Padre (en arameo).", "padre, padres."),
    "H430": ("e-lo-jím", "plural de H433 (eloah); usado para el Dios supremo.", "Dios; plural de majestad usado para el único Dios creador; ocasionalmente aplicado a magistrados o jueces.", "Dios, dioses, jueces."),
    "H776": ("é-rets", "de una raíz no usada que probablemente significa ser firme.", "Tierra, mundo, país, territorio o suelo.", "tierra, mundo, país, región, suelo."),
    "H853": ("et", "probablemente de H226 (ot); marcador del objeto directo definido.", "Marcador gramatical de objeto directo definido (normalmente no se traduce en español).", "[marcador de objeto directo]."),
    "H1254": ("ba-rá", "raíz primitiva; crear, dar forma.", "Crear (acción exclusiva de Dios en el AT), traer a existencia.", "creó, crear, criador, hacer."),
    "H1961": ("ha-yá", "raíz primitiva; existir, ser o llegar a ser.", "Ser, estar, llegar a ser, acontecer, suceder.", "estaba, fue, acontecer, ser, estar."),
    "H2822": ("jó-shej", "de H2821 (chashak); lo oscuro.", "Tinieblas, oscuridad.", "tinieblas, oscuridad, sombrío."),
    "H2896": ("tov", "de H2895 (tov); bueno en el sentido más amplio.", "Bueno, agradable, recto, conforme al propósito.", "bueno, buena, bien, agradable."),
    "H3068": ("Ya-wé / A-do-nái", "de H1961 (hayah); el Existente o Eterno.", "El Señor, nombre del pacto de Dios (Tetragrámaton).", "Jehová, Señor."),
    "H3117": ("yom", "de raíz no usada que significa ser caliente; día.", "Día, jornada, periodo de tiempo.", "día, días, tiempo, hoy."),
    "H3588": ("ki", "partícula primaria que indica relación causal o declarativa.", "Que, porque, pues, ciertamente.", "que, porque, pues, ciertamente."),
    "H3808": ("lo", "partícula primitiva de negación.", "No (negación absoluta).", "no, nada, ninguno."),
    "H4325": ("má-yim", "dual de un sustantivo primitivo.", "Aguas, corrientes de agua.", "agua, aguas."),
    "H5315": ("né-fesh", "de H5314 (nafash); ser que respira, alma.", "Alma, vida, ser interior.", "alma, vida, persona, ser."),
    "H5921": ("al", "lo mismo que H5920 (al), usado como preposición.", "Sobre, encima de, junto a.", "sobre, encima, en, junto a."),
    "H6440": ("pa-ním", "plural de un sustantivo no usado (paneh).", "Faz, rostro, superficie, presencia.", "faz, rostro, cara, delante, presencia."),
    "H6664": ("tsé-dek", "de H6663 (tsadaq); lo recto, justicia.", "Justicia, rectitud, fidelidad.", "justicia, rectitud, justo."),
    "H7225": ("re-shít", "de lo mismo que H7218 (rosh); primero en lugar, tiempo, orden o rango.", "Principio, comienzo, lo primero o primicia.", "principio, comienzo, primicia, primero."),
    "H7307": ("rú-aj", "de H7306 (ruach); viento, aliento, espíritu.", "Espíritu, aliento, viento.", "Espíritu, aliento, ánimo, viento."),
    "H7458": ("ra-áv", "de H7456 (raav); hambre.", "Hambre, hambruna, escasez de alimento.", "hambre, hambruna."),
    "H7965": ("sha-lóm", "de H7999 (shalam); completo, seguro, en paz.", "Paz, bienestar, plenitud, seguridad.", "paz, bien, sano, salvo, bienestar."),
    "H8034": ("shem", "palabra primitiva; apelativo, nombre, carácter.", "Nombre, carácter, reputación.", "nombre, fama, reputación."),
    "H8064": ("sha-má-yim", "dual de una raíz no usada que significa ser alto o elevado.", "Cielos, firmamento, morada celestial.", "cielos, cielo, celestial."),
    "G1": ("ál-fa", "de origen hebreo; primera letra del alfabeto griego.", "Alfa; símbolo del principio eterno y supremacía de Cristo (Ap. 1:8).", "Alfa."),
    "G25": ("a-ga-pá-o", "quizá de agan (mucho); amar en sentido social o moral.", "Amar con amor abnegado y decidido (ágape).", "amó, amar, amado."),
    "G26": ("a-gá-pe", "de G25 (agapao); amor divino o abnegado.", "Amor sacrificial, benevolente e incondicional (ágape).", "amor, ágape, caridad."),
    "G746": ("ar-jé", "de G756 (archomai); comienzo, origen.", "Principio, origen, comienzo, gobierno.", "principio, comienzo, potestad, gobierno."),
    "G1510": ("ei-mí", "primera persona singular presente indicativo; raíz primaria.", "Ser, existir, estar.", "era, es, ser, estar, existir."),
    "G1722": ("en", "preposición primaria que denota posición fija.", "En, dentro de, con, entre.", "en, dentro de, con, por."),
    "G2222": ("dzo-é", "de G2198 (zao); vida física y espiritual.", "Vida (plena vida física y espiritual).", "vida."),
    "G2316": ("the-ós", "de afinidad incierta; deidad, el Dios supremo.", "Dios; la deidad suprema.", "Dios, divino."),
    "G2424": ("i-e-sús", "de origen hebreo (H3091, Josué / Jehoshua).", "Jesús (lit. Jehová salva), el nombre de nuestro Señor; también usado para Josué y otros israelitas.", "Jesús, Josué."),
    "G2532": ("kai", "conjunción primaria copulativa o enfática.", "Y, también, incluso, aun.", "y, también, aun, pero."),
    "G2784": ("ke-rús-so", "de G2783 (kēryx, heraldo); proclamar públicamente.", "Proclamar, predicar como heraldo (raíz del nombre Keryx).", "predicar, proclamar, pregonar."),
    "G2889": ("kós-mos", "probablemente de la base de G2865; arreglo ordenado, mundo.", "Mundo, orden creado, humanidad.", "mundo, atavío, universo."),
    "G3056": ("ló-gos", "de G3004 (lego); dicho, pensamiento expresado, Verbo.", "Palabra, Verbo, razón eterna, mensaje.", "Verbo, palabra, discurso, mensaje."),
    "G3588": ("jo / je / to", "artículo definido en sus tres géneros.", "El, la, lo, los, las (artículo definido griego).", "el, la, lo, los, las."),
    "G4100": ("pis-teú-o", "de G4102 (pistis); tener fe, confiar en.", "Creer, confiar plenamente, tener fe.", "cree, creer, confiar, creyente."),
    "G4314": ("pros", "preposición de dirección; hacia, junto a.", "Junto a, cara a cara con, hacia.", "con, hacia, a, para."),
    "G4982": ("só-dzo", "de un primario sos (sano, salvo); librar, rescatar.", "Salvar, librar, sanar, restaurar.", "salvar, salvo, sanar, librar."),
    "G5207": ("jui-ós", "palabra primaria; hijo (lit. o fig.).", "Hijo.", "Hijo, hijo."),
    "G5457": ("fos", "de G5337 (phao); luz, resplandor.", "Luz, resplandor, verdad revelada.", "luz, lumbrera, claridad."),
    "G5547": ("jris-tós", "de G5548 (chrio); ungido.", "Cristo, el Ungido, el Mesías.", "Cristo, Mesías."),
}

COMMON_HEB_ES = {
    "H9001": "y", "H9002": "y", "H9003": "en", "H9004": "como",
    "H9005": "a / para", "H9006": "de", "H9007": "¿", "H9008": "que",
    "H9009": "el/la", "H853": "[obj.]", "H430": "Dios", "H3068": "Señor / YHWH",
    "H776": "tierra", "H8064": "cielos", "H3808": "no", "H3588": "que/porque",
    "H5921": "sobre", "H413": "a / hacia", "H4480": "de / desde", "H559": "dijo",
    "H1961": "fue / estaba", "H7225": "principio", "H1254": "creó", "H216": "luz",
    "H2822": "tinieblas", "H4325": "aguas", "H7307": "Espíritu", "H2896": "bueno",
    "H3117": "día", "H3915": "noche", "H1": "padre", "H120": "hombre",
    "H802": "mujer", "H1121": "hijo", "H1323": "hija", "H4428": "rey",
    "H5971": "pueblo", "H1004": "casa", "H5892": "ciudad", "H1697": "palabra",
    "H3820": "corazón", "H5315": "alma", "H8034": "nombre", "H1870": "camino",
    "H7965": "paz", "H2617": "misericordia", "H571": "verdad", "H6664": "justicia",
    "H8451": "ley", "H5769": "eterno / siempre", "H1571": "también / aunque",
    "H5973": "con", "H996": "entre", "H6440": "faz / rostro", "H3027": "mano",
    "H5869": "ojo", "H6963": "voz", "H3478": "Israel", "H1732": "David",
    "H4872": "Moisés", "H7458": "hambre",
}

RE_STRONG = re.compile(r"([HG])0*(\d+)")
RE_REF = re.compile(r"^([1-3]?[A-Za-z]{2,3})\.(\d+)\.(\d+)(?:\([^)]*\))?#\d+=(.+)$")
RE_HTML_BR = re.compile(r"<br\s*/?>", re.IGNORECASE)
RE_HTML_TAG = re.compile(r"<[^>]+>")
RE_WS = re.compile(r"\s+")
RE_CANT = re.compile(r"[\u0591-\u05AF]")
RE_ORIG_NOISE = re.compile(r"[\u00B6\u00A7\u2E00-\u2E0D\u2E1C-\u2E2F]")


def clean_orig_word(text: str) -> str:
    return RE_WS.sub(" ", RE_ORIG_NOISE.sub("", text or "")).strip()

DERIV_REPLACEMENTS = [
    (re.compile(r"\b\(Aramaic\)\s*corresponding to\b", re.I), "(Arameo) correspondiente a"),
    (re.compile(r"\bcorresponding to\b", re.I), "correspondiente a"),
    (re.compile(r"\bactive of participle of\b", re.I), "participio activo de"),
    (re.compile(r"\bpassive of participle of\b", re.I), "participio pasivo de"),
    (re.compile(r"\bfeminine active participle of\b", re.I), "participio activo femenino de"),
    (re.compile(r"\bfeminine passive participle of\b", re.I), "participio pasivo femenino de"),
    (re.compile(r"\bactive participle of\b", re.I), "participio activo de"),
    (re.compile(r"\bpassive participle of\b", re.I), "participio pasivo de"),
    (re.compile(r"\bmiddle voice of\b", re.I), "voz media de"),
    (re.compile(r"\bpassive of\b", re.I), "pasivo de"),
    (re.compile(r"\bparticiple of\b", re.I), "participio de"),
    (re.compile(r"\bprobably derived from\b", re.I), "probablemente derivado de"),
    (re.compile(r"\ba variation of\b", re.I), "una variación de"),
    (re.compile(r"\bvariation of\b", re.I), "variación de"),
    (re.compile(r"\bcollateral form of\b", re.I), "forma colateral de"),
    (re.compile(r"\bshortened from\b", re.I), "forma abreviada de"),
    (re.compile(r"\bstrengthened from\b", re.I), "forma reforzada de"),
    (re.compile(r"\baltered from\b", re.I), "alteración de"),
    (re.compile(r"\bby reduplication\b", re.I), "por reduplicación"),
    (re.compile(r"\bby transposition\b", re.I), "por transposición"),
    (re.compile(r"\bequivalent to\b", re.I), "equivalente a"),
    (re.compile(r"\bakin to\b", re.I), "afín a"),
    (re.compile(r"\bcognate with\b", re.I), "cognado de"),
    (re.compile(r"\ba primitive root\b", re.I), "raíz primitiva"),
    (re.compile(r"\ba primitive word\b", re.I), "palabra primitiva"),
    (re.compile(r"\ba primary word\b", re.I), "palabra primaria"),
    (re.compile(r"\ba primary verb\b", re.I), "verbo primario"),
    (re.compile(r"\ba primary preposition\b", re.I), "preposición primaria"),
    (re.compile(r"\ba primary particle\b", re.I), "partícula primaria"),
    (re.compile(r"\ba primary pronoun\b", re.I), "pronombre primario"),
    (re.compile(r"\ba primary numeral\b", re.I), "numeral primario"),
    (re.compile(r"\bprimitive root\b", re.I), "raíz primitiva"),
    (re.compile(r"\bprimitive word\b", re.I), "palabra primitiva"),
    (re.compile(r"\bprimitive particle\b", re.I), "partícula primitiva"),
    (re.compile(r"\bprimary preposition\b", re.I), "preposición primaria"),
    (re.compile(r"\bprimary verb\b", re.I), "verbo primario"),
    (re.compile(r"\bprimary particle\b", re.I), "partícula primaria"),
    (re.compile(r"\bprimary word\b", re.I), "palabra primaria"),
    (re.compile(r"\bfrom an unused root\b", re.I), "de una raíz no usada"),
    (re.compile(r"\bof Hebrew origin\b", re.I), "de origen hebreo"),
    (re.compile(r"\bof Aramaic origin\b", re.I), "de origen arameo"),
    (re.compile(r"\bof Chaldee origin\b", re.I), "de origen arameo"),
    (re.compile(r"\bof Latin origin\b", re.I), "de origen latín"),
    (re.compile(r"\bof Greek origin\b", re.I), "de origen griego"),
    (re.compile(r"\bof Persian origin\b", re.I), "de origen persa"),
    (re.compile(r"\bof Egyptian origin\b", re.I), "de origen egipcio"),
    (re.compile(r"\bof foreign origin\b", re.I), "de origen extranjero"),
    (re.compile(r"\bof uncertain affinity\b", re.I), "de origen incierto"),
    (re.compile(r"\bof uncertain derivation\b", re.I), "de derivación incierta"),
    (re.compile(r"\bthe same as\b", re.I), "lo mismo que"),
    (re.compile(r"\bprolonged from\b", re.I), "forma prolongada de"),
    (re.compile(r"\bprolonged form of\b", re.I), "forma prolongada de"),
    (re.compile(r"\bprolonged\b", re.I), "prolongado"),
    (re.compile(r"\bcontraction of\b", re.I), "contracción de"),
    (re.compile(r"\bcontracted from\b", re.I), "contraído de"),
    (re.compile(r"\bfeminine of\b", re.I), "femenino de"),
    (re.compile(r"\bmasculine of\b", re.I), "masculino de"),
    (re.compile(r"\bplural of\b", re.I), "plural de"),
    (re.compile(r"\bneuter of\b", re.I), "neutro de"),
    (re.compile(r"\bdual of\b", re.I), "dual de"),
    (re.compile(r"\bdiminutive of\b", re.I), "diminutivo de"),
    (re.compile(r"\bcompound of\b", re.I), "compuesto de"),
    (re.compile(r"\badverb from\b", re.I), "adverbio de"),
    (re.compile(r"\bperhaps from\b", re.I), "quizá de"),
    (re.compile(r"\bprobably from\b", re.I), "probablemente de"),
    (re.compile(r"\bapparently from\b", re.I), "aparentemente de"),
    (re.compile(r"\bderived from\b", re.I), "derivado de"),
    (re.compile(r"\bfrom the base of\b", re.I), "de la base de"),
    (re.compile(r"\bfrom the same as\b", re.I), "de lo mismo que"),
    (re.compile(r"\bfrom a\b", re.I), "de un"),
    (re.compile(r"\bfrom\b", re.I), "de"),
    (re.compile(r"\bproperly\b", re.I), "propiamente"),
    (re.compile(r"\bfiguratively\b", re.I), "figuradamente"),
    (re.compile(r"\bliterally\b", re.I), "literalmente"),
    (re.compile(r"\bcompare\b", re.I), "comparar"),
    (re.compile(r"\band\b", re.I), "y"),
    (re.compile(r"\bor\b", re.I), "o"),
    (re.compile(r"\bwith\b", re.I), "con"),
    (re.compile(r"\bused as\b", re.I), "usado como"),
    (re.compile(r"\bby implication\b", re.I), "por implicación"),
    (re.compile(r"\bby extension\b", re.I), "por extensión"),
    (re.compile(r"\bcollectively\b", re.I), "colectivamente"),
    (re.compile(r"\bintensively\b", re.I), "intensivamente"),
    (re.compile(r"\bpatronymically\b", re.I), "patronímicamente"),
]

RE_EN_LEAK = re.compile(
    r"\b(?:probably|perhaps|apparently|in the sense|as a negative|negative particle|article inserted|meaning|unused|father of|mother of|son of|daughter of|worshipper|seaman|bending|desiring|turning|pail|bent|want|especially|feeling|i\.e\.|the|that|which|this|with|without|used only|only in|prefix|hard|difficulty|throttle|overgrow|enclitic|abundance|thoroughness|emphasis|eternal|divine epithet|one being|that was|coming|different|form|variant|obsolete|usually|actually|originally|properly|namely|specifically|generally|literally|figuratively|literally|therefore|however|although|because|between|before|after|under|over|into|through)\b",
    re.I,
)
RE_HAS_ORIG_SCRIPT = re.compile(r"[\u0590-\u05FF\u0370-\u03FF\u1F00-\u1FFF]")
RE_HAS_STRONG = re.compile(r"\b[HG]\d+\b")


def download_cached(rel_path: str) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = rel_path.replace("/", "__").replace(" ", "_")
    local = CACHE_DIR / safe_name
    if local.exists() and local.stat().st_size > 1000:
        print(f"  [cache] {local.name}")
        return local
    url = RAW_BASE + urllib.parse.quote(rel_path)
    print(f"  [download] {rel_path}")
    req = urllib.request.Request(url, headers={"User-Agent": "Keryx-Interlinear-Builder/2.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
    local.write_bytes(data)
    print(f"    -> {len(data) / 1024 / 1024:.2f} MB")
    return local


def download_extra(name: str) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    local = CACHE_DIR / name
    if local.exists() and local.stat().st_size > 1000:
        print(f"  [cache] {name}")
        return local
    url = EXTRA_URLS[name]
    print(f"  [download] {name}")
    req = urllib.request.Request(url, headers={"User-Agent": "Keryx-Interlinear-Builder/2.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
    local.write_bytes(data)
    print(f"    -> {len(data) / 1024 / 1024:.2f} MB")
    return local


def norm_strong(raw: str) -> str:
    m = RE_STRONG.search(raw or "")
    if not m:
        return ""
    return f"{m.group(1)}{int(m.group(2))}"


def clean_gloss(text: str) -> str:
    s = (text or "").strip()
    s = s.replace("<", "[").replace(">", "]")
    s = RE_WS.sub(" ", s).strip()
    return s


def clean_html_def_uncut(raw: str) -> str:
    """Limpia HTML/entidades SIN truncar absolutamente nada."""
    s = RE_HTML_BR.sub("; ", raw or "")
    s = RE_HTML_TAG.sub("", s)
    s = (
        s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", '"')
        .replace("&#39;", "'")
        .replace("&nbsp;", " ")
    )
    s = s.replace("§", "").replace("†", "")
    s = RE_WS.sub(" ", s).strip(" ;,")
    return s


def clean_kjv_def(raw: str) -> str:
    s = clean_html_def_uncut(raw)
    s = s.lstrip("-—: ").strip()
    s = re.sub(r"\[idiom\]\s*", "", s)
    s = RE_WS.sub(" ", s).strip(" ;,")
    return s


def normalize_strong_refs_in_text(text: str) -> str:
    def repl(m):
        return f"{m.group(1)}{int(m.group(2))}"
    return RE_STRONG.sub(repl, text)


def strip_english_parens(text: str) -> str:
    # Elimina paréntesis que contienen únicamente glosas/frases en inglés (sin hebreo, griego ni Strong)
    def repl(m):
        inner = m.group(1).strip()
        if not inner:
            return ""
        if RE_HAS_ORIG_SCRIPT.search(inner) or RE_HAS_STRONG.search(inner):
            return m.group(0)
        if re.search(r"arameo", inner, re.I):
            return m.group(0)
        return ""
    prev = None
    s = text
    while s != prev:
        prev = s
        s = re.sub(r"\(([^()]*)\)", repl, s)
    return s


def balance_parens(text: str) -> str:
    out = []
    depth = 0
    for ch in text:
        if ch == "(":
            depth += 1
            out.append(ch)
        elif ch == ")":
            if depth > 0:
                depth -= 1
                out.append(ch)
        else:
            out.append(ch)
    if depth > 0:
        out.extend(")" * depth)
    return "".join(out)


def translate_deriv_es(raw_en: str) -> str:
    if not raw_en:
        return ""
    s = clean_html_def_uncut(raw_en)
    s = normalize_strong_refs_in_text(s)
    # Limpiar cláusula después de ';' si es prosa en inglés (sin Strong refs)
    clauses = [c.strip() for c in s.split(";") if c.strip()]
    kept = []
    for i, c in enumerate(clauses):
        if i > 0 and not RE_HAS_STRONG.search(c) and RE_EN_LEAK.search(c):
            continue
        kept.append(c)
    s = "; ".join(kept) if kept else clauses[0]
    # Quitar paréntesis que son glosas en inglés antes de traducir fórmulas
    s = strip_english_parens(s)
    # Traducir fórmulas etimológicas al español
    for pat, rep in DERIV_REPLACEMENTS:
        s = pat.sub(rep, s)
    # Si quedó algún fragmento "de (..." con inglés suelto, limpiarlo
    s = re.sub(r"\b(?:de|y|o|con)\s*\(\s*\)", "", s)
    s = re.sub(r"\(\s*\)", "", s)
    # Si todavía contiene palabras inglesas evidentes, conservar solo las referencias Strong limpias
    if RE_EN_LEAK.search(s):
        refs = re.findall(r"\b[HG]\d+(?:\s*\([^)]*\))?", s)
        if refs:
            s = "de " + ", ".join(dict.fromkeys(refs))
        else:
            s = ""
    s = balance_parens(s)
    s = RE_WS.sub(" ", s).strip(" ;,.")
    s = re.sub(r"\s+([,.;:])", r"\1", s)
    return s


DUTCH_HEADWORD_PAT = re.compile(
    r"\b(?:niet|geen|het|een|van|der|voor|met|maar|door|werken|stamboambos|aanzienlijk|gehad|eigennaam|woord|zijn|worden|groot|klein|goed|kwaad|mens|dag|jaar|hand|oog|oor|hart|huis|stad|land|volk|heer|geest|ziel|lichaam|vlees|bloed|water|vuur|licht|donker|hemel|aarde|zee|berg|weg|deur|brood|wijn|zoon|dochter|vader|moeder|broer|zuster|vrouw|kind|vriend|vijand|koning|priester|profeet|apostel|engel|duivel|zonde|genade|liefde|geloof|hoop|vrede|vreugde|waarheid|leven|dood)\b",
    re.I,
)


def clean_berea_gloss(raw: str) -> str:
    if not raw:
        return ""
    s = str(raw).strip()
    s = re.sub(r"-?pn-?(?:griego\d*|hebreeuws\d*|lugar|persona|pueblo|rio|region|stad|volk|persoon|land)?\d*$", "", s, flags=re.I)
    s = re.sub(r"-(?:arameo|griego\d*|hebreo\d*|articulo-definido)$", "", s, flags=re.I)
    s = s.replace("-", " ")
    s = RE_WS.sub(" ", s).strip()
    if not s or DUTCH_HEADWORD_PAT.search(s):
        return ""
    return s


def is_function_pos(pos: str) -> bool:
    p = (pos or "").lower().strip()
    if not p:
        return False
    for hint in FUNC_POS_HINTS:
        if p == hint or p.startswith(hint):
            return True
    return False


def strip_hebrew_cantillation(text: str) -> str:
    return RE_CANT.sub("", text)


def load_openscriptures() -> dict[str, dict]:
    out = {}
    for fname in ("strongs-hebrew-dictionary.js", "strongs-greek-dictionary.js"):
        path = download_extra(fname)
        txt = path.read_text(encoding="utf-8", errors="replace")
        m = re.search(r"=\s*(\{.*\})\s*;?\s*(?:module\.exports|$)", txt, re.S)
        if not m:
            raise RuntimeError(f"No se pudo parsear {fname}")
        data = json.loads(m.group(1))
        for raw_code, entry in data.items():
            code = norm_strong(raw_code)
            if code:
                out[code] = entry
    print(f"  Open Scriptures: {len(out):,} entradas cargadas")
    return out


def load_berea_es() -> dict[str, tuple[str, str]]:
    """Carga SOLO es_concordant y woordsoort (NUNCA toelichting)."""
    out = {}
    for fname in ("berea-es-H.json", "berea-es-G.json"):
        path = download_extra(fname)
        data = json.loads(path.read_text(encoding="utf-8", errors="replace"))
        for e in data.get("entries", []):
            code = norm_strong(e.get("strong", ""))
            if not code:
                continue
            gloss = clean_berea_gloss(e.get("es_concordant", ""))
            pos_raw = str(e.get("woordsoort", "")).strip().lower()
            if gloss and code not in out:
                out[code] = (gloss, pos_raw)
    print(f"  Berea ES (solo glosas limpias): {len(out):,} entradas cargadas")
    return out


def load_rv1865_mappings():
    """
    Devuelve:
      - by_verse: dict[(book_es, ch, v, code)] -> word
      - by_code: dict[code] -> Counter(word_lower)
    """
    path = download_extra("rv1865_strongs_mappings.tsv")
    by_verse: dict[tuple[str, int, int, str], str] = {}
    by_code: dict[str, Counter] = defaultdict(Counter)
    with path.open("r", encoding="utf-8", errors="replace") as f:
        _header = f.readline()
        for line in f:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 8:
                continue
            book_es = parts[1].strip()
            try:
                ch = int(parts[3])
                v = int(parts[4])
            except ValueError:
                continue
            word = parts[6].strip()
            code = norm_strong(parts[7])
            if not word or not code:
                continue
            key = (book_es, ch, v, code)
            if key not in by_verse:
                by_verse[key] = word
            by_code[code][word.lower()] += 1
    print(f"  RV1865: {len(by_code):,} códigos Strong mapeados ({len(by_verse):,} claves de versículo)")
    return by_verse, by_code


def pick_rv_words(counter: Counter | None, allow_stopwords: bool, limit: int = 10) -> list[str]:
    if not counter:
        return []
    words = []
    seen = set()
    for w, _cnt in counter.most_common(40):
        wl = w.lower().strip(" ,.;:¿?¡!()[]\"'")
        if not wl or wl in seen:
            continue
        if not allow_stopwords and wl in ES_STOPWORDS:
            continue
        seen.add(wl)
        words.append(wl)
        if len(words) >= limit:
            break
    return words


def pick_rv_best_word(counter: Counter | None, allow_stopwords: bool) -> str:
    lst = pick_rv_words(counter, allow_stopwords, limit=1)
    return lst[0] if lst else ""


def parse_tahot(rv_by_verse, rv_by_code, berea_es):
    books_data = {name: defaultdict(lambda: defaultdict(list)) for _, name, _ in OT_BOOKS}
    occ = defaultdict(lambda: defaultdict(int))

    for rel in TAHOT_FILES:
        path = download_cached(rel)
        with path.open("r", encoding="utf-8", errors="replace") as f:
            for line in f:
                if not line or line.startswith("#") or line.startswith("\t"):
                    continue
                cols = line.rstrip("\r\n").split("\t")
                if len(cols) < 6:
                    continue
                m = RE_REF.match(cols[0])
                if not m:
                    continue
                bcode, ch_s, v_s, ttype = m.group(1), m.group(2), m.group(3), m.group(4)
                if bcode not in OT_MAP:
                    continue
                base_type = ttype.split("(")[0]
                if base_type == "K":
                    continue
                ch_i, v_i = int(ch_s), int(v_s)
                if v_i == 0:
                    v_i = 1

                book_idx, book_name, _ = OT_MAP[bcode]

                heb_raw = cols[1].split("\\")[0]
                has_sof_pasuq = "\\׃" in cols[1] or cols[1].endswith("׃")
                tr_raw = cols[2].split("\\")[0]
                en_raw = cols[3]
                ds_raw = cols[4].split("\\")[0]
                gr_raw = cols[5].split("\\")[0]

                heb_parts = [p for p in heb_raw.split("/") if p != ""]
                tr_parts = tr_raw.split("/")
                en_parts = en_raw.split("/")
                ds_parts = ds_raw.split("/")
                gr_parts = gr_raw.split("/")

                n = len(heb_parts)
                if not (n == len(ds_parts) == len(gr_parts)):
                    heb_parts = [heb_raw.replace("/", "")]
                    tr_parts = [tr_raw.replace("/", "")]
                    en_parts = [en_raw.replace("/", " ")]
                    brace = re.search(r"\{([^}]+)\}", ds_raw)
                    ds_parts = [brace.group(1) if brace else ds_raw]
                    gr_parts = [gr_raw]
                    n = 1

                for i in range(n):
                    w = clean_orig_word(strip_hebrew_cantillation(heb_parts[i]))
                    if has_sof_pasuq and i == n - 1 and not w.endswith("׃"):
                        w += "׃"
                    tr = (tr_parts[i] if i < len(tr_parts) else "").strip()
                    en = clean_gloss(en_parts[i] if i < len(en_parts) else "")
                    s_code = norm_strong(ds_parts[i])
                    morph = (gr_parts[i] if i < len(gr_parts) else "").strip()
                    if not w:
                        continue

                    es = COMMON_HEB_ES.get(s_code, "")
                    if not es and s_code:
                        exact = rv_by_verse.get((book_name, ch_i, v_i, s_code), "")
                        if exact:
                            es = exact
                    if not es and s_code:
                        allow_sw = is_function_pos(morph)
                        es = pick_rv_best_word(rv_by_code.get(s_code), allow_sw)
                    if not es and s_code and s_code in berea_es:
                        es = berea_es[s_code][0]
                    if not es:
                        es = en

                    books_data[book_name][ch_i][v_i].append([w, tr, s_code, morph, en, es])
                    if s_code:
                        occ[s_code][(book_idx, ch_i, v_i)] += 1

    return books_data, occ


def parse_tagnt(rv_by_verse, rv_by_code, berea_es):
    books_data = {name: defaultdict(lambda: defaultdict(list)) for _, name, _ in NT_BOOKS}
    occ = defaultdict(lambda: defaultdict(int))
    tagnt_es_agg: dict[str, Counter] = defaultdict(Counter)

    for rel in TAGNT_FILES:
        path = download_cached(rel)
        with path.open("r", encoding="utf-8", errors="replace") as f:
            for line in f:
                if not line or line.startswith("#") or line.startswith("\t"):
                    continue
                cols = line.rstrip("\r\n").split("\t")
                if len(cols) < 6:
                    continue
                m = RE_REF.match(cols[0])
                if not m:
                    continue
                bcode, ch_s, v_s, ttype = m.group(1), m.group(2), m.group(3), m.group(4)
                if bcode not in NT_MAP:
                    continue
                base_type = ttype.split("(")[0]
                if "N" not in base_type:
                    continue

                ch_i, v_i = int(ch_s), int(v_s)
                book_idx, book_name, _ = NT_MAP[bcode]

                greek_col = cols[1].strip()
                if "(" in greek_col and greek_col.endswith(")"):
                    w, tr_part = greek_col.rsplit("(", 1)
                    w = clean_orig_word(w)
                    tr = tr_part[:-1].strip()
                else:
                    w = clean_orig_word(greek_col)
                    tr = ""

                en = clean_gloss(cols[2])
                ds_morph = cols[3].strip()
                if "=" in ds_morph:
                    s_part, morph = ds_morph.split("=", 1)
                else:
                    s_part, morph = ds_morph, ""
                s_code = norm_strong(s_part)
                morph = morph.strip()

                raw_es = clean_gloss(cols[8]) if len(cols) > 8 else ""
                es = raw_es
                if es and s_code:
                    tagnt_es_agg[s_code][es] += 1
                if not es and s_code:
                    exact = rv_by_verse.get((book_name, ch_i, v_i, s_code), "")
                    if exact:
                        es = exact
                if not es and s_code:
                    allow_sw = is_function_pos(morph)
                    es = pick_rv_best_word(rv_by_code.get(s_code), allow_sw)
                if not es and s_code and s_code in berea_es:
                    es = berea_es[s_code][0]
                if not es:
                    es = en

                if not w:
                    continue
                books_data[book_name][ch_i][v_i].append([w, tr, s_code, morph, en, es])
                if s_code:
                    occ[s_code][(book_idx, ch_i, v_i)] += 1

    return books_data, occ, tagnt_es_agg


def parse_step_lexicon(lang_prefix: str) -> dict[str, list[str]]:
    path = download_cached(LEX_FILES[lang_prefix])
    out = {}
    with path.open("r", encoding="utf-8", errors="replace") as f:
        for line in f:
            if not line or not line.startswith(lang_prefix):
                continue
            cols = line.rstrip("\r\n").split("\t")
            if len(cols) < 8:
                continue
            code = norm_strong(cols[0].strip())
            if not code or code in out:
                continue
            lemma = cols[3].strip()
            tr = cols[4].strip()
            pos = cols[5].strip()
            gloss = clean_gloss(cols[6])
            defn = clean_html_def_uncut(cols[7])
            out[code] = [lemma, tr, pos, gloss, defn]
    return out


def build_bilingual_lexicon(lang_prefix: str, step_lex, open_str, berea_es, rv_by_code, tagnt_es_agg, occ_codes=None) -> dict[str, list[str]]:
    """
    Construye entradas de 11 elementos SIN truncar:
      [lemma, tr, pos, pronEn, derivEn, defEn, kjvEn, pronEs, derivEs, defEs, rvEs]
    """
    out: dict[str, list[str]] = {}
    if lang_prefix == "H":
        for k, v in HEBREW_PREFIX_LEXICON.items():
            out[k] = list(v)

    max_std = 8674 if lang_prefix == "H" else 5624
    occ_set = set(occ_codes or [])
    all_codes = {
        c for c in (set(step_lex.keys()) | {k for k in open_str.keys() if k.startswith(lang_prefix)})
        if (int(c[1:]) <= max_std) or (c in occ_set)
    }
    if lang_prefix == "H":
        all_codes |= set(HEBREW_PREFIX_LEXICON.keys())

    for code in sorted(all_codes, key=lambda c: int(c[1:])):
        if code in out:
            continue

        os_e = open_str.get(code) or {}
        st_e = step_lex.get(code) or ["", "", "", "", ""]
        br_gloss, br_pos = berea_es.get(code, ("", ""))

        lemma = (os_e.get("lemma") or st_e[0] or "").strip()
        tr = (os_e.get("xlit") or os_e.get("translit") or st_e[1] or "").strip()
        pos = (st_e[2] or br_pos or "").strip()

        # Inglés (SIN truncar)
        pron_en = (os_e.get("pron") or tr or "").strip()
        deriv_en = normalize_strong_refs_in_text(clean_html_def_uncut(os_e.get("derivation", "")))
        def_en = normalize_strong_refs_in_text(clean_html_def_uncut(os_e.get("strongs_def", "")))
        kjv_en = clean_kjv_def(os_e.get("kjv_def", ""))

        if not def_en:
            def_en = normalize_strong_refs_in_text(st_e[4] or st_e[3] or "")
        if not kjv_en:
            kjv_en = st_e[3] or ""

        # Español (SIN truncar)
        allow_sw = is_function_pos(pos) or is_function_pos(br_pos)
        rv_words = pick_rv_words(rv_by_code.get(code), allow_sw, limit=10)
        if not rv_words and code in tagnt_es_agg:
            rv_words = [w for w, _ in tagnt_es_agg[code].most_common(10) if w]
        rv_es_auto = ", ".join(rv_words)
        if not rv_es_auto and br_gloss:
            rv_es_auto = br_gloss

        if code in CURATED_ES:
            pron_es, deriv_es, def_es, rv_es = CURATED_ES[code]
        else:
            pron_es = pron_en or tr
            deriv_es = translate_deriv_es(os_e.get("derivation", ""))
            rv_es = rv_es_auto

            pos_label = POS_ES_MAP.get(br_pos.lower(), "") or POS_ES_MAP.get(pos.lower().split("-")[0], "")
            parts_es = []
            if br_gloss:
                cap_gloss = br_gloss[0].upper() + br_gloss[1:] if len(br_gloss) > 1 else br_gloss.upper()
                if pos_label:
                    parts_es.append(f"{pos_label}: {cap_gloss}.")
                else:
                    parts_es.append(f"{cap_gloss}.")
            elif pos_label and rv_es:
                parts_es.append(f"{pos_label}: {rv_es}.")
            elif rv_es:
                parts_es.append(f"{rv_es[0].upper() + rv_es[1:]}.")

            if rv_words and (not br_gloss or rv_es_auto.lower() != br_gloss.lower()):
                parts_es.append(f"Usado en RV como: {', '.join(rv_words)}.")

            def_es = " ".join(parts_es).strip()
            if not def_es:
                is_proper = ("p" in pos.lower() and "n-m-p" in pos.lower()) or "nombre-propio" in br_pos.lower()
                def_es = "Nombre propio bíblico." if is_proper else f"Término bíblico ({code})."

        out[code] = [
            lemma,
            tr,
            pos,
            pron_en,
            deriv_en,
            def_en,
            kjv_en,
            pron_es,
            deriv_es,
            def_es,
            rv_es,
        ]

    return dict(sorted(out.items(), key=lambda kv: int(kv[0][1:])))


def write_compact_json(path: Path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def build_occ_json(occ_map: dict) -> dict:
    out = {}
    for code in sorted(occ_map.keys(), key=lambda c: int(c[1:])):
        rows = sorted(occ_map[code].items(), key=lambda kv: kv[0])
        out[code] = [[b, c, v, cnt] for (b, c, v), cnt in rows]
    return out


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for old in OUT_DIR.glob("*.json"):
        old.unlink()

    print("1/5 Cargando fuentes léxicas abiertas (Open Scriptures, RV1865, Berea ES)...")
    open_str = load_openscriptures()
    berea_es = load_berea_es()
    rv_by_verse, rv_by_code = load_rv1865_mappings()

    print("2/5 Procesando Antiguo Testamento (TAHOT)...")
    ot_data, ot_occ = parse_tahot(rv_by_verse, rv_by_code, berea_es)

    print("3/5 Procesando Nuevo Testamento (TAGNT)...")
    nt_data, nt_occ, tagnt_es_agg = parse_tagnt(rv_by_verse, rv_by_code, berea_es)

    print("4/5 Construyendo Diccionarios Strong bilingües sin truncar (H & G)...")
    step_h = parse_step_lexicon("H")
    step_g = parse_step_lexicon("G")
    strong_h = build_bilingual_lexicon("H", step_h, open_str, berea_es, rv_by_code, tagnt_es_agg, occ_codes=ot_occ.keys())
    strong_g = build_bilingual_lexicon("G", step_g, open_str, berea_es, rv_by_code, tagnt_es_agg, occ_codes=nt_occ.keys())

    print("5/5 Escribiendo archivos JSON compactos...")
    manifest_books = []
    total_verses = 0

    for idx, (_, book_name, slug) in enumerate(OT_BOOKS):
        ch_dict = ot_data[book_name]
        chapters = sorted(ch_dict.keys())
        payload = {
            str(ch): {str(v): ch_dict[ch][v] for v in sorted(ch_dict[ch].keys())}
            for ch in chapters
        }
        v_count = sum(len(v) for v in payload.values())
        total_verses += v_count
        fname = f"{slug}.json"
        write_compact_json(OUT_DIR / fname, payload)
        manifest_books.append({
            "idx": idx,
            "id": slug,
            "book": book_name,
            "testament": "OT",
            "lang": "he",
            "dir": "rtl",
            "file": fname,
            "chapters": chapters,
            "verseCount": v_count,
        })

    for offset, (_, book_name, slug) in enumerate(NT_BOOKS):
        idx = len(OT_BOOKS) + offset
        ch_dict = nt_data[book_name]
        chapters = sorted(ch_dict.keys())
        payload = {
            str(ch): {str(v): ch_dict[ch][v] for v in sorted(ch_dict[ch].keys())}
            for ch in chapters
        }
        v_count = sum(len(v) for v in payload.values())
        total_verses += v_count
        fname = f"{slug}.json"
        write_compact_json(OUT_DIR / fname, payload)
        manifest_books.append({
            "idx": idx,
            "id": slug,
            "book": book_name,
            "testament": "NT",
            "lang": "grc",
            "dir": "ltr",
            "file": fname,
            "chapters": chapters,
            "verseCount": v_count,
        })

    write_compact_json(OUT_DIR / "strong-H.json", strong_h)
    write_compact_json(OUT_DIR / "strong-G.json", strong_g)

    occ_h = build_occ_json(ot_occ)
    occ_g = build_occ_json(nt_occ)
    write_compact_json(OUT_DIR / "occ-H.json", occ_h)
    write_compact_json(OUT_DIR / "occ-G.json", occ_g)

    manifest = {
        "version": 2,
        "schema": "bilingual-strong-v2",
        "source": "STEPBible (CC BY 4.0) + Open Scriptures Strong's (CC BY-SA 3.0) + RV1865 Strong's (CC0-1.0) + Berea Research ES (MIT)",
        "totalBooks": len(manifest_books),
        "totalVerses": total_verses,
        "strongHebrewCount": len(strong_h),
        "strongGreekCount": len(strong_g),
        "books": manifest_books,
    }
    write_compact_json(OUT_DIR / "manifest.json", manifest)

    attribution = (
        "Datos Interlineales y Diccionarios Strong bilingües incluidos en Keryx:\n\n"
        "1. STEPBible-Data (https://github.com/STEPBible/STEPBible-Data)\n"
        "   - TAHOT, TAGNT, TBESH, TBESG (Tyndale House, Cambridge — www.STEPBible.org)\n"
        "   - Licencia: Creative Commons Attribution 4.0 International (CC BY 4.0)\n\n"
        "2. Open Scriptures Strong's Dictionaries (https://github.com/openscriptures/strongs)\n"
        "   - Léxico Strong Hebreo y Griego completo en inglés (sin recortar)\n"
        "   - Obra fuente: Dominio público (James Strong, 1890); estructura CC BY-SA 3.0\n\n"
        "3. Reina-Valera 1865 Strong's Concordance\n"
        "   - https://github.com/ohneklavier-creator/reina-valera-1865-strongs-concordancia\n"
        "   - Licencia: CC0-1.0 (Dominio Público)\n\n"
        "4. Berea Research — Concordant Spanish headwords\n"
        "   - https://github.com/berea-research/godstruegospel\n"
        "   - Licencia: MIT License (solo encabezados léxicos es_concordant y categoría gramatical)\n\n"
        "Modificaciones: Conversión a JSON compacto por libro, eliminación de cantilación\n"
        "hebrea, índice O(1) de apariciones y diccionario Strong bilingüe ES/EN sin truncar.\n"
    )
    (OUT_DIR / "ATTRIBUTION.txt").write_text(attribution, encoding="utf-8")

    total_bytes = sum(p.stat().st_size for p in OUT_DIR.glob("*.json"))
    print(f"\nLISTO!")
    print(f"  Libros: {len(manifest_books)} (39 AT + 27 NT)")
    print(f"  Versículos: {total_verses:,}")
    print(f"  Strong Hebreo: {len(strong_h):,} entradas (bilingües v2 sin truncar)")
    print(f"  Strong Griego: {len(strong_g):,} entradas (bilingües v2 sin truncar)")
    print(f"  Tamaño total JSON sin comprimir: {total_bytes / 1024 / 1024:.2f} MB")


if __name__ == "__main__":
    main()
