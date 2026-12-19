import {
  beardStyles,
  browStyles,
  detailStyles,
  drawExpression,
  drawFace,
  eyeStyles,
  faceShapes,
  mouthStyles,
} from './Face';
import { drawHair, hairStyles } from './Hair';
import { drawAccessories, drawOutfit, earringStyles, glassesStyles, outfits } from './Outfit';

const metals = ['ink', 'tortoise', 'gold', 'silver', 'pearl', 'coral', 'plum', 'ocean'] as const;

export const avatarOptions = {
  skin: ['ivory', 'peach', 'sand', 'honey', 'amber', 'bronze', 'umber', 'cocoa'],
  shape: faceShapes,
  detail: detailStyles,
  hair: hairStyles,
  hairColor: ['pine', 'espresso', 'chestnut', 'auburn', 'copper', 'blond', 'ash', 'silver'],
  beard: beardStyles,
  eyes: eyeStyles,
  brows: browStyles,
  mouth: mouthStyles,
  outfit: outfits,
  fabric: ['evergreen', 'sage', 'ocean', 'denim', 'plum', 'berry', 'clay', 'ochre'],
  background: ['mint', 'lemon', 'apricot', 'rose', 'lilac', 'sky', 'aqua', 'stone'],
  glasses: glassesStyles,
  glassesColor: metals,
  earrings: earringStyles,
  earringColor: metals,
} as const;

export type AvatarDesign = {
  [Field in keyof typeof avatarOptions]: (typeof avatarOptions)[Field][number];
};

export const defaultAvatar: AvatarDesign = {
  skin: 'bronze',
  shape: 'oval',
  detail: 'blush',
  hair: 'waves',
  hairColor: 'pine',
  beard: 'none',
  eyes: 'happy',
  brows: 'soft',
  mouth: 'grin',
  outfit: 'crew',
  fabric: 'clay',
  background: 'lemon',
  glasses: 'none',
  glassesColor: 'ink',
  earrings: 'hoops',
  earringColor: 'gold',
};

// The five First Light portraits make useful starting points.
export const starters: AvatarDesign[] = [
  defaultAvatar,
  {
    ...defaultAvatar,
    skin: 'sand',
    hair: 'quiff',
    eyes: 'dots',
    mouth: 'smile',
    glasses: 'round',
    earrings: 'none',
    outfit: 'hoodie',
    fabric: 'ochre',
    background: 'sky',
  },
  {
    ...defaultAvatar,
    skin: 'ivory',
    hair: 'bun',
    hairColor: 'auburn',
    detail: 'freckles',
    eyes: 'dots',
    mouth: 'smile',
    earrings: 'studs',
    outfit: 'collar',
    fabric: 'evergreen',
    background: 'rose',
  },
  {
    ...defaultAvatar,
    skin: 'umber',
    hair: 'curls',
    beard: 'full',
    eyes: 'dots',
    brows: 'bold',
    earrings: 'none',
    detail: 'none',
    outfit: 'jacket',
    fabric: 'ocean',
    background: 'mint',
  },
  {
    ...defaultAvatar,
    skin: 'peach',
    hair: 'long',
    eyes: 'dots',
    mouth: 'smile',
    earrings: 'studs',
    fabric: 'evergreen',
    background: 'lilac',
  },
];

const fields = Object.keys(avatarOptions).filter((key): key is keyof AvatarDesign =>
  Object.hasOwn(avatarOptions, key),
);

export function sameAvatar(left: AvatarDesign, right: AvatarDesign) {
  return fields.every((field) => left[field] === right[field]);
}

export function randomAvatar() {
  const design = { ...defaultAvatar };
  for (const field of fields) {
    const choices = avatarOptions[field];
    const optional = field === 'beard' || field === 'glasses' || field === 'earrings';
    const value =
      optional && Math.random() < 0.5
        ? 'none'
        : choices[Math.floor(Math.random() * choices.length)];
    if (value) {
      Object.assign(design, { [field]: value });
    }
  }
  return design;
}

