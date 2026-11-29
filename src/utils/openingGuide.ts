import type { EcoOpening, PlyAnalysis } from '../types/chess';
import { lookupEcoOpening } from './chessMath';
import type { ExplorationState } from './exploration';

export interface OpeningGuide {
  eco: string;
  openingName: string;
  defenseName: string;
  bestSuitedFor: string;
  planSummary: string;
  differsFromGame?: boolean;
  isFreePlay?: boolean;
}

interface OpeningRule {
  match: RegExp;
  openingName?: string;
  defenseName?: string;
  bestSuitedFor: string;
  planSummary: string;
}

const GENERIC_ECO_NAMES = new Set([
  'King Pawn Opening',
  'King Pawn Game',
  'King Knight Opening',
  'King Knight Opening: Normal Variation',
  'Queen Pawn Game',
  'Queen Pawn Game: Symmetrical',
  'Unclassified Opening',
]);

const SPECIFIC_RULES: OpeningRule[] = [
  {
    match: /Philidor/i,
    openingName: "King's Pawn Game (1. e4 e5)",
    defenseName: 'Philidor Defense (2... d6)',
    bestSuitedFor:
      'Classical tactical attackers (White) & patient, solid counter-punchers (Black)',
    planSummary:
      'White should strike immediately with d4, develop bishops to active diagonals (Bc4/Bg5), and target f7; Black aims to stay compact and break with ...exd4 or ...f5.',
  },
  {
    match: /Ruy Lopez|Spanish/i,
    openingName: 'Ruy Lopez / Spanish Opening (3. Bb5)',
    bestSuitedFor:
      'Strategic & positional players who thrive in rich, long middlegames',
    planSummary:
      'White builds a lasting central bind with c3, d4, and Re1–Nf1–Ng3; Black seeks queenside space (...a6, ...b5) and central counterplay around e5 and d5.',
  },
  {
    match: /Italian Game|Giuoco|Evans Gambit/i,
    openingName: 'Italian Game (3. Bc4)',
    bestSuitedFor: 'Direct attacking players & classic tactical duelists',
    planSummary:
      'White targets f7 and prepares central control via c3–d4 (or sharp gambits with b4); Black challenges the center with ...d6 or ...d5.',
  },
  {
    match: /Scotch/i,
    openingName: 'Scotch Game (3. d4)',
    defenseName: 'Open King Pawn Defense (1... e5 2... Nc6)',
    bestSuitedFor:
      'Dynamic, open-board players who prefer early piece activity over slow maneuvering',
    planSummary:
      'White opens central lines immediately on move 3 to gain piece freedom; Black activates bishops quickly (...Bc5 or ...Bb4+) to equalize.',
  },
  {
    match: /Petrov|Russian/i,
    openingName: "King's Pawn Opening (1. e4 e5 2. Nf3)",
    defenseName: "Petrov's Defense (2... Nf6)",
    bestSuitedFor: 'Solid, endgame-minded defenders & accurate structural players',
    planSummary:
      'Black mirrors knight pressure to neutralize White early; White can steer toward symmetrical endgames or sharpen with 3. d4 or Nc3.',
  },
  {
    match: /King'?s?\s*Gambit/i,
    openingName: "King's Gambit (2. f4)",
    defenseName: "King's Pawn Counterplay (1... e5)",
    bestSuitedFor:
      'Fearless sacrificial attackers who value initiative and open f-file tactics',
    planSummary:
      'White sacrifices the f-pawn to seize central space and open the f-file; Black can accept and fortify or counter-strike in the center with ...d5.',
  },
  {
    match: /Vienna/i,
    openingName: 'Vienna Game (1. e4 e5 2. Nc3)',
    defenseName: "King's Pawn Defense (1... e5)",
    bestSuitedFor: 'Flexible tacticians & f4-kingside attackers',
    planSummary:
      'White guards e4 while keeping f4 open without allowing ...Qh4+; Black counters actively with ...Nf6 and ...d5.',
  },
  {
    match: /Bishop Opening/i,
    openingName: "Bishop's Opening (1. e4 e5 2. Bc4)",
    defenseName: "King's Pawn Defense (1... e5)",
    bestSuitedFor: 'Creative attacking players avoiding early Petroff symmetry',
    planSummary:
      'White eyes f7 immediately while keeping f2–f4 and Qe2/d3 flexible; Black challenges with ...Nf6 and ...c6/...d5.',
  },
  {
    match: /Center Game/i,
    openingName: 'Center Game (1. e4 e5 2. d4)',
    defenseName: "King's Pawn Defense (1... e5)",
    bestSuitedFor: 'Aggressive open-line players & opposite-side castling fans',
    planSummary:
      'White opens the d-file on move 2 and often castles queenside after Qe3; Black develops rapidly with tempo against White’s queen.',
  },
  {
    match: /Three Knights|Four Knights/i,
    openingName: 'Knights Opening (1. e4 e5 2. Nf3 Nc6 3. Nc3)',
    bestSuitedFor: 'Solid classical players who prefer clean piece harmony',
    planSummary:
      'Both sides develop symmetrically before breaking the tension with Bb5, d4, or ...Bb4.',
  },
  {
    match: /Najdorf/i,
    openingName: 'Open Sicilian (1. e4 c5)',
    defenseName: 'Sicilian Defense: Najdorf Variation (5... a6)',
    bestSuitedFor:
      'Sharp, ambitious tacticians on both sides fighting for a full point',
    planSummary:
      'White attacks the kingside with Bg5, f4, or Be3/Qd2; Black counters along the c-file and launches ...b5 or ...e5.',
  },
  {
    match: /Dragon/i,
    openingName: 'Open Sicilian (1. e4 c5)',
    defenseName: 'Sicilian Defense: Dragon Variation (...g6, ...Bg7)',
    bestSuitedFor:
      'Aggressive opposite-side castling attackers & endgame specialists',
    planSummary:
      'White frequently castles queenside for a direct h4–h5 pawn storm; Black aims for long-diagonal pressure on b2 and queenside exchange sacrifices.',
  },
  {
    match: /Sicilian/i,
    openingName: 'Sicilian Opening (1. e4)',
    defenseName: 'Sicilian Defense (1... c5)',
    bestSuitedFor:
      'Unbalanced, dynamic players seeking asymmetric winning chances',
    planSummary:
      'Black fights for central control from the flank using the half-open c-file; White seeks rapid development and kingside attacking chances.',
  },
  {
    match: /French/i,
    openingName: "King's Pawn Opening (1. e4)",
    defenseName: 'French Defense (1... e6 2... d5)',
    bestSuitedFor: 'Counter-attacking strategists who enjoy pawn-chain battles',
    planSummary:
      'White claims space with e5 and attacks the kingside; Black strikes at the base of White’s pawn chain with ...c5 and ...f6.',
  },
  {
    match: /Caro-?Kann/i,
    openingName: "King's Pawn Opening (1. e4)",
    defenseName: 'Caro-Kann Defense (1... c6 2... d5)',
    bestSuitedFor: 'Patient, rock-solid positional players & endgame grinders',
    planSummary:
      'Black challenges e4 with a solid pawn structure while keeping the light-squared bishop free; White tries to use extra space before Black trades off pieces.',
  },
  {
    match: /Scandinavian/i,
    openingName: "King's Pawn Opening (1. e4)",
    defenseName: 'Scandinavian Defense (1... d5)',
    bestSuitedFor:
      'Practical players who like immediate central clarity and active piece play',
    planSummary:
      'Black resolves central tension on move 1; White gains tempo developing against Black’s queen and builds a central lead.',
  },
  {
    match: /Pirc|Modern Defense/i,
    openingName: "King's Pawn Hypermodern Opening (1. e4)",
    defenseName: 'Pirc / Modern Fianchetto Defense (...d6, ...g6)',
    bestSuitedFor:
      'Flexible counter-attackers who let White build a center and then undermine it',
    planSummary:
      'White occupies the center with pawns on e4 and d4; Black fianchettoes on g7 and strikes back with ...c5 or ...e5.',
  },
  {
    match: /Alekhine/i,
    openingName: "King's Pawn Opening (1. e4)",
    defenseName: "Alekhine's Defense (1... Nf6)",
    bestSuitedFor: 'Provocative, tactical counter-attackers',
    planSummary:
      'Black lures White’s pawns forward to overextend them; White must defend its broad pawn center while keeping development smooth.',
  },
  {
    match: /Owen/i,
    openingName: "King's Pawn Opening (1. e4)",
    defenseName: "Owen's Defense (1... b6)",
    bestSuitedFor: 'Offbeat hypermodern players aiming to sidestep main theory',
    planSummary:
      'Black fianchettoes on b7 to snipe e4; White claims central space with d4 and Bd3/Nf3.',
  },
  {
    match: /London/i,
    openingName: 'London System (1. d4 ... Bf4)',
    bestSuitedFor:
      'Structured, intuitive players seeking low-theory, reliable setups',
    planSummary:
      'White establishes a sturdy d4–e3–c3 pyramid with Bf4 and Ne5 outposts; Black seeks active counterplay with ...c5 and ...Qb6.',
  },
  {
    match: /Colle/i,
    openingName: 'Colle System (1. d4 ... e3, Bd3)',
    bestSuitedFor: 'Solid positional builders aiming for a timed e4 break',
    planSummary:
      'White reinforces d4 solidly with c3/e3 and prepares e4; Black develops cleanly and challenges with ...c5.',
  },
  {
    match: /Trompowsky/i,
    openingName: 'Trompowsky Attack (1. d4 Nf6 2. Bg5)',
    defenseName: 'Indian Setup (1... Nf6)',
    bestSuitedFor: 'Direct, practical players who avoid heavy Indian theory',
    planSummary:
      'White threatens Bxf6 to damage Black’s structure early; Black challenges immediately with ...Ne4 or ...d5.',
  },
  {
    match: /Semi-?Slav/i,
    openingName: "Queen's Gambit (1. d4 d5 2. c4)",
    defenseName: 'Semi-Slav Defense (2... c6 ... e6)',
    bestSuitedFor: 'Deep theoretical fighters & dynamic counter-attackers',
    planSummary:
      'Black builds a resilient e6–c6 triangle before choosing ...dxc4 and ...b5 or ...e5; White fights for central space.',
  },
  {
    match: /\bSlav\b/i,
    openingName: "Queen's Gambit (1. d4 d5 2. c4)",
    defenseName: 'Slav Defense (2... c6)',
    bestSuitedFor: 'Solid structural defenders with active light-squared bishop play',
    planSummary:
      'Black holds d5 with c6 so ...Bf5/...Bg4 isn’t blocked in; White pressures c6 and d5 with Nf3, Nc3, and e3/Qb3.',
  },
  {
    match: /Queen'?s?\s*Gambit|QGD/i,
    openingName: "Queen's Gambit (1. d4 d5 2. c4)",
    bestSuitedFor:
      'Classical positional players who value center control & queenside pressure',
    planSummary:
      'White uses the c4 flank pawn to pressure d5 and open the c-file; Black defends solidly (...e6 or ...c6) and prepares ...c5 or ...e5.',
  },
  {
    match: /Nimzo-?Indian/i,
    openingName: 'Queen Pawn & Flank Opening (1. d4 Nf6 2. c4)',
    defenseName: 'Nimzo-Indian Defense (2... e6 3... Bb4)',
    bestSuitedFor:
      'Universal, high-level positional players comfortable with doubled pawns vs bishop pair',
    planSummary:
      'Black pins the c3 knight to control e4 and fracture White’s pawns; White aims for the bishop pair and central expansion with e4.',
  },
  {
    match: /Bogo-?Indian/i,
    openingName: 'Queen Pawn Opening (1. d4 Nf6 2. c4)',
    defenseName: 'Bogo-Indian Defense (2... e6 3. Nf3 Bb4+)',
    bestSuitedFor: 'Solid positional players seeking clean, low-risk equality',
    planSummary:
      'Black checks on b4 to trade off or loosen White’s queenside coordination; White seeks a slight space edge.',
  },
  {
    match: /Queen'?s?\s*Indian/i,
    openingName: 'Queen Pawn Opening (1. d4 Nf6 2. c4)',
    defenseName: "Queen's Indian Defense (2... e6 3. Nf3 b6)",
    bestSuitedFor: 'Patient positional strategists fighting over e4',
    planSummary:
      'Black fianchettoes on b7 to control e4; White counters with g3–Bg2 to contest the long diagonal.',
  },
  {
    match: /King'?s?\s*Indian/i,
    openingName: 'Queen Pawn & Flank Opening (1. d4 Nf6 2. c4)',
    defenseName: "King's Indian Defense (...g6, ...Bg7, ...d6)",
    bestSuitedFor:
      'Dynamic attacking specialists who love king hunts and sharp pawn breaks',
    planSummary:
      'White expands on the queenside with c5; Black shuts or storms the kingside with ...e5 and ...f5–f4.',
  },
  {
    match: /Grunfeld|Grünfeld/i,
    openingName: 'Queen Pawn Opening (1. d4 Nf6 2. c4)',
    defenseName: 'Grünfeld Defense (3... d5)',
    bestSuitedFor:
      'Concrete calculators who thrive on piece pressure against a big pawn center',
    planSummary:
      'White builds a massive e4–d4 center; Black targets d4 relentlessly with ...Bg7, ...c5, and ...Nc6.',
  },
  {
    match: /Catalan/i,
    openingName: 'Catalan Opening (1. d4 ... 2. c4 ... g3)',
    bestSuitedFor: 'Strategic technicians & endgame masters',
    planSummary:
      'White pairs a d4–c4 center with a powerful g2 bishop slicing across the long diagonal; Black fights to hold queenside pawns or neutralize Bg2.',
  },
  {
    match: /Dutch/i,
    openingName: 'Queen Pawn Opening (1. d4)',
    defenseName: 'Dutch Defense (1... f5)',
    bestSuitedFor:
      'Aggressive, offbeat players looking for kingside attacking games as Black',
    planSummary:
      'Black fights for control of e4 and kingside space from move 1; White develops harmoniously (g3, Bg2, c4) to exploit light-square gaps.',
  },
  {
    match: /Old Benoni/i,
    openingName: "Queen's Pawn Opening (1. d4)",
    defenseName: 'Old Benoni Defense (1... c5)',
    bestSuitedFor: 'Unconventional, tactical counter-attackers',
    planSummary:
      'Black immediately challenges d4 on move 1; White can advance d5 for space or transpose into English/Sicilian structures.',
  },
  {
    match: /Budapest/i,
    openingName: 'Queen Pawn Opening (1. d4 Nf6 2. c4)',
    defenseName: 'Budapest Gambit (2... e5)',
    bestSuitedFor: 'Trap-savvy gambit players seeking swift piece activity',
    planSummary:
      'Black sacrifices a pawn for rapid development and pressure on e5; White aims to return the pawn safely for a structural edge.',
  },
  {
    match: /Benoni|Benko/i,
    openingName: 'Queen Pawn Opening (1. d4 Nf6 2. c4)',
    bestSuitedFor: 'Tactical, asymmetrical counter-attackers',
    planSummary:
      'Black creates immediate pawn tension on the queenside or center; White tries to consolidate its central space advantage.',
  },
  {
    match: /Indian Defense/i,
    openingName: "Queen's Pawn & Flank Opening (1. d4 Nf6 2. c4)",
    defenseName: 'Indian Defense (1... Nf6)',
    bestSuitedFor: 'Flexible universal players keeping center options open',
    planSummary:
      'Black prevents an immediate e4 push while keeping Nimzo, King’s Indian, or Grünfeld setups available.',
  },
  {
    match: /English/i,
    openingName: 'English Opening (1. c4)',
    bestSuitedFor:
      'Flexible, positional players who enjoy transpositions and flank pressure',
    planSummary:
      'White controls d5 from the flank and builds smoothly with Nc3, g3, and Bg2; Black chooses between symmetrical lines, reversed Sicilians, or central ...d5.',
  },
  {
    match: /Reti|Réti/i,
    openingName: 'Réti Opening (1. Nf3)',
    bestSuitedFor: 'Hypermodern, flexible players who delay pawn commitments',
    planSummary:
      'White controls e5 and d4 with pieces first and fianchettoes bishops; Black claims central space or mirrors solidly.',
  },
  {
    match: /Bird/i,
    openingName: "Bird's Opening (1. f4)",
    bestSuitedFor: 'Flank attacking players who enjoy a reversed Dutch structure',
    planSummary:
      'White seizes control of e5 early and builds kingside pressure with Nf3, e3, and b3/Bb2; Black challenges with ...d5 or the From Gambit (...e5).',
  },
  {
    match: /Nimzo-?Larsen/i,
    openingName: 'Nimzo-Larsen Attack (1. b3)',
    bestSuitedFor: 'Creative hypermodern players aiming for long-diagonal pressure',
    planSummary:
      'White fianchettoes on b2 to target e5 and f6; Black builds a solid pawn center with ...e5 or ...d5.',
  },
  {
    match: /Hungarian|Sokolsky|Anderssen|Ware|Clemenz|Kadas|Durkin|Amar|Barnes|Grob/i,
    openingName: 'Flank / Offbeat Opening',
    bestSuitedFor: 'Unorthodox, creative players taking opponents out of book on move 1',
    planSummary:
      'White uses uncommon flank pawn or knight moves to sidestep main theory while Black claims central space with ...e5 or ...d5.',
  },
  {
    match: /Van'?t Kruijs/i,
    openingName: "Van't Kruijs Opening (1. e3)",
    bestSuitedFor: 'Patient, flexible players aiming for reversed French/Sicilian setups',
    planSummary:
      'White opens modestly to prepare d4 or c4 while avoiding early theoretical traps; Black can seize the center with ...d5 or ...e5.',
  },
  {
    match: /Van Geet/i,
    openingName: 'Van Geet / Dunst Opening (1. Nc3)',
    bestSuitedFor: 'Flexible tacticians comfortable transposing into Vienna, Sicilian, or Veresov structures',
    planSummary:
      'White develops the queenside knight immediately to support e4 or d4; Black challenges central squares with ...d5 or ...c5.',
  },
  {
    match: /Mieses|Saragossa/i,
    openingName: 'Closed / Semi-Open Setup (1. c3 / 1. d3)',
    bestSuitedFor: 'Solid positional players preferring quiet maneuvering over sharp theory',
    planSummary:
      'White builds a compact central pawn chain before expanding; Black develops harmoniously and claims central space.',
  },
  {
    match: /Nimzowitsch Defense/i,
    openingName: "King's Pawn Opening (1. e4)",
    defenseName: 'Nimzowitsch Defense (1... Nc6)',
    bestSuitedFor: 'Resourceful counter-attackers who enjoy offbeat piece play',
    planSummary:
      'Black pressures e4 and d4 with the knight first; White advances d4 to claim space while Black counters with ...d5 or ...e5.',
  },
  {
    match: /St\.?\s*George/i,
    openingName: "King's Pawn Opening (1. e4)",
    defenseName: 'St. George Defense (1... a6)',
    bestSuitedFor: 'Unconventional queenside flank players',
    planSummary:
      'Black prepares immediate ...b5 and ...Bb7 counterplay; White builds a broad pawn center with d4 and c4.',
  },
  {
    match: /Wayward Queen/i,
    openingName: 'Wayward Queen Attack (1. e4 e5 2. Qh5)',
    defenseName: "King's Pawn Defense (1... e5)",
    bestSuitedFor: 'Aggressive early-attack players (White) & sharp defenders (Black)',
    planSummary:
      'White immediately targets e5 and f7; Black defends e5 with ...Nc6 and gains development tempo chasing the queen with ...g6 and ...Nf6.',
  },
  {
    match: /Latvian|Elephant/i,
    openingName: "King's Knight Opening (1. e4 e5 2. Nf3)",
    bestSuitedFor: 'Tactical gambit specialists thriving in chaotic early complications',
    planSummary:
      'Black immediately counter-gambits in the center or on f5; White grabs material or rapid central development to punish premature attacks.',
  },
  {
    match: /Ponziani/i,
    openingName: 'Ponziani Opening (1. e4 e5 2. Nf3 Nc6 3. c3)',
    defenseName: 'Classical 2... Nc6 Setup',
    bestSuitedFor: 'Tactical club players aiming for a fast d4 central break',
    planSummary:
      'White prepares d4 with pawn support; Black strikes immediately with ...Nf6 or ...d5 to exploit the c3 square being taken from Nb1.',
  },
  {
    match: /Englund/i,
    openingName: "Queen's Pawn Opening (1. d4)",
    defenseName: 'Englund Gambit (1... e5)',
    bestSuitedFor: 'Trick-oriented blitz attackers (Black) & disciplined material holders (White)',
    planSummary:
      'Black sacrifices the e-pawn to lure White into traps; White returns or holds the pawn cleanly by developing Nc3, Bf4, and e3.',
  },
  {
    match: /Horwitz|Polish Defense|Mikenas|Chigorin|Torre|Blackmar-Diemer|Stonewall/i,
    openingName: "Queen's Pawn Opening (1. d4)",
    bestSuitedFor: 'Practical, attacking or structural specialists',
    planSummary:
      'Both sides battle around the d4/e5 central complex with asymmetric pawn breaks and piece outposts.',
  },
  {
    match: /King Pawn|King Knight/i,
    openingName: "King's Pawn Game (1. e4 e5)",
    bestSuitedFor: 'Open, tactical players who enjoy classic piece development',
    planSummary:
      'Both sides contest the center directly with e4/e5, develop knights and bishops rapidly, and castle early before central breaks.',
  },
  {
    match: /Queen Pawn/i,
    openingName: "Queen's Pawn Game (1. d4)",
    bestSuitedFor: 'Structured, positional players who favor solid central battles',
    planSummary:
      'Both sides contest d4/e5 with pawns and minor pieces while preparing c4 or ...c5 breaks.',
  },
  {
    match: /Custom Position/i,
    openingName: 'Custom Setup / Endgame',
    defenseName: 'Custom Position',
    bestSuitedFor: 'Endgame technicians & tactical puzzle analysts',
    planSummary:
      'Analyze king activity, pawn breaks, and tactical motifs directly from this custom starting setup.',
  },
];

