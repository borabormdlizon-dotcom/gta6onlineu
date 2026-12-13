(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const views = $$('.view');
  const allowedRoutes = new Set(views.map(view => view.dataset.view));
  const video = $('#gameVideo');
  const finalVideo = $('#finalVideo');
  const videoStage = $('#videoStage');
  const videoLoading = $('#videoLoading');
  const videoError = $('#videoError');
  const recovery = $('#playbackRecovery');
  let selectedDevice = 'pc';
  let controlTriggered = false;
  let introTransitioned = false;
  let wasAutoplayMuted = false;
  let loadTimer;
  // The 'Unlock your cloud controller' prompt opens on the first control press.
  // If it is closed, it comes back after REPROMPT_AFTER_PRESSES more presses.
  const UNLOCK_AFTER_PRESSES = 1;
  const REPROMPT_AFTER_PRESSES = 3;
  let promptAfter = UNLOCK_AFTER_PRESSES;
  let navTimer;
  let pressCount = 0;
  let lastStickDown = 0;
  let unlockOpenedAt = 0;

  function routeFromHash() {
    const route = location.hash.replace(/^#/, '') || 'home';
    return allowedRoutes.has(route) ? route : 'home';
  }
  function showView(route = routeFromHash()) {
    if (!allowedRoutes.has(route)) route = 'home';
    const previous = document.querySelector('.view.active')?.dataset.view;
    if (previous === 'player' && route !== 'player') { video.pause(); resetUnlock(); }
    if (previous === 'final' && route !== 'final') finalVideo.pause();
    if (previous === route && route === 'player') return;
    views.forEach(view => {
      const active = view.dataset.view === route;
      view.classList.toggle('active', active);
      view.setAttribute('aria-hidden', String(!active));
    });
    if (route === 'player') preparePlayer();
    else stopPlayerLoading();
    if (route === 'final') {
      finalVideo.pause();
      $('.final-play').hidden = false;
      const isMobile = selectedDevice === 'mobile';
      $('#finalPcHud').classList.toggle('visible', !isMobile);
      $('#finalMobileHud').classList.toggle('visible', isMobile);
      $('#finalPcHud').setAttribute('aria-hidden', String(isMobile));
      $('#finalMobileHud').setAttribute('aria-hidden', String(!isMobile));
      $$('.device-hud button', $('.final-player')).forEach(button => { button.tabIndex = button.closest(isMobile ? '#finalMobileHud' : '#finalPcHud') ? 0 : -1; });
    }
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    $('#app').focus({ preventScroll: true });
  }
  function go(route) {
    if (!allowedRoutes.has(route)) return;
    if (location.hash === `#${route}`) showView(route);
    else location.hash = route;
  }
  function stopPlayerLoading() {
    clearTimeout(loadTimer);
    videoLoading?.classList.add('hidden');
  }
  function setHUDVisible(visible) {
    $('#mobileHud').classList.toggle('visible', visible);
    $('#mobileHud').setAttribute('aria-hidden', String(!visible));
    $$('.device-hud button', videoStage).forEach(button => { button.tabIndex = visible ? 0 : -1; });
  }
  function preparePlayer() {
    resetUnlock();
    controlTriggered = false;
    introTransitioned = true;            // controls are live from the very start of the video
    pressCount = 0;
    wasAutoplayMuted = false;
    clearTimeout(navTimer);
    $$('.joystick i', videoStage).forEach(thumb => { thumb.style.transform = ''; });
    $$('.device-hud .pressed', videoStage).forEach(el => el.classList.remove('pressed'));
    $('#gameReady').hidden = true;
    videoStage.classList.remove('demo-ready');
    setHUDVisible(true);
    // PC layout shows the keyboard key next to every control; stick labels name their keys.
    const isPc = selectedDevice === 'pc';
    videoStage.classList.toggle('is-pc', isPc);
    const stickLabels = $$('.joystick-wrap small', videoStage);
    if (stickLabels[0]) stickLabels[0].textContent = isPc ? 'WASD' : 'L';
    if (stickLabels[1]) stickLabels[1].textContent = isPc ? 'IJKL' : 'R';
    $('#deviceLabel').textContent = selectedDevice === 'mobile' ? 'MOBILE LAYOUT' : 'PC LAYOUT';
    videoError.hidden = true;
    recovery.hidden = true;
    videoLoading.classList.remove('hidden');
    video.pause();
    video.muted = false;
    try { video.currentTime = 0; } catch { /* metadata may not be available yet */ }
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => {
      if (video.readyState < 2 && !video.error) videoLoading.classList.add('hidden');
    }, 12000);
    video.load();
    if (video.readyState >= 2) stopPlayerLoading();
    attemptAutoplay();
  }
  async function attemptAutoplay() {
    try {
      await video.play();
    } catch (error) {
      if (routeFromHash() !== 'player') return;
      if (error?.name === 'NotAllowedError') {
        wasAutoplayMuted = true;
        video.muted = true;
        try {
          await video.play();
        } catch {
          if (routeFromHash() === 'player') {
            stopPlayerLoading();
            recovery.hidden = false;
          }
        }
      } else if (error?.name !== 'AbortError') {
        stopPlayerLoading();
        if (video.error) videoError.hidden = false;
        else recovery.hidden = false;
      }
    }
  }
  async function recoverPlayback() {
    recovery.hidden = true;
    try {
      await video.play();
    } catch {
      recovery.hidden = false;
    }
  }
  function maybeRevealHUD() {
    if (introTransitioned || !Number.isFinite(video.duration) || video.duration <= 0) return;
    if (video.currentTime >= Math.max(0, video.duration - 2)) revealHUD();
  }
  function revealHUD() {
    if (introTransitioned) return;
    if (!video.ended && (!Number.isFinite(video.duration) || video.duration <= 0 || video.currentTime < Math.max(0, video.duration - 2))) return;
    introTransitioned = true;
    setHUDVisible(true);
    videoStage.classList.add('demo-ready');
    $('#gameReady').hidden = false;
    window.setTimeout(() => { $('#gameReady').hidden = true; }, 1900);
  }
  // Unlock prompt (shown over the video, inside the stage so it also works in fullscreen).
  function resetUnlock() {
    const box = $('#unlock');
    if (box) { box.hidden = true; box.dataset.final = 'false'; }
    if (mobileHud) mobileHud.inert = false;
    promptAfter = UNLOCK_AFTER_PRESSES;
    pressCount = 0;
    controlTriggered = false;
  }
  // final = the video has ended: the prompt stays up (no close button, no Esc) and the video is never replayed.
  function openUnlock(final = false) {
    const box = $('#unlock');
    if (!box) return;
    box.dataset.final = (final || box.dataset.final === 'true') ? 'true' : 'false';
    controlTriggered = true;
    if (!box.hidden) return;
    box.hidden = false;
    unlockOpenedAt = performance.now();
    mobileHud.inert = true;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    video.pause();
  }
  function closeUnlock() {
    if ($('#unlock').dataset.final === 'true') return;
    resetUnlock();
    promptAfter = REPROMPT_AFTER_PRESSES;
    if (routeFromHash() === 'player') video.play().catch(() => {});
  }

  // Single entry point for every control (touch, on-screen keys, physical keys, gamepad):
  // press feedback, then the unlock prompt. It can only be pending/open once at a time.
  function triggerControl(button) {
    if (routeFromHash() !== 'player' || !introTransitioned || controlTriggered) return false;
    if (button) {
      button.classList.add('pressed');
      setTimeout(() => button.classList.remove('pressed'), 160);
    }
    try { navigator.vibrate?.(10); } catch { /* haptics are optional */ }
    pressCount += 1;
    if (pressCount >= promptAfter) {
      controlTriggered = true;
      clearTimeout(navTimer);
      navTimer = setTimeout(() => { if (routeFromHash() === 'player') openUnlock(); }, 160);
    }
    return true;
  }
  function enterFullscreen(element) {
    if (!element) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else if (element.requestFullscreen) {
      element.requestFullscreen().catch(() => {});
    } else if (element.webkitRequestFullscreen) {
      element.webkitRequestFullscreen();
    }
  }
  const mobileHud = $('#mobileHud');
  // Move a stick's thumb a little (visual feedback for taps, drags and the WASD / IJKL keys).
  function moveThumb(stick, x, y) {
    const thumb = $('.joystick i', stick);
    if (!thumb) return;
    thumb.style.transform = `translate(${x}px, ${y}px)`;
    setTimeout(() => { thumb.style.transform = ''; }, 220);
  }
  // Controls fire on pointerdown (not on click): a click is lost if the pointer slides off the button
  // while it is pressed, which made some buttons need two or three clicks.
  let lastPointerPress = 0;
  function bindIntroControls() {
    videoStage.addEventListener('pointerdown', event => {
      const control = event.target.closest('[data-game-control]');
      if (!control || !mobileHud.contains(control)) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      lastPointerPress = performance.now();
      event.preventDefault();
      if (control.classList.contains('joystick-wrap')) {
        const rect = $('.joystick', control).getBoundingClientRect();
        const reach = rect.width * 0.22;
        let dx = event.clientX - (rect.left + rect.width / 2);
        let dy = event.clientY - (rect.top + rect.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        if (dist > reach) { dx = dx / dist * reach; dy = dy / dist * reach; }
        moveThumb(control, dx, dy);
      }
      triggerControl(control);
    });
    // Keyboard activation of a focused control (Enter/Space) or assistive tech: a click with no pointer press before it.
    videoStage.addEventListener('click', event => {
      const control = event.target.closest('[data-game-control]');
      if (!control || !mobileHud.contains(control)) return;
      if (performance.now() - lastPointerPress < 800) return;
      triggerControl(control);
    });
  }
  // The final page shows the same HUD for the selected device; give its keys press feedback only.
  function bindFinalControlFeedback() {
    $('.final-player').addEventListener('click', event => {
      const control = event.target.closest('.device-hud [data-game-control]');
      if (!control) return;
      control.classList.add('pressed');
      setTimeout(() => control.classList.remove('pressed'), 300);
    });
  }

  window.addEventListener('hashchange', () => showView());
  document.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    const device = event.target.closest('[data-device]')?.dataset.device;
    if (device) {
      selectedDevice = device;
      try { sessionStorage.setItem('vc-demo-device', device); } catch { /* selection remains in memory */ }
      controlTriggered = false;
      go('player');
      return;
    }
    if (!action) return;
    switch (action) {
      case 'play': go('devices'); break;
      case 'fullscreen': enterFullscreen(videoStage); break;
      case 'final-fullscreen': enterFullscreen($('.final-player')); break;
      case 'unlock-close': closeUnlock(); break;
      case 'support-link': {
        if (performance.now() - unlockOpenedAt < 450) break; // ignore a touch/key still in flight from the controller
        const url = event.target.closest('[data-href]')?.dataset.href;
        if (url) location.assign(url);
        break;
      }
      case 'recovery-play': recoverPlayback(); break;
      case 'final-play':
        finalVideo.play().then(() => { $('.final-play').hidden = true; }).catch(() => { $('.final-play').hidden = false; });
        break;
      case 'replay-flow': go('devices'); break;
    }
  });

  // Every control has a keyboard key. Keys are matched by position (event.code) so they work on any
  // keyboard layout; event.key is only a fallback for virtual keyboards that report an empty code.
  const KEY_CONTROLS = {
    KeyW: ['JOYSTICK', 0, -1], KeyA: ['JOYSTICK', -1, 0], KeyS: ['JOYSTICK', 0, 1], KeyD: ['JOYSTICK', 1, 0],
    KeyI: ['RIGHT-STICK', 0, -1], KeyJ: ['RIGHT-STICK', -1, 0], KeyK: ['RIGHT-STICK', 0, 1], KeyL: ['RIGHT-STICK', 1, 0],
    ArrowUp: ['UP'], ArrowDown: ['DOWN'], ArrowLeft: ['LEFT'], ArrowRight: ['RIGHT'],
    Space: ['CROSS'], KeyE: ['CIRCLE'], KeyF: ['SQUARE'], KeyQ: ['TRIANGLE'],
    ShiftLeft: ['L1'], ShiftRight: ['L1'], KeyZ: ['L2'], KeyR: ['R1'], KeyX: ['R2'],
    KeyG: ['SELECT'], Enter: ['START'], NumpadEnter: ['START'], Escape: ['HOME']
  };
  function keyCode(event) {
    if (KEY_CONTROLS[event.code]) return event.code;
    const k = event.key || '';
    if (k.length === 1 && /[a-z]/i.test(k)) return 'Key' + k.toUpperCase();
    if (k === ' ' || k === 'Spacebar') return 'Space';
    if (k === 'Shift') return 'ShiftLeft';
    if (k === 'Esc') return 'Escape';
    return k;
  }
  document.addEventListener('keydown', event => {
    if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (routeFromHash() !== 'player' || !introTransitioned) return;
    if (!$('#unlock').hidden) { if (event.key === 'Escape' && !document.fullscreenElement) closeUnlock(); return; }
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    if (event.key === 'Escape' && document.fullscreenElement) return;     // let ESC leave fullscreen
    const entry = KEY_CONTROLS[keyCode(event)];
    if (!entry) return;
    event.preventDefault();                                              // no page scroll / browser shortcuts
    const [name, dx = 0, dy = 0] = entry;
    const control = $(`[data-game-control="${name}"]`, mobileHud);
    if (control && (dx || dy)) {
      const reach = $('.joystick', control).getBoundingClientRect().width * 0.22;
      moveThumb(control, dx * reach, dy * reach);
    }
    triggerControl(control);
  });

  video.addEventListener('loadedmetadata', maybeRevealHUD);
  video.addEventListener('timeupdate', maybeRevealHUD);
  video.addEventListener('ended', () => {
    if (routeFromHash() !== 'player') return;
    clearTimeout(navTimer);
    openUnlock(true);
  });
  video.addEventListener('loadeddata', stopPlayerLoading);
  video.addEventListener('canplay', stopPlayerLoading);
  video.addEventListener('playing', () => {
    stopPlayerLoading();
    recovery.hidden = true;
  });
  video.addEventListener('waiting', () => {
    if (routeFromHash() === 'player') videoLoading.classList.remove('hidden');
  });
  video.addEventListener('error', () => {
    stopPlayerLoading();
    recovery.hidden = true;
    videoError.hidden = false;
  });
  video.addEventListener('volumechange', () => {
    if (wasAutoplayMuted && video.muted === false) wasAutoplayMuted = false;
  });
  finalVideo.addEventListener('ended', () => { $('.final-play').hidden = false; });
  finalVideo.addEventListener('pause', () => { if (!finalVideo.ended) $('.final-play').hidden = false; });
  finalVideo.addEventListener('play', () => { $('.final-play').hidden = true; });

  $$('.main-nav a[data-route]').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    if (link.dataset.route === 'home') go('home');
    else {
      go('home');
      requestAnimationFrame(() => document.getElementById(link.dataset.route)?.scrollIntoView({ behavior: 'smooth' }));
    }
  }));
  // Physical gamepads (Bluetooth/USB): any button press counts like an on-screen press.
  const PAD_TO_CONTROL = { 0: 'CROSS', 1: 'CIRCLE', 2: 'SQUARE', 3: 'TRIANGLE', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 10: 'JOYSTICK', 8: 'SELECT', 9: 'START', 16: 'HOME', 11: 'RIGHT-STICK', 12: 'UP', 13: 'DOWN', 14: 'LEFT', 15: 'RIGHT' };
  const padState = new Map();
  let padLoop = false;
  function pollGamepads() {
    if (routeFromHash() === 'player' && introTransitioned && !controlTriggered) {
      for (const pad of navigator.getGamepads?.() || []) {
        if (!pad) continue;
        const prev = padState.get(pad.index) || [];
        pad.buttons.forEach((btn, i) => {
          if (btn.pressed && !prev[i]) triggerControl(PAD_TO_CONTROL[i] ? $(`[data-game-control="${PAD_TO_CONTROL[i]}"]`, mobileHud) : null);
        });
        padState.set(pad.index, pad.buttons.map(btn => btn.pressed));
      }
    }
    requestAnimationFrame(pollGamepads);
  }
  window.addEventListener('gamepadconnected', () => { if (!padLoop) { padLoop = true; requestAnimationFrame(pollGamepads); } });
  bindIntroControls();
  bindFinalControlFeedback();
  try {
    const saved = sessionStorage.getItem('vc-demo-device');
    if (saved === 'mobile' || saved === 'pc') selectedDevice = saved;
  } catch { /* storage is optional */ }
  $('#year').textContent = String(new Date().getFullYear());
  showView();
})();
