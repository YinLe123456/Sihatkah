import { Link } from 'react-router-dom'

export default function PlaceholderPage({ title }: { title: string }) {
  const isProfile = title === 'Profile'
  return (
    <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-3 px-6 py-24">
      <p className="text-xl font-extrabold text-ink">{title}</p>
      <p className="text-center text-base text-ink-soft">
        This screen is coming next. The route is already wired up.
      </p>
      {isProfile && (
        <Link
          to="/diary"
          className="mt-2 flex min-h-12 items-center justify-center rounded-2xl bg-ocean-600 px-6 text-base font-bold text-white"
        >
          Open Health Diary
        </Link>
      )}
    </div>
  )
}
