(async function () {
  const root = document.documentElement;
  const hljsLink = document.getElementById("hljs-theme");
  const HLJS_DARK = {
    href: "https://cdn.jsdelivr.net/npm/highlight.js@11.11.1/styles/github-dark.min.css",
    integrity: "sha384-wH75j6z1lH97ZOpMOInqhgKzFkAInZPPSPlZpYKYTOqsaizPvhQZmAtLcPKXpLyH",
  };
  const HLJS_LIGHT = {
    href: "https://cdn.jsdelivr.net/npm/highlight.js@11.11.1/styles/github.min.css",
    integrity: "sha384-eFTL69TLRZTkNfYZOLM+G04821K1qZao/4QLJbet1pP4tcF+fdXq/9CdqAbWRl/L",
  };

  const savedTheme = localStorage.getItem("theme");
  if (savedTheme === "light" || savedTheme === "dark") {
    root.setAttribute("data-theme", savedTheme);
  }

  function syncHljsTheme() {
    if (!hljsLink) return;
    const isDark = root.getAttribute("data-theme") !== "light";
    const next = isDark ? HLJS_DARK : HLJS_LIGHT;
    if (hljsLink.href === next.href) return;
    // Update integrity before href so the browser checks the new stylesheet's hash
    hljsLink.crossOrigin = "anonymous";
    hljsLink.integrity = next.integrity;
    hljsLink.href = next.href;
  }
  syncHljsTheme();

  let mermaidSources = [];
  async function renderMermaid() {
    if (!mermaidSources.length || !window.mermaid) return;
    const isDark = root.getAttribute("data-theme") !== "light";
    const nodes = mermaidSources.map(({ el, src }) => {
      el.removeAttribute("data-processed");
      el.textContent = src;
      return el;
    });
    mermaid.initialize({
      startOnLoad: false,
      theme: isDark ? "dark" : "default",
      securityLevel: "strict",
    });
    await mermaid.run({ nodes });
  }

  const toggle = document.getElementById("theme-toggle");
  if (toggle) {
    toggle.addEventListener("click", async () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      localStorage.setItem("theme", next);
      syncHljsTheme();
      await renderMermaid();
    });
  }

  const params = new URLSearchParams(location.search);
  const slug = (params.get("repo") || "").trim();
  const owner = window.PORTFOLIO_OWNER || "ideeyn";
  const repos = window.PORTFOLIO_REPOS || [];
  const metaEl = document.getElementById("viewer-meta");
  const mdRoot = document.getElementById("markdown-root");
  const ghBtn = document.getElementById("gh-repo-link");

  // Strict allowlist check so ?repo= cannot be abused as an open proxy
  const repo = repos.find((r) => r.slug === slug);
  if (!repo) {
    mdRoot.innerHTML = `<h1>Case study not found</h1><p class="muted">Unknown repository slug. <a href="../">Return to portfolio</a>.</p>`;
    return;
  }
  if (repo.wip) {
    mdRoot.innerHTML = `<h1>Write-up in progress</h1><p class="muted">This case study hasn't been published yet. <a href="../">Return to portfolio</a>.</p>`;
    return;
  }

  const branch = repo.branch || "main";
  const ghBase = `https://github.com/${owner}/${repo.slug}`;
  document.title = `${repo.title} -- ideeyn`;
  if (ghBtn) ghBtn.href = ghBase;

  if (metaEl) {
    metaEl.innerHTML = `
      <div class="tag-row">
        <span class="tag">${owner}/${repo.slug}</span>
        ${repo.tags.map((t) => `<span class="tag">${t}</span>`).join("")}
      </div>
    `;
  }

  async function fetchReadme() {
    for (const file of ["readme.md", "README.md"]) {
      const url = `https://raw.githubusercontent.com/${owner}/${repo.slug}/${branch}/${file}`;
      const res = await fetch(url);
      if (res.ok) return await res.text();
    }
    throw new Error("README not found (make sure the GitHub repo is public).");
  }

  try {
    const rawMd = await fetchReadme();

    // Parse Markdown and sanitize HTML before DOM insertion (fail closed if sanitizer didn't load)
    if (!window.DOMPurify) {
      throw new Error("Markdown sanitizer failed to load.");
    }
    marked.setOptions({ gfm: true, breaks: false });
    mdRoot.innerHTML = DOMPurify.sanitize(marked.parse(rawMd), { USE_PROFILES: { html: true } });

    // Rewrite relative links & images (sql/, net/, dart/, assets/, etc.) to GitHub URLs
    mdRoot.querySelectorAll("table").forEach((table) => {
      const wrap = document.createElement("div");
      wrap.className = "table-wrap";
      table.replaceWith(wrap);
      wrap.appendChild(table);
    });
    const rawBase = `https://raw.githubusercontent.com/${owner}/${repo.slug}/${branch}`;
    mdRoot.querySelectorAll("a[href]").forEach((a) => {
      const href = a.getAttribute("href");
      if (!href || /^(https?:|mailto:|#)/i.test(href)) return;
      const clean = href.replace(/^\.\//, "");
      const kind = clean.endsWith("/") ? "tree" : "blob";
      a.setAttribute("href", `${ghBase}/${kind}/${branch}/${clean}`);
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener");
    });
    mdRoot.querySelectorAll("img[src]").forEach((img) => {
      const src = img.getAttribute("src");
      if (!src || /^(https?:|data:)/i.test(src)) return;
      img.setAttribute("src", `${rawBase}/${src.replace(/^\.\//, "")}`);
    });

    // Convert fenced ```mermaid blocks into Mermaid containers; syntax-highlight all other code blocks
    mermaidSources = [];
    mdRoot.querySelectorAll("pre > code").forEach((codeEl) => {
      const pre = codeEl.parentElement;
      if (codeEl.classList.contains("language-mermaid")) {
        const wrap = document.createElement("div");
        wrap.className = "mermaid-wrap";
        const div = document.createElement("div");
        div.className = "mermaid";
        const src = codeEl.textContent || "";
        div.textContent = src;
        wrap.appendChild(div);
        pre.replaceWith(wrap);
        mermaidSources.push({ el: div, src });
      } else if (window.hljs) {
        hljs.highlightElement(codeEl);
      }
    });

    await renderMermaid();
  } catch (err) {
    mdRoot.innerHTML = "";
    const h1 = document.createElement("h1");
    h1.textContent = "Could not load README";
    const msg = document.createElement("p");
    msg.className = "muted";
    msg.textContent = err instanceof Error ? err.message : String(err);
    const cta = document.createElement("p");
    const link = document.createElement("a");
    link.className = "btn btn-secondary";
    link.href = ghBase;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Open directly on GitHub ↗";
    cta.appendChild(link);
    mdRoot.append(h1, msg, cta);
  }
})();
