import { createElement } from 'react';
import type { HashEntry } from 'storybook/manager-api';
import { addons } from 'storybook/manager-api';
import en from '../src/packages/ui-web/stories/locales/en.json';
import { firstLight } from './theme';

const badgeStyle = {
  background: '#fcf3e3',
  color: '#8a5a12',
  borderRadius: 12,
  padding: '1px 6px',
  fontSize: 11,
  fontWeight: 600,
};

function isFictionalPage(item: HashEntry) {
  return item.type === 'component' && item.tags.includes('fictional');
}

addons.setConfig({
  theme: firstLight,
  sidebar: {
    renderAriaLabel: (item) =>
      isFictionalPage(item) ? `${item.name}, ${en.Stories.fictional}` : item.name,
    renderLabel(item) {
      if (!isFictionalPage(item)) {
        return item.name;
      }
      return createElement(
        'span',
        { style: { display: 'flex', alignItems: 'center', gap: 6 } },
        createElement(
          'span',
          { style: { overflow: 'hidden', textOverflow: 'ellipsis' } },
          item.name,
        ),
        createElement('span', { style: badgeStyle }, en.Stories.fictional),
      );
    },
  },
});
