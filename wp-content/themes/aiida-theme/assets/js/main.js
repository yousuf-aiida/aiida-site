/**
 * AIIDA theme front-end behaviour.
 * @package AIIDA
 */
(function ($) {
    'use strict';

    $('.solve__cards').slick({
        slidesToShow: 4,
        slidesToScroll: 1,
        centerMode: true,
        centerPadding: '0px',
        infinite: true,
        autoplay: true,
        autoplaySpeed: 3000,
        arrows: true,
        dots: false,
        prevArrow: '<button class="slick-prev solve-arrow"></button>',
        nextArrow: '<button class="slick-next solve-arrow"></button>',
        responsive: [
            {
                breakpoint: 1320,
                settings: {
                    slidesToShow: 4
                }
            },
            {
                breakpoint: 1024,
                settings: {
                    slidesToShow: 3
                }
            },
            {
                breakpoint: 600,
                settings: {
                    slidesToShow: 1
                }
            },
		],
    });

    $('.testimonial-grid').slick({
        slidesToShow: 3,
        slidesToScroll: 1,
        centerMode: true,
        centerPadding: '0px',
        infinite: true,
        autoplay: true,
        autoplaySpeed: 3000,
        arrows: false,
        dots: true,
        responsive: [
            {
                breakpoint: 1320,
                settings: {
                    slidesToShow: 3
                }
            },
            {
                breakpoint: 1024,
                settings: {
                    slidesToShow: 2
                }
            },
            {
                breakpoint: 600,
                settings: {
                    slidesToShow: 1
                }
            },
		],
        adaptiveHeight: true,
    });

    (function () {
        var header = document.querySelector('.site-header');

        window.addEventListener('scroll', () => {
            header.classList.toggle('sticky', window.scrollY > 100);
        });

    })();

    /* ---------------------------------------------------------------
       Mobile nav toggle — updated to match the real markup:
       .nav__item (div, not <li>), .nav__dropdown / .nav__dropdown-inner
       (not .sub-menu), and the chevron already inside the link
       (.nav__chevron) rather than an injected button.
    --------------------------------------------------------------- */
    (function () {
        var toggle = document.querySelector('[data-nav-toggle]');
        var nav = document.querySelector('.nav');
        var drawer = document.querySelector('[data-nav-drawer]');
        var overlay = document.querySelector('[data-nav-overlay]');

        if (!toggle || !nav || !drawer) {
            console.warn('[nav] toggle/nav/drawer not found — mobile nav skipped, other features still run.');
            return;
        }

        function openDrawer() {
            nav.classList.add('is-open');
            toggle.setAttribute('aria-expanded', 'true');
            toggle.setAttribute('aria-label', 'Close menu');
            if (overlay) {
                overlay.hidden = false;
                requestAnimationFrame(function () {
                    overlay.classList.add('is-visible');
                });
            }
            document.body.classList.add('nav-lock');
        }

        function closeDrawer() {
            nav.classList.remove('is-open');
            toggle.setAttribute('aria-expanded', 'false');
            toggle.setAttribute('aria-label', 'Open menu');
            if (overlay) {
                overlay.classList.remove('is-visible');
                setTimeout(function () {
                    overlay.hidden = true;
                }, 350);
            }
            document.body.classList.remove('nav-lock');
        }

        function closeAnyOpenDropdown() {
            var openDropdown = drawer.querySelector('.nav__dropdown.is-open');
            if (!openDropdown) return false;

            openDropdown.classList.remove('is-open');
            var parentLink = openDropdown.previousElementSibling;
            if (parentLink && parentLink.classList.contains('nav__link')) {
                parentLink.setAttribute('aria-expanded', 'false');
            }
            return true;
        }

        // The server renders the "current" dropdown pre-opened (.is-open on
        // .nav__dropdown, .nav__item-current on its parent) — that's a
        // desktop-only "show active section" affordance. Normalize it away on
        // load so mobile always starts fully collapsed; JS owns the state from here.
        drawer.querySelectorAll('.nav__dropdown.is-open').forEach(function (dd) {
            dd.classList.remove('is-open');
        });

        toggle.addEventListener('click', function () {
            if (!nav.classList.contains('is-open')) {
                openDrawer();
                return;
            }

            // Drawer is open — first click closes an open submenu (if any) and
            // stops there. Only a second click, once no submenu is open, closes
            // the drawer itself.
            var hadOpenDropdown = closeAnyOpenDropdown();
            if (!hadOpenDropdown) {
                closeDrawer();
            } else {
                toggle.classList.remove('is-arrow');
            }
        });

        if (overlay) {
            overlay.addEventListener('click', function () {
                closeAnyOpenDropdown();
                closeDrawer();
            });
        }

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && nav.classList.contains('is-open')) {
                closeAnyOpenDropdown();
                closeDrawer();
            }
        });

        var items = drawer.querySelectorAll(':scope > .nav__item');

        items.forEach(function (item) {
            var link = item.querySelector(':scope > .nav__link');
            var dropdown = item.querySelector(':scope > .nav__dropdown');

            if (!link) return;

            if (dropdown) {
                var chevron = link.querySelector('.nav__chevron');
                link.setAttribute('aria-expanded', 'false');

                if (chevron) {
                    chevron.addEventListener('click', function (e) {
                        e.preventDefault();
                        e.stopPropagation();
                        var isOpen = dropdown.classList.toggle('is-open');
                        toggle.classList.add('is-arrow');
                        link.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
                    });
                }

                // Tapping the link text still navigates to the Services page and
                // closes everything, same as any other link.
                link.addEventListener('click', function () {
                    closeAnyOpenDropdown();
                    closeDrawer();
                });

                dropdown.querySelectorAll('.nav__sub-item').forEach(function (subLink) {
                    subLink.addEventListener('click', function () {
                        closeAnyOpenDropdown();
                        closeDrawer();
                    });
                });
            } else {
                link.addEventListener('click', function () {
                    closeAnyOpenDropdown();
                    closeDrawer();
                });
            }
        });
    })();

    /* ---------------------------------------------------------------
       Trusted Logos slider
    --------------------------------------------------------------- */
    (function () {
        var isBuilding = false;

        function initLogoMarquee() {
            var container = document.querySelector('.trustbar__logos');
            if (!container || container.dataset.marqueeInit) return;
            container.dataset.marqueeInit = 'true';

            var track = document.createElement('div');
            track.className = 'trustbar__track';
            while (container.firstChild) track.appendChild(container.firstChild);
            container.appendChild(track);
            container.classList.add('trustbar__logos--marquee');

            Array.prototype.slice.call(track.children).forEach(function (chip) {
                track.appendChild(chip.cloneNode(true));
            });
        }

        function build(container, track, originalChips) {
            if (isBuilding) return;
            isBuilding = true;

            try {
                track.innerHTML = '';
                originalChips.forEach(function (chip) {
                    track.appendChild(chip.cloneNode(true));
                });

                var containerWidth = container.offsetWidth;
                var setWidth = track.scrollWidth;

                if (!containerWidth || !setWidth) {
                    container.classList.remove('trustbar__logos--marquee');
                    isBuilding = false;
                    return;
                }

                var copiesNeeded = Math.min(20, Math.max(2, Math.ceil((containerWidth * 2) / setWidth) + 1));

                for (var i = 1; i < copiesNeeded; i++) {
                    originalChips.forEach(function (chip) {
                        track.appendChild(chip.cloneNode(true));
                    });
                }

                var halfSetWidth = track.scrollWidth;
                Array.prototype.slice.call(track.children).forEach(function (chip) {
                    track.appendChild(chip.cloneNode(true));
                });

                var pxPerSecond = 40;
                var duration = halfSetWidth / pxPerSecond;
                track.style.setProperty('--marquee-distance', halfSetWidth + 'px');
                track.style.setProperty('--marquee-duration', duration + 's');
            } finally {
                isBuilding = false;
            }
        }

        var resizeTimer;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(function () {
                var container = document.querySelector('.trustbar__logos');
                if (!container) return;
                var track = container.querySelector('.trustbar__track');
                if (!track) return;

                var seen = {};
                var uniqueChips = Array.prototype.filter.call(track.children, function (chip) {
                    var key = chip.outerHTML;
                    if (seen[key]) return false;
                    seen[key] = true;
                    return true;
                });
                if (!uniqueChips.length) return;

                build(container, track, uniqueChips.map(function (c) {
                    return c.cloneNode(true);
                }));
            }, 300);
        });

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initLogoMarquee);
        } else {
            initLogoMarquee();
        }
    })();

    /* ---------------------------------------------------------------
       Contact form — AJAX submit
    --------------------------------------------------------------- */
    (function () {
        var form = document.getElementById('aiida-contact-form');
        if (!form) return;

        var statusEl = form.querySelector('.contact-form__status');
        var submitBtn = form.querySelector('button[type="submit"]');
        var submitBtnDefaultText = submitBtn.textContent;

        function setSubmitting(isSubmitting) {
            submitBtn.disabled = isSubmitting;
            submitBtn.classList.toggle('is-loading', isSubmitting);
            submitBtn.textContent = isSubmitting ? 'Submitting…' : submitBtnDefaultText;
        }

        form.addEventListener('submit', function (e) {
            e.preventDefault();

            if (!form.checkValidity()) {
                form.reportValidity();
                return;
            }

            var payload = {};
            new FormData(form).forEach(function (value, key) {
                if (key !== 'aiida_contact_nonce' && key !== '_wp_http_referer') payload[key] = value;
            });

            setSubmitting(true);
            statusEl.textContent = 'Submitting your message…';
            statusEl.classList.remove('is-error', 'is-success');

            fetch('/api/contact', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                })
                .then(function (response) {
                    return response.json();
                })
                .then(function (result) {
                
                    setSubmitting( false );
                
                    if (result.success) {
                        statusEl.textContent = result.data.message;
                        statusEl.classList.add('is-success');
                        form.reset();
                    } else {
                        var message = (result.data && result.data.message) ? result.data.message : 'Please check the form and try again.';
                        if (result.data && result.data.errors) message = Object.values(result.data.errors).join(' ');
                        statusEl.textContent = message;
                        statusEl.classList.add('is-error');
                    }
                })
                .catch(function () {
                    setSubmitting( false );
                    statusEl.textContent = 'Sorry, something went wrong. Please try again.';
                    statusEl.classList.add('is-error');
                });
        });
    })();

    /* ---------------------------------------------------------------
       Testimonial dots
    --------------------------------------------------------------- */
    (function () {
        var testimonialGrid = document.querySelector('.testimonial-grid');
        var dots = document.querySelectorAll('.testimonial-dots span');
        if (!testimonialGrid || !dots.length) return;

        testimonialGrid.addEventListener('scroll', function () {
            var scrollRatio = testimonialGrid.scrollLeft / (testimonialGrid.scrollWidth - testimonialGrid.clientWidth || 1);
            var index = Math.min(dots.length - 1, Math.round(scrollRatio * (dots.length - 1)));
            dots.forEach(function (dot, i) {
                dot.classList.toggle('is-active', i === index);
            });
        });
    })();

    /* ---------------------------------------------------------------
       Solve banner — crossfade + Slick sync
    --------------------------------------------------------------- */
    (function () {
        var solveBanner = document.querySelector('[data-solve-banner]');
        if (!solveBanner) return;

        var solveCards = document.querySelectorAll('.solve__card');
        var bannerImages = solveBanner.querySelectorAll('[data-solve-banner-img]');

        var setActive = function (id) {
            bannerImages.forEach(function (img) {
                img.classList.toggle('is-active', img.getAttribute('data-solve-banner-img') === id);
            });
            solveCards.forEach(function (card) {
                card.classList.toggle('is-active', card.getAttribute('data-solve-target') === id);
            });
        };

        solveCards.forEach(function (card) {
            var targetId = card.getAttribute('data-solve-target');
            card.addEventListener('mouseenter', function () {
                setActive(targetId);
            });
            card.addEventListener('focus', function () {
                setActive(targetId);
            });
            card.addEventListener('click', function (e) {
                if (window.matchMedia('(hover: none)').matches && !card.classList.contains('is-active')) {
                    e.preventDefault();
                    setActive(targetId);
                }
            });
        });

        if (window.jQuery) {
            (function ($) {
                var $slider = $('.solve__cards');
                if (!$slider.length) return;

                var syncFromSlick = function (event, slick, currentSlide) {
                    var index = (typeof currentSlide === 'number') ? currentSlide : slick.currentSlide;
                    var $activeSlide = $slider.find('.slick-slide[data-slick-index="' + index + '"]').not('.slick-cloned');
                    var id = $activeSlide.find('.solve__card').attr('data-solve-target') || $activeSlide.attr('data-solve-target');
                    setActive(id);
                };

                $slider.on('init', syncFromSlick);
                $slider.on('afterChange', syncFromSlick);

                if ($slider.hasClass('slick-initialized')) {
                    syncFromSlick(null, $slider.slick('getSlick'));
                }
            })(window.jQuery);
        }
    })();

    /* ---------------------------------------------------------------
       Tabs (selInd) — kept global since it's called inline from markup
    --------------------------------------------------------------- */
    function selInd(s, i) {
        document.querySelectorAll('.tab').forEach(function (tab, index) {
            tab.classList.toggle('active', index === i);
        });
        document.querySelectorAll('.panel').forEach(function (panel) {
            panel.classList.toggle('active', Number(panel.dataset.i) === i);
        });
    }
    window.selInd = selInd;

    /* ---------------------------------------------------------------
       Threat landscape — count-up numbers on scroll into view
    --------------------------------------------------------------- */
    (function () {
        var section = document.querySelector('[data-threat-section]');
        if (!section) return;

        var hasRun = false;

        function easeOutQuad(t) {
            return t * (2 - t);
        }

        function animateCounter(el) {
            var target = parseFloat(el.getAttribute('data-count-to'), 10);
            var duration = parseInt(el.getAttribute('data-duration'), 10) || 1200;
            var useCommas = el.getAttribute('data-format-commas') === 'true';
            var start = null;

            function formatValue(value) {
                var rounded = Math.round(value);
                return useCommas ? rounded.toLocaleString('en-AU') : String(rounded);
            }

            function step(timestamp) {
                if (start === null) start = timestamp;
                var progress = Math.min((timestamp - start) / duration, 1);
                el.textContent = formatValue(target * easeOutQuad(progress));
                if (progress < 1) {
                    window.requestAnimationFrame(step);
                } else {
                    el.textContent = formatValue(target);
                }
            }
            window.requestAnimationFrame(step);
        }

        function runCounters() {
            if (hasRun) return;
            hasRun = true;

            var counters = section.querySelectorAll('.threat-card__counter');
            counters.forEach(function (counter) {
                if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    var target = counter.getAttribute('data-count-to');
                    var useCommas = counter.getAttribute('data-format-commas') === 'true';
                    counter.textContent = useCommas ? parseInt(target, 10).toLocaleString('en-AU') : target;
                    return;
                }
                animateCounter(counter);
            });
        }

        if ('IntersectionObserver' in window) {
            var observer = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) {
                        runCounters();
                        observer.disconnect();
                    }
                });
            }, {
                threshold: 0.35
            });
            observer.observe(section);
        } else {
            runCounters();
        }
    })();

    /* ---------------------------------------------------------------
       Approach steps — reveal-on-scroll + connecting line fill
       (this block was missing entirely — that was the actual bug)
    --------------------------------------------------------------- */
    (function () {
        var section = document.querySelector('[data-steps-v2]');
        if (!section) {
            console.warn('[approach-steps] [data-steps-v2] not found in DOM');
            return;
        }

        var steps = section.querySelectorAll('.approach-item');
        var fill = section.querySelector('[data-steps-v2-fill]');
        var line = section.querySelector('.steps-v2__line');

        if (!steps.length) {
            console.warn('[approach-steps] no .approach-item elements found');
            return;
        }

        function alignLineToNodes() {
            var icons = section.querySelectorAll('.industry-item__icon');
            if (!icons.length || !line) return;
            var first = icons[0].getBoundingClientRect();
            var last = icons[icons.length - 1].getBoundingClientRect();
            var containerRect = section.getBoundingClientRect();
            line.style.left = (first.left + first.width / 2 - containerRect.left) + 'px';
            line.style.right = (containerRect.right - (last.left + last.width / 2)) + 'px';
        }

        if ('IntersectionObserver' in window) {
            var observer = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) return;

                    var realIndex = Array.prototype.indexOf.call(steps, entry.target);
                    setTimeout(function () {
                        entry.target.classList.add('is-visible');
                        var visible = section.querySelectorAll('.approach-item.is-visible').length;
                        if (fill) fill.style.width = (visible / steps.length * 100) + '%';
                    }, realIndex * 150);

                    observer.unobserve(entry.target);
                });
            }, {
                threshold: 0.3
            });

            steps.forEach(function (step) {
                observer.observe(step);
            });
        } else {
            steps.forEach(function (step) {
                step.classList.add('is-visible');
            });
        }

        alignLineToNodes();
        window.addEventListener('resize', alignLineToNodes);
    })();


    (function () {
        var section = document.querySelector('[data-steps-v5]');
        if (!section) return;
        var steps = section.querySelectorAll('.steps-v5__step');
        var index = 0;
        var timer;

        function activate(i) {
            steps.forEach(function (s) {
                s.classList.remove('is-active');
            });
            steps[i].classList.add('is-active');
            // restart the fill animation
            var fill = steps[i].querySelector('.steps-v5__bar-fill');
            fill.style.animation = 'none';
            void fill.offsetWidth;
            fill.style.animation = '';
            index = i;
        }

        function next() {
            activate((index + 1) % steps.length);
        }

        function startAutoplay() {
            clearInterval(timer);
            timer = setInterval(next, 5000);
        }

        steps.forEach(function (step, i) {
            step.addEventListener('click', function () {
                activate(i);
                startAutoplay();
            });
        });

        startAutoplay();
    })();

})(jQuery);
