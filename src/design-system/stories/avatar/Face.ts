export const faceShapes = ['oval', 'round', 'square', 'heart'] as const;
export const eyeStyles = ['dots', 'happy', 'almond', 'wink', 'lashes'] as const;
export const browStyles = ['soft', 'arched', 'straight', 'bold', 'raised'] as const;
export const mouthStyles = ['smile', 'grin', 'laugh', 'smirk', 'relaxed'] as const;
export const detailStyles = ['none', 'blush', 'freckles', 'beautyMark'] as const;
export const beardStyles = ['none', 'stubble', 'mustache', 'goatee', 'full'] as const;

// Each jaw connects the same temples so all hairstyles fit the crown.
const jaws = {
  oval: 'C57 48 50 58 40 58S23 48 22 34',
  round: 'C63 47 51 55.5 40 55.5C28 55.5 17 47 22 34',
  square: 'L57 47Q56 56 46 57H34Q23 56 23 47Z',
  heart: 'Q58 45 47 54Q40 61 33 54Q22 45 22 34',
};

const dots = '<circle cx="32" cy="37" r="2"/><circle cx="48" cy="37" r="2"/>';
const eyes = {
  dots,
  happy: '<path stroke="currentColor" fill="none" d="M29 38Q32 33 35 38M45 38Q48 33 51 38"/>',
  almond: `<path fill="#fff9eb" d="M27.5 37Q32 32 36.5 37Q32 42 27.5 37M43.5 37Q48 32 52.5 37Q48 42 43.5 37"/>${dots}`,
  wink: '<circle cx="32" cy="37" r="2"/><path stroke="currentColor" fill="none" d="M45 37Q48 35 51 37"/>',
  lashes: `${dots}<path stroke="currentColor" d="M32 36L29 35M48 36L51 35"/>`,
};

const brows = {
  soft: '<path d="M29 32L34 31M46 31L51 32"/>',
  arched: '<path d="M29 32Q31 28 35 31M45 31Q49 28 51 32"/>',
  straight: '<path d="M29 31H35M45 31H51"/>',
  bold: '<path stroke-width="3.3" d="M29 31.5L35 30.5M45 30.5L51 31.5"/>',
  raised: '<path d="M30 30Q32 27 36 29M45 32Q48 31 51 32"/>',
};

const mouths = {
  smile: '<path stroke="currentColor" d="M35 47.5Q40 53 45 47"/>',
  grin: '<path fill="#fffdf5" d="M33 46.5Q40 48 47 46.5Q41 56 33 46.5"/>',
  laugh: `<path fill="currentColor" d="M33.5 46.5Q40 47 46.5 46.5C45 54 35 54 33.5 46.5"/>
    <path fill="#f29180" d="M36 51Q40 48 44 51Q40 53 36 51"/>`,
  smirk: '<path stroke="currentColor" d="M37 48Q43 49 46 47"/>',
  relaxed: '<path stroke="currentColor" d="M36 48H44"/>',
};

const details = {
  none: '',
  blush: '<path stroke-width="3" d="M28 42L32 43M48 43L52 42"/>',
  freckles: '<path d="M28 42H28.2M31 44H31.2M34 42H34.2M46 42H46.2M49 44H49.2M52 42H52.2"/>',
  beautyMark: '<circle stroke="none" fill="currentColor" cx="51" cy="44" r="1.25"/>',
};

const mustache = '<path d="M40 43Q36 41 31 46Q37 46 40 44.5Q44 46 49 46Q44 41 40 43Z"/>';
const beards = {
  none: '',
  stubble:
    '<path stroke="currentColor" stroke-width="1.3" opacity=".8" d="M27 46L27.5 47M30 49L30.5 50M34 51L34.5 52M38 53V54M42 53V54M46 51L45.5 52M50 49L49.5 50M53 46L52.5 47"/>',
  mustache,
  goatee: `${mustache}<path d="M32 48Q40 58 48 48Q48 59 40 59Q32 59 32 48"/>`,
  full: `${mustache}<path d="M22 37L30 44C31 56 49 56 50 44L58 37Q59 60 40 60Q21 60 22 37"/>
    <path stroke="currentColor" fill="none" d="M28 50Q29 53 32 54M48 54L50 52"/>`,
};

// A fine outline keeps white teeth and the whites of the eyes visible on light tiles.
export function drawExpression(
  props: {
    eyes: (typeof eyeStyles)[number];
    brows: (typeof browStyles)[number];
    mouth: (typeof mouthStyles)[number];
  },
  feature: 'eyes' | 'brows' | 'mouth',
) {
  if (feature === 'eyes') {
    const outline = props.eyes === 'almond' ? 'stroke="currentColor" stroke-width=".6"' : '';
    return {
      viewBox: '22 26 36 22',
      art: `<g fill="currentColor" ${outline}>${eyes[props.eyes]}</g>`,
    };
  }
  if (feature === 'brows') {
    return {
      viewBox: '22 20 36 22',
      art: `<g stroke="currentColor">${brows[props.brows]}</g>`,
    };
  }
  const outline = props.mouth === 'grin' ? 'stroke="currentColor" stroke-width=".9"' : '';
  return {
    viewBox: '26 40 28 17',
    art: `<g ${outline}>${mouths[props.mouth]}</g>`,
  };
}

export function drawFace(props: {
  shape: (typeof faceShapes)[number];
  eyes: (typeof eyeStyles)[number];
  brows: (typeof browStyles)[number];
  mouth: (typeof mouthStyles)[number];
  detail: (typeof detailStyles)[number];
  beard: (typeof beardStyles)[number];
  glasses: boolean;
  skin: string;
  shadow: string;
  blush: string;
  hair: string;
  highlight: string;
}) {
  // Lift the brows and let the frames define the bridge of the nose.
  const browTransform = props.glasses ? ' transform="translate(4 0) scale(.9)"' : '';
  return `<g fill="${props.skin}">
      <circle cx="23" cy="39" r="5"/><circle cx="57" cy="39" r="5"/>
      <path d="M22 34Q22 15 40 15Q58 15 58 34${jaws[props.shape]}"/>
    </g>
    <path stroke="${props.shadow}" d="M20.5 38L22 40M59.5 38L58 40"/>
    <g stroke="${props.blush}">${details[props.detail]}</g>
    <g stroke="currentColor"${browTransform}>${brows[props.brows]}</g>
    ${props.glasses ? '' : '<path stroke="currentColor" d="M40 37.5L38 41H41"/>'}
    <g fill="currentColor">${eyes[props.eyes]}</g>
    <g fill="${props.hair}" color="${props.beard === 'stubble' ? props.hair : props.highlight}">${beards[props.beard]}</g>
    ${mouths[props.mouth]}`;
}
