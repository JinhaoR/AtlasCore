import { setAttribute } from '../dom.js';
import { renderFeedback } from './feedback.js';
/** Associate a single current error with its input without replacing its help. */
export function fieldError(message) {
    let active = null, help = null;
    function clear() {
        if (!active)
            return;
        setAttribute(active, 'aria-invalid', 'false');
        setAttribute(active, 'aria-describedby', help);
        renderFeedback(message, { message: '', tone: 'status' });
        active = null;
    }
    return {
        clear,
        show(input, text) {
            clear();
            active = input;
            help = input.getAttribute('aria-describedby');
            setAttribute(input, 'aria-invalid', 'true');
            setAttribute(input, 'aria-describedby', help ? `${help} ${message.id}` : message.id);
            renderFeedback(message, { message: text, tone: 'error' });
            input.focus();
        },
    };
}
