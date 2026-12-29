import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { Label } from './label';
import { Switch } from './switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

describe(Tabs, () => {
  it('moves to the next panel and toggles its labelled switch by keyboard', async () => {
    await render(
      <Tabs defaultValue="plan">
        <TabsList aria-label="Service">
          <TabsTrigger value="plan">Plan</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
        </TabsList>
        <TabsContent value="plan">Sunday worship</TabsContent>
        <TabsContent value="team">
          <Label htmlFor="visible">Published</Label>
          <Switch id="visible" />
        </TabsContent>
      </Tabs>,
    );

    await page.getByRole('tab', { name: 'Plan' }).click();
    await userEvent.keyboard('{ArrowRight}');

    await expect.element(page.getByRole('tabpanel', { name: 'Team' })).toBeVisible();

    const toggle = page.getByRole('switch', { name: 'Published' });
    await page.getByText('Published').click();

    await expect.element(toggle).toBeChecked();

    await userEvent.keyboard(' ');

    await expect.element(toggle).not.toBeChecked();
  });
});
