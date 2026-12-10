import { h, render } from 'preact';
import '@/state/subscribers';
import './desktop.css';
import { AppDesktop } from './AppDesktop';

const rootEl = document.getElementById('root');
if (rootEl) {
	render(h(AppDesktop, null), rootEl);
}
