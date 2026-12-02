(() => {
    'use strict';

    const storageKey = 'greenbite-cart-v1';
    const initializedFlag = 'greenbiteInitialized';
    if (document.documentElement.dataset[initializedFlag] === 'true') return;
    document.documentElement.dataset[initializedFlag] = 'true';

    const select = (selector, root = document) => root?.querySelector?.(selector) || null;
    const selectAll = (selector, root = document) => Array.from(root?.querySelectorAll?.(selector) || []);
    const nav = select('.nav-links');
    const navToggle = select('.menu-toggle');
    const cartDrawer = select('.cart-drawer');
    const cartBackdrop = select('.cart-backdrop');
    const cartTrigger = select('.cart-trigger');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cards = selectAll('.menu-card[data-product-id]');
    const products = new Map();
    const cart = new Map();
    const filterTimers = new WeakMap();

    cards.forEach((card) => {
        const priceText = select('.menu-price strong', card)?.textContent || '';
        const price = Number(priceText.replace(/[^\d]/g, ''));
        const product = {
            id: card.dataset.productId,
            name: select('h3', card)?.textContent.trim() || 'Страва GreenBite',
            price,
            category: card.dataset.category || 'main'
        };
        if (product.id && Number.isFinite(price) && price > 0) products.set(product.id, product);
    });

    function readCart() {
        try {
            const saved = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
            if (!Array.isArray(saved)) return;
            saved.forEach((entry) => {
                if (!entry || !products.has(entry.id)) return;
                const quantity = Math.min(99, Math.max(1, Math.floor(Number(entry.quantity))));
                if (Number.isFinite(quantity)) cart.set(entry.id, quantity);
            });
        } catch (error) {
            console.warn('Кошик не вдалося відновити з локального сховища.', error);
        }
    }

    function saveCart() {
        try {
            window.localStorage.setItem(storageKey, JSON.stringify(
                Array.from(cart, ([id, quantity]) => ({ id, quantity }))
            ));
        } catch (error) {
            console.warn('Браузер не дозволив зберегти кошик.', error);
        }
    }

    function cartQuantity() {
        return Array.from(cart.values()).reduce((sum, quantity) => sum + quantity, 0);
    }

    function cartTotal() {
        return Array.from(cart, ([id, quantity]) => products.get(id).price * quantity)
            .reduce((sum, price) => sum + price, 0);
    }

    function money(amount) {
        return `${new Intl.NumberFormat('uk-UA').format(amount)} грн`;
    }

    function makeButton(text, className, attributes = {}) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.className = className;
        Object.entries(attributes).forEach(([key, value]) => button.setAttribute(key, value));
        return button;
    }

    function renderCart() {
        const list = select('.cart-items', cartDrawer);
        const emptyState = select('.cart-empty', cartDrawer);
        const total = select('.cart-total', cartDrawer);
        const count = select('.cart-count');
        const clearButton = select('.cart-clear', cartDrawer);
        const orderSummary = select('.checkout-order-summary', cartDrawer);
        if (!list || !emptyState || !total || !count) return;

        list.replaceChildren();
        cart.forEach((quantity, id) => {
            const product = products.get(id);
            if (!product) return;
            const item = document.createElement('li');
            item.className = 'cart-line';
            const details = document.createElement('div');
            const name = document.createElement('h3');
            name.textContent = product.name;
            const price = document.createElement('p');
            price.className = 'cart-line-price';
            price.textContent = `${money(product.price)} за шт. · ${money(product.price * quantity)}`;
            details.append(name, price);

            const controls = document.createElement('div');
            controls.className = 'cart-line-controls';
            controls.setAttribute('aria-label', `Кількість: ${product.name}`);
            const quantityLabel = document.createElement('span');
            quantityLabel.textContent = String(quantity);
            quantityLabel.setAttribute('aria-live', 'polite');
            controls.append(
                makeButton('−', '', { 'data-cart-action': 'decrease', 'data-product-id': id, 'aria-label': `Зменшити кількість: ${product.name}` }),
                quantityLabel,
                makeButton('+', '', { 'data-cart-action': 'increase', 'data-product-id': id, 'aria-label': `Збільшити кількість: ${product.name}` }),
                makeButton('Видалити', 'remove-item', { 'data-cart-action': 'remove', 'data-product-id': id })
            );
            item.append(details, controls);
            list.append(item);
        });

        const isEmpty = cart.size === 0;
        emptyState.hidden = !isEmpty;
        list.hidden = isEmpty;
        total.textContent = money(cartTotal());
        count.textContent = String(cartQuantity());
        if (cartTrigger) cartTrigger.setAttribute('aria-label', `Відкрити кошик, товарів: ${cartQuantity()}`);
        if (clearButton) clearButton.hidden = isEmpty;
        if (orderSummary) {
            orderSummary.textContent = isEmpty
                ? 'Додай страви, щоб побачити підсумок замовлення.'
                : `У замовленні ${cartQuantity()} ${cartQuantity() === 1 ? 'позиція' : 'позицій'}. Сума: ${money(cartTotal())}.`;
        }
    }

    function syncScrollLock() {
        const navOpen = Boolean(navToggle?.getAttribute('aria-expanded') === 'true');
        const cartOpen = cartDrawer?.classList.contains('is-open') || false;
        document.body.classList.toggle('has-open-panel', navOpen || cartOpen);
    }

    function closeNav() {
        if (!nav || !navToggle) return;
        nav.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
        navToggle.setAttribute('aria-label', 'Відкрити меню навігації');
        syncScrollLock();
    }

    function openCart() {
        if (!cartDrawer || !cartBackdrop) return;
        closeNav();
        cartBackdrop.hidden = false;
        cartDrawer.classList.add('is-open');
        cartDrawer.setAttribute('aria-hidden', 'false');
        requestAnimationFrame(() => cartBackdrop.classList.add('is-open'));
        syncScrollLock();
        select('.cart-close', cartDrawer)?.focus();
    }

    function closeCart(restoreFocus = true) {
        if (!cartDrawer || !cartBackdrop?.classList.contains('is-open')) return;
        cartBackdrop.classList.remove('is-open');
        cartDrawer.classList.remove('is-open');
        cartDrawer.setAttribute('aria-hidden', 'true');
        window.setTimeout(() => {
            if (!cartBackdrop.classList.contains('is-open')) cartBackdrop.hidden = true;
        }, reducedMotion ? 0 : 280);
        syncScrollLock();
        if (restoreFocus) cartTrigger?.focus();
    }

    navToggle?.addEventListener('click', () => {
        const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
        if (isOpen) {
            closeNav();
        } else {
            nav?.classList.add('is-open');
            navToggle.setAttribute('aria-expanded', 'true');
            navToggle.setAttribute('aria-label', 'Закрити меню навігації');
            syncScrollLock();
            select('a', nav)?.focus();
        }
    });

    nav?.addEventListener('click', (event) => {
        if (event.target.closest('a')) closeNav();
    });
    document.addEventListener('click', (event) => {
        if (navToggle?.getAttribute('aria-expanded') === 'true' &&
            !event.target.closest('.navbar')) closeNav();
    });
    cartTrigger?.addEventListener('click', openCart);
    select('.cart-close', cartDrawer)?.addEventListener('click', () => closeCart());
    cartBackdrop?.addEventListener('click', () => closeCart());

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            if (cartDrawer?.classList.contains('is-open')) closeCart();
            else if (navToggle?.getAttribute('aria-expanded') === 'true') {
                closeNav();
                navToggle.focus();
            }
        }

        if (event.key === 'Tab' && cartDrawer?.classList.contains('is-open')) {
            const focusable = selectAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href]', cartDrawer)
                .filter((element) => !element.hidden && element.offsetParent !== null);
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    });

    select('.menu-filters')?.addEventListener('click', (event) => {
        const button = event.target.closest('[data-filter]');
        if (!button) return;
        const category = button.dataset.filter;
        selectAll('.menu-filter').forEach((filter) => {
            const active = filter === button;
            filter.classList.toggle('is-active', active);
            filter.setAttribute('aria-pressed', String(active));
        });
        let visibleCount = 0;
        cards.forEach((card) => {
            const shouldShow = category === 'all' || card.dataset.category === category;
            const existingTimer = filterTimers.get(card);
            if (existingTimer) window.clearTimeout(existingTimer);
            if (shouldShow) {
                card.hidden = false;
                card.setAttribute('aria-hidden', 'false');
                card.classList.add('is-filtering-out');
                requestAnimationFrame(() => card.classList.remove('is-filtering-out'));
                visibleCount += 1;
            } else if (!card.hidden) {
                card.setAttribute('aria-hidden', 'true');
                card.classList.add('is-filtering-out');
                const timer = window.setTimeout(() => {
                    card.hidden = true;
                    card.classList.remove('is-filtering-out');
                }, reducedMotion ? 0 : 230);
                filterTimers.set(card, timer);
            }
        });
        const emptyMessage = select('.filter-empty');
        if (emptyMessage) emptyMessage.hidden = visibleCount !== 0;
    });

    select('.menu-grid')?.addEventListener('click', (event) => {
        const button = event.target.closest('[data-action="add-to-cart"]');
        if (!button) return;
        const id = button.closest('.menu-card')?.dataset.productId;
        if (!products.has(id)) return;
        cart.set(id, Math.min(99, (cart.get(id) || 0) + 1));
        saveCart();
        renderCart();
        button.textContent = 'Додано до кошика ✓';
        window.setTimeout(() => { button.textContent = 'Додати до кошика'; }, 1300);
    });

    select('.cart-items', cartDrawer)?.addEventListener('click', (event) => {
        const button = event.target.closest('[data-cart-action]');
        if (!button) return;
        const { productId, cartAction } = button.dataset;
        const currentQuantity = cart.get(productId);
        if (!currentQuantity) return;
        if (cartAction === 'remove' || (cartAction === 'decrease' && currentQuantity === 1)) cart.delete(productId);
        else if (cartAction === 'decrease') cart.set(productId, currentQuantity - 1);
        else if (cartAction === 'increase') cart.set(productId, Math.min(99, currentQuantity + 1));
        saveCart();
        renderCart();
    });

    select('.cart-clear', cartDrawer)?.addEventListener('click', () => {
        cart.clear();
        saveCart();
        renderCart();
        select('.checkout-result', cartDrawer).textContent = '';
    });

    function validateCheckout(form) {
        const errors = {
            name: 'Вкажи, будь ласка, своє ім’я.',
            phone: 'Введи номер у форматі +380XXXXXXXXX або 0XXXXXXXXX.',
            address: 'Вкажи адресу доставки.'
        };
        let firstInvalid = null;
        Object.entries(errors).forEach(([fieldName, message]) => {
            const field = form.elements.namedItem(fieldName);
            const errorElement = select(`[data-error-for="${fieldName}"]`, form);
            let fieldMessage = '';
            if (!field.value.trim()) fieldMessage = message;
            if (fieldName === 'phone' && field.value.trim()) {
                const normalizedPhone = field.value.replace(/[\s().-]/g, '');
                if (!/^(?:\+380\d{9}|0\d{9})$/.test(normalizedPhone)) fieldMessage = errors.phone;
            }
            field.setAttribute('aria-invalid', String(Boolean(fieldMessage)));
            if (errorElement) errorElement.textContent = fieldMessage;
            if (fieldMessage && !firstInvalid) firstInvalid = field;
        });
        if (firstInvalid) firstInvalid.focus();
        return !firstInvalid;
    }

    select('.checkout-form', cartDrawer)?.addEventListener('submit', (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const result = select('.checkout-result', form);
        if (cart.size === 0) {
            result.textContent = 'Кошик порожній. Додай страву перед оформленням.';
            return;
        }
        if (!validateCheckout(form)) {
            result.textContent = 'Перевір поля, позначені повідомленнями нижче.';
            return;
        }

        const customerName = form.elements.namedItem('name').value.trim();
        const total = money(cartTotal());
        result.textContent = `Дякуємо, ${customerName}! Демозамовлення на суму ${total} оформлено для перевірки інтерфейсу. Його не надіслано на сервер.`;
        cart.clear();
        saveCart();
        renderCart();
        form.reset();
        selectAll('.field-error', form).forEach((element) => { element.textContent = ''; });
        selectAll('[aria-invalid="true"]', form).forEach((element) => element.removeAttribute('aria-invalid'));
    });

    const scrollTopButton = select('.scroll-top');
    function updateScrollTop() {
        if (scrollTopButton) scrollTopButton.hidden = window.scrollY < 500;
    }
    window.addEventListener('scroll', updateScrollTop, { passive: true });
    scrollTopButton?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' }));
    updateScrollTop();

    const revealElements = selectAll('.hero-content, .hero-image, .about-content, .about-image, .menu-heading, .menu-card, .benefits-top, .benefit-card, .how-heading, .step-card, .audio-overview-content, .contacts > *');
    if ('IntersectionObserver' in window && !reducedMotion) {
        document.body.classList.add('reveal-ready');
        revealElements.forEach((element) => element.classList.add('reveal'));
        const revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            });
        }, { threshold: 0.12 });
        revealElements.forEach((element) => revealObserver.observe(element));
    }

    const closeNavOnDesktop = window.matchMedia('(min-width: 761px)');
    closeNavOnDesktop.addEventListener?.('change', (event) => { if (event.matches) closeNav(); });

    readCart();
    renderCart();
})();
