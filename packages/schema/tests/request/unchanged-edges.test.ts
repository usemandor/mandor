import { describe, expect, it } from 'vitest';

import { unchangedEdges } from '../../src/request/unchanged-edges.js';

describe('the pairs of a text that still say what they said', () => {
    it('counts none, and leaves the whole text in the middle, when nothing was spelled before', () => {
        expect(unchangedEdges('a=1&b=2', [], '&')).toEqual({ head: 0, middle: 'a=1&b=2', tail: 0 });
    });

    it('counts every pair, and leaves nothing in the middle, when the text says the same', () => {
        expect(unchangedEdges('a=1&b', ['a=1', 'b'], '&')).toEqual({
            head: 2,
            middle: '',
            tail: 0,
        });
        expect(unchangedEdges('', [], '&')).toEqual({ head: 0, middle: '', tail: 0 });
    });

    it('counts the pairs at the start and at the end, and leaves what was written between them', () => {
        expect(unchangedEdges('a=1&x=9&c=3', ['a=1', 'b=2', 'c=3'], '&')).toEqual({
            head: 1,
            middle: 'x=9',
            tail: 1,
        });
        expect(unchangedEdges('a=1&x=9&y=8&c=3', ['a=1', 'b=2', 'c=3'], '&')).toEqual({
            head: 1,
            middle: 'x=9&y=8',
            tail: 1,
        });
    });

    it('counts every pair left, from the end, when the first ones were taken out', () => {
        expect(unchangedEdges('b=2&c=3', ['a=1', 'b=2', 'c=3'], '&')).toEqual({
            head: 0,
            middle: '',
            tail: 2,
        });
    });

    it('keeps a pair whole while its value carries an ampersand', () => {
        expect(unchangedEdges('a=x&y&b=3', ['a=x&y', 'b=2'], '&')).toEqual({
            head: 1,
            middle: 'b=3',
            tail: 0,
        });
        expect(unchangedEdges('n=0&a=x&y', ['a=x&y'], '&')).toEqual({
            head: 0,
            middle: 'n=0',
            tail: 1,
        });
    });

    it('does not take a pair that is only the beginning or the end of another', () => {
        expect(unchangedEdges('a=12', ['a=1'], '&')).toEqual({ head: 0, middle: 'a=12', tail: 0 });
        expect(unchangedEdges('xa=1', ['a=1'], '&')).toEqual({ head: 0, middle: 'xa=1', tail: 0 });
        expect(unchangedEdges('a=1x&b', ['a=1', 'b'], '&')).toEqual({
            head: 0,
            middle: 'a=1x',
            tail: 1,
        });
    });

    it('never counts a pair twice when the text is shorter than what was spelled', () => {
        expect(unchangedEdges('a', ['a', 'a'], '&')).toEqual({ head: 1, middle: '', tail: 0 });
        expect(unchangedEdges('', ['a'], '&')).toEqual({ head: 0, middle: '', tail: 0 });
    });

    it('takes the separator it is told, and a pair may carry it in its own spelling', () => {
        expect(unchangedEdges('a:x\ny\nb:3', ['a:x\ny', 'b:2'], '\n')).toEqual({
            head: 1,
            middle: 'b:3',
            tail: 0,
        });
        expect(unchangedEdges('n:0\na:x\ny', ['a:x\ny'], '\n')).toEqual({
            head: 0,
            middle: 'n:0',
            tail: 1,
        });
        expect(unchangedEdges('a:1\nz:9\nb:2', ['a:1', 'b:2'], '\n')).toEqual({
            head: 1,
            middle: 'z:9',
            tail: 1,
        });
    });

    it('does not mistake the separator of one pair for the end of another', () => {
        expect(unchangedEdges('a:1\r\nb:2', ['a:1', 'b:2'], '\n')).toEqual({
            head: 0,
            middle: 'a:1\r',
            tail: 1,
        });
    });
});
