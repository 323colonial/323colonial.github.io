"""Approved listing copy, gallery, asset and preservation contract. No dependencies."""
import hashlib
import json
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
import unittest

ROOT = Path(__file__).resolve().parents[1]
APPROVED = json.loads((ROOT / 'tests/fixtures/approved-listing.json').read_text())
COVERAGE = json.loads((ROOT / 'tests/fixtures/photo-coverage.json').read_text())
# colonial-rp8: eight photos leave the site; three more leave the narrative but stay in both galleries.
# Positions are stable ids, so the remaining photos keep their numbers and files.
PRUNED = {40, 62, 63, 68, 69, 70, 71, 72}
GALLERY_ONLY = {8, 9, 33}
REMAINING = [n for n in range(1, 74) if n not in PRUNED]
REDFIN = json.loads((ROOT / 'tests/fixtures/redfin-refresh.json').read_text())


def before_redfin(photo):
    """Recover frozen historical record; replacement provenance never rewrites it."""
    original = dict(photo)
    removal = original.pop('watermark_removal', None)
    if removal:
        original['derivatives'] = removal['previous_derivatives']
    replacement = original.pop('redfin_source', None)
    if replacement:
        original['derivatives'] = replacement['previous_derivatives']
    return original


class Element:
    def __init__(self, tag='', attrs=(), parent=None):
        self.tag, self.attrs, self.parent = tag, dict(attrs), parent
        self.children = []

    def all(self, tag):
        return [child for child in self.children if isinstance(child, Element)
                for child in ([child] if child.tag == tag else []) + child.all(tag)]

    def text(self):
        return ''.join(c.text() if isinstance(c, Element) else c for c in self.children)

    def cls(self, name):
        return name in self.attrs.get('class', '').split()

    def ids(self):
        found = {self.attrs['id']} if 'id' in self.attrs else set()
        for child in self.children:
            if isinstance(child, Element):
                found.update(child.ids())
        return found


class Page(HTMLParser):
    def __init__(self, filename, html=None):
        super().__init__(convert_charrefs=True)
        self.root = self.current = Element()
        self.feed((ROOT / filename).read_text(encoding='utf-8') if html is None else html)

    def handle_starttag(self, tag, attrs):
        child = Element(tag, attrs, self.current)
        self.current.children.append(child)
        if tag not in {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'wbr'}:
            self.current = child

    def handle_endtag(self, tag):
        node = self.current
        while node.parent:
            if node.tag == tag:
                self.current = node.parent
                break
            node = node.parent

    def handle_data(self, text):
        self.current.children.append(text)


