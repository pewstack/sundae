export const outfits = [
  'crew',
  'collar',
  'hoodie',
  'jacket',
  'stripes',
  'turtleneck',
  'overalls',
  'vNeck',
] as const;

export const glassesStyles = [
  'none',
  'round',
  'square',
  'catEye',
  'aviator',
  'sunglasses',
] as const;
export const earringStyles = ['none', 'studs', 'hoops', 'drops', 'stars'] as const;

const clothes = {
  crew: `
    <path d="M6 84Q10 65 29 59Q40 73 51 59Q70 64 74 84Z"/>
    <path fill="none" stroke="#fff5d8" stroke-width="2.4" d="M27 63Q40 79 53 63"/>`,
  collar: `
    <path d="M7 84Q10 66 29 59L40 65L51 59Q70 65 74 84Z"/>
    <g fill="#fffdf3">
      <path d="M28 58L40 65L30 74L22 62ZM40 65L52 58L58 62L50 74Z"/>
      <circle cx="40" cy="73" r="1.7"/>
    </g>`,
  hoodie: `
    <path d="M5 84Q7 71 15 65Q11 52 30 54L40 64L50 54Q69 52 65 65Q74 71 75 84Z"/>
    <path fill="#19372f" fill-opacity=".26" d="M19 58Q24 55 30 56L40 64L50 56Q56 55 61 58L40 68Z"/>
    <path fill="none" stroke="#fff5d8" stroke-width="2.5" d="M31 67L30 77M49 67L50 75"/>`,
  jacket: `
    <path d="M5 84Q10 64 30 58L40 64L50 58Q72 64 75 84Z"/>
    <path fill="#fffdf3" d="M30 58L40 64L50 58L44 84H36Z"/>
    <path fill="#19372f" fill-opacity=".32" d="M30 58L36 84L22 70L27 67L21 65ZM50 58L44 84L58 70L53 67L59 65Z"/>`,
  stripes: `
    <path d="M5 84L9 75L12 70L16 66Q21 62 29 59Q40 69 51 59Q59 62 64 66L68 70L71 75L75 84Z"/>
    <path fill="#fff5d8" d="M16 66Q40 71 64 66L68 70Q40 75 12 70ZM9 75Q40 79 71 75L73 79Q40 83 7 79Z"/>`,
  turtleneck: `
    <path d="M7 84Q11 66 28 62L27 54Q40 58 53 54L52 62Q71 66 74 84Z"/>
    <path fill="none" stroke="#fff5d8" stroke-opacity=".32" stroke-width="2.4" d="M30 62Q39 66 50 62M25 67L22 72M55 67L58 72"/>`,
  overalls: `
    <path fill="#fff5d8" d="M6 84Q10 65 29 59Q40 71 51 59Q70 64 74 84Z"/>
    <path d="M20 63L27 59L30 69H50L53 59L60 63L56 83H24Z"/>
    <circle fill="#ffc55a" cx="28" cy="72" r="2.3"/>
    <circle fill="#ffc55a" cx="52" cy="72" r="2.3"/>`,
  vNeck: `
    <path d="M6 84Q10 64 29 59L40 70L51 59Q70 64 74 84Z"/>
    <path fill="none" stroke="#fff5d8" stroke-width="2.6" d="M25 61L40 75L55 61"/>`,
};

const glasses = {
  none: '',
  round: `
    <circle cx="31" cy="37.6" r="6.5"/>
    <circle cx="49" cy="37.6" r="6.5"/>
    <path d="M20 35L24.5 36M37.5 35.5H42.5M55.5 36L60 35"/>`,
  square: `
    <rect x="24" y="32" width="13" height="11" rx="3.5"/>
    <rect x="43" y="32" width="13" height="11" rx="3.5"/>
    <path d="M20 35H24M37 35H43M56 35H60"/>`,
  catEye: `
    <path d="M21 31.5Q31 31 37 34Q38 44 31 44Q24 44 21 31.5ZM59 31.5Q49 31 43 34Q42 44 49 44Q56 44 59 31.5Z"/>
    <path d="M37 35.5Q40 34 43 35.5M22 32L26 33M58 32L54 33"/>`,
  aviator: `
    <path stroke-width="1.7" d="M21 35H24M56 35H59M33 31.5H47M37 36Q40 34 43 36"/>
    <path d="M31 31.5C40 31 39 40 32 44Q23 48 24 37Q24 31.5 31 31.5ZM49 31.5C40 31 41 40 48 44Q57 48 56 37Q56 31.5 49 31.5Z"/>`,
  sunglasses: `
    <path d="M21 33.5H59"/>
    <path fill="#19372f" d="M23 33.5H37Q37 45 31 45Q23 45 23 33.5ZM43 33.5H57Q57 45 49 45Q43 45 43 33.5Z"/>
    <path stroke="#fffdf3" stroke-opacity=".7" stroke-width="1.8" d="M28 38L30 36M47 38L49 36"/>`,
};

const earrings = {
  none: '',
  studs: `
    <circle cx="22" cy="43" r="3.1"/><circle cx="58" cy="43" r="3.1"/>
    <path stroke="#fffdf3" stroke-opacity=".7" stroke-width="1.5" d="M21 42H21.5M57 42H57.5"/>`,
  hoops: `
    <path fill="none" stroke-width="2.3" d="M21 42C15 45 18 53 23 51Q27 49 24 45M59 42C65 45 62 53 57 51Q53 49 56 45"/>
    <path stroke="#fffdf3" stroke-opacity=".7" stroke-width="1.2" d="M19 50L21 51M59 51L61 50"/>`,
  drops: `
    <circle cx="22" cy="43" r="1.7"/><circle cx="58" cy="43" r="1.7"/>
    <path d="M22 45C10 57 30 57 22 45ZM58 45C70 57 50 57 58 45Z"/>
    <path stroke="#fffdf3" stroke-opacity=".7" stroke-width="1.5" d="M19 51L20 49M57 51L58 49"/>`,
  stars: `
    <path d="M22 42L23 46L27 47L23 48L22 52L21 48L17 47L21 46ZM58 42L59 46L63 47L59 48L58 52L57 48L53 47L57 46Z"/>`,
};

export function drawOutfit(props: {
  outfit: (typeof outfits)[number];
  color: string;
  shadow: string;
}) {
  return `<path fill="${props.shadow}" d="M31 48H49L52 64L40 74L28 64Z"/>
    <g fill="${props.color}">${clothes[props.outfit]}</g>`;
}

export function drawAccessories(props: {
  glasses: (typeof glassesStyles)[number];
  earrings: (typeof earringStyles)[number];
  glassesColor: string;
  earringColor: string;
}) {
  const frames = glasses[props.glasses];
  const jewelry = earrings[props.earrings];

  return [
    frames && `<g stroke="${props.glassesColor}" stroke-width="2">${frames}</g>`,
    jewelry &&
      `<g fill="${props.earringColor}" stroke="${props.earringColor}" stroke-width=".6">${jewelry}</g>`,
  ].join('');
}
