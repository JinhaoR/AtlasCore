import { homeCategories } from '../../presentation/home-layout.js';
import { searchDestinationTargets } from '../../destinations/destinations.js';
import { presentationView } from '../../presentation/presentation-client.js';
import { hasCommittedCollection } from '../../app/data-view.js';
import { within, setAttribute, setProperty } from '../../dom.js';
import { siteResultCopy } from '../../components/search-results.js';
import { icon } from '../../components/icon/icon.js';
export function initializeHomeSearch(root, options) {
    const element = within(root);
    const searchInput = element('destination-search');
    let matches = [];
    let searchKey = '';
    let searchInputsKey = '';
    let highlighted = -1;
    let searchOpen = false;
    let searchActions = [];
    function renderSearch() {
        const busy = options.busy(), view = options.current(), homeCatalog = options.categories();
        const searching = searchInput.value.trim().length > 0;
        const expanded = searching && searchOpen && hasCommittedCollection(view?.controller);
        setProperty(element('home-search-panel'), 'hidden', !expanded);
        const inputsKey = `${options.catalogKey()}\n${JSON.stringify(presentationView()?.sync.groups)}\n${searchInput.value}`;
        if (inputsKey !== searchInputsKey) {
            searchInputsKey = inputsKey;
            const next = searchDestinationTargets(options.entries(), searchInput.value);
            const key = JSON.stringify([searchInput.value, next, homeCatalog]);
            if (key !== searchKey) {
                searchKey = key;
                matches = next;
                highlighted = next.length === 1 ? 0 : -1;
                searchActions = [];
                element('search-results').replaceChildren(...matches.map(({ entry, hostname }, index) => {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.id = `search-result-${index}`;
                    setAttribute(button, 'role', 'option');
                    // The combobox keeps one keyboard focus; arrows select its active descendant.
                    button.tabIndex = -1;
                    button.addEventListener('mousedown', (event) => { event.preventDefault(); });
                    button.append(siteResultCopy(entry.label, hostname), icon('arrow'));
                    const action = () => { searchOpen = false; renderSearch(); options.open(`https://${hostname}/`); };
                    searchActions.push(action);
                    button.addEventListener('click', () => { if (!button.disabled)
                        action(); });
                    return button;
                }));
                if (searching)
                    for (const category of homeCatalog.filter(c => c.members.length && searchInput.value.toLowerCase().trim().split(/\s+/).every(w => c.label.toLowerCase().includes(w)))) {
                        const button = document.createElement('button');
                        button.type = 'button';
                        button.id = `search-result-${searchActions.length}`;
                        button.tabIndex = -1;
                        button.className = "search-category";
                        button.setAttribute("role", "option");
                        button.textContent = `${category.label} · Category`;
                        const action = () => { searchOpen = false; options.chooseCategory(category.key); };
                        searchActions.push(action);
                        button.addEventListener('mousedown', e => e.preventDefault());
                        button.addEventListener('click', () => { if (!button.disabled)
                            action(); });
                        element('search-results').append(button);
                    }
            }
        }
        setProperty(element('search-results'), 'hidden', searchActions.length === 0);
        setProperty(element('home-add-site'), 'disabled', busy || !expanded || searchActions.length > 0);
        setProperty(element('search-empty'), 'hidden', !hasCommittedCollection(view?.controller) || searchInput.value.trim() === '' || searchActions.length > 0);
        setAttribute(searchInput, 'aria-expanded', String(expanded));
        if (expanded && highlighted >= 0)
            setAttribute(searchInput, 'aria-activedescendant', `search-result-${highlighted}`);
        else
            setAttribute(searchInput, 'aria-activedescendant', null);
        for (const [index, button] of [...element('search-results').children].entries()) {
            setAttribute(button, 'aria-selected', String(index === highlighted));
            setProperty(button, 'disabled', busy || !hasCommittedCollection(view?.controller));
        }
    }
    searchInput.addEventListener('input', () => { searchOpen = true; renderSearch(); });
    const add = element('home-add-site');
    add.addEventListener('click', () => {
        if (searchActions.length || !searchOpen || options.busy() || !hasCommittedCollection(options.current()?.controller))
            return;
        const query = searchInput.value.trim();
        if (query) {
            searchOpen = false;
            renderSearch();
            options.addSite(query);
        }
    });
    add.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            event.preventDefault();
            searchInput.focus();
            searchOpen = false;
            renderSearch();
        }
    });
    root.addEventListener('focusout', event => {
        if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) {
            searchOpen = false;
            renderSearch();
        }
    });
    searchInput.addEventListener('focus', () => { searchOpen = true; renderSearch(); });
    const outside = (event) => { if (!root.contains(event.target)) {
        searchOpen = false;
        renderSearch();
    } };
    window.addEventListener('pointerdown', outside);
    searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && searchOpen) {
            event.preventDefault();
            searchOpen = false;
            renderSearch();
        }
        if (searchActions.length > 0 && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            searchOpen = true;
            highlighted = (highlighted + (event.key === 'ArrowDown' ? 1 : highlighted < 0 ? 0 : -1) + searchActions.length) % searchActions.length;
            renderSearch();
            element('search-results').children[highlighted].scrollIntoView({ block: 'nearest' });
        }
    });
    element('search-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const action = searchActions[highlighted] ?? (searchActions.length === 1 ? searchActions[0] : undefined);
        if (action && searchOpen && !options.busy() && hasCommittedCollection(options.current()?.controller))
            action();
    });
    return { render: renderSearch, focus: () => searchInput.focus(), leave() { searchOpen = false; },
        dispose() { window.removeEventListener('pointerdown', outside); } };
}