function inferDefenseFromMoves(
  plies: ReadonlyArray<Pick<PlyAnalysis, 'san'>>,
  openingName: string
): string {
  if (/Custom Position/i.test(openingName)) {
    return 'Custom / Endgame Setup';
  }

  const w1 = plies[0]?.san;
  const b1 = plies[1]?.san;
  const b2 = plies[3]?.san;

  if (w1 && !b1) {
    return 'Awaiting Black’s reply';
  }

  if (w1 === 'e4') {
    if (b1 === 'c5') return 'Sicilian Defense (1... c5)';
    if (b1 === 'e6') return 'French Defense (1... e6)';
    if (b1 === 'c6') return 'Caro-Kann Defense (1... c6)';
    if (b1 === 'd5') return 'Scandinavian Defense (1... d5)';
    if (b1 === 'Nf6') return "Alekhine's Defense (1... Nf6)";
    if (b1 === 'd6' || b1 === 'g6') return 'Pirc / Modern Defense';
    if (b1 === 'b6') return "Owen's Defense (1... b6)";
    if (b1 === 'Nc6') return 'Nimzowitsch Defense (1... Nc6)';
    if (b1 === 'a6') return 'St. George Defense (1... a6)';
    if (b1 === 'e5') {
      if (b2 === 'Nc6') return 'Classical 2... Nc6 Setup';
      if (b2 === 'Nf6') return "Petrov's Defense (2... Nf6)";
      if (b2 === 'd6') return 'Philidor Defense (2... d6)';
      return 'Symmetrical King Pawn Defense (1... e5)';
    }
  }

  if (w1 === 'd4') {
    if (b1 === 'Nf6') return 'Indian Defense Setup (1... Nf6)';
    if (b1 === 'd5') return 'Classical 1... d5 Defense';
    if (b1 === 'f5') return 'Dutch Defense (1... f5)';
    if (b1 === 'e5') return 'Englund Gambit (1... e5)';
    if (b1 === 'e6' || b1 === 'c5') return 'Benoni / Semi-Closed Defense';
  }

  if (w1 === 'c4') {
    if (b1 === 'e5') return 'Reversed Sicilian (1... e5)';
    if (b1 === 'c5') return 'Symmetrical English Defense (1... c5)';
    if (b1 === 'Nf6') return 'Anglo-Indian Defense (1... Nf6)';
  }

  if (b1 === 'e5') return 'Open Central Reply (1... e5)';
  if (b1 === 'd5') return 'Classical Central Reply (1... d5)';
  if (b1 === 'Nf6') return 'Flexible Knight Setup (1... Nf6)';
  if (b1 === 'c5') return 'Flank Counter-Setup (1... c5)';
  if (b1 === 'e6') return 'Solid Pawn Setup (1... e6)';
  if (b1 === 'c6') return 'Solid Triangle Setup (1... c6)';
  if (b1 === 'g6') return 'Fianchetto Setup (1... g6)';

  return 'Classical Symmetrical / Developing Defense';
}

