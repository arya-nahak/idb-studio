import { h, render } from 'preact';
import '@/state/subscribers';
import { state } from '@/state/state';
import './desktop.css';
import { AppDesktop } from './AppDesktop';

const applyThemeClass = (theme: 'dark' | 'light') => {
	document.documentElement.classList.toggle('dark', theme === 'dark');
	window.desktopApi?.setTheme?.(theme);
};

applyThemeClass(state.desktop.theme.peek());
state.desktop.theme.subscribe(applyThemeClass);

const rootEl = document.getElementById('root');
if (rootEl) {
	render(h(AppDesktop, null), rootEl);
}
