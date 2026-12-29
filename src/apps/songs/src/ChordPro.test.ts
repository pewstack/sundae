import { describe, expect, it } from 'vitest';
import { chartSections, comment, directive } from './ChordPro';

describe(directive, () => {
  it('reads short names, metadata and custom directives', () => {
    expect(directive(' {t: Dawn}')).toStrictEqual({ name: 'title', value: 'Dawn' });
    expect(directive('{meta: key Dm}')).toStrictEqual({ name: 'key', value: 'Dm' });
    expect(directive('{x_custom: test}')).toStrictEqual({ name: 'x_custom', value: 'test' });
    expect(directive('A {word} in a lyric')).toBeUndefined();
  });
});

describe(comment, () => {
  it('keeps performance instructions separate from lyrics', () => {
    expect(comment('{ci: Quietly}')).toBe('Quietly');
    expect(comment('{comment_box: Repeat}')).toBe('Repeat');
    expect(comment('[G]Play')).toBeUndefined();
  });
});

describe(chartSections, () => {
  it('ignores source notes within sections and displays the label of a recall', () => {
    const source = '{soc}\n# Guitar only\n[G]Sing\n{eoc}\n{chorus: label="Coda"}';

    expect(chartSections(source)).toStrictEqual([
      { title: 'chorus', lines: ['[G]Sing'], position: 0 },
      { title: 'Coda', lines: ['[G]Sing'], position: 1 },
    ]);
  });

  it('displays labeled, localized and repeated sections in order', () => {
    const source = [
      '{title: Light}',
      '{start_of_verse label="Couplet 1"}',
      '[D]Voici',
      '{end_of_verse}',
      '{soc}',
      '{comment: Doucement}',
      '[G]Lumière',
      '{eoc}',
      '{x_future: 42}',
      'Encore',
      '{chorus: Final}',
    ];

    expect(
      chartSections(source.join('\n'), { verse: 'Couplet', chorus: 'Refrain', bridge: 'Pont' }),
    ).toStrictEqual([
      { title: 'Couplet 1', lines: ['[D]Voici'], position: 0 },
      { title: 'Refrain', lines: ['{comment: Doucement}', '[G]Lumière'], position: 1 },
      { title: '', lines: ['Encore'], position: 2 },
      { title: 'Final', lines: ['{comment: Doucement}', '[G]Lumière'], position: 3 },
    ]);
  });
});
