((cssText, abstractHeroDataUrl, abstractTaskPortraitDataUrl, abstractPolaroidDataUrl) => {
  const STATE_KEY = "__WORKBUDDY_DREAM_SKIN_STATE__";
  const STYLE_ID = "workbuddy-dream-skin-style";
  const HERO_ID = "workbuddy-dream-hero";
  const CHROME_ID = "workbuddy-dream-chrome";
  const ROOT_CLASS = "workbuddy-dream-skin";
  const VERSION = "1.2.0";
  const ASSET_VERSION = "abstract-svg-v2-task-backdrop";

  window.__WORKBUDDY_DREAM_SKIN_DISABLED__ = false;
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

  const reuseAbstractAssets = previous?.assetVersion === ASSET_VERSION;
  if (!reuseAbstractAssets) {
    if (previous?.abstractHeroUrl || previous?.heroUrl) URL.revokeObjectURL(previous.abstractHeroUrl || previous.heroUrl);
    if (previous?.abstractTaskPortraitUrl) URL.revokeObjectURL(previous.abstractTaskPortraitUrl);
    if (previous?.abstractPolaroidUrl || previous?.polaroidUrl) URL.revokeObjectURL(previous.abstractPolaroidUrl || previous.polaroidUrl);
  }
  const abstractHeroUrl = reuseAbstractAssets ? previous.abstractHeroUrl : makeObjectUrl(abstractHeroDataUrl);
  const abstractTaskPortraitUrl = reuseAbstractAssets ? previous.abstractTaskPortraitUrl : makeObjectUrl(abstractTaskPortraitDataUrl);
  const abstractPolaroidUrl = reuseAbstractAssets ? previous.abstractPolaroidUrl : makeObjectUrl(abstractPolaroidDataUrl);

  const isVisible = (node) => {
    if (!node) return false;
    const rect = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
  };

  const findEditable = () =>
    [...document.querySelectorAll('[role="textbox"], [contenteditable="true"]')]
      .find((node) => isVisible(node) && String(node.className).includes("editable"));

  const findComposer = (editable = findEditable()) =>
    document.querySelector(".wb-home-composer") ||
    editable?.closest("section") ||
    editable?.parentElement?.parentElement;

  const findHome = () => {
    const main = document.querySelector(".main-content--welcome");
    const chat = main?.querySelector(".chat-container--welcome");
    const layout = chat?.querySelector('[class*="_cbChat_"]');
    const composer = main?.querySelector(".wb-home-composer");
    if (!main || !chat || !layout || !composer || !isVisible(main)) return null;
    return { main, chat, layout, composer };
  };

  const findMain = () => document.querySelector(".main-content");
  const findTask = () => {
    const task = document.querySelector(".main-content--chat");
    return task && isVisible(task) ? task : null;
  };

  const clearTransientClasses = () => {
    [
      "workbuddy-dream-sidebar", "workbuddy-dream-main", "workbuddy-dream-titlebar",
      "workbuddy-dream-composer", "workbuddy-dream-editable", "workbuddy-dream-workspace",
      "workbuddy-dream-home", "workbuddy-dream-task", "workbuddy-dream-campaign",
    ].forEach((className) => document.querySelectorAll(`.${className}`).forEach((node) => node.classList.remove(className)));
  };

  const findCampaign = () => {
    const close = document.querySelector('[aria-label="关闭活动通知"]');
    let node = close;
    for (let index = 0; node && node !== document.body && index < 8; index += 1, node = node.parentElement) {
      const rect = node.getBoundingClientRect();
      if (rect.width >= 160 && rect.height >= 72) return node;
    }
    return null;
  };

  const ensureChrome = (homePresent) => {
    let chrome = document.getElementById(CHROME_ID);
    if (!chrome) {
      chrome = document.createElement("div");
      chrome.id = CHROME_ID;
      chrome.setAttribute("aria-hidden", "true");
      chrome.innerHTML = '<div class="workbuddy-dream-polaroid"><span>灵感落地<br>从下一步开始</span></div>';
      document.body.appendChild(chrome);
    }
    chrome.classList.toggle("workbuddy-dream-home-mode", Boolean(homePresent));
  };

  const ensureHero = (homeContext) => {
    const { layout, composer } = homeContext;
    let hero = document.getElementById(HERO_ID);
    if (!hero) {
      hero = document.createElement("section");
      hero.id = HERO_ID;
      hero.setAttribute("aria-hidden", "true");
      hero.innerHTML = `
        <div class="workbuddy-dream-hero-copy">
          <span>可逆主题 ✦ 灵感工作站</span>
          <b>今天，想完成什么？</b>
          <small>抽象视觉层 · 原生功能保持可点</small>
        </div>
        <i class="workbuddy-dream-hero-signature">Dream Skin</i>
        <div class="workbuddy-dream-hero-sparkles"></div>`;
    }
    if (hero.parentElement !== layout || hero !== layout.firstElementChild) {
      layout.insertBefore(hero, layout.firstChild);
    }
  };

  const ensure = () => {
    if (window.__WORKBUDDY_DREAM_SKIN_DISABLED__) return;
    const root = document.documentElement;
    if (!root || !document.body) return;

    root.classList.add(ROOT_CLASS);
    root.style.setProperty("--wb-dream-abstract-hero", `url("${abstractHeroUrl}")`);
    root.style.setProperty("--wb-dream-abstract-task-portrait", `url("${abstractTaskPortraitUrl}")`);
    root.style.setProperty("--wb-dream-abstract-polaroid", `url("${abstractPolaroidUrl}")`);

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

    clearTransientClasses();
    document.querySelector(".conversation-sidebar")?.classList.add("workbuddy-dream-sidebar");
    const task = findTask();
    const main = task || findMain();
    main?.classList.add("workbuddy-dream-main");
    document.getElementById("workbuddy-menubar-container")?.classList.add("workbuddy-dream-titlebar");

    const editable = findEditable();
    findComposer(editable)?.classList.add("workbuddy-dream-composer");
    editable?.classList.add("workbuddy-dream-editable");
    document.querySelector(".dropdown-selector__trigger")?.classList.add("workbuddy-dream-workspace");
    findCampaign()?.classList.add("workbuddy-dream-campaign");

    const homeContext = findHome();
    main?.classList.toggle("workbuddy-dream-home", Boolean(homeContext));
    main?.classList.toggle("workbuddy-dream-task", Boolean(task));
    ensureChrome(Boolean(homeContext));
    if (!homeContext) {
      document.getElementById(HERO_ID)?.remove();
      return;
    }
    ensureHero(homeContext);
  };

  const cleanup = () => {
    window.__WORKBUDDY_DREAM_SKIN_DISABLED__ = true;
    document.documentElement?.classList.remove(ROOT_CLASS);
    document.documentElement?.style.removeProperty("--wb-dream-abstract-hero");
    document.documentElement?.style.removeProperty("--wb-dream-abstract-task-portrait");
    document.documentElement?.style.removeProperty("--wb-dream-abstract-polaroid");
    document.documentElement?.style.removeProperty("--wb-dream-hero");
    document.documentElement?.style.removeProperty("--wb-dream-polaroid");
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(HERO_ID)?.remove();
    document.getElementById(CHROME_ID)?.remove();
    clearTransientClasses();
    const state = window[STATE_KEY];
    state?.observer?.disconnect();
    if (state?.timer) clearInterval(state.timer);
    if (state?.scheduler?.timeout) clearTimeout(state.scheduler.timeout);
    if (state?.abstractHeroUrl) URL.revokeObjectURL(state.abstractHeroUrl);
    if (state?.abstractTaskPortraitUrl) URL.revokeObjectURL(state.abstractTaskPortraitUrl);
    if (state?.abstractPolaroidUrl) URL.revokeObjectURL(state.abstractPolaroidUrl);
    delete window[STATE_KEY];
    return true;
  };

  const scheduler = { timeout: null };
  const scheduleEnsure = () => {
    if (scheduler.timeout) clearTimeout(scheduler.timeout);
    scheduler.timeout = setTimeout(() => {
      scheduler.timeout = null;
      ensure();
    }, 170);
  };
  const observer = new MutationObserver(scheduleEnsure);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  const timer = setInterval(ensure, 5000);
  window[STATE_KEY] = {
    ensure,
    cleanup,
    observer,
    timer,
    scheduler,
    abstractHeroUrl,
    abstractTaskPortraitUrl,
    abstractPolaroidUrl,
    assetVersion: ASSET_VERSION,
    version: VERSION,
  };
  ensure();
  return { installed: true, version: VERSION };
})(__WORKBUDDY_CSS_JSON__, __WORKBUDDY_ABSTRACT_HERO_JSON__, __WORKBUDDY_ABSTRACT_TASK_PORTRAIT_JSON__, __WORKBUDDY_ABSTRACT_POLAROID_JSON__)
