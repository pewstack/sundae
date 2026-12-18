export const hairStyles = [
  'waves',
  'curls',
  'bun',
  'bob',
  'long',
  'crop',
  'coils',
  'locs',
  'fringe',
  'braids',
  'quiff',
  'bald',
] as const;

type HairStyle = (typeof hairStyles)[number];

type HairLayer = {
  shape: string;
  shine: string;
};

const hair: Record<HairStyle, { back?: HairLayer; front?: HairLayer }> = {
  waves: {
    back: {
      shape:
        'M18 67Q8 61 14 49Q8 43 14 33Q10 19 22 17Q26 6 36 10Q47 2 55 14Q68 15 65 32Q74 41 66 51Q70 63 58 68Z',
      shine: 'M16 31Q15 25 21 24M17 53Q15 57 20 60M64 53Q63 59 58 59',
    },
    front: {
      shape:
        'M21 36Q16 22 27 16Q37 10 50 14Q63 18 58 35Q56 25 50 23Q44 22 42 18Q38 23 31 23Q24 24 21 36Z',
      shine: 'M25 21Q28 15 34 16M50 18Q56 19 57 25',
    },
  },
  curls: {
    front: {
      shape:
        'M22 36Q13 32 16 24Q11 15 23 14Q24 5 34 9Q41 1 50 9Q60 5 60 17Q69 23 57 36L54 33L52 21Q48 25 41 22Q35 26 29 21L25 22Z',
      shine: 'M19 25Q19 20 24 20M33 16Q36 11 42 13M51 17Q54 16 55 19',
    },
  },
  bun: {
    back: {
      shape: 'M31 19C22 -3 58 -6 55 14Q55 21 49 24Z',
      shine: 'M35 10Q38 5 45 6',
    },
    front: {
      shape:
        'M21 36C12 8 53 5 59 24Q61 30 58 36Q55 25 48 23Q43 22 40 17Q37 23 29 23L32 20Q24 24 21 36Z',
      shine: 'M23 24Q25 19 32 17M47 17Q52 18 55 23',
    },
  },
  bob: {
    back: {
      shape: 'M9 49C21 42 8 10 38 9C67 6 60 39 71 49Q63 58 40 55Q17 58 9 49Z',
      shine: 'M15 49Q20 47 20 40M63 44L65 48',
    },
    front: {
      shape: 'M22 42C16 26 20 10 41 10Q62 9 60 39Q54 29 51 18Q42 24 29 23L33 20Q27 21 25 26Z',
      shine: 'M24 22Q29 15 41 15M48 14L51 15',
    },
  },
  long: {
    back: {
      shape: 'M11 70C19 49 8 10 39 9C68 6 60 42 70 70Z',
      shine: 'M18 45Q16 31 21 23M61 47Q60 55 63 60',
    },
    front: {
      shape: 'M21 36C16 3 62 0 59 35Q51 23 44 16Q41 21 31 23Q24 24 21 36Z',
      shine: 'M24 24Q27 17 35 15M50 17Q53 19 54 22',
    },
  },
  crop: {
    front: {
      shape: 'M21 34Q18 11 40 11Q62 11 59 34L56 35L54 23L48 21Q41 24 30 21L26 23L24 35Z',
      shine: 'M27 18Q31 15 37 15M43 15L46 15',
    },
  },
  coils: {
    back: {
      shape:
        'M19 51Q11 52 11 45Q2 41 8 32Q4 24 13 21Q12 11 23 12Q26 4 34 7Q41 0 48 7Q58 4 60 14Q70 12 69 23Q78 28 72 36Q76 46 66 47Q62 56 52 51Z',
      shine: 'M12 30Q11 26 16 26M17 20Q17 16 21 16M62 19Q65 19 65 22M69 37Q71 42 66 42',
    },
    front: {
      shape:
        'M22 36Q13 26 24 17L31 12L49 11Q69 17 58 36Q57 30 54 27Q52 25 51 21Q45 24 41 19Q35 24 30 20Q30 25 26 25Z',
      shine: 'M26 18Q27 13 32 14M39 14Q43 10 47 14M55 22Q60 21 60 26',
    },
  },
  locs: {
    back: {
      shape:
        'M16 32Q16 11 39 10Q64 9 64 33L68 55Q67 62 62 58L60 45L61 62Q58 68 55 62L54 55L52 64H26L25 51L23 61Q18 67 17 60L19 44L15 57Q10 60 10 54Z',
      shine: 'M16 42L14 50M22 48L21 54M64 42L65 49',
    },
    front: {
      shape:
        'M20 33Q13 31 17 23Q15 17 23 14Q26 7 34 9Q40 4 47 9Q60 7 62 19Q68 26 60 35L58 42Q55 45 54 41L54 22Q53 25 49 23L47 17Q45 27 40 24L39 18Q35 25 31 23L32 18Q29 24 26 24L23 41Q19 44 19 39Z',
      shine: 'M21 25Q22 20 26 18M30 18L35 13M42 13L41 18M50 13Q54 14 55 18M60 24L59 29',
    },
  },
  fringe: {
    back: {
      shape: 'M15 60L15 31Q15 8 39 8Q65 8 65 31L66 60Z',
      shine: 'M19 44L19 53M61 38L62 55',
    },
    front: {
      shape: 'M20 42L18 28Q19 9 39 9Q62 8 62 28L60 44L56 23L48 23L46 16L45 23H33L32 19L31 23H24Z',
      shine: 'M23 21Q24 18 29 16M34 14L38 13M54 17L56 21',
    },
  },
  braids: {
    back: {
      shape:
        'M20 31Q20 9 40 10Q62 10 60 32Q67 37 62 44Q68 49 63 54Q69 59 63 64Q66 67 65 72Q56 71 58 64Q52 61 56 55Q50 52 54 46H26Q30 52 24 55Q28 61 22 64Q24 71 15 72Q14 67 17 64Q11 59 17 54Q12 49 18 44Q13 37 20 31Z',
      shine: 'M17 49L20 52M21 57L18 60M63 49L60 52M59 57L62 60',
    },
    front: {
      shape:
        'M21 35C15 19 28 6 40 11C54 6 65 23 59 35Q55 24 50 23Q43 21 40 16Q37 21 30 23Q25 24 21 35Z',
      shine: 'M24 22Q26 17 34 15M47 15Q53 17 56 22',
    },
  },
  quiff: {
    front: {
      shape:
        'M20 34Q16 27 20 20Q13 14 18 9Q23 12 36 7Q52 2 55 14Q67 17 59 35H56L53 22Q52 19 50 19Q40 27 25 21L23 35Z',
      shine: 'M24 16Q30 16 37 13Q43 10 47 12M39 19L45 17M56 19L58 23',
    },
  },
  bald: {},
};

export function drawHair(props: { style: HairStyle; color: string; highlight: string }) {
  const { back, front } = hair[props.style];

  function drawLayer(layer?: HairLayer) {
    return layer
      ? `<path fill="${props.color}" d="${layer.shape}"/><path stroke="${props.highlight}" stroke-width="2.1" d="${layer.shine}"/>`
      : '';
  }

  return { back: drawLayer(back), front: drawLayer(front) };
}