function splitOpeningAndDefense(
  ecoName: string,
  plies: ReadonlyArray<Pick<PlyAnalysis, 'san'>>
): { openingName: string; defenseName: string } {
  const colonIdx = ecoName.indexOf(':');
  if (colonIdx !== -1) {
    const left = ecoName.slice(0, colonIdx).trim();
    const right = ecoName.slice(colonIdx + 1).trim();
    if (/Defense/i.test(left) && !/Defense/i.test(right)) {
      return {
        openingName: inferOpeningByEcoOrMove(plies, left),
        defenseName: `${left}: ${right}`,
      };
    }
    return {
      openingName: left,
      defenseName: right,
    };
  }

  if (/Defense/i.test(ecoName)) {
    return {
      openingName: inferOpeningByEcoOrMove(plies, ecoName),
      defenseName: ecoName,
    };
  }

  return {
    openingName: ecoName,
    defenseName: inferDefenseFromMoves(plies, ecoName),
  };
}

function inferOpeningByEcoOrMove(
  plies: ReadonlyArray<Pick<PlyAnalysis, 'san'>>,
  fallback: string
): string {
  const w1 = plies[0]?.san;
  if (w1 === 'e4') return "King's Pawn Opening (1. e4)";
  if (w1 === 'd4') return "Queen's Pawn Opening (1. d4)";
  if (w1 === 'c4') return 'English Opening (1. c4)';
  if (w1 === 'Nf3') return 'Réti Opening (1. Nf3)';
  if (w1 === 'f4') return "Bird's Opening (1. f4)";
  if (w1 === 'b3') return 'Nimzo-Larsen Attack (1. b3)';
  if (w1 === 'Nc3') return 'Van Geet Opening (1. Nc3)';
  if (w1 === 'e3') return "Van't Kruijs Opening (1. e3)";
  if (w1 === 'd3') return 'Mieses Opening (1. d3)';
  if (w1 === 'c3') return 'Saragossa Opening (1. c3)';
  return fallback;
}

