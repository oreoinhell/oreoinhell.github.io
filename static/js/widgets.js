(() => {
    const trigger = document.getElementById('meteor-trigger');
    const panel = document.getElementById('meteor-panel');
    const yearLabel = document.getElementById('meteor-year');

    // 望远镜按钮、关闭按钮、点击外部和 Esc 共用一个开关。
    function setOpen(open) {
        panel.classList.toggle('show', open);
        trigger.setAttribute('aria-expanded', String(open));
    }

    trigger.addEventListener('click', () => setOpen(!panel.classList.contains('show')));
    panel.querySelector('.close-meteor').addEventListener('click', () => {
        setOpen(false);
        trigger.focus();
    });
    document.addEventListener('click', event => {
        if (!panel.contains(event.target) && !trigger.contains(event.target)) setOpen(false);
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && panel.classList.contains('show')) {
            setOpen(false);
            trigger.focus();
        }
    });

    // 日期来自 data/ 下的两份 YAML。观测期包含首尾两天，也支持跨年。
    const fireworks = new Set(document.body.dataset.fireworkDates.split(','));
    const showers = Array.from(panel.querySelectorAll('[data-date]'), item => {
        const [start, end = start] = item.dataset.date.split(/\s*-\s*/).map(s => s.replace('.', '-'));
        return { item, start, end };
    });

    let midnight;
    function updateCalendar() {
        const now = new Date();
        const year = now.getFullYear();
        const day = [now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
        const active = showers.find(({ start, end }) =>
            start <= end ? start <= day && day <= end : day >= start || day <= end);
        const next = active || showers.find(s => s.start > day);
        yearLabel.textContent = next ? year : year + 1;
        for (const shower of showers) {
            shower.item.classList.toggle('next-event', shower === (next || showers[0]));
        }

        // bg-manager.js 只读取这两个标记，无需再次计算日期。
        document.body.toggleAttribute('data-meteor-shower', Boolean(active));
        document.body.toggleAttribute('data-fireworks', fireworks.has(day) || fireworks.has(year + '-' + day));

        clearTimeout(midnight);
        const tomorrow = new Date(year, now.getMonth(), now.getDate() + 1);
        midnight = setTimeout(updateCalendar, tomorrow - now);
    }
    updateCalendar();
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) updateCalendar();
    });
})();
