import Image from "@11ty/eleventy-img";
import markdownItAnchor from "markdown-it-anchor";
import { execFileSync } from "node:child_process";

// Build timestamp for cache-busting static assets
const buildTime = Date.now();

// Last git commit date (YYYY-MM-DD) for a source path, cached per build.
// Returns null when git is unavailable OR the clone is shallow: a shallow
// clone reports the same latest commit for every file, which would recreate
// the "every page changed the same day" problem.
const gitDateCache = new Map();
let gitHistoryUsable = null;
function gitLastCommitDate(path) {
  if (gitHistoryUsable === null) {
    try {
      gitHistoryUsable =
        execFileSync("git", ["rev-parse", "--is-shallow-repository"], { encoding: "utf8" }).trim() === "false";
    } catch {
      gitHistoryUsable = false;
    }
  }
  if (!gitHistoryUsable) return null;
  if (!gitDateCache.has(path)) {
    let out = "";
    try {
      out = execFileSync("git", ["log", "-1", "--format=%cs", "--", path], { encoding: "utf8" }).trim();
    } catch {}
    gitDateCache.set(path, out || null);
  }
  return gitDateCache.get(path);
}

// Paginated templates also change when their data file changes.
const PAGINATED_DATA = {
  "service-area-page.njk": "src/_data/serviceAreas.json",
  "project-page.njk": "src/_data/projectStories.json",
};

