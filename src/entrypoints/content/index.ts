import { createShadowRootUi } from '#imports';
import { render, h } from 'preact';
import { App } from './App';
import './content.css';
import { setShadowRoot } from '@/lib/utils';

export default defineContentScript({
	matches: ['<all_urls>'],
	cssInjectionMode: 'ui',
	async main(ctx) {
		const ui = await createShadowRootUi(ctx, {
			name: 'idb-studio',
			position: 'inline',
			anchor: 'body',
			append: 'last',
			onMount: (container) => {
				const shadowRoot = container.getRootNode() as ShadowRoot;
				setShadowRoot(shadowRoot);

				// Keep the extension alive if an aggressive SPA wipes the body
				const hostElement = shadowRoot.host;
				const intervalId = setInterval(() => {
					if (document.body && !document.body.contains(hostElement)) {
						document.body.append(hostElement);
					}
				}, 2000);

				const wrapper = document.createElement('div');
				wrapper.id = 'idb-studio-content-root';
				container.append(wrapper);

				render(h(App, null), wrapper);
				return { wrapper, intervalId };
			},
			onRemove: (mounted) => {
				if (!mounted) return;
				clearInterval(mounted.intervalId);
				render(null, mounted.wrapper);
				mounted.wrapper.remove();
			},
		});

		ui.mount();
	},
});
