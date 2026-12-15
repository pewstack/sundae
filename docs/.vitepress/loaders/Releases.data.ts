import { createMarkdownRenderer, defineLoader } from 'vitepress';

const repository = process.env.GITHUB_REPOSITORY ?? 'pewstack/sundae';

type GitHubRelease = {
  tag_name: string;
  name: string | null;
  body: string | null;
  html_url: string;
  published_at: string | null;
  draft: boolean;
};

export type Release = {
  tag: string;
  name: string;
  url: string;
  date: string;
  html: string;
};

declare const data: Release[];
export { data };

/**
 * Loads the latest GitHub releases at build time and renders their notes.
 * The first 100 releases are enough: older ones stay on GitHub.
 */
export default defineLoader({
  async load(): Promise<Release[]> {
    const token = process.env.GITHUB_TOKEN;
    const response = await fetch(
      `https://api.github.com/repos/${repository}/releases?per_page=100`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          ...(token && { Authorization: `Bearer ${token}` }),
        },
      },
    );

    if (!response.ok) {
      throw new Error(`Could not load releases for ${repository}: ${response.status}`);
    }

    const json: unknown = await response.json();

    if (!Array.isArray(json)) {
      throw new TypeError(`Unexpected releases response for ${repository}`);
    }

    const releases: GitHubRelease[] = json;
    // VitePress shares one renderer, so options passed here are ignored: switch raw HTML off
    // while rendering release notes, and back on for the site's own pages
    const markdown = await createMarkdownRenderer(process.cwd());
    const render = (body: string) => {
      markdown.set({ html: false });
      const html = markdown.render(body);
      markdown.set({ html: true });

      return html;
    };

    return releases
      .filter((release) => !release.draft)
      .map((release) => ({
        tag: release.tag_name,
        name: release.name ?? release.tag_name,
        url: release.html_url,
        date: release.published_at ?? '',
        // semantic-release starts the notes with a `## version (date)` line the page already shows
        html: render((release.body ?? '').replace(/^#{1,2} .*\n+/u, '')),
      }));
  },
});