export default function (eleventyConfig) {
  // Cache-bust filter — appends ?v=<timestamp> to asset URLs
  eleventyConfig.addFilter("cacheBust", function (url) {
    return `${url}?v=${buildTime}`;
  });
  // Date filter for copyright year and blog dates
  eleventyConfig.addFilter("date", function (value, format) {
    const d = value === "now" ? new Date() : new Date(value);
    if (format === "Y") return d.getFullYear().toString();
    if (format === "iso") return d.toISOString().split("T")[0];
    if (format === "readable") {
      return d.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    }
    return d.toLocaleDateString();
  });

  // Sitemap <lastmod>: only emit a date we can stand behind.
  //   1. explicit `updated:` front matter (any page) - same field the blog
  //      layout already uses for BlogPosting dateModified, so the two agree
  //   2. blog posts: their `date:` (publish date)
  //   3. /blog/ index: newest updated/date across all posts
  //   4. every other page: last git commit touching the page's own source
  //      (plus its data file if paginated), floored at the launch date.
  //      Sitewide layout/footer edits deliberately don't count.
  //   5. no usable git history (e.g. shallow CI clone): "" -> <lastmod>
  //      omitted. Google treats a missing lastmod as fine, a wrong one as noise.
  // Never fall back to page.date on non-blog pages: on a fresh Cloudflare
  // clone that's the file timestamp = build time, so every deploy would claim
  // every page changed today.
  eleventyConfig.addFilter("lastmod", function (item, blogItems, launched) {
    const iso = (v) => new Date(v).toISOString().split("T")[0];
    const d = item.data || {};
    if (d.updated) return iso(d.updated);
    if ([].concat(d.tags || []).includes("blog")) return iso(item.date);
    if (item.url === "/blog/" && blogItems && blogItems.length) {
      return iso(Math.max(...blogItems.map((p) => new Date(p.data.updated || p.date).getTime())));
    }
    const src = (item.inputPath || "").replace(/^\.\//, "");
    const extra = PAGINATED_DATA[src.split("/").pop()];
    const dates = [src, extra].filter(Boolean).map(gitLastCommitDate).filter(Boolean).sort();
    if (!dates.length) return "";
    const latest = dates[dates.length - 1];
    return launched && latest < launched ? launched : latest;
  });

  // Years-in-business filter — computed from site.founded at build time so the
  // number never needs hand-editing. Usage: {{ site.founded | yearsSince }}+
  eleventyConfig.addFilter("yearsSince", function (startYear) {
    const start = parseInt(startYear, 10);
    if (!start || Number.isNaN(start)) {
      throw new Error(`yearsSince: invalid start year "${startYear}"`);
    }
    return new Date().getFullYear() - start;
  });

  // Blog collection — all files tagged "blog", sorted by date
  eleventyConfig.addCollection("blog", function (collectionApi) {
    return collectionApi.getFilteredByTag("blog").sort((a, b) => a.date - b.date);
  });

  // JSON stringify filter for JSON-LD
  eleventyConfig.addFilter("jsonify", function (value) {
    return JSON.stringify(value);
  });

  // BreadcrumbList JSON-LD generator
  // Takes page.url and site.url, returns a full <script> block (or empty string for homepage)
  eleventyConfig.addFilter("breadcrumbJsonLd", function (pageUrl, siteUrl) {
    // Skip homepage — it IS the root, no breadcrumb needed
    if (!pageUrl || pageUrl === "/") return "";

    // Slug → readable name mapping for known segments
    const nameMap = {
      "services": "Services",
      "drainage": "Drainage",
      "service-areas": "Service Areas",
      "portfolio": "Portfolio",
      "projects": "Projects",
      "front-yard-landscape-renovation": "Front Yard Landscape Renovation",
      "tree-removal-flagstone-patio": "Hazard Tree Removal & Flagstone Patio Rebuild",
      "drainage-channel": "Erosion-Control Drainage Channel",
      "backyard-xeriscape": "Mature Backyard Xeriscape",
      "about": "About",
      "contact": "Contact",
      "privacy": "Privacy Policy",
      "terms": "Terms of Service",
      "blog": "Blog",
      "landscape-design": "Landscape Design",
      "landscaping": "Landscaping",
      "hardscaping": "Hardscaping",
      "irrigation": "Irrigation",
      "landscape-maintenance": "Landscape Maintenance",
      "xeriscaping": "Xeriscaping",
      "artificial-turf": "Artificial Turf",
      "sod-installation": "Sod Installation",
      "planting-gardening": "Planting & Gardening",
      "raised-garden-beds": "Raised Garden Beds",
      "gravel-rock": "Gravel & Decorative Rock",
      "turf-cleaning": "Turf Cleaning",
      "patios": "Patios",
      "walkways": "Walkways",
      "driveways": "Driveways",
      "pavers": "Pavers",
      "stone-borders": "Stone Borders",
      "retaining-walls": "Retaining Walls",
      "sprinkler-systems": "Sprinkler Systems",
      "sprinkler-repair": "Sprinkler Repair",
      "drip-irrigation": "Drip Irrigation",
      "smart-controllers": "Smart Controllers",
      "french-drains": "French Drains",
      "erosion-control": "Erosion Control",
      "stormwater-mitigation": "Stormwater Mitigation",
      "seasonal-tune-ups": "Seasonal Tune-Ups",
      "thank-you": "Thank You",
      // Service area slugs
      "las-cruces-nm": "Las Cruces, NM",
      "mesilla-nm": "Mesilla, NM",
      "mesilla-park-nm": "Mesilla Park, NM",
      "dona-ana-nm": "Doña Ana, NM",
      "organ-nm": "Organ, NM",
      "anthony-nm": "Anthony, NM",
      "sunland-park-nm": "Sunland Park, NM",
      "picacho-hills-nm": "Picacho Hills, NM",
      "sonoma-ranch-nm": "Sonoma Ranch, NM",
      "east-mesa-nm": "East Mesa, NM",
      "las-alturas-nm": "Las Alturas, NM",
      "talavera-nm": "Talavera, NM",
      "university-hills-nm": "University Hills, NM",
      "dripping-springs-nm": "Dripping Springs, NM",
    };

    // Fallback: capitalize each word, replace hyphens with spaces
    function slugToName(slug) {
      if (nameMap[slug]) return nameMap[slug];
      return slug.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
    }

    // Build path segments: "/services/landscaping/xeriscaping/" → ["services","landscaping","xeriscaping"]
    const segments = pageUrl.split("/").filter(Boolean);

    // Build items array — Home is always position 1
    const items = [{
      "@type": "ListItem",
      "position": 1,
      "name": "Home",
      "item": siteUrl + "/"
    }];

    let path = "";
    for (let i = 0; i < segments.length; i++) {
      path += "/" + segments[i];
      const entry = {
        "@type": "ListItem",
        "position": i + 2,
        "name": slugToName(segments[i])
      };
      // Last item = current page — no "item" URL per Google spec
      if (i < segments.length - 1) {
        entry.item = siteUrl + path + "/";
      }
      items.push(entry);
    }

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": items
    };

    return `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n  </script>`;
  });

  // Add anchor IDs to markdown headings (enables #hash links in blog posts)
  eleventyConfig.amendLibrary("md", (mdLib) => {
    mdLib.use(markdownItAnchor, {
      permalink: false,
      slugify: (s) =>
        s
          .toLowerCase()
          .replace(/[^\w\s-]/g, "")
          .trim()
          .replace(/\s+/g, "-"),
    });
  });

  // Responsive image shortcode
  // Usage: {% image "src/assets/images/photo.webp", "Alt text", "class-names", "eager", "high" %}
  eleventyConfig.addShortcode("image", async function (src, alt, classes = "", loading = "lazy", fetchpriority = "") {
    if (!alt) {
      throw new Error(`Missing alt text for image: ${src}`);
    }

    let metadata = await Image(src, {
      widths: [400, 800, 1200],
      formats: ["avif", "webp", "jpeg"],
      outputDir: "_site/img/",
      urlPath: "/img/",
      filenameFormat: function (id, src, width, format) {
        const name = src.split("/").pop().split(".")[0];
        return `${name}-${width}w.${format}`;
      },
    });

    let imageAttributes = {
      alt,
      sizes: "(max-width: 600px) 100vw, (max-width: 1024px) 50vw, 600px",
      loading,
      decoding: loading === "eager" ? "sync" : "async",
      class: classes,
    };

    if (fetchpriority) {
      imageAttributes.fetchpriority = fetchpriority;
    }

    return Image.generateHTML(metadata, imageAttributes, {
      whitespaceMode: "inline",
    });
  });

  // Pass through static assets
  eleventyConfig.addPassthroughCopy("src/assets/images");
  eleventyConfig.addPassthroughCopy("src/assets/favicons");
  eleventyConfig.addPassthroughCopy("src/assets/fonts");
  eleventyConfig.addPassthroughCopy("src/assets/js");

  // Cloudflare Pages config files
  eleventyConfig.addPassthroughCopy({ "src/_redirects": "_redirects" });
  eleventyConfig.addPassthroughCopy({ "src/_headers": "_headers" });

  // Watch for changes
  eleventyConfig.addWatchTarget("src/assets/css/");
  eleventyConfig.addWatchTarget("src/assets/js/");

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
    templateFormats: ["njk", "md", "html"],
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
}
