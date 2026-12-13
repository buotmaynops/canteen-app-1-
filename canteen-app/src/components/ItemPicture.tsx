import { useState } from 'react'
import FoodArt from './FoodArt'

type Props = { name: string; category: string; imageUrl: string | null }

// Shows the uploaded photo; falls back to the drawing if there is no photo or it fails to load
export default function ItemPicture({ name, category, imageUrl }: Props) {
  const [failed, setFailed] = useState(false)

  if (imageUrl && !failed) {
    return (
      <img
        src={imageUrl}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-36 w-full object-cover"
      />
    )
  }
  return <FoodArt name={name} category={category} />
}