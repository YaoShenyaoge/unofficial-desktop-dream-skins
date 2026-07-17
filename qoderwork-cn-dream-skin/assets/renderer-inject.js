((cssText, heroArtDataUrl, taskArtDataUrl, accentArtDataUrl) => {
  const STATE_KEY = "__QODERWORK_CN_DREAM_SKIN_STATE__";
  const STYLE_ID = "qoderwork-cn-dream-skin-style";
  const HERO_ID = "qoderwork-cn-dream-hero";
  const CARDS_ID = "qoderwork-cn-dream-cards";
  const CHROME_ID = "qoderwork-cn-dream-chrome";
  const TASK_BACKDROP_ID = "qoderwork-cn-dream-task-backdrop";
  const ROOT_CLASS = "qoderwork-cn-dream-skin";
  const VERSION = "3.1.0";

  window.__QODERWORK_CN_DREAM_SKIN_DISABLED__ = false;
  const previous = window[STATE_KEY];
  previous?.observer?.disconnect();
  if (previous?.timer) clearInterval(previous.timer);
  if (previous?.scheduler?.timeout) clearTimeout(previous.scheduler.timeout);

  const makeObjectUrl = (dataUrl) => {
    const comma = dataUrl.indexOf(",");
    const mime = dataUrl.slice(5, comma).split(";")[0] || "image/svg+xml";
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  };
  const heroArtUrl = previous?.heroArtUrl || makeObjectUrl(heroArtDataUrl);
  const taskArtUrl = previous?.taskArtUrl || makeObjectUrl(taskArtDataUrl);
  const accentArtUrl = previous?.accentArtUrl || makeObjectUrl(accentArtDataUrl);

  const isVisible = (node) => {
    if (!node) return false;
    const rect = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
  };

  const findHome = () => {
    const heading = [...document.querySelectorAll("h1.welcome-title")]
      .find((node) => node.textContent?.includes("不止聊天") && isVisible(node));
    if (!heading) return null;
    let home = heading.parentElement;
    while (home && home !== document.body) {
      if (home.querySelector(".chat-input-primary-glow") && home.querySelector('[aria-label="选择工作目录"]')) break;
      home = home.parentElement;
    }
    if (!home || home === document.body) return null;
    let headingBlock = heading.parentElement;
    while (headingBlock && headingBlock.parentElement !== home) headingBlock = headingBlock.parentElement;
    return { home, headingBlock };
  };

  const findTitlebar = () => {
    let node = document.querySelector('[aria-label="Menu"]')?.parentElement;
    while (node && node !== document.body) {
      const className = String(node.className);
      if (className.includes("h-[36px]") && className.includes("border-b")) return node;
      node = node.parentElement;
    }
    return null;
  };

  const findEditable = () =>
    document.querySelector('.chat-input-editor-text[contenteditable="true"]');

  const findComposer = (editable = findEditable()) =>
    document.querySelector(".chat-input-primary-glow") || editable?.closest(".bg-bg-base.border");

  const clearTransientClasses = () => {
    ["qoder-dream-home","qoder-dream-heading","qoder-dream-home-surface","qoder-dream-composer",
     "qoder-dream-workdir","qoder-dream-editable","qoder-dream-sidebar-nav","qoder-dream-campaign"]
      .forEach((className) => document.querySelectorAll(`.${className}`).forEach((node) => node.classList.remove(className)));
  };

  const ensureChrome = (homePresent) => {
    let chrome = document.getElementById(CHROME_ID);
    if (!chrome) {
      chrome = document.createElement("div");
      chrome.id = CHROME_ID;
      chrome.setAttribute("aria-hidden", "true");
      chrome.innerHTML = `
        <div class="qoder-dream-side-brand"><b>Qoder</b><span>✦</span><small>可恢复的本地视觉主题</small></div>
        <div class="qoder-dream-accent-card"><span>保持专注<br>逐步完成</span></div>
        <div class="qoder-dream-bottom-glow"></div>`;
      document.body.appendChild(chrome);
    }
    chrome.classList.toggle("qoder-dream-home-mode", Boolean(homePresent));
  };

  const ensureTaskBackdrop = (main, taskPresent) => {
    const backdrop = document.getElementById(TASK_BACKDROP_ID);
    if (!main || !taskPresent) {
      backdrop?.remove();
      document.querySelectorAll(".qoder-dream-task-surface")
        .forEach((node) => node.classList.remove("qoder-dream-task-surface"));
      return null;
    }

    document.querySelectorAll(".qoder-dream-task-surface")
      .forEach((node) => { if (node !== main) node.classList.remove("qoder-dream-task-surface"); });
    main.classList.add("qoder-dream-task-surface");

    let taskBackdrop = backdrop;
    if (!taskBackdrop) {
      taskBackdrop = document.createElement("div");
      taskBackdrop.id = TASK_BACKDROP_ID;
      taskBackdrop.setAttribute("aria-hidden", "true");
    }
    if (taskBackdrop.parentElement !== main) main.prepend(taskBackdrop);
    return taskBackdrop;
  };

  const ensure = () => {
    if (window.__QODERWORK_CN_DREAM_SKIN_DISABLED__) return;
    const root = document.documentElement;
    if (!root || !document.body) return;

    root.classList.add(ROOT_CLASS);
    root.style.setProperty("--qoder-dream-hero-art", `url("${heroArtUrl}")`);
    root.style.setProperty("--qoder-dream-task-art", `url("${taskArtUrl}")`);
    root.style.setProperty("--qoder-dream-accent-art", `url("${accentArtUrl}")`);

    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || root).appendChild(style);
    }
    if (style.dataset.dreamVersion !== VERSION) {
      style.textContent = cssText;
      style.dataset.dreamVersion = VERSION;
    }

    document.querySelector(".agents-sidebar")?.classList.add("qoder-dream-sidebar");
    document.querySelector(".agents-parchment-paper-surface")?.classList.add("qoder-dream-main");
    findTitlebar()?.classList.add("qoder-dream-titlebar");

    clearTransientClasses();
    const newTask = [...document.querySelectorAll('[role="button"]')]
      .find((node) => node.textContent?.includes("新任务") && isVisible(node));
    newTask?.parentElement?.parentElement?.classList.add("qoder-dream-sidebar-nav");

    const editable = findEditable();
    findComposer(editable)?.classList.add("qoder-dream-composer");
    editable?.classList.add("qoder-dream-editable");
    document.querySelector('[aria-label="选择工作目录"]')?.classList.add("qoder-dream-workdir");

    const campaignClose = document.querySelector('[aria-label="关闭运营活动"]');
    if (campaignClose) {
      let campaign = campaignClose.parentElement;
      for (let index = 0; campaign && campaign !== document.body && index < 6; index += 1) {
        const rect = campaign.getBoundingClientRect();
        if (rect.width > 220 && rect.height > 120) break;
        campaign = campaign.parentElement;
      }
      campaign?.classList.add("qoder-dream-campaign");
    }

    const homeContext = findHome();
    const mainSurface = document.querySelector(".qoder-dream-main");
    mainSurface?.classList.toggle("qoder-dream-home-surface", Boolean(homeContext));
    const visibleComposer = findComposer(editable);
    const taskPresent = Boolean(!homeContext && mainSurface && (isVisible(editable) || isVisible(visibleComposer)));
    ensureTaskBackdrop(mainSurface, taskPresent);
    ensureChrome(Boolean(homeContext));

    if (!homeContext) {
      document.getElementById(HERO_ID)?.remove();
      document.getElementById(CARDS_ID)?.remove();
      return;
    }

    const { home, headingBlock } = homeContext;
    home.classList.add("qoder-dream-home");
    headingBlock?.classList.add("qoder-dream-heading");

    let hero = document.getElementById(HERO_ID);
    if (!hero) {
      hero = document.createElement("section");
      hero.id = HERO_ID;
      hero.setAttribute("aria-hidden", "true");
      hero.innerHTML = `
        <div class="qoder-dream-hero-copy">
          <span class="qoder-dream-kicker">可恢复的本地视觉主题 ✦ 原生交互保持可用</span>
          <strong>我们该构建什么？</strong>
          <small>探索、构建、审查与修复，都在原生工作区中完成</small>
        </div>
        <span class="qoder-dream-signature">Dream Skin</span>
        <div class="qoder-dream-sparkles"><i></i><i></i><i></i><i></i><i></i></div>`;
    }
    if (hero.parentElement !== home) home.insertBefore(hero, home.firstChild);

    let cards = document.getElementById(CARDS_ID);
    if (!cards) {
      cards = document.createElement("div");
      cards.id = CARDS_ID;
      cards.setAttribute("aria-hidden", "true");
      cards.innerHTML = `
        <div class="qoder-dream-card"><span>⌘</span><b>探索并理解代码</b><i>♡</i></div>
        <div class="qoder-dream-card"><span>✚</span><b>构建新功能、<br>应用或工具</b><i>♡</i></div>
        <div class="qoder-dream-card"><span>☑</span><b>审查代码并提出<br>修改建议</b><i>♡</i></div>
        <div class="qoder-dream-card"><span>⚒</span><b>修复问题和失败</b><i>♡</i></div>`;
    }
    if (cards.parentElement !== home || cards.previousElementSibling !== hero) hero.insertAdjacentElement("afterend", cards);
  };

  const cleanup = () => {
    window.__QODERWORK_CN_DREAM_SKIN_DISABLED__ = true;
    document.documentElement?.classList.remove(ROOT_CLASS);
    document.documentElement?.style.removeProperty("--qoder-dream-hero-art");
    document.documentElement?.style.removeProperty("--qoder-dream-task-art");
    document.documentElement?.style.removeProperty("--qoder-dream-accent-art");
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(HERO_ID)?.remove();
    document.getElementById(CARDS_ID)?.remove();
    document.getElementById(CHROME_ID)?.remove();
    document.getElementById(TASK_BACKDROP_ID)?.remove();
    clearTransientClasses();
    document.querySelectorAll(".qoder-dream-sidebar,.qoder-dream-main,.qoder-dream-titlebar,.qoder-dream-task-surface")
      .forEach((node) => node.classList.remove("qoder-dream-sidebar","qoder-dream-main","qoder-dream-titlebar","qoder-dream-task-surface"));
    const state = window[STATE_KEY];
    state?.observer?.disconnect();
    if (state?.timer) clearInterval(state.timer);
    if (state?.scheduler?.timeout) clearTimeout(state.scheduler.timeout);
    if (state?.heroArtUrl) URL.revokeObjectURL(state.heroArtUrl);
    if (state?.taskArtUrl) URL.revokeObjectURL(state.taskArtUrl);
    if (state?.accentArtUrl) URL.revokeObjectURL(state.accentArtUrl);
    delete window[STATE_KEY];
    return true;
  };

  const scheduler = { timeout: null };
  const scheduleEnsure = () => {
    if (scheduler.timeout) clearTimeout(scheduler.timeout);
    scheduler.timeout = setTimeout(() => {
      scheduler.timeout = null;
      ensure();
    }, 180);
  };
  const observer = new MutationObserver(scheduleEnsure);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  const timer = setInterval(ensure, 5000);
  window[STATE_KEY] = { ensure, cleanup, observer, timer, scheduler, heroArtUrl, taskArtUrl, accentArtUrl, version: VERSION };
  ensure();
  return { installed: true, version: VERSION };
})(__QODER_CSS_JSON__, __QODER_HERO_ART_JSON__, __QODER_TASK_ART_JSON__, __QODER_ACCENT_ART_JSON__)
