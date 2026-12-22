import { notFound } from 'next/navigation'

// With two root layouts no single layout covers an unknown address. This route
// gives it the 404 page of its language.
export default function Missing() {
  notFound()
}
