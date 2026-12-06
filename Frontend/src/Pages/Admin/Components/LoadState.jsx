export default function LoadState({ error, onRetry }) {
  if (!error) return <p className="text-sm text-slate-500">Loading…</p>;
  return (
    <div className="space-y-3">
      <p role="alert" className="text-sm text-red-600">{error.message}</p>
      <button type="button" onClick={onRetry} className="text-sm font-medium text-blue-600 hover:underline">
        Try again
      </button>
    </div>
  );
}
