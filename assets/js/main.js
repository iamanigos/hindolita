// Hindolita Chakraborty — site behaviour (no dependencies)
(function () {
  'use strict';

  var nav = document.getElementById('topnav');
  var menuBtn = document.getElementById('menuBtn');
  var links = document.getElementById('navlinks');

  // Subtle nav border once the page scrolls
  function onScroll() { nav.classList.toggle('scrolled', window.scrollY > 24); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Mobile menu
  function setMenu(open) {
    links.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  menuBtn.addEventListener('click', function () {
    var open = menuBtn.getAttribute('aria-expanded') !== 'true';
    setMenu(open);
    if (open) { var first = links.querySelector('a'); if (first) first.focus(); }
  });
  links.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function () { setMenu(false); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menuBtn.focus();
    }
  });
  // Close the menu if the window grows past the mobile breakpoint
  window.matchMedia('(min-width: 851px)').addEventListener('change', function (mq) {
    if (mq.matches) setMenu(false);
  });

  // Footer year
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  // Audio players: custom dark-brown controls over a native <audio>.
  // Without JavaScript the browser's own audio controls are shown instead.
  function fmt(t) {
    if (!isFinite(t)) return '0:00';
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  var players = [];
  document.querySelectorAll('.audio-player, .video-player').forEach(function (player) {
    var audio = player.querySelector('audio, video');
    var playBtn = player.querySelector('.ap-play');
    var muteBtn = player.querySelector('.ap-mute');
    var seek = player.querySelector('.ap-seek');
    var vol = player.querySelector('.ap-volume');
    var cur = player.querySelector('.ap-current');
    var dur = player.querySelector('.ap-duration');
    var title = (playBtn.getAttribute('aria-label') || 'Play').replace(/^Play\s*/, '');
    var seeking = false;

    audio.removeAttribute('controls');
    player.classList.add('is-enhanced');
    players.push(audio);

    function paint() {
      var d = audio.duration || Number(seek.max) || 0;
      var t = seeking ? Number(seek.value) : audio.currentTime;
      if (!seeking) seek.value = t;
      seek.style.setProperty('--progress', (d ? (t / d) * 100 : 0) + '%');
      cur.textContent = fmt(t);
    }
    function setPlaying(on) {
      player.classList.toggle('is-playing', on);
      playBtn.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + title);
    }

    playBtn.addEventListener('click', function () {
      if (audio.paused) {
        players.forEach(function (other) { if (other !== audio) other.pause(); });
        audio.play();
      } else {
        audio.pause();
      }
    });
    function paintVolume() {
      var level = audio.muted ? 0 : audio.volume;
      player.classList.toggle('is-muted', level === 0);
      muteBtn.setAttribute('aria-label', level === 0 ? 'Unmute' : 'Mute');
      if (vol) { vol.value = level; vol.style.setProperty('--progress', (level * 100) + '%'); }
    }
    muteBtn.addEventListener('click', function () {
      if (audio.muted || audio.volume === 0) { audio.muted = false; if (audio.volume === 0) audio.volume = 1; }
      else { audio.muted = true; }
      paintVolume();
    });
    if (vol) vol.addEventListener('input', function () {
      audio.volume = Number(vol.value);
      audio.muted = audio.volume === 0;
      paintVolume();
    });
    seek.addEventListener('input', function () { seeking = true; paint(); });
    seek.addEventListener('change', function () {
      seeking = false;
      var target = Number(seek.value);
      if (audio.readyState > 0) { audio.currentTime = target; }
      else {
        audio.preload = 'metadata';
        audio.addEventListener('loadedmetadata', function once() {
          audio.removeEventListener('loadedmetadata', once);
          audio.currentTime = target;
        });
        audio.load();
      }
      paint();
    });
    audio.addEventListener('loadedmetadata', function () {
      seek.max = audio.duration;
      dur.textContent = fmt(audio.duration);
      paint();
    });
    audio.addEventListener('timeupdate', paint);
    audio.addEventListener('play', function () { setPlaying(true); });
    audio.addEventListener('pause', function () { setPlaying(false); });
    audio.addEventListener('ended', function () { setPlaying(false); audio.currentTime = 0; paint(); });
    paint();

    // Video extras: click the picture (or the big button) to play/pause; full-screen button.
    if (audio.tagName === 'VIDEO') {
      var screen = player.querySelector('.vp-screen');
      var full = player.querySelector('.vp-full');
      var toggle = function () { playBtn.click(); };
      audio.addEventListener('click', toggle);
      // Controls sit on the picture; hide them after a few still seconds of playback.
      var idleTimer = null;
      var wake = function () {
        player.classList.remove('is-idle');
        clearTimeout(idleTimer);
        if (!audio.paused) idleTimer = setTimeout(function () { player.classList.add('is-idle'); }, 2500);
      };
      ['pointermove', 'pointerdown', 'focusin', 'keydown'].forEach(function (t) { screen.addEventListener(t, wake); });
      audio.addEventListener('play', wake);
      audio.addEventListener('pause', wake);
      if (full) full.addEventListener('click', function () {
        var el = screen || audio;
        if (document.fullscreenElement) { document.exitFullscreen(); }
        else if (el.requestFullscreen) { el.requestFullscreen(); }
        else if (audio.webkitEnterFullscreen) { audio.webkitEnterFullscreen(); } // iPhone
      });
    }
  });

  // Background music: loops softly; starts on the first tap/click/key press
  // (browsers block sound before any interaction). The visitor's choice is remembered.
  var pauseBgForEmbed = function () {}; // set below when background music exists
  var bg = document.getElementById('bgMusic');
  var bgBtn = document.getElementById('bgMusicBtn');
  if (bg && bgBtn) {
    var BG_VOLUME = 0.35, KEY = 'bgMusic';
    var wanted = true, pausedForTrack = false, fadeTimer = null;
    try { wanted = localStorage.getItem(KEY) !== 'off'; } catch (e) {}
    bg.volume = 0;

    function fadeTo(target, ms, done) {
      clearInterval(fadeTimer);
      var steps = Math.max(1, Math.round(ms / 50)), start = bg.volume, i = 0;
      fadeTimer = setInterval(function () {
        i++;
        bg.volume = Math.min(1, Math.max(0, start + (target - start) * (i / steps)));
        if (i >= steps) { clearInterval(fadeTimer); if (done) done(); }
      }, 50);
    }
    var started = false;
    function startBg() {
      if (!wanted || pausedForTrack || document.hidden || !bg.paused) return;
      stopping = false; dipping = false;
      var p = bg.play();
      if (p && p.then) {
        p.then(function () {
          started = true; render();
          // A song may have started (or the visitor muted) while we were loading.
          if (!wanted || pausedForTrack) { bg.pause(); return; }
          fadeTo(BG_VOLUME, 1500);
        }).catch(function () {});
      }
    }
    var stopping = false, dipping = false;
    function stopBg(ms) { stopping = true; dipping = false; fadeTo(0, ms || 400, function () { bg.pause(); }); }

    // The track is one minute long: it repeats for as long as the visitor stays.
    // A gentle volume dip around the loop point hides the tiny gap compressed audio can have.
    bg.addEventListener('timeupdate', function () {
      if (stopping || !wanted || bg.paused || !bg.duration) return;
      var left = bg.duration - bg.currentTime;
      if (!dipping && left < 1.2) { dipping = true; fadeTo(BG_VOLUME * 0.3, 900); }
      else if (dipping && bg.currentTime < 1.2 && left > 2) { dipping = false; fadeTo(BG_VOLUME, 1200); }
    });
    // Backup for any browser that stops at the end despite the loop setting.
    bg.addEventListener('ended', function () {
      if (!wanted || pausedForTrack) return;
      bg.currentTime = 0;
      var p = bg.play(); if (p && p.catch) p.catch(function () {});
    });
    function render() {
      var playing = wanted && !bg.paused;
      bgBtn.classList.toggle('is-playing', playing);
      bgBtn.classList.toggle('is-waiting', wanted && !playing);
      bgBtn.classList.toggle('is-off', !wanted);
      bgBtn.classList.toggle('is-new', wanted && !started);
      bgBtn.setAttribute('aria-pressed', String(playing));
      bgBtn.setAttribute('aria-label', playing ? 'Mute background music' : 'Play background music');
    }
    bg.addEventListener('play', render);
    bg.addEventListener('pause', render);

    // Playing → mute. Not playing yet, or muted → play now.
    bgBtn.addEventListener('click', function () {
      var playing = wanted && !bg.paused && !stopping;
      wanted = !playing;
      try { localStorage.setItem(KEY, wanted ? 'on' : 'off'); } catch (e) {}
      if (wanted) {
        players.forEach(function (a) { a.pause(); });
        pausedForTrack = false;
        startBg();
      } else {
        stopBg();
      }
      render();
    });

    // First interaction anywhere (except the button itself) starts the music.
    // Phones only allow sound after a tap is completed, so listen for those events
    // and keep listening until playback has actually begun.
    var kickEvents = ['pointerup', 'touchend', 'click', 'keydown'];
    function kick(e) {
      if (started) {
        kickEvents.forEach(function (t) { document.removeEventListener(t, kick, true); });
        return;
      }
      if (bgBtn.contains(e.target)) return;
      startBg();
    }
    kickEvents.forEach(function (t) { document.addEventListener(t, kick, true); });

    // Step aside while one of her songs is playing; come back afterwards.
    players.forEach(function (a) {
      a.addEventListener('play', function () { pausedForTrack = true; if (!bg.paused) stopBg(300); });
      function maybeResume() {
        if (players.some(function (x) { return !x.paused; })) return;
        pausedForTrack = false;
        startBg();
      }
      a.addEventListener('pause', maybeResume);
      a.addEventListener('ended', maybeResume);
    });

    // An embedded video (Instagram) can't report when it plays, so step aside as soon as it's opened.
    pauseBgForEmbed = function () { pausedForTrack = true; if (!bg.paused) stopBg(300); };

    // Pause while the tab is hidden.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (!bg.paused) { clearInterval(fadeTimer); bg.pause(); } }
      else startBg();
    });

    render();
    startBg(); // works only where the browser already allows sound
  }

  // Performance photos: small on the page, larger in a lightbox when clicked.
  // Without JavaScript (or <dialog> support) the link simply opens the image.
  var lightbox = document.getElementById('lightbox');
  if (lightbox && typeof lightbox.showModal === 'function') {
    var lbImg = lightbox.querySelector('.lightbox-img');
    var lbCap = lightbox.querySelector('.lightbox-caption');
    var lastLink = null;
    document.querySelectorAll('.photo-zoom').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        var thumb = link.querySelector('img');
        lastLink = link;
        lbImg.src = link.getAttribute('href');
        lbImg.alt = thumb ? thumb.alt : '';
        lbCap.textContent = link.getAttribute('data-caption') || '';
        lightbox.showModal();
        lightbox.querySelector('.lightbox-close').focus();
      });
    });
    // Any click (photo, backdrop or the close button) closes it; Escape works natively.
    lightbox.addEventListener('click', function () { lightbox.close(); });
    lightbox.addEventListener('close', function () {
      lbImg.src = 'data:,';
      if (lastLink) lastLink.focus();
    });
  }

  // Instagram reel: swap the themed preview for Instagram's player on click.
  document.querySelectorAll('.ig-embed').forEach(function (box) {
    var facade = box.querySelector('.ig-facade');
    if (!facade) return;
    facade.addEventListener('click', function () {
      players.forEach(function (a) { a.pause(); });
      pauseBgForEmbed();
      var frame = document.createElement('iframe');
      frame.className = 'ig-frame';
      frame.src = box.getAttribute('data-embed');
      frame.title = 'Instagram reel: Rasm-e-Ulfat Ko Nibhaye, sung live by Hindolita Chakraborty';
      frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      frame.setAttribute('allowfullscreen', '');
      frame.addEventListener('error', function () { box.classList.add('is-error'); });
      facade.replaceWith(frame);
      frame.focus();
    });
  });
  // Instagram's player reports its height; use it so the card isn't cropped or padded.
  window.addEventListener('message', function (e) {
    if (!/^https:\/\/www\.instagram\.com$/.test(e.origin)) return;
    var data = e.data;
    try { if (typeof data === 'string') data = JSON.parse(data); } catch (err) { return; }
    if (data && data.type === 'MEASURE' && data.details && data.details.height) {
      document.querySelectorAll('.ig-frame').forEach(function (f) {
        if (f.contentWindow === e.source) f.style.height = Math.ceil(data.details.height) + 'px';
      });
    }
  });

  // Reveal-on-scroll
  var reveals = document.querySelectorAll('.reveal');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('visible'); });
  } else {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) { observer.observe(el); });
  }
})();
