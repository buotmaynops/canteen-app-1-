type Props = { name: string; category: string }

type Kind = 'meal' | 'skewer' | 'cup' | 'bottle' | 'plate'

function kindOf(name: string, category: string): Kind {
  const n = name.toLowerCase()
  const c = category.toLowerCase()
  if (n.includes('water')) return 'bottle'
  if (
    c.includes('drink') ||
    n.includes('juice') ||
    n.includes('coke') ||
    n.includes('tea') ||
    n.includes('coffee')
  )
    return 'cup'
  if (n.includes('cue') || n.includes('fishball') || n.includes('kwek') || n.includes('isaw'))
    return 'skewer'
  if (c.includes('meal') || n.includes('rice')) return 'meal'
  return 'plate'
}

function liquidColor(name: string) {
  const n = name.toLowerCase()
  if (n.includes('coke') || n.includes('cola')) return '#4a2c1a'
  if (n.includes('calamansi')) return '#d9c24a'
  if (n.includes('buko')) return '#efe9d0'
  if (n.includes('tea')) return '#b8651b'
  return '#f2994a'
}

const background: Record<Kind, string> = {
  meal: '#fdf1de',
  skewer: '#fff4cc',
  cup: '#e6f2fb',
  bottle: '#e6f2fb',
  plate: '#f3efe8',
}

export default function FoodArt({ name, category }: Props) {
  const kind = kindOf(name, category)
  const liquid = liquidColor(name)
  const balls = [
    { x: 110, y: 111 },
    { x: 150, y: 88 },
    { x: 190, y: 65 },
  ]

  return (
    <svg
      viewBox="0 0 300 160"
      preserveAspectRatio="xMidYMid slice"
      className="h-36 w-full"
      role="img"
      aria-label={name}
    >
      <rect width="300" height="160" fill={background[kind]} />

      {kind === 'meal' && (
        <g>
          <ellipse cx="150" cy="104" rx="104" ry="34" fill="#ffffff" stroke="#e6d6bf" strokeWidth="3" />
          <ellipse cx="150" cy="102" rx="84" ry="25" fill="#f6ecdc" />
          <ellipse cx="118" cy="88" rx="40" ry="28" fill="#fffdf8" stroke="#eadfcb" strokeWidth="2" />
          <ellipse cx="108" cy="78" rx="14" ry="8" fill="#ffffff" />
          <ellipse cx="190" cy="98" rx="36" ry="20" fill="#a2552b" />
          <ellipse cx="184" cy="92" rx="22" ry="11" fill="#c2733f" />
          <circle cx="205" cy="104" r="6" fill="#6f9d4a" />
          <circle cx="170" cy="108" r="5" fill="#6f9d4a" />
          <path
            d="M100 52c-6-8 6-12 0-22M122 50c-6-8 6-12 0-22M144 52c-6-8 6-12 0-22"
            fill="none"
            stroke="#d9c9b0"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
      )}

      {kind === 'skewer' && (
        <g>
          <line x1="60" y1="140" x2="250" y2="30" stroke="#b98a52" strokeWidth="6" strokeLinecap="round" />
          {balls.map((b) => (
            <g key={b.x}>
              <circle cx={b.x} cy={b.y} r="22" fill="#d98a2b" stroke="#a8641a" strokeWidth="3" />
              <circle cx={b.x - 7} cy={b.y - 8} r="6" fill="#ffffff" opacity="0.45" />
            </g>
          ))}
        </g>
      )}

      {kind === 'cup' && (
        <g>
          <line x1="162" y1="18" x2="152" y2="76" stroke="#e05a5a" strokeWidth="6" strokeLinecap="round" />
          <path
            d="M108 50h84l-10 80h-64z"
            fill="#ffffff"
            fillOpacity="0.85"
            stroke="#b9cad6"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M112 76h76l-6 54h-64z" fill={liquid} />
          <rect x="128" y="86" width="16" height="16" rx="3" fill="#ffffff" opacity="0.5" transform="rotate(-12 136 94)" />
          <rect x="152" y="100" width="16" height="16" rx="3" fill="#ffffff" opacity="0.5" transform="rotate(10 160 108)" />
        </g>
      )}

      {kind === 'bottle' && (
        <g>
          <rect x="142" y="18" width="16" height="12" rx="3" fill="#2f6fb5" />
          <rect x="144" y="30" width="12" height="16" fill="#cfe7f5" stroke="#8fbfdc" strokeWidth="2" />
          <rect x="118" y="44" width="64" height="94" rx="16" fill="#d8eefb" stroke="#8fbfdc" strokeWidth="3" />
          <rect x="118" y="78" width="64" height="26" fill="#2f6fb5" fillOpacity="0.9" />
          <path d="M128 56v70" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.7" />
        </g>
      )}

      {kind === 'plate' && (
        <g>
          <ellipse cx="150" cy="96" rx="96" ry="32" fill="#ffffff" stroke="#e1d8cc" strokeWidth="3" />
          <ellipse cx="150" cy="94" rx="70" ry="22" fill="#f3ede3" />
          <circle cx="135" cy="90" r="12" fill="#d98a2b" />
          <circle cx="162" cy="96" r="10" fill="#6f9d4a" />
          <circle cx="178" cy="86" r="8" fill="#c2533a" />
        </g>
      )}
    </svg>
  )
}