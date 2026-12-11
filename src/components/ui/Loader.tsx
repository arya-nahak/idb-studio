/** Thin indeterminate progress line pinned to the top of its positioned parent. */
export function Loader() {
	return (
		<div
			role="progressbar"
			aria-label="Loading"
			className="bg-primary/15 pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden"
		>
			<div className="animate-progress bg-primary h-full w-2/5" />
		</div>
	);
}