interface EffectiveMove {
  san: string;
  uci: string;
  opening?: EcoOpening;
}

function resolveActiveOpeningState(
  opening: EcoOpening,
  plies: PlyAnalysis[],
  currentPlyIndex: number,
  exploredFen?: string,
  exploration?: ExplorationState | null
): {
  activeOpening: EcoOpening;
  contextMoves: ReadonlyArray<Pick<PlyAnalysis, 'san'>>;
  differsFromGame: boolean;
  isFreePlay: boolean;
} {
  const isFreePlay = plies.length === 0 && Boolean(exploration);

  if (exploration) {
    const basePlies = plies.slice(0, exploration.anchorPlyIndex);
    const branchMoves = exploration.moves.slice(0, exploration.activeStep);
    const effectiveMoves: EffectiveMove[] = [
      ...basePlies.map((p) => ({
        san: p.san,
        uci: p.uci,
        opening: p.opening ?? lookupEcoOpening(p.fenAfter),
      })),
      ...branchMoves.map((m) => ({
        san: m.san,
        uci: m.uci,
        opening: lookupEcoOpening(m.fenAfter),
      })),
    ];

    const divergedFromGame =
      plies.length > 0 &&
      (effectiveMoves.length > plies.length ||
        effectiveMoves.some((m, idx) => m.uci !== plies[idx]?.uci));

    if (isFreePlay || divergedFromGame) {
      let bestBranchOpening: EcoOpening | undefined;
      for (let i = effectiveMoves.length - 1; i >= 0; i--) {
        const cand = effectiveMoves[i]?.opening;
        if (!cand) continue;
        if (!bestBranchOpening) bestBranchOpening = cand;
        if (!GENERIC_ECO_NAMES.has(cand.name)) {
          bestBranchOpening = cand;
          break;
        }
      }

      if (!bestBranchOpening && exploredFen) {
        bestBranchOpening = lookupEcoOpening(exploredFen);
      }

      const activeOpening: EcoOpening =
        bestBranchOpening ??
        (effectiveMoves.length === 0
          ? { eco: '—', name: 'Starting Position' }
          : {
              eco: 'A00',
              name: inferOpeningByEcoOrMove(effectiveMoves, 'Custom Position'),
            });

      const differsFromGame =
        divergedFromGame &&
        (activeOpening.name !== opening.name || activeOpening.eco !== opening.eco);

      return {
        activeOpening,
        contextMoves: effectiveMoves,
        differsFromGame,
        isFreePlay,
      };
    }

    // Exploration matches the main game path so far (e.g. activeStep === 0 or replayed game move)
    let matchedInPath: EcoOpening | undefined;
    for (let i = effectiveMoves.length - 1; i >= 0; i--) {
      if (effectiveMoves[i]?.opening) {
        matchedInPath = effectiveMoves[i].opening;
        break;
      }
    }
    const activeOpening =
      matchedInPath &&
      (!GENERIC_ECO_NAMES.has(matchedInPath.name) || GENERIC_ECO_NAMES.has(opening.name))
        ? matchedInPath
        : opening;

    return {
      activeOpening,
      contextMoves: plies.length > 0 ? plies : effectiveMoves,
      differsFromGame: false,
      isFreePlay,
    };
  }

  // Fallback when only exploredFen is passed (without ExplorationState)
  const exploredMatch = exploredFen ? lookupEcoOpening(exploredFen) : undefined;
  if (exploredMatch) {
    const differs =
      plies.length > 0 &&
      !GENERIC_ECO_NAMES.has(exploredMatch.name) &&
      (exploredMatch.name !== opening.name || exploredMatch.eco !== opening.eco);
    if (!GENERIC_ECO_NAMES.has(exploredMatch.name) || GENERIC_ECO_NAMES.has(opening.name)) {
      return {
        activeOpening: exploredMatch,
        contextMoves: plies,
        differsFromGame: differs,
        isFreePlay: false,
      };
    }
  }

  let activeOpening = opening;
  if (currentPlyIndex > 0) {
    let plyMatch: EcoOpening | undefined;
    for (let i = Math.min(currentPlyIndex, plies.length) - 1; i >= 0; i--) {
      if (plies[i]?.opening) {
        plyMatch = plies[i].opening!;
        break;
      }
    }
    if (
      plyMatch &&
      (!GENERIC_ECO_NAMES.has(plyMatch.name) || GENERIC_ECO_NAMES.has(opening.name))
    ) {
      activeOpening = plyMatch;
    }
  }

  return {
    activeOpening,
    contextMoves: plies,
    differsFromGame: false,
    isFreePlay: false,
  };
}