class Listing(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._html = {name: (ROOT / name).read_text(encoding='utf-8') for name in ('index.html', 'gallery.html')}
        cls._pages = {name: Page(name, text) for name, text in cls._html.items()}
        cls._ids = {name: page.root.ids() for name, page in cls._pages.items()}
        cls._manifest_path = ROOT / 'assets/listing/manifest.json'
        cls._manifest = json.loads(cls._manifest_path.read_text(encoding='utf-8'))
        cls._file_info = {}

    @classmethod
    def html(cls, filename):
        if filename not in cls._html:
            cls._html[filename] = (ROOT / filename).read_text(encoding='utf-8')
        return cls._html[filename]

    @classmethod
    def page_root(cls, filename):
        if filename not in cls._pages:
            cls._pages[filename] = Page(filename, cls.html(filename))
            cls._ids[filename] = cls._pages[filename].root.ids()
        return cls._pages[filename].root

    @classmethod
    def page_ids(cls, filename):
        cls.page_root(filename)
        return cls._ids[filename]

    @classmethod
    def file_info(cls, relpath):
        key = str(relpath)
        info = cls._file_info.get(key)
        if info is None:
            content = (ROOT / relpath).read_bytes()
            info = (hashlib.sha256(content).hexdigest(), len(content), content[8:12])
            cls._file_info[key] = info
        return info

    def test_conversion_scripts_reject_disabled_safety_checks(self):
        for script in ('remove-watermarks.py', 'build-watermark-previews.py'):
            result = subprocess.run([sys.executable, '-O', str(ROOT / 'scripts' / script)],
                                    capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Optimized Python disables required integrity checks', result.stderr)

    def test_authorized_watermark_conversion_covers_active_assets(self):
        photos = self._manifest['photos']
        marked = set(REMAINING) - {5, 6, 7, 20, 25, 30, 31, 73}
        self.assertEqual({p['position'] for p in photos if 'watermark_removal' in p}, marked)
        report = json.loads((ROOT / 'docs/watermark-conversion.json').read_text(encoding='utf-8'))
        self.assertEqual(len(report['previews']), 2)
        self.assertEqual({p['path'] for p in report['previews']}, {
            'assets/email/323-colonial-hero.gif', 'assets/email/323-colonial-hero-small.gif'})
        frames = json.loads((ROOT / 'assets/seasons-next/frames.json').read_text(encoding='utf-8'))
        expected = {f'assets/listing/{n:02}.webp' for n in REMAINING}
        for n, photo in frames['photos'].items():
            for key in photo['keys']:
                if key not in photo.get('original', []):
                    label = f'{int(key):02}' + ('h' if key % 1 else '')
                    expected.add(f'assets/seasons-next/{int(n):02}/{label}.webp')
        self.assertEqual({r['path'] for r in report['images']}, expected)
        self.assertEqual(len(report['images']), 470)
        self.assertEqual(sum(r['mask_xyxy'] is not None for r in report['images']), 426)
        self.assertEqual(report['checkpoint_sha256'], '7ba7aa7ac37a4d41fdbbeba3a2af7ead18058552997e3a3cd1a3b2210c9e6b4c')
        for r in report['images']:
            self.assertEqual(self.file_info(r['path'])[0], r['output_sha256'])
            self.assertEqual(self.file_info(r['small']['path'])[0], r['small']['output_sha256'])
            if r['mask_xyxy'] is None:
                self.assertEqual(r['source_sha256'], r['output_sha256'])
                self.assertEqual(r['small']['source_sha256'], r['small']['output_sha256'])
            else:
                x0, y0, x1, y1 = r['mask_xyxy']
                w, h = r['size']
                self.assertTrue(0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h)
                self.assertTrue(r['outside_mask_equal_before_encoding'])
                self.assertEqual(r['device'], 'mps:0')
                self.assertFalse(r['cpu_fallback'])
                for key in ('mask_sha256', 'master_sha256'):
                    self.assertRegex(r[key], r'^[0-9a-f]{64}$')
        by_path = {r['path']: r for r in report['images']}
        for p in photos:
            if p['position'] not in marked:
                continue
            record = p['watermark_removal']
            self.assertEqual(record['approval'], 'colonial-6nu')
            self.assertEqual(record['report'], 'docs/watermark-conversion.json')
            self.assertEqual(record['previous_derivatives'][0]['sha256'], by_path[p['derivatives'][0]['path']]['source_sha256'])
        for gif in report['previews']:
            self.assertEqual(self.file_info(gif['path'])[0], gif['output_sha256'])
            self.assertEqual(gif['frames'], 120)
            self.assertEqual(gif['duration_ms'], 24000)

    def test_exact_seven_paragraphs_and_inline_images(self):
        page = self.page_root('index.html')
        copy = [p for p in page.all('p') if p.cls('listing-copy')]
        self.assertEqual([p.text() for p in copy], APPROVED['paragraphs'])
        for paragraph in copy:
            self.assertTrue(paragraph.parent.parent.all('figure'), 'Each passage keeps matching inline imagery')
        hot_tub = next(f for f in page.all('figure') if any('06-small.webp' in i.attrs.get('src', '') for i in f.all('img')))
        self.assertEqual(hot_tub.text(), APPROVED['photos'][5]['caption'])
        hero = next(img for img in page.all('img') if img.attrs.get('fetchpriority') == 'high')
        self.assertEqual(hero.attrs['src'], 'assets/listing/01.webp')

    def test_narrative_photo_coverage_and_popouts(self):
        page = self.page_root('index.html')
        self.assertEqual([h.text() for h in page.all('h1')], ['323 Colonial Dr'])
        self.assertFalse(page.all('h3'))
        self.assertNotIn('About the home', page.text())
        self.assertNotIn('A closer look', page.text())
        stories = [s for s in page.all('section') if s.cls('story')]
        self.assertEqual(len(stories), 7)
        covered = {1}
        for story in stories:
            covered.update(int(a.attrs['data-photo']) for a in story.all('a') if 'data-photo' in a.attrs)
        self.assertEqual(covered, set(REMAINING) - GALLERY_ONLY, 'Every remaining photo has a narrative home, except the gallery-only three')
        plan = next(a for a in page.all('a') if a.attrs.get('data-photo') == '31')
        self.assertIn('additional finished living space', plan.text())
        self.assertIn('conceptual', plan.attrs['aria-label'].lower())
        self.assertIn(plan.text(), plan.attrs['aria-label'], 'Speech input can target the visible link wording')
        self.assertEqual({d.attrs['id'] for d in page.all('dialog')}, {'all-photos', 'photo-viewer', 'property-details'})

    def test_property_details_text_links_from_facts_heading(self):
        page = self.page_root('index.html')
        summary = next(s for s in page.all('section') if s.cls('listing-summary'))
        self.assertEqual(len(summary.all('h2')), 1, 'Facts bar needs property details heading')
        heading = summary.all('h2')[0]
        self.assertIn('Property details', heading.text())
        link = heading.all('a')[0]
        self.assertEqual(link.text(), 'Property details')
        self.assertEqual(link.attrs.get('aria-label', link.text()), 'Property details')
        self.assertFalse(any('$519,000' in a.text() for a in page.all('a')), 'Price is not linked')
        self.assertIn('$519,000', heading.text())
        self.assertEqual(link.attrs['href'], '#details', 'Native anchor fallback preserved')
        self.assertEqual(page.all('h2')[0], heading)

    def test_gallery_order_captions_and_disclosures(self):
        page = self.page_root('gallery.html')
        figures = [f for f in page.all('figure') if 'data-position' in f.attrs]
        self.assertEqual(len(figures), 65)
        intro = next(d for d in page.all('div') if d.cls('gallery-intro'))
        self.assertIn(f'{len(figures)} views,', intro.text())
        for figure, expected in zip(figures, [p for p in APPROVED['photos'] if p['position'] not in PRUNED]):
            n = expected['position']
            self.assertEqual(int(figure.attrs['data-position']), n)
            caption = next(s for s in figure.all('span') if s.cls('caption-text'))
            self.assertEqual(caption.text(), expected['caption'])
            link = figure.all('a')[0]
            self.assertEqual(link.attrs['href'], f'assets/listing/{n:02}.webp')
            self.assertTrue(link.attrs.get('aria-label'))
            self.assertEqual(figure.all('img')[0].attrs['src'], f'assets/listing/{n:02}-small.webp')
            if n == 31:
                self.assertIn('Conceptual basement plan', figure.text())
                self.assertIn('not existing finished space', figure.text())
            else:
                self.assertFalse(any(s.cls('photo-note') for s in figure.all('span')), 'Routine photo disclaimers removed')
        self.assertEqual(len(page.all('dialog')), 1)
        self.assertEqual(page.all('dialog')[0].attrs.get('aria-labelledby'), 'viewer-title')

    def test_additional_interiors_in_context_and_both_galleries(self):
        additions = [
            (34, '55.jpg', 0, 'Wood staircase and detailed trim in the entry.'),
            (35, '42.jpg', 1, 'Kitchen island looking toward the dining area and great room.'),
            (36, '50.jpg', 3, 'Main-level half bath with wood vanity and window.'),
            (37, '51.jpg', 3, 'Main-floor primary bedroom looking toward the closet and adjoining bath.'),
            (38, '61.jpg', 3, 'Upstairs full bath with tub and shower.'),
        ]
        source_hashes = [
            'f3a340d795d9f66ebbde4abf7fa7687d8aabfa6fc83cf20245a067b849353d0b',
            'f136887a7a2b6fed9a5f31eaa2c6c63e2e5e1633df526a7bf6a41d1fee6e3c36',
            '35c13faf7d3ed5eb0bdbc6aa246bee42e2b1c70b214a814b3a8d8cee76384fdb',
            '3edbb69bf843e13a158060562bbd64637a16618ee3b1ed3afd45c4040b5fe6db',
            '9e802289f86d1a69261f1eb50fbf75527765e0ff6e010e5182aed35370db2fb5',
        ]
        home = self.page_root('index.html')
        stories = [s for s in home.all('section') if s.cls('story')]
        self.assertIn('View all 65 photos', home.text())
        self.assertIn('All 65 photos', home.text())
        self.assertIn('Full listing and all 65 photos', home.text())
        photos = self._manifest['photos']
        for file in ('index.html', 'gallery.html'):
            grid = next(d for d in self.page_root(file).all('div') if d.cls('gallery-grid'))
            self.assertEqual([int(f.attrs['data-position']) for f in grid.all('figure')], REMAINING)
            for ordinal, figure in enumerate(grid.all('figure'), 1):
                number = next(s for s in figure.all('span') if s.cls('photo-number'))
                self.assertEqual(number.text(), f"{ordinal} / 65")
            for n, source, section, caption in additions:
                figure = next(f for f in grid.all('figure') if f.attrs['data-position'] == str(n))
                inline = [f for f in stories[section].all('figure') if f.attrs['data-position'] == str(n)]
                self.assertEqual(len(inline), 1, f'Photo {n} needs its contextual narrative home')
                for record in (figure, inline[0]):
                    self.assertEqual(record.all('img')[0].attrs['alt'], caption)
                    self.assertEqual(next(s for s in record.all('span') if s.cls('caption-text')).text(), caption)
                    image = record.all('img')[0]
                    self.assertEqual(image.attrs['loading'], 'lazy')
                    self.assertEqual(image.attrs['decoding'], 'async')
                    self.assertEqual(image.attrs['srcset'], f'assets/listing/{n}-small.webp 720w, assets/listing/{n}.webp 1440w')
                    self.assertTrue(image.attrs['sizes'])
                    self.assertEqual(record.all('a')[0].attrs['aria-label'], f'Enlarge photo {n}: {caption}')
                self.assertEqual(figure.all('a')[0].attrs['href'], f'assets/listing/{n}.webp')
                self.assertEqual(inline[0].all('a')[0].attrs['href'], f'gallery.html#photo-{n}')
                photo = photos[n - 1]
                self.assertEqual(photo['source'], f'listing info/pics/{source}')
                self.assertEqual(photo['source_sha256'], source_hashes[n - 34])
                self.assertEqual(photo['caption'], caption)
                self.assertEqual(photo['crop_xywh'], None)
                self.assertEqual([d['width'] for d in photo['derivatives']], [1440, 720])

    def test_complete_source_inventory_and_expanded_coverage(self):
        sources = COVERAGE['sources']
        listing = [r for r in sources if r['source'].startswith('listing info/pics/')]
        self.assertEqual([r['source'] for r in listing], [f'listing info/pics/{n}.jpg' for n in range(1, 78)])
        self.assertEqual(len(sources), 82)
        photos = self._manifest['photos']
        self.assertEqual(hashlib.sha256(json.dumps([before_redfin(p) for p in photos[:38]], sort_keys=True).encode()).hexdigest(),
                         COVERAGE['baseline_photos_sha256'], 'All original 38 records must remain unchanged')
        additions = [r for r in sources if r['status'] == 'add']
        self.assertEqual([r['position'] for r in additions], list(range(39, 74)))
        for row in sources:
            self.assertIn(row['status'], ('represented', 'omitted', 'add'))
            self.assertIn(row['section'], range(1, 8))
            self.assertTrue(row['reason'])
            self.assertRegex(row['sha256'], r'^[0-9a-f]{64}$')
            if row['status'] != 'add':
                self.assertTrue(row['matches'])
            if row['source'] in [f'listing info/pics/{n}.jpg' for n in range(62, 66)]:
                self.assertEqual(row['status'], 'omitted', 'Owner excludes older basement photographs')
        stories = [s for s in self.page_root('index.html').all('section') if s.cls('story')]
        for file in ('index.html', 'gallery.html'):
            grid = next(d for d in self.page_root(file).all('div') if d.cls('gallery-grid'))
            figures = grid.all('figure')
            self.assertEqual([int(f.attrs['data-position']) for f in figures], REMAINING)
            for row in additions:
                n, caption = row['position'], row['caption']
                if n in PRUNED:
                    continue
                photo = photos[n - 1]
                self.assertEqual(photo['source'], row['source'])
                self.assertEqual(photo['source_sha256'], row['sha256'])
                self.assertEqual(photo['source_size'], row['size'])
                self.assertEqual(photo['caption'], caption)
                self.assertEqual(photo['approval'], 'colonial-we3, 2026-10-05')
                self.assertIsNone(photo['crop_xywh'])
                widths = [row['full_width'], 720]
                self.assertEqual([d['width'] for d in photo['derivatives']], widths)
                inline = stories[row['section'] - 1].all('figure')
                positions = [int(f.attrs['data-position']) for f in inline]
                self.assertIn(n, positions)
                if row['after'] in positions:  # the photo it used to follow may have been pruned or moved
                    self.assertGreater(positions.index(n), positions.index(row['after']))
                for figure in (figures[REMAINING.index(n)], inline[positions.index(n)]):
                    img = figure.all('img')[0]
                    self.assertEqual(img.attrs['alt'], caption)
                    self.assertEqual(img.attrs['loading'], 'lazy')
                    self.assertEqual(img.attrs['decoding'], 'async')
                    self.assertEqual(img.attrs['srcset'], f'assets/listing/{n}-small.webp 720w, assets/listing/{n}.webp {widths[0]}w')
                    self.assertTrue(img.attrs['sizes'])
                    self.assertEqual(next(s for s in figure.all('span') if s.cls('caption-text')).text(), caption)
                    self.assertEqual(figure.all('a')[0].attrs['aria-label'], f'Enlarge photo {n}: {caption}')

    def test_public_navigation_and_listing_snapshot(self):
        for file in ('index.html', 'gallery.html'):
            page = self.page_root(file)
            raw = self.html(file)
            self.assertFalse(page.all('nav'), 'Redundant Home / Photos navigation removed')
            header = page.all('header')[0]
            self.assertIn('323 Colonial Dr', header.text())
            self.assertIn('Berkeley Springs, WV 25411', header.text())
            self.assertNotIn('redfin', raw.lower())
            self.assertNotRegex(raw, r'floorplans\.html|brochure\.html|sale-prep\.html|brightmls\.com|soldvawv\.com|plan-main|plan-second|paint-colors')
        text = self.page_root('index.html').text()
        for fact in ['$519,000', '2,081', '2.90', '2008', 'December 12, 2026', 'WVMO2008198', '2 full', '1 half']:
            self.assertIn(fact, text)

    def test_square_footage_without_grade_qualifier(self):
        page = self.page_root('index.html')
        facts = next(p for p in page.all('p') if p.cls('quick-facts'))
        self.assertEqual([s.text() for s in facts.all('span')][2], '2,081 sq ft')
        details = next(dl for dl in page.all('dl') if dl.cls('detail-grid'))
        values = dict(zip((dt.text() for dt in details.all('dt')),
                          (dd.text() for dd in details.all('dd'))))
        self.assertEqual(values['Finished area'], '2,081 sq ft')
        self.assertEqual(values['Lower level'], 'Unfinished walkout basement')
        self.assertNotRegex(page.text().lower(), r'above[\s-]+grade')

    def test_compact_facts_grouping(self):
        page = self.page_root('index.html')
        price = next(h for h in page.all('h2') if h.cls('price'))
        self.assertLess(price.text().index('$519,000'), price.text().index('Property details'))
        actions = next(d for d in page.all('div') if d.cls('summary-actions'))
        status = next(p for p in actions.all('p') if p.cls('listing-status'))
        self.assertEqual(status.text(), 'Sold')
        details = next(dl for dl in page.all('dl') if dl.cls('detail-grid'))
        values = dict(zip((dt.text() for dt in details.all('dt')),
                          (dd.text() for dd in details.all('dd'))))
        self.assertEqual(values['Sale price'], '$519,000')
        self.assertEqual(values['Listing status'], 'Sold · November 18, 2026')
        self.assertNotIn('$499,000', page.text())
        self.assertNotIn('Asking price', page.text())
        self.assertNotIn('Under Contract', page.text())
        self.assertNotIn('Active', page.text())
        self.assertNotIn('Open house', page.text())
        self.assertNotIn('October 10', page.text())
        self.assertFalse([p for p in page.all('p') if p.cls('open-house')])
        self.assertNotIn('Expected on market', page.text())
        self.assertNotIn('Coming Soon', page.text())

    def test_brokerage_contacts_removed_after_sale(self):
        for filename in ('index.html', 'gallery.html'):
            page = self.page_root(filename)
            header = page.all('header')[0]
            self.assertFalse(header.all('details'))
            self.assertFalse([d for d in header.all('div') if d.cls('header-contact') or d.cls('contact-actions')])
            self.assertFalse([a for a in page.all('a') if a.attrs.get('href', '').startswith('tel:')])
            for removed in ('Liz McDonald', 'Dandridge Realty Group LLC', '(304) 885-1547', 'Questions & tours',
                            'See in person', 'View public listing', 'Email Liz'):
                self.assertNotIn(removed, page.text())
            self.assertNotRegex(page.text().lower(), r'michelle|283-8640|885-7645|fast response')
        printed = next(p for p in self.page_root('index.html').all('p') if p.cls('print-contact'))
        self.assertEqual(printed.parent.tag, 'footer')
        self.assertIn('https://323colonial.github.io/', printed.text())
        self.assertEqual([a.attrs['href'] for a in printed.all('a')], ['https://323colonial.github.io/'])

    def test_only_essential_disclosures_remain(self):
        for filename in ('index.html', 'gallery.html'):
            page = self.page_root(filename)
            text = page.text()
            for removed in ['watermark retained', 'Owner photograph', 'Prior-listing photograph',
                            'Listing photograph', 'snapshot', 'Status does not update',
                            'confirm availability', 'may differ', 'not a live feed',
                            'not a direct agent line', 'Not field-measured']:
                self.assertNotIn(removed, text, filename)
            self.assertEqual(text.count('December 12, 2026'), 1, 'Only footer carries listing date')
            self.assertIn('Listing information as of December 12, 2026.', text)
            notes = [s.text() for s in page.all('span') if s.cls('photo-note')]
            expected = ['Conceptual basement plan — not existing finished space.']
            self.assertEqual(notes, expected)

    def test_real_hot_tub_and_greenhouse_names(self):
        for filename in ('index.html', 'gallery.html'):
            page = self.page_root(filename)
            self.assertNotIn('placeholder', self.html(filename).lower())
            for position in (6, 25):
                figure = next(f for f in page.all('figure') if any(
                    i.attrs.get('src') == f'assets/listing/{position:02}-small.webp' for i in f.all('img')))
                self.assertEqual(figure.all('img')[0].attrs['alt'], APPROVED['photos'][position - 1]['caption'])
                self.assertFalse(any(s.cls('photo-note') for s in figure.all('span')))
                if position == 6:
                    image = figure.all('img')[0]
                    self.assertEqual((image.attrs['width'], image.attrs['height']), ('720', '542'))
                    self.assertIn('assets/listing/06.webp 1600w', image.attrs['srcset'])

    def test_local_links_images_and_fragment_targets_resolve(self):
        for file in ('index.html', 'gallery.html'):
            page = self.page_root(file)
            for tag, attr in [('a', 'href'), ('img', 'src'), ('link', 'href'), ('script', 'src')]:
                for element in page.all(tag):
                    value = element.attrs.get(attr, '')
                    url = urlsplit(value)
                    if url.scheme or url.netloc:
                        continue
                    target = 'index.html' if url.path == '/' else unquote(url.path).lstrip('/') or file
                    self.assertTrue((ROOT / target).is_file(), f'{file}: {value}')
                    if url.fragment:
                        self.assertIn(url.fragment, self.page_ids(target), value)
            for img in page.all('img'):
                self.assertTrue(img.attrs.get('alt'))
                self.assertGreater(int(img.attrs.get('width', 0)), 0)
                self.assertGreater(int(img.attrs.get('height', 0)), 0)
                for src in img.attrs.get('srcset', '').split(','):
                    if src.strip():
                        self.assertTrue((ROOT / src.split()[0]).is_file())

    def test_reviewed_margin_trims_and_responsive_dimensions(self):
        # Left, top, right, bottom: visually approved margins, not an auto-trim.
        margins = {
            10: (4, 9, 6, 5), 11: (8, 7, 12, 13), 12: (8, 10, 8, 12),
            13: (0, 10, 9, 8), 15: (8, 9, 10, 9), 17: (3, 5, 8, 5),
            18: (3, 7, 8, 6), 19: (6, 6, 4, 7), 21: (6, 12, 10, 6),
            22: (3, 10, 4, 4), 24: (6, 12, 6, 4), 26: (4, 6, 6, 6),
            28: (9, 8, 7, 6), 29: (8, 9, 6, 7), 32: (4, 9, 8, 9),
            33: (4, 5, 6, 5),
        }
        photos = self._manifest['photos']
        dimensions = {}
        for photo in photos:
            for d in photo['derivatives']:
                dimensions[d['path']] = (d['width'], d['height'])
            historical = before_redfin(photo)
            full = historical['derivatives'][0]
            for d in historical['derivatives']:
                trim = d.get('margin_trim')
                if photo['position'] not in margins:
                    self.assertIsNone(trim)
                    continue
                self.assertIsNotNone(trim, f"Photo {photo['position']} still has its reviewed border")
                fw, fh = full['margin_trim']['input_size']
                iw, ih = trim['input_size']
                left, top, right, bottom = margins[photo['position']]
                left, right = left * iw // fw, right * iw // fw
                top, bottom = top * ih // fh, bottom * ih // fh
                self.assertEqual(trim['xywh'], [left, top, iw - left - right, ih - top - bottom])
                self.assertEqual((d['width'], d['height']), tuple(trim['xywh'][2:]))
                self.assertRegex(trim['retained_rgb_sha256'], r'^[0-9a-f]{64}$')
        for filename in ('index.html', 'gallery.html'):
            for img in self.page_root(filename).all('img'):
                if img.attrs.get('src') not in dimensions:
                    continue
                self.assertEqual((int(img.attrs['width']), int(img.attrs['height'])), dimensions[img.attrs['src']])
                for candidate in img.attrs.get('srcset', '').split(','):
                    if candidate.strip():
                        path, width = candidate.split()
                        self.assertEqual(int(width[:-1]), dimensions[path][0])

    def test_redfin_refresh_matches_and_preserves_every_other_record(self):
        photos = self._manifest['photos']
        matches = {m['position']: m for m in REDFIN['matches']}
        self.assertEqual(len(matches), 26)
        self.assertEqual(len({m['url'] for m in matches.values()}), 26)
        self.assertEqual(set(REDFIN['retained_positions']), set(range(1, 74)) - matches.keys())
        for photo, baseline in zip(photos, REDFIN['baseline_records_sha256']):
            self.assertEqual(hashlib.sha256(json.dumps(before_redfin(photo), sort_keys=True).encode()).hexdigest(), baseline)
            n = photo['position']
            if n not in matches:
                self.assertNotIn('redfin_source', photo)
                continue
            self.assertIn('redfin_source', photo, f'Photo {n} still uses degraded source')
            source, match = photo['redfin_source'], matches[n]
            for key in ('redfin_position', 'file', 'url', 'sha256', 'size', 'visual_match'):
                self.assertEqual(source[key], match[key], f'Photo {n}: wrong {key}')
            self.assertTrue(source['url'].startswith('https://ssl.cdn-redfin.com/photo/235/bigphoto/198/'))
            self.assertIsNone(source['crop_xywh'], 'Keep original framing and watermark')
            self.assertEqual(source['quality'], 80)
            self.assertEqual([d['width'] for d in photo['derivatives']], [1280, 720])
            self.assertEqual([photo['derivatives'][0][k] for k in ('width', 'height')], source['size'])
            self.assertNotEqual(photo['derivatives'], source['previous_derivatives'])
            for d in photo['derivatives']:
                self.assertNotIn('margin_trim', d, 'Screenshot trims must not be reapplied to originals')

    def test_source_provenance_optimized_derivatives_and_legacy_preserved(self):
        self.assertTrue(self._manifest_path.exists(), 'listing provenance manifest missing')
        data = self._manifest
        self.assertEqual(data['document'], APPROVED['document'])
        self.assertEqual(data['document_sha256'], APPROVED['document_sha256'])
        self.assertEqual(data['approval'], APPROVED['approval'])
        self.assertEqual(data['photos'][5]['provenance'], 'Owner photograph')
        self.assertNotIn('source_url', data['photos'][5])
        self.assertEqual(len(data['photos']), 73)
        for actual, expected in zip(data['photos'], APPROVED['photos']):
            for key in ['position', 'id', 'caption', 'source', 'source_sha256']:
                self.assertEqual(actual[key], expected[key])
        for actual in data['photos']:
            for derivative in actual['derivatives']:
                digest, size, header = self.file_info(derivative['path'])
                self.assertEqual(digest, derivative['sha256'])
                self.assertLess(size, 500_000)
                self.assertEqual(header, b'WEBP')
        # colonial-yec retires these routes; keep the original approval record intact.
        retired = {'brochure.html', 'floorplans.html', 'sale-prep.html', 'styles.css'}
        for filename, expected in APPROVED['preserved_sha256'].items():
            if filename in retired:
                self.assertFalse((ROOT / filename).exists(), filename)
            else:
                self.assertEqual(self.file_info(filename)[0], expected, filename)


if __name__ == '__main__':
    unittest.main()
