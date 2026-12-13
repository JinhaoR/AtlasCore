import { categoryIcons, categoryIconNames } from '../../presentation/category-icons.js';
import { anchoredPopover } from '../action-menu/anchored-popover.js';
import { setAttribute } from '../../dom.js';
import { icon } from '../icon/icon.js';
/** One local, light-dismiss picker. Choosing an icon still uses the existing CAS session. */
export function categoryIconPicker(choose, label = 'Category icon', fallback) {
    const panel = document.createElement('div');
    panel.popover = 'auto';
    panel.className = 'category-icon-picker';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', label);
    const popover = anchoredPopover(panel, fallback);
    let key = '';
    for (const value of ['', ...categoryIcons]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'icon-option';
        button.dataset.icon = value;
        const name = value ? categoryIconNames[value] : 'Automatic';
        button.title = name;
        button.setAttribute('aria-label', name);
        button.append(icon(value || 'category'));
        if (!value) {
            const label = document.createElement('span');
            label.textContent = name;
            button.append(label);
        }
        button.addEventListener('click', () => { const selected = key; popover.close(true); choose(selected, value); });
        panel.append(button);
    }
    panel.addEventListener('keydown', e => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
            e.preventDefault();
            const buttons = [...panel.querySelectorAll('button')], at = buttons.indexOf(document.activeElement);
            const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : (at + ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.key] ?? 0) + buttons.length) % buttons.length;
            buttons[next]?.focus();
        }
    });
    document.body.append(panel);
    return (button, category, current) => {
        key = category;
        for (const item of panel.querySelectorAll('button')) {
            setAttribute(item, 'aria-pressed', String(item.dataset.icon === current));
        }
        popover.open(button, panel.querySelector('[aria-pressed="true"]'));
    };
}
