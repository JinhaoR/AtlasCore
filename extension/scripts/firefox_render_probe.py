"""Time the page coordinator's render calls in disposable Firefox runtimes."""


def instrument_page_renders(source, observers):
    # Retained checkpoints use standalone functions; current code calls the page owners.
    calls = {
        'settings': ('settings.render(view, ready, busy, vaultStatus);', 'renderSettings(controller, ready, now);'),
        'home': ('home.render();', 'renderHome(controller?.snapshot?.policy, ready);'),
        'sites': ('sites.render(ready && !busy);',),
    }
    for page, observer in observers.items():
        hits = [call for call in calls[page] if call in source]
        if len(hits) != 1 or source.count(hits[0]) != 1:
            raise ValueError(f'Cannot identify a unique {page} render call in the fixture bundle')
        call = hits[0]
        source = source.replace(call, '{const started=performance.now();try{' + call + '}finally{' + observer + '}}')
    return source
