import { Panel1 } from '@/components/panels/panel1/Panel1';
import { Panel2 } from '@/components/panels/panel2/Panel2';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/Resizable';
import { Panel1Footer } from '@/components/panels/panel1/Footer';

export function Panels() {
	return (
		<ResizablePanelGroup
			direction="horizontal"
			className="h-full w-full bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100"
		>
			{/* Left Panel / Sidebar */}
			<ResizablePanel defaultSize={19} minSize={14} maxSize={28}>
				<div className="flex h-full flex-col justify-between bg-slate-50/90 dark:bg-[#0b101b]">
					<div className="min-h-0 flex-1 overflow-hidden">
						<Panel1 />
					</div>
					<Panel1Footer />
				</div>
			</ResizablePanel>

			<ResizableHandle className="relative w-[1px] cursor-col-resize bg-slate-200/90 transition-colors hover:bg-blue-500 dark:bg-slate-800/90 dark:hover:bg-sky-400 after:absolute after:inset-y-0 after:-left-1.5 after:-right-1.5 after:z-10" />

			{/* Main Content Area: Unified topbar spanning across, with separate Table box & Inspector box */}
			<ResizablePanel defaultSize={81} minSize={72}>
				<Panel2 />
			</ResizablePanel>
		</ResizablePanelGroup>
	);
}
