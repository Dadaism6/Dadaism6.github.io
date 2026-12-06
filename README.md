# chendaduan.com

Personal site of Chenda Duan. It is a Jekyll site: pushing to `main` runs the workflow in
`.github/workflows/deploy.yml`, which builds the site and publishes it to the `gh-pages` branch.

Every page exists in English and in Chinese. The Chinese pages live under `/zh/` and use the
same templates and the same data; a text that differs between the two languages is stored
with an `en` and a `zh` version.

## Where to change things

| To change | Edit |
| --- | --- |
| The opening statement, the status line, the three research directions, the time line, "About me" | `_data/profile.yml` |
| Publications (add a paper, mark it for the home page, change its links) | `_data/publications.yml` |
| News | add a file in `_news/` (copy the newest one); `content_zh` is the Chinese text |
| Resume page | `_data/cv.yml`, and the PDF in `assets/pdf/` |
| Courses on the Teaching page | one file per course in `_teaching/` |
| Hobbies | one file per hobby in `_hobby/` |
| Menu entries | `_data/nav.yml` |
| Buttons, headings and other interface text | `_data/i18n.yml` |
| Colours, type and layout | `assets/site/site.css` |
| The animation on the home page | `assets/site/field.js` |

After changing `site.css`, `site.js` or `field.js`, raise `asset_version` in `_config.yml`
so that browsers fetch the new file instead of a cached one.

### Adding a publication

Copy a block in `_data/publications.yml` and edit it. `topic` is one of `agent`, `memory`,
`neuro`, `embodied`, `genomics` and decides the colour of the dot, the filter on the
Publications page and, together with `selected: true`, the column on the home page. Put the
teaser picture or video in `assets/img/teaser/`. If the paper is from a year that is not yet
listed, add the year to `years` in `_pages/publications.md` and `_pages/zh/publications.md`.

### Adding a news item

```
---
layout: post
date: 2026-12-01 10:00:00-0800
inline: true
content_zh: "中文内容"
---
English text
```

The home page shows the five newest items and folds the rest under "Earlier news".

## How the pages are built

- `_layouts/default.html` is the frame of every page: head, navigation, footer, scripts.
- `_layouts/home.html` is the home page. The other layouts (`publications`, `cv`, `teaching`,
  `tiles`, `page`, `post`) each draw one kind of page.
- `_includes/setup.html` works out the language of the current page and loads the interface
  text; every layout starts with it.
- The pages themselves are in `_pages/` (English) and `_pages/zh/` (Chinese). They hold little
  more than a title and the name of their layout.

## Running it locally

```
bundle install
bundle exec jekyll serve
```

## Credits

Typeface: Bricolage Grotesque (SIL Open Font License, see `assets/site/fonts/OFL.txt`).