// Each tone pairs the face with a neck shadow and cheek color.
const tones = {
  ivory: ['#ffe1ba', '#f5bb91', '#e89475'],
  peach: ['#ffd19e', '#edae7c', '#e69163'],
  sand: ['#f3b77f', '#d98e5f', '#d97855'],
  honey: ['#e69b63', '#c17145', '#cb6446'],
  amber: ['#d58b58', '#a85f38', '#b85739'],
  bronze: ['#c27859', '#99512e', '#ad4d3e'],
  umber: ['#995638', '#713d29', '#d36d50'],
  cocoa: ['#794335', '#562f28', '#b95d4c'],
} as const;

const hairColors = {
  pine: ['#19372f', '#598578'],
  espresso: ['#392521', '#835745'],
  chestnut: ['#663925', '#a66342'],
  auburn: ['#914729', '#ce7548'],
  copper: ['#bd5a32', '#ef9651'],
  blond: ['#e6a543', '#ffdb83'],
  ash: ['#69746c', '#a2b3a5'],
  silver: ['#c4c6b9', '#fffdf3'],
} as const;

const colors = {
  ink: '#19372f',
  tortoise: '#804225',
  gold: '#ffc55a',
  silver: '#c4c6b9',
  pearl: '#fffdf3',
  coral: '#dd6046',
  plum: '#795279',
  ocean: '#355b67',
  evergreen: '#2c765f',
  sage: '#81964e',
  denim: '#4469a1',
  berry: '#aa4455',
  clay: '#b75839',
  ochre: '#df9550',
  mint: '#cde9d9',
  lemon: '#ffebae',
  apricot: '#ffd7b7',
  rose: '#f9ced0',
  lilac: '#dfd6f5',
  sky: '#cce0f9',
  aqua: '#c1e7eb',
  stone: '#e5e5db',
};

export function avatarSwatches(design: AvatarDesign) {
  return {
    skin: tones[design.skin][0],
    hairColor: hairColors[design.hairColor][0],
    fabric: colors[design.fabric],
    background: colors[design.background],
    glassesColor: colors[design.glassesColor],
    earringColor: colors[design.earringColor],
  };
}

function svg(viewBox: string, art: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="none" color="#19372f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`;
}

// Show the face on its own when glasses, hair or a beard could obscure a choice.
export function renderAvatar(design: AvatarDesign, feature?: keyof AvatarDesign) {
  if (feature === 'eyes' || feature === 'brows' || feature === 'mouth') {
    const { viewBox, art } = drawExpression(design, feature);
    return svg(viewBox, art);
  }
  const [skin, shadow, blush] = tones[design.skin];
  const [hair, highlight] = hairColors[design.hairColor];
  const portrait = !feature || feature === 'hair' || feature === 'outfit';
  const glasses = portrait || feature === 'glasses' ? design.glasses : 'none';
  const earrings = portrait || feature === 'earrings' ? design.earrings : 'none';
  const { back, front } = drawHair({
    style: portrait ? design.hair : 'bald',
    color: hair,
    highlight,
  });
  const outfit = portrait
    ? drawOutfit({
        outfit: design.outfit,
        color: colors[design.fabric],
        shadow,
      })
    : '';
  const face = drawFace({
    ...design,
    beard: portrait || feature === 'beard' ? design.beard : 'none',
    skin,
    shadow,
    blush,
    hair,
    highlight,
    glasses: glasses !== 'none',
  });
  const accessories = drawAccessories({
    glasses,
    earrings,
    ...avatarSwatches(design),
  });
  const background = feature
    ? ''
    : `<rect width="80" height="80" fill="${colors[design.background]}"/>`;
  const viewBox = portrait ? '0 0 80 80' : '14 11 52 52';
  return svg(viewBox, `${background}${back}${outfit}${face}${front}${accessories}`);
}
