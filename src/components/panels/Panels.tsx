import { Panel1 } from '@/components/panels/panel1/Panel1';
import { Panel2 } from '@/components/panels/panel2/Panel2';
import {
	paneHandleClassName,
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
} from '@/components/ui/Resizable';
import { Panel1Footer } from '@/components/panels/panel1/Footer';

export function Panels() {
	return (
		<ResizablePanelGroup
			direction="horizontal"
			className="bg-background text-foreground h-full w-full"
		>
			<ResizablePanel defaultSize={19} minSize={14} maxSize={28}>
				<div className="bg-sidebar flex h-full flex-col">
					<div className="min-h-0 flex-1 overflow-hidden">
						<Panel1 />
					</div>
					<Panel1Footer />
				</div>
			</ResizablePanel>

			<ResizableHandle className={paneHandleClassName} />

			<ResizablePanel defaultSize={81} minSize={72}>
				<Panel2 />
			</ResizablePanel>
		</ResizablePanelGroup>
	);
}
