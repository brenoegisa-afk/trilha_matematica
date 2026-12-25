import { describe, expect, it } from 'vitest';
import { showsHomeButton } from './showsHomeButton';

describe('showsHomeButton', () => {
    it.each(['/setup', '/game', '/arena', '/shop', '/login', '/admin/import'])('aparece onde é a única saída: %s', path => {
        expect(showsHomeButton(path)).toBe(true);
    });

    it.each(['/', '/hub'])('não aparece no próprio portal: %s', path => {
        expect(showsHomeButton(path)).toBe(false);
    });

    // Painéis de adulto têm saída própria, e o botão cobria os cabeçalhos deles.
    it.each(['/teacher', '/dashboard', '/parent'])('não aparece nas telas de adulto: %s', path => {
        expect(showsHomeButton(path)).toBe(false);
    });
});
