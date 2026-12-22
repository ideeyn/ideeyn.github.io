(function () {
  // keep user's dark/light choice across reloads
  const root = document.documentElement;
  const savedTheme = localStorage.getItem("theme");
  if (savedTheme === "light" || savedTheme === "dark") {
    root.setAttribute("data-theme", savedTheme);
  }

  const toggle = document.getElementById("theme-toggle");
  if (toggle) {
    toggle.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      localStorage.setItem("theme", next);
    });
  }

  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // clone the 4 cert cards once so the rAF marquee loops without a gap
  const certsMarquee = document.getElementById("certs-marquee");
  const certsTrack = document.getElementById("certs-rail");
  if (certsMarquee && certsTrack) {
    const originals = Array.from(certsTrack.children);
    originals.forEach((node) => {
      const clone = node.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      clone.setAttribute("tabindex", "-1");
      certsTrack.appendChild(clone);
    });

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let paused = false;
    let skipUntil = 0;
    let lastTs = 0;
    let pos = 0;
    const speedPxPerSec = 11;

    const getHalfWidth = () => certsTrack.scrollWidth / 2;

    const pauseBriefly = (ms) => {
      skipUntil = Math.max(skipUntil, performance.now() + ms);
    };

    certsMarquee.addEventListener("mouseenter", () => { paused = true; });
    certsMarquee.addEventListener("mouseleave", () => { paused = false; pos = certsMarquee.scrollLeft; });
    certsMarquee.addEventListener("focusin", () => { paused = true; });
    certsMarquee.addEventListener("focusout", () => { paused = false; pos = certsMarquee.scrollLeft; });
    certsMarquee.addEventListener("pointerdown", () => { pauseBriefly(2000); }, { passive: true });
    certsMarquee.addEventListener("touchstart", () => { pauseBriefly(2000); }, { passive: true });
    certsMarquee.addEventListener("touchend", () => { pauseBriefly(1500); }, { passive: true });
    certsMarquee.addEventListener("wheel", () => { pauseBriefly(1000); }, { passive: true });
    certsMarquee.addEventListener("scroll", () => {
      if (paused || performance.now() <= skipUntil) pos = certsMarquee.scrollLeft;
    }, { passive: true });

    document.querySelectorAll('[data-marquee="certs-marquee"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const dir = Number(btn.dataset.dir) || 1;
        const half = getHalfWidth();
        if (dir < 0 && certsMarquee.scrollLeft < 292) {
          certsMarquee.scrollLeft += half;
        }
        pauseBriefly(750);
        certsMarquee.scrollBy({ left: dir * 292, behavior: "smooth" });
      });
    });

    if (!reduceMotion) {
      const tick = (ts) => {
        if (lastTs && !paused && ts > skipUntil) {
          const dt = Math.min((ts - lastTs) / 1000, 0.1);
          pos += speedPxPerSec * dt;
          const half = getHalfWidth();
          if (half > 0 && pos >= half) {
            pos -= half;
          }
          certsMarquee.scrollLeft = pos;
        } else if (ts <= skipUntil) {
          pos = certsMarquee.scrollLeft;
        }
        lastTs = ts;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  // keep shipped apps to 2 rows by default, expand the rest on click
  const appsWrap = document.getElementById("apps-wrap");
  if (appsWrap) {
    const APPS_LIMIT = 4;
    const appCards = Array.from(appsWrap.querySelectorAll(".app-card"));
    if (appCards.length > APPS_LIMIT) {
      let appsExpanded = false;
      const toggleCard = document.createElement("button");
      toggleCard.type = "button";
      toggleCard.className = "app-toggle-card";

      const syncApps = () => {
        appCards.forEach((card, i) => {
          card.hidden = !appsExpanded && i >= APPS_LIMIT;
        });
        const hiddenCount = appCards.length - APPS_LIMIT;
        toggleCard.textContent = appsExpanded ? "Show less" : `+${hiddenCount} more apps`;
      };

      toggleCard.addEventListener("click", () => {
        appsExpanded = !appsExpanded;
        syncApps();
      });

      appsWrap.appendChild(toggleCard);
      syncApps();
    }
  }

  // one shared floating popover for sidebar links, app store icons, and language notes
  const popTriggers = document.querySelectorAll(".store-btn, .lang-btn, .pop-hover-btn");
  if (popTriggers.length) {
    const pop = document.createElement("div");
    pop.className = "floating-pop";
    pop.setAttribute("role", "dialog");
    pop.hidden = true;
    document.body.appendChild(pop);

    let activeBtn = null;
    let pinned = false;
    let hoverHideTimer = null;
    let copyReset = null;

    const closePop = () => {
      clearTimeout(hoverHideTimer);
      pop.hidden = true;
      activeBtn = null;
      pinned = false;
    };

    const scheduleHoverClose = () => {
      if (pinned) return;
      clearTimeout(hoverHideTimer);
      hoverHideTimer = setTimeout(() => {
        if (!pinned) closePop();
      }, 140);
    };

    const copyText = async (text) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
    };

    const openPop = (btn, shouldPin, ev) => {
      clearTimeout(hoverHideTimer);
      activeBtn = btn;
      pinned = shouldPin;
      const url = btn.dataset.popUrl;
      const copyVal = btn.dataset.popCopy || url;
      const label = btn.dataset.popLabel || url;
      const note = btn.dataset.popNote;
      const extraLink = btn.dataset.popLink;
      const extraLinkLabel = btn.dataset.popLinkLabel || "Open ↗";

      if (url) {
        const linkAttrs = url.startsWith("mailto:") ? "" : ' target="_blank" rel="noopener"';
        const isDownload = btn.dataset.popDownload === "true";
        const showCopy = !isDownload && btn.dataset.popNoCopy !== "true";
        const actionHtml = isDownload
          ? `<a class="copy-btn" href="${url}" download="${label}" aria-label="Download" title="Download">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </a>`
          : showCopy
            ? `<button class="copy-btn" type="button" aria-label="Copy" title="Copy">
                <svg class="icon-copy" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                <svg class="icon-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </button>`
            : "";
        pop.innerHTML = `<a href="${url}"${linkAttrs}>${label}</a>${actionHtml}`;
        if (showCopy) {
          const copyBtn = pop.querySelector(".copy-btn");
          copyBtn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            await copyText(copyVal);
            copyBtn.classList.add("copied");
            clearTimeout(copyReset);
            copyReset = setTimeout(() => copyBtn.classList.remove("copied"), 1500);
          });
        }
      } else if (note) {
        pop.innerHTML = extraLink
          ? `<span>${note}</span><a class="pop-verify" href="${extraLink}" target="_blank" rel="noopener">${extraLinkLabel}</a>`
          : `<span>${note}</span>`;
      }

      pop.hidden = false;
      const useCursor = ev && btn.classList.contains("repo-wip-btn") && (ev.clientX || ev.clientY);
      const rect = useCursor
        ? { left: ev.clientX, right: ev.clientX, top: ev.clientY, bottom: ev.clientY, width: 0 }
        : btn.getBoundingClientRect();
      const popW = pop.offsetWidth;
      const popH = pop.offsetHeight;
      let left = rect.left + rect.width / 2 - popW / 2;
      left = Math.max(12, Math.min(left, window.innerWidth - popW - 12));
      let top = rect.top - popH - 10;
      if (top < 12) top = rect.bottom + 10;
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
    };

    pop.addEventListener("mouseenter", () => clearTimeout(hoverHideTimer));
    pop.addEventListener("mouseleave", scheduleHoverClose);

    popTriggers.forEach((btn) => {
      const hoverable = btn.classList.contains("lang-btn") || btn.classList.contains("pop-hover-btn");

      if (hoverable) {
        btn.addEventListener("mouseenter", () => {
          if (!pinned) openPop(btn, false);
        });
        btn.addEventListener("mouseleave", scheduleHoverClose);
      }

      btn.addEventListener("click", (e) => {
        if (btn.tagName === "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) {
          return;
        }
        if (btn.tagName === "A") e.preventDefault();
        e.stopPropagation();
        if (activeBtn === btn && !pop.hidden && pinned) {
          closePop();
          return;
        }
        openPop(btn, true);
      });
    });

    document.addEventListener("mouseover", (e) => {
      const target = e.target.closest(".repo-gh-link, .repo-wip-btn");
      if (target && !pinned) openPop(target, false, e);
    });
    document.addEventListener("mouseout", (e) => {
      const target = e.target.closest(".repo-gh-link, .repo-wip-btn");
      if (target && !target.contains(e.relatedTarget)) scheduleHoverClose();
    });
    document.addEventListener("click", (e) => {
      const target = e.target.closest(".repo-gh-link, .repo-wip-btn");
      if (target) {
        if (target.tagName === "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) {
          return;
        }
        if (target.tagName === "A") e.preventDefault();
        e.stopPropagation();
        if (activeBtn === target && !pop.hidden && pinned) {
          closePop();
        } else {
          openPop(target, true, e);
        }
        return;
      }
      if (!pop.hidden && !pop.contains(e.target)) closePop();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !pop.hidden) closePop();
    });
    window.addEventListener("scroll", closePop, { passive: true });
    window.addEventListener("resize", closePop, { passive: true });
  }

  // scroll-spy with a bottom-of-page fallback so short sections like #stack still trigger
  const sideLinks = Array.from(document.querySelectorAll(".side-link"));
  const sections = sideLinks
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);

  if (sections.length) {
    const setActive = (id) => {
      sideLinks.forEach((a) => {
        a.classList.toggle("active", a.getAttribute("href") === `#${id}`);
      });
    };

    const updateSpy = () => {
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (atBottom) {
        setActive(sections[sections.length - 1].id);
        return;
      }

      const triggerY = window.innerHeight * 0.35;
      let current = sections[0].id;
      for (const sec of sections) {
        if (sec.getBoundingClientRect().top <= triggerY) {
          current = sec.id;
        }
      }
      setActive(current);
    };

    window.addEventListener("scroll", updateSpy, { passive: true });
    window.addEventListener("resize", updateSpy, { passive: true });
    updateSpy();
  }

  // case studies list + tag filter (capped at 5 per view)
  const repos = window.PORTFOLIO_REPOS || [];
  const owner = window.PORTFOLIO_OWNER || "ideeyn";
  const list = document.getElementById("repo-grid");
  const filterBar = document.getElementById("filter-bar");
  if (!list || !filterBar) return;

  const PAGE_LIMIT = 5;
  const allTags = ["All", ...new Set(repos.filter((r) => !r.wip).flatMap((r) => r.tags))];
  let activeTag = "All";
  let expanded = false;

  function renderFilters() {
    filterBar.innerHTML = "";
    allTags.forEach((tag) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(tag === activeTag));
      btn.className = "filter-btn" + (tag === activeTag ? " active" : "");
      btn.textContent = tag;
      btn.addEventListener("click", () => {
        activeTag = tag;
        expanded = false;
        renderFilters();
        renderRows();
      });
      filterBar.appendChild(btn);
    });
  }

  function renderRows() {
    const matched = activeTag === "All" ? repos : repos.filter((r) => r.tags.includes(activeTag));
    const hasMore = matched.length > PAGE_LIMIT;
    const visible = expanded || !hasMore ? matched : matched.slice(0, PAGE_LIMIT);

    list.innerHTML = visible
      .map((repo) => {
        const viewUrl = `pages/view.html?repo=${encodeURIComponent(repo.slug)}`;
        const ghUrl = `https://github.com/${owner}/${repo.slug}`;
        const wipNote = "Write-up in progress";
        const tagsHtml = repo.tags.map((t) => `<span class="tag">${t}</span>`).join("");
        const titleHtml = repo.wip
          ? `<button class="repo-main-link repo-wip-btn" type="button" data-pop-note="${wipNote}">${repo.title}</button>`
          : `<a class="repo-main-link" href="${viewUrl}">${repo.title}</a>`;
        const ghBtnHtml = repo.wip
          ? `<button class="repo-gh-link link-btn muted" type="button" data-pop-note="${wipNote}">GitHub ↗</button>`
          : `<a class="repo-gh-link link-btn muted" href="${ghUrl}" target="_blank" rel="noopener" data-pop-url="${ghUrl}" data-pop-label="${owner}/${repo.slug}">GitHub ↗</a>`;
        return `
          <article class="repo-row">
            <div class="repo-row-top">
              <span class="repo-slug">${repo.hook || `${owner}/${repo.slug}`}</span>
            </div>
            <h3>${titleHtml}</h3>
            <p>${repo.summary}</p>
            <div class="repo-row-foot">
              <div class="tag-row">${tagsHtml}</div>
              <div class="repo-actions">
                ${ghBtnHtml}
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    if (hasMore) {
      const hiddenCount = matched.length - PAGE_LIMIT;
      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "show-more-btn";
      moreBtn.textContent = expanded ? "Show less" : `Show ${hiddenCount} more`;
      moreBtn.addEventListener("click", () => {
        expanded = !expanded;
        renderRows();
      });
      list.appendChild(moreBtn);
    }
  }

  renderFilters();
  renderRows();
})();
