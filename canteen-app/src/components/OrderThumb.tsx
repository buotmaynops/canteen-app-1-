import { useState } from 'react'

type Props = { name: string; category: string; imageUrl: string | null }

function emojiFor(category: string) {
  const c = category.toLowerCase()
  if (c.includes('drink')) return '🥤'
  if (c.includes('snack')) return '🍢'
  if (c.includes('meal') || c.includes('rice')) return '🍛'
  return '🍽️'
}

// Small square picture used inside order lists. Falls back to an emoji if there is no photo.
export default function OrderThumb({ name, category, imageUrl }: Props) {
  const [failed, setFailed] = useState(false)

  if (imageUrl && !failed) {
    return (
      <img
        src={imageUrl}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-14 w-14 shrink-0 rounded-lg object-cover"
      />
    )
  }
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-2xl">
      {emojiFor(category)}
    </div>
  )
}