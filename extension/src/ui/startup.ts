import { atlasPage } from './app/navigation-state.js';

// Parser-time presentation only: select the correct shell before the larger UI
// bundle starts. No stored state, browser requests, listeners or authorization.
const requested = atlasPage(location.hash.slice(1)) ?? (new URL(location.href).searchParams.get('view') === 'access' ? 'access' : 'home');
const page = requested;
document.body.dataset.page = page;
document.body.dataset.section = page === 'vault' ? history.state?.atlasVaultSection === 'settings' ? 'settings' : 'sites' : page;
document.body.dataset.mode = 'control';
