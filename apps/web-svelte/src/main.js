import { mount } from 'svelte';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/fraunces/latin-500.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/patrick-hand/latin-400.css';
import './styles/index.css';
import App from './App.svelte';
import { startSession } from './lib/state/session.svelte.js';

void startSession();

export default mount(App, { target: document.getElementById('app') });
