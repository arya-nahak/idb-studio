export function Loader() {
	return (
		<div className="absolute inset-0 z-10 flex h-full items-center justify-center bg-white/30 backdrop-blur-[1.5px] dark:bg-slate-950/40">
			<div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600 dark:border-slate-700 dark:border-t-sky-400"></div>
		</div>
	);
}
