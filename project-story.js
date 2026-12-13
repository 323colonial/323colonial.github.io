// Interactive "Selling a Mountain Cabin Like a Software Project" narrative pop-out.
(() => {
  const trigger = document.querySelector('#story-trigger');
  if (!trigger || typeof HTMLDialogElement === 'undefined') return;

  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') return;

  dialog.id = 'project-story';
  dialog.className = 'project-story-dialog';
  dialog.setAttribute('aria-labelledby', 'project-story-title');

  const chartSvg = `
    <svg class="story-chart-svg" viewBox="0 0 520 250" role="img" aria-label="Grouped bar chart of launch-week traffic from October 6 to October 9: October 6 had about 25 distinct browsers and 25 visits; October 7 had about 565 browsers and 630 visits; October 8 had about 160 browsers and 170 visits; October 9 had about 60 browsers and 63 visits.">
      <line x1="44" y1="26" x2="504" y2="26" stroke="var(--rule)" stroke-width="1"/>
      <line x1="44" y1="51.7" x2="504" y2="51.7" stroke="var(--rule)" stroke-width="1"/>
      <line x1="44" y1="77.4" x2="504" y2="77.4" stroke="var(--rule)" stroke-width="1"/>
      <line x1="44" y1="103.1" x2="504" y2="103.1" stroke="var(--rule)" stroke-width="1"/>
      <line x1="44" y1="128.9" x2="504" y2="128.9" stroke="var(--rule)" stroke-width="1"/>
      <line x1="44" y1="154.6" x2="504" y2="154.6" stroke="var(--rule)" stroke-width="1"/>
      <line x1="44" y1="180.3" x2="504" y2="180.3" stroke="var(--rule)" stroke-width="1"/>
      <line x1="44" y1="206" x2="504" y2="206" stroke="var(--ink)" stroke-width="1"/>

      <text x="36" y="30" text-anchor="end" font-size="13" fill="var(--muted)">700</text>
      <text x="36" y="55.7" text-anchor="end" font-size="13" fill="var(--muted)">600</text>
      <text x="36" y="81.4" text-anchor="end" font-size="13" fill="var(--muted)">500</text>
      <text x="36" y="107.1" text-anchor="end" font-size="13" fill="var(--muted)">400</text>
      <text x="36" y="132.9" text-anchor="end" font-size="13" fill="var(--muted)">300</text>
      <text x="36" y="158.6" text-anchor="end" font-size="13" fill="var(--muted)">200</text>
      <text x="36" y="184.3" text-anchor="end" font-size="13" fill="var(--muted)">100</text>
      <text x="36" y="210" text-anchor="end" font-size="13" fill="var(--muted)">0</text>

      <rect x="62.5" y="199.6" width="34" height="6.4" fill="var(--mahogany)"/>
      <rect x="106.5" y="199.6" width="34" height="6.4" fill="var(--debonair)" stroke="var(--ink)" stroke-width="1"/>
      <text x="79.5" y="192" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">~25</text>
      <text x="123.5" y="192" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">~25</text>
      <text x="101.5" y="232" text-anchor="middle" font-size="14" fill="var(--ink)">Oct 6</text>

      <rect x="177.5" y="60.7" width="34" height="145.3" fill="var(--mahogany)"/>
      <rect x="221.5" y="44" width="34" height="162" fill="var(--debonair)" stroke="var(--ink)" stroke-width="1"/>
      <text x="194.5" y="53" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">~565</text>
      <text x="238.5" y="36" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">~630</text>
      <text x="216.5" y="232" text-anchor="middle" font-size="14" fill="var(--ink)">Oct 7</text>

      <rect x="292.5" y="164.9" width="34" height="41.1" fill="var(--mahogany)"/>
      <rect x="336.5" y="162.3" width="34" height="43.7" fill="var(--debonair)" stroke="var(--ink)" stroke-width="1"/>
      <text x="309.5" y="157" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">~160</text>
      <text x="353.5" y="154" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">~170</text>
      <text x="331.5" y="232" text-anchor="middle" font-size="14" fill="var(--ink)">Oct 8</text>

      <rect x="407.5" y="190.6" width="34" height="15.4" fill="var(--mahogany)"/>
      <rect x="451.5" y="189.8" width="34" height="16.2" fill="var(--debonair)" stroke="var(--ink)" stroke-width="1"/>
      <text x="424.5" y="183" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">~60</text>
      <text x="468.5" y="182" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">~63</text>
      <text x="446.5" y="232" text-anchor="middle" font-size="14" fill="var(--ink)">Oct 9</text>
    </svg>`;

  dialog.innerHTML = `
    <div class="story-popout-bar">
      <span class="story-popout-kicker">Behind the build</span>
      <button type="button" id="story-popout-close" autofocus aria-label="Close story and return to listing">Close</button>
    </div>
    <div class="story-popout-body">
      <article class="story-popout-article">
        <h2 id="project-story-title">Selling a Mountain Cabin Like a Software Project</h2>
        <p>I spent roughly 160 hours building a custom website to sell a two-bedroom mountain cabin in Berkeley Springs, West Virginia. It has no frontend framework, 65 curated photographs, an evolving scroll layout, and a 36-second seasonal animation powered by generative AI, solar-angle math, a rough 3D lighting model in Blender, and custom pixel-registration scripts.</p>
        <p>The house sold in cash to the very first person who walked through the door on Day 0. They probably never even saw the website.</p>
        <p>That irony pretty much sums up this project. Half of it was an exercise in selling a house deliberately—pricing it right, staging it for a specific buyer, and being ready before the listing went live. The other half was an art project and engineering rabbit hole that turned into a crash course on what current AI tools are actually good at (and where they still fight you). Here is what worked, what didn't, and what I'd do differently.</p>
        <hr>
        <h3>Part 1: Selling the House</h3>
        <h4>Two completely separate markets</h4>
        <p>Before we touched a paintbrush or picked a price, we spent time thinking about who was actually going to buy this house.</p>
        <p>In Berkeley Springs, my working theory is that there are two parallel housing markets occupying the same zip code. One serves people who live and work locally—smaller budgets, less spare time and capital, and houses that are generally older or less updated. The other serves retired, semi-retired, or remote-working transplants from Washington, D.C. and Baltimore. Those buyers have more capital, care deeply about lifestyle features—woods, dark skies, outdoor space, fast internet—and mostly want a finished retreat, not a renovation project.</p>
        <p>That split creates a bimodal market, and bimodal markets break real estate comps.</p>
        <p>Our realtor initially suggested listing at <strong>$420,000</strong>. When we bundled in an adjacent third lot, her comps moved up to <strong>$470,000</strong>. In hindsight, I don't think the extra dirt was really worth $50,000 on its own; adding acreage mostly pushed the search filter across the gap between the local market and the D.C.-escape market. We might well have gotten the same price without bundling it, though there's no way to know for sure.</p>
        <p>Complicating things further, an almost identical house across the street had lingered on the market the previous year and sold for around <strong>$390,000</strong>. That was hard to argue against on paper, though from everything I could see it hadn't been staged or kept up particularly well. Meanwhile, Redfin and Zillow estimated our place around <strong>$520,000</strong> (which I discounted a bit, suspecting portal estimates skew optimistic to encourage listings), an unbiased comp pass I ran through LLMs landed around <strong>$505,000</strong>, and friends who visited kept saying we must be getting at least half a million.</p>
        <p>Our realtor thought <strong>$499,000</strong> was very risky. Going with it was mostly a bet that traditional comps—and the banks that rely on them—were averaging two different markets into a number that fit neither one.</p>
        <h4>The Day-0 effect and the decay curve</h4>
        <p>If there is one real estate lesson this sale hammered home, it is how brutal the decay rate of buyer interest is. Almost all serious attention arrives in the first week or two, and the highest-conviction buyers show up first because they are already watching "Coming Soon" alerts.</p>
        <p>We tried to give the house time to generate competing offers, but the first visitor arrived early on opening day. They knew exactly what they wanted and came in with an all-cash offer of <strong>$519,000</strong>. Because the contract included $13,000 toward buyer-agent fees (and a higher headline price also nudges up listing fees), I viewed the offer as roughly <strong>$506,000</strong> equivalent—almost right on top of where the LLM comp analysis had landed.</p>
        <p>The cash part mattered more than I expected. With no lender involved, there was no bank appraisal anchored to that $390,000 house across the street. (When I originally <em>bought</em> the house with a mortgage, bank appraisal mechanics worked in my favor; selling into the upper hump of a bimodal market, skipping the appraisal altogether removed the biggest remaining risk.)</p>
        <h4>The MLS moat and the traffic reality</h4>
        <p>I originally hoped this website could serve as the main landing page for prospective buyers. Real estate platforms make that surprisingly hard. Zillow and Redfin own Google search results for street addresses, and MLS rules prohibit putting an external website URL in the listing description.</p>
        <p>Left to organic discovery, the site probably would have gotten close to zero visitors. Instead, my wife—who is a reporter with a strong D.C. network—emailed roughly 150 people directly and shared it on Facebook. Combined with early social sharing, our site drew around <strong>40% of total traffic</strong> compared to roughly 1,000 combined views on Redfin and Zillow.</p>
        <figure class="story-traffic-chart" aria-labelledby="story-chart-title">
          <div class="story-chart-head">
            <p id="story-chart-title" class="story-chart-title">Launch-week site traffic (Oct 6–9)</p>
            <div class="story-chart-legend" aria-hidden="true"><span><i class="swatch-browsers"></i>Distinct browsers</span><span><i class="swatch-visits"></i>Total visits</span></div>
          </div>
          ${chartSvg}
          <figcaption class="story-chart-caption">Distinct browsers and total visits per day during launch week (Oct 7 email outreach peak).</figcaption>
        </figure>
        <p>The analytics chart from launch week shows that decay curve in miniature: roughly 565 distinct browsers on October 7 when the emails went out, dropping to ~160 on October 8 and ~60 on October 9.</p>
        <p>We also paid extra for the realtor to market the listing on D.C. Facebook groups and lean on their network, which probably helped, though it's hard to measure. The brokerage's professional photographer and the staging consultation were genuinely valuable. On the other hand, we did nearly all the buyer-persona thinking, copywriting, and staging execution ourselves. Next time, I'd negotiate harder for flat fees on specific services—or pair a lower-commission listing agent with more DIY marketing.</p>
        <h4>Spending ~$20,000 to tell a story</h4>
        <p>Before listing, I put roughly <strong>$20,000</strong> into the house. None of it was a major remodel. The goal was to make the property feel immediately ready for someone's mountain escape—high-end, well-maintained, and free of weekend chores.</p>
        <p>The biggest items:</p>
        <ul>
          <li><strong>Paint ($4,100):</strong> Repainted most of the interior in high-quality paint (probably overkill financially, though I couldn't bring myself to cheap out) and gave the exterior and garage doors a fresh green accent. Bathrooms went Sherwin-Williams <em>Sea Salt</em>, the downstairs bedroom shifted from semi-gloss to a muted matte blue-gray (<em>Debonair</em>), and upstairs moved from flat white to <em>Accessible Beige</em>. Those exact room colors later became the color palette of this website.</li>
          <li><strong>Landscaping and the firepit ($4,000):</strong> Tree cleanup, driveway stone repair, sterile wood chips (the stager's call), a smokeless firepit, and a dedicated stone path leading to it. I built that path purely so a visitor's eyes would be pulled toward the firepit as they walked up to the house. <button type="button" class="story-show-it" data-show-target="firepit-path">See the firepit path</button></li>
          <li><strong>Appliances and fixtures ($3,000):</strong> Replaced an aging refrigerator and dishwasher ($2,500), re-caulked sinks, swapped in a new kitchen faucet, and added a proper garbage-disposal switch so nobody had to reach under the sink ($500).</li>
          <li><strong>Exterior, deck, and porch ($3,150):</strong> Power-washed the exterior ($1,000), repaired marginal deck wood and support pillars before an inspector could flag them and stained the deck dark walnut ($900), added a concrete front-porch step built close to code ($700), patched chipped porch fascia/masonry ($150), cleaned and re-stoned the fireplace ($400), and stripped, whitened, and repainted the well cover myself to match the house ($200).</li>
          <li><strong>Electrical, lighting, and cleaning ($1,950):</strong> Brought the Level 2 EV charging circuit up to code with a GFCI and matched breaker ($500), replaced a dated kitchen spotlight with aimable daylight track lighting, standardized all other bulbs to matching soft white, added battery under-cabinet/closet lights ($150) and exterior solar lights ($150), and paid for deep cleaning ($750) plus a move-out clean ($150), alongside ~$750 in HomeGoods staging items.</li>
        </ul>
        <figure class="story-popout-figure">
          <img src="assets/listing/67-small.webp" srcset="assets/listing/67-small.webp 720w, assets/listing/67.webp 1200w" sizes="(max-width: 700px) calc(100vw - 54px), 760px" width="720" height="479" alt="Gravel path leading through the trees to the smokeless firepit." loading="lazy" decoding="async">
          <figcaption>Gravel path leading through the trees to the smokeless firepit.</figcaption>
        </figure>
        <p>We also prepared for inspection ahead of time: I got a free basement water-integrity assessment and lined up roof repair and replacement quotes in advance—deliberately leaving one minor roof issue in place so an inspector would have something harmless to find and we'd already have the exact fix priced.</p>
        <p>The stager focused mostly on visual clutter and furniture placement. Running the house through LLMs surfaced a different category of advice that turned out to be surprisingly sharp: <strong>remove anything that reminds a buyer of home maintenance.</strong> On an LLM's suggestion, I disassembled and deep-cleaned the bathroom exhaust fans and A/C registers. Nobody walks into a house and praises clean vent louvers, yet little details like that quietly make a 2008 house feel much newer.</p>
        <hr>
        <h3>Part 2: Building the Website</h3>
        <h4>Why build it at all?</h4>
        <p>The brokerage included a standard 3D virtual tour, and I thought it was terrible—muddy image quality, awkward navigation, and none of the atmosphere that actually made the house special. I wanted to see if I could build something closer to an interactive art piece using the much better still listing photographs as a baseline.</p>
        <p>Because the cabin sits in nearly three acres of Appalachian woods, watching the seasons change felt like the right centerpiece. I built the site using coding agents—primarily Claude and Pi—under a ~$100/month subscription, paired with Blender, ImageMagick, and under $200 in Gemini Nano Banana and Nano Banana Pro image-generation API calls.</p>
        <h4>Folding a year into a single day</h4>
        <p>Rather than animating seasons and daylight separately, I mapped the entire year onto a single 36-second circular loop that doubles as one day:</p>
        <ul>
          <li>Late-summer mid-morning (the original listing photo)</li>
          <li>Peak autumn golden hour</li>
          <li>Mid-November dusk and first frost</li>
          <li>A moonless January night under stars</li>
          <li>Late-February pre-dawn snowmelt</li>
          <li>Early-spring sunrise and fresh green canopy back into summer</li>
        </ul>
        <p>The timeline is weighted heavily toward golden hours, dusk, dawn, and dark night—with extra half-step frames packed across late fall through early spring where snow cover and sky color change fastest. <button type="button" class="story-show-it" data-show-target="seasonal-loop">Watch the seasonal loop on the house</button></p>
        <div class="story-popout-grid">
          <figure class="story-popout-figure">
            <img src="assets/listing/01-small.webp" srcset="assets/listing/01-small.webp 720w, assets/listing/01.webp 1280w" sizes="(max-width: 700px) calc(100vw - 54px), 360px" width="720" height="477" alt="Exterior of 323 Colonial Dr in late-summer mid-morning light." loading="lazy" decoding="async">
            <figcaption>Late-summer mid-morning (original photo)</figcaption>
          </figure>
          <figure class="story-popout-figure">
            <img src="assets/seasons-next/01/03-small.webp" srcset="assets/seasons-next/01/03-small.webp 720w, assets/seasons-next/01/03.webp 1280w" sizes="(max-width: 700px) calc(100vw - 54px), 360px" width="720" height="477" alt="Exterior of 323 Colonial Dr in peak autumn golden hour light." loading="lazy" decoding="async">
            <figcaption>Peak autumn golden hour</figcaption>
          </figure>
          <figure class="story-popout-figure">
            <img src="assets/seasons-next/01/06-small.webp" srcset="assets/seasons-next/01/06-small.webp 720w, assets/seasons-next/01/06.webp 1280w" sizes="(max-width: 700px) calc(100vw - 54px), 360px" width="720" height="477" alt="Exterior of 323 Colonial Dr on a moonless January night under stars." loading="lazy" decoding="async">
            <figcaption>Moonless January night under stars</figcaption>
          </figure>
          <figure class="story-popout-figure">
            <img src="assets/seasons-next/01/09-small.webp" srcset="assets/seasons-next/01/09-small.webp 720w, assets/seasons-next/01/09.webp 1280w" sizes="(max-width: 700px) calc(100vw - 54px), 360px" width="720" height="477" alt="Exterior of 323 Colonial Dr at early-spring sunrise with fresh green canopy." loading="lazy" decoding="async">
            <figcaption>Early-spring sunrise and fresh green canopy</figcaption>
          </figure>
        </div>
        <h4>A 3D model just to keep the light honest</h4>
        <p>Generating seasonal edits one photo at a time produces pretty individual pictures that contradict each other the moment you put them on the same page. Sunlight comes from the wrong side of the house, or one window glows blue while the room next door glows orange.</p>
        <p>To give the image models consistent ground truth, I took the vector floor plan from the 3D tour, combined it with the house's actual latitude, longitude, and compass orientation, and built a rough 3D model of the walls, rooms, and windows in Blender. From there, Python scripts computed real solar angles for Berkeley Springs at each date and time on the loop and generated lighting reference specs for every view.</p>
        <p>Color temperature took its own calibration pass. Real estate photographers white-balance interior shots toward neutral daylight so walls look crisp, even though our actual bulbs were soft white (~2700K). Adjusting the lighting model for that camera white-balance shift is what gave the dusk and night interiors a natural warm glow instead of looking artificially tinted. <button type="button" class="story-show-it" data-show-target="great-room-dusk">See the great room at dusk</button></p>
        <figure class="story-popout-figure">
          <img src="assets/seasons-next/02/05-small.webp" srcset="assets/seasons-next/02/05-small.webp 720w, assets/seasons-next/02/05.webp 1280w" sizes="(max-width: 700px) calc(100vw - 54px), 760px" width="720" height="479" alt="Great room at dusk with ~2700K interior lighting calibrated against deep evening woods." loading="lazy" decoding="async">
          <figcaption>Great room calibrated for ~2700K interior warmth against early-December deep dusk.</figcaption>
        </figure>
        <h4>The hot tub and the pixel-alignment rabbit hole</h4>
        <p>I used a mix of <strong>Nano Banana Pro</strong> and standard <strong>Nano Banana</strong>. Pro produced noticeably better light and realism, though it loved to improvise—nudging camera angles, resizing furniture, or reinventing background trees.</p>
        <p>The single hardest image on the entire site was the deck hot tub, which eventually spawned five separate authoring scripts and ate a disproportionate share of the API budget. My best guess is that empty, staged hot tubs photographed at that angle are rare in training data. Every time I asked for a winter or night pass, the model subtly shifted the tub's angle or scale, which made smooth cross-fades impossible. There was also a potted plant on a metal stand next to the tub that I wanted removed while keeping the stand; the model simply refused to believe in an empty metal stand and kept inventing new plants or moving the stand around.</p>
        <p>Even on cooperative photos, generative image models almost never preserve pixel coordinates exactly—a two- or three-pixel drift looks fine in isolation and terrible during a dissolve. That led down a pixel-alignment rabbit hole: a small Python script (<code>align.py</code>) using ImageMagick's Canny edge detection and normalized cross-correlation across a grid of fixed-structure patches to solve a per-frame affine correction and lock every generated frame back onto the original photo.</p>
        <p>Physical realism also had its limits. At night, an accurate long-exposure shot of the hot tub and snowy deck looked cold, dark, and gloomily blue—technically faithful, completely wrong for selling a cozy deck. In the end, I cheated like a commercial photographer: I described the submerged LEDs in the prompt as <em>"gentler Cherenkov radiation in a reactor pool"</em> to get clear, translucent blue water instead of neon paint, and invented two soft, diffuse off-camera warm fill lights—one from a lit window out of frame, one from the house behind the camera—to warm up the foreground deck boards and tub cabinet. <button type="button" class="story-show-it" data-show-target="hot-tub-winter">See the hot tub on a winter night</button></p>
        <figure class="story-popout-figure">
          <img src="assets/seasons-next/06/06-small.webp" srcset="assets/seasons-next/06/06-small.webp 720w, assets/seasons-next/06/06.webp 1600w" sizes="(max-width: 700px) calc(100vw - 54px), 760px" width="720" height="542" alt="Salt-water hot tub on a winter night surrounded by snow and lit from off-camera warm fill lights." loading="lazy" decoding="async">
          <figcaption>Salt-water hot tub on a winter night, pixel-aligned to the daytime deck photograph.</figcaption>
        </figure>
        <h4>Scroll choreography and what analytics actually showed</h4>
        <p>For the layout itself, I went with an evolving scroll narrative rather than a standard photo grid. I wanted readers to move linearly through seven short passages while the matching photographs cross-faded alongside the text, with the option to click any photo to inspect it full-size or browse all 65 images manually. <button type="button" class="story-show-it" data-show-target="narrative-scroll">Try the narrative scroll</button></p>
        <p>Setting up PostHog to watch how people used the site was free and fast with LLM help. (It would have been fascinating to have comparable data from Zillow and Redfin, though neither shares real interaction analytics with sellers.)</p>
        <p>What PostHog showed was humbling and probably universal: a large share of visitors spent very little time on the page and likely never noticed the seasonal animation or the deeper narrative passages. Attention clustered heavily on the opening hero and top exterior photos. At the same time, there was a smaller long tail of lingerers who scrolled all the way through and clicked into details. I still don't know how valuable that long tail is—whether spending five minutes with a house online meaningfully raises the odds that one buyer falls in love with it. With a Day-0 sale, I never got enough data to find out.</p>
        <hr>
        <h4>What stuck with me</h4>
        <p>Looking back, the website and the house prep succeeded for different reasons—one gave me a sandbox to push AI coding and image tools until the seams stopped showing, and the other paid off directly in a fast cash offer above asking. If there's a thread tying them together, it's that most of the leverage happens before launch: picking the exact audience you're building for, fixing the tiny details that signal care, and being completely ready on Day 0.</p>
      </article>
      <div class="story-popout-end">
        <button type="button" data-story-close>Return to listing</button>
      </div>
    </div>`;

  const restoreBar = document.createElement('div');
  restoreBar.id = 'story-restore';
  restoreBar.hidden = true;
  restoreBar.setAttribute('role', 'region');
  restoreBar.setAttribute('aria-label', 'Return to project story');
  restoreBar.innerHTML = `
    <span id="story-restore-label"></span>
    <div id="story-restore-actions">
      <button type="button" id="story-restore-btn">Return to story</button>
      <button type="button" id="story-restore-dismiss" aria-label="Dismiss story return bar" title="Dismiss"><span aria-hidden="true">×</span></button>
    </div>`;

  document.body.append(dialog, restoreBar);

  const bodyEl = dialog.querySelector('.story-popout-body');
  const restoreLabel = restoreBar.querySelector('#story-restore-label');
  const restoreBtn = restoreBar.querySelector('#story-restore-btn');
  const dismissBtn = restoreBar.querySelector('#story-restore-dismiss');
  const toggle = document.querySelector('#hero-motion');

  let state = 'closed';
  let savedScrollTop = 0;
  let wasPausedBeforeStory = false;
  let tempSeeked = false;
  let programmaticToggle = false;

  toggle?.addEventListener('click', () => {
    if (!programmaticToggle) tempSeeked = false;
  });

  function resumeFromTempSeeked() {
    if (!tempSeeked) return;
    tempSeeked = false;
    if (
      !wasPausedBeforeStory &&
      window.seasonalClock?.state().paused &&
      toggle &&
      !toggle.hidden &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches &&
      !navigator.connection?.saveData
    ) {
      programmaticToggle = true;
      toggle.click();
      programmaticToggle = false;
    }
  }

  function scrollToStoryPhoto(storyIndex, photoPosition, { preferCopyOnMobile = false } = {}) {
    const story = document.querySelectorAll('.story')[storyIndex];
    if (!story) return;
    const figures = [...story.querySelectorAll('.story-photos figure')];
    const photoIdx = figures.findIndex(f => Number(f.dataset.position) === photoPosition);
    if (photoIdx < 0) return;

    const img = figures[photoIdx].querySelector('img');
    if (img) img.loading = 'eager';

    if (story.classList.contains('is-scrolling')) {
      const slot = story.parentElement;
      const travel = parseFloat(slot.style.getPropertyValue('--preview-travel')) || 0;
      const storyTop = slot.offsetTop + travel;
      const narrow = matchMedia('(max-width: 800px)').matches;
      const cs = getComputedStyle(story);
      const borderHeight = parseFloat(cs.getPropertyValue('--border-lines')) * parseFloat(cs.lineHeight) || 0;
      const paddingTop = parseFloat(cs.paddingTop) || 0;
      const copyHeight = story.querySelector('.story-copy')?.getBoundingClientRect().height || 0;
      const offset = paddingTop + borderHeight + (narrow ? copyHeight + 28 : 0);
      const stickyEl = story.querySelector(narrow ? '.story-photos' : '.story-stage');
      const stickyTop = parseFloat(getComputedStyle(stickyEl).top) || 0;
      const step = Math.max(240, innerHeight * 0.5);
      const targetTop = preferCopyOnMobile && narrow
        ? Math.max(0, storyTop + paddingTop + borderHeight - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 24) + 8)
        : Math.max(0, storyTop + offset - stickyTop + photoIdx * step + 4);
      window.scrollTo({ top: targetTop, behavior: 'instant' });
      window.updatePhotos?.();
    } else {
      figures[photoIdx].scrollIntoView({ behavior: 'instant', block: 'center' });
    }
  }

  function steerTo(target) {
    switch (target) {
      case 'firepit-path':
        scrollToStoryPhoto(2, 67);
        break;
      case 'seasonal-loop': {
        window.scrollTo({ top: 0, behavior: 'instant' });
        window.updatePhotos?.();
        tempSeeked = false;
        const resumeLoop = () => {
          if (matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return;
          const isPaused = Boolean(window.seasonalClock?.state().paused || window.visitorDisplay?.paused);
          if (isPaused && toggle && !toggle.hidden) {
            programmaticToggle = true;
            toggle.click();
            programmaticToggle = false;
          }
        };
        resumeLoop();
        requestAnimationFrame(resumeLoop);
        break;
      }
      case 'great-room-dusk':
        scrollToStoryPhoto(1, 2);
        tempSeeked = true;
        window.seasonalClock?.seek(6, 0);
        requestAnimationFrame(() => window.seasonalClock?.seek(6, 0));
        break;
      case 'hot-tub-winter':
        scrollToStoryPhoto(2, 6);
        tempSeeked = true;
        window.seasonalClock?.seek(8, 0);
        requestAnimationFrame(() => window.seasonalClock?.seek(8, 0));
        break;
      case 'narrative-scroll':
        scrollToStoryPhoto(0, 39, { preferCopyOnMobile: true });
        break;
      default:
        break;
    }
  }

  function openDialog(scrollTop) {
    restoreBar.hidden = true;
    state = 'open';
    if (!dialog.open) dialog.showModal();
    bodyEl.scrollTop = scrollTop;
    requestAnimationFrame(() => {
      if (state === 'open') bodyEl.scrollTop = scrollTop;
    });
  }

  trigger.addEventListener('click', () => {
    if (state === 'closed') {
      wasPausedBeforeStory = Boolean(window.seasonalClock?.state().paused);
    }
    openDialog(savedScrollTop);
  });

  dialog.addEventListener('click', event => {
    const showBtn = event.target.closest('.story-show-it');
    if (showBtn) {
      const target = showBtn.dataset.showTarget;
      const label = showBtn.textContent.trim();
      savedScrollTop = bodyEl.scrollTop;
      state = 'minimized';
      if (dialog.open) dialog.close();
      restoreLabel.textContent = `Showing: ${label}`;
      restoreBar.hidden = false;
      steerTo(target);
      restoreBtn.focus({ preventScroll: true });
      return;
    }
    if (event.target === dialog || event.target.closest('#story-popout-close, [data-story-close]')) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    if (state === 'minimized') return;
    state = 'closed';
    savedScrollTop = 0;
    restoreBar.hidden = true;
    resumeFromTempSeeked();
    trigger.focus({ preventScroll: true });
  });

  restoreBtn.addEventListener('click', () => {
    openDialog(savedScrollTop);
  });

  dismissBtn.addEventListener('click', () => {
    restoreBar.hidden = true;
    savedScrollTop = 0;
    state = 'closed';
    resumeFromTempSeeked();
    trigger.focus({ preventScroll: true });
  });

  trigger.hidden = false;
})();
