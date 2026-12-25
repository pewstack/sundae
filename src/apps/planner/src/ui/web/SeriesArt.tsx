function River(props: { wide?: boolean }) {
  return (
    <>
      <path fill="#E8F4EF" d="M0 0h216v120H0z" />
      <g transform={props.wide ? 'translate(58 0) scale(.5 1)' : undefined}>
        <circle cx="116" cy="45" r="21" fill="#FFB843" />
        <path
          d="M116 14V6m-12 10-3-7m-7 14-6-6m0 16-8-3m48-14 3-7m7 14 6-6m0 16 8-3"
          stroke="#FFB843"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </g>
      <path fill="#94D0BD" d="M0 38Q49 17 130 58L216 37V120H0Z" />
      <path fill="#7DBEAB" d="M40 77Q168 17 216 28V120H40Z" />
      <path fill="#65AC98" d="M0 51Q64 48 165 83L216 60V120H0Z" />
      <path fill="#438673" d="M73 87Q146 52 216 48V120H0Z" />
      <path fill="#2C6D5E" d="M0 74Q73 68 123 90L216 65V120H0Z" />
      <path fill="#1E594D" d="M0 94Q89 92 141 116Q176 93 216 92V120H0Z" />
      <path
        fill="#A9E5D6"
        d="M150 76Q75 84 126 90C209 100 175 108 126 120H76C127 107 166 105 112 95Q54 84 150 76"
      />
      <path d="M142 78Q83 85 121 90C184 99 161 105 112 118" stroke="#E8F9F4" />
      <g fill="#164E43">
        <path
          transform={props.wide ? 'translate(9 -6) scale(.66 1.4)' : undefined}
          d="M18 19 7 47h6L1 71h8L0 92h36L25 71h9L22 47h7ZM48 39 38 63h5L30 84h7L26 103h44L59 84h7L53 63h5Z"
        />
        <path
          transform={props.wide ? 'translate(67 -14) scale(.66 1.4)' : undefined}
          d="M193 41 183 65h6l-12 19h6l-12 19h45l-13-19h7l-12-19h5Z"
        />
      </g>
    </>
  );
}

function Field() {
  return (
    <>
      <path fill="#D6EBE8" d="M0 0h216v120H0z" />
      <path
        fill="#FFF8E3"
        d="M10 45q9-10 26-6 15-24 43-4 18-3 26 10ZM129 35q5-7 14-5 9-12 24 0 17-2 23 5Z"
      />
      <path fill="#88B6A1" d="M0 39Q68 39 130 63L216 37V120H0Z" />
      <path fill="#52917D" d="M0 68Q60 77 132 51T216 48V120H0Z" />
      <path fill="#326E59" d="M0 46Q46 51 115 73Q175 47 216 57V120H0Z" />
      <path fill="#FFE09A" d="M0 60Q99 75 216 60V120H0Z" />
      <path fill="#F5C265" d="M0 73Q66 83 126 67Q66 89 68 120H0ZM106 120Q127 75 216 65V120Z" />
      <path
        stroke="#E8A544"
        strokeWidth="2"
        d="M97 120Q103 92 151 71M149 120Q159 92 216 75M169 120Q186 92 216 85"
      />
      {[0, 1, 2, 3].map((stalk) => (
        <g
          key={stalk}
          transform={`translate(${stalk * 10} ${(stalk % 2) * 13}) rotate(${stalk * 13 - 21} 29 120)`}
        >
          <path stroke="#B36924" strokeWidth="2" d="M29 120V62" />
          <path
            fill="#CD812D"
            d="M29 70q-7-10 0-19 6 9 0 19m0 8q-10-4-9-13 9 5 9 13m0 10q-10-4-9-13 9 5 9 13"
          />
          <path fill="#E69E34" d="M29 78q10-4 9-13-9 5-9 13m0 10q10-4 9-13-9 5-9 13" />
        </g>
      ))}
    </>
  );
}

function Dusk() {
  return (
    <>
      <path fill="#B5A1BD" d="M0 0h216v120H0z" />
      <path fill="#E1A5A1" d="M0 32Q45 13 119 35T216 27V120H0Z" />
      <path fill="#F8B99C" d="M0 49Q32 37 97 48T216 34V120H0Z" />
      <circle cx="151" cy="51" r="18" fill="#FFE0A4" />
      <path fill="#78839B" d="M0 61Q25 47 83 63T216 63V120H0Z" />
      <path fill="#506881" d="M0 89Q88 83 149 58T216 44V120H0Z" />
      <path fill="#345A70" d="M0 67Q64 68 153 94L216 78V120H0Z" />
      <path fill="#1C4255" d="M0 82Q69 106 123 99Q182 87 216 67V120H0Z" />
      <path
        fill="#153B4A"
        d="M0 96 10 69l9 23 6-14 6 17 10-25 12 30 5-10 6 13 98 6 12-34 7 15 13-38 10 30 6-17 6 12v43H0Z"
      />
    </>
  );
}

export function SeriesArt(props: { series?: string; className: string; fallback?: boolean }) {
  const name = props.series?.trim();
  if (!name && !props.fallback) {
    return null;
  }
  // The same name keeps its landscape across pages, locales and plan revisions.
  let seed = 0;
  for (const letter of (name ?? '').normalize().toLowerCase()) {
    seed = (seed * 83 + (letter.codePointAt(0) ?? 0)) % 65_536;
  }
  const Landscape = [River, Dusk, Field][seed % 3] ?? River;
  return (
    <svg
      aria-hidden="true"
      className={props.className}
      viewBox="0 0 216 120"
      preserveAspectRatio={props.fallback && Landscape === River ? 'none' : 'xMidYMid slice'}
      fill="none"
    >
      <Landscape wide={props.fallback} />
    </svg>
  );
}