/**
 * Returns the live ECO opening badge for the PlayerBar, syncing with both game plies
 * and any explored / free-play variation.
 */
export function getVisibleEcoOpening(
  opening: EcoOpening,
  plies: PlyAnalysis[],
  currentPlyIndex: number,
  exploredFen?: string,
  exploration?: ExplorationState | null
): EcoOpening {
  return resolveActiveOpeningState(
    opening,
    plies,
    currentPlyIndex,
    exploredFen,
    exploration
  ).activeOpening;
}

/**
 * Produces a structured Opening & Defense guide explaining the opening name,
 * defense name, who it best suits, and key strategic plans.
 */
export function getOpeningGuide(
  opening: EcoOpening,
  plies: PlyAnalysis[],
  currentPlyIndex: number,
  exploredFen?: string,
  exploration?: ExplorationState | null
): OpeningGuide {
  const { activeOpening, contextMoves, differsFromGame, isFreePlay } =
    resolveActiveOpeningState(
      opening,
      plies,
      currentPlyIndex,
      exploredFen,
      exploration
    );

  if (activeOpening.name === 'Starting Position') {
    return {
      eco: activeOpening.eco || '—',
      openingName: 'Starting Position',
      defenseName: 'Play any move on the board',
      bestSuitedFor: 'Open-ended exploration & opening prep',
      planSummary:
        'Drag pieces on the board to test openings, see live Stockfish 19 NNUE lines, and identify the resulting opening & defense.',
      differsFromGame: false,
      isFreePlay,
    };
  }

  const rawName = activeOpening.name || 'Unclassified Opening';
  const eco = activeOpening.eco || 'A00';
  const split = splitOpeningAndDefense(rawName, contextMoves);

  for (const rule of SPECIFIC_RULES) {
    if (rule.match.test(rawName)) {
      const defenseName =
        contextMoves.length === 1
          ? 'Awaiting Black’s reply'
          : (rule.defenseName ?? split.defenseName);
      return {
        eco,
        openingName: rule.openingName ?? split.openingName,
        defenseName,
        bestSuitedFor: rule.bestSuitedFor,
        planSummary: rule.planSummary,
        differsFromGame,
        isFreePlay,
      };
    }
  }

  return {
    eco,
    openingName: split.openingName,
    defenseName: split.defenseName,
    bestSuitedFor:
      'Balanced all-round players prioritizing development & center control',
    planSummary:
      'Both sides fight for central pawn control, rapid minor-piece development, and early castling before launching tactical operations.',
    differsFromGame,
    isFreePlay,
  };
}
