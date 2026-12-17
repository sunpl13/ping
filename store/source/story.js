(() => {
  const memo = document.querySelector('.story-memo');
  const items = [...memo.querySelectorAll('li')];
  const notification = document.querySelector('.story-notification');
  const location = document.querySelector('.story-location');
  const walker = document.querySelector('.story-walker');
  const radius = location.querySelector('.story-radius');
  const pulses = [...location.querySelectorAll('.story-pulse')];
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const progress = (time, start, end) => clamp((time - start) / (end - start));
  const ease = (value) => value * value * (3 - 2 * value);
  const ramp = (time, start, end) => ease(progress(time, start, end));
  const lerp = (start, end, value) => start + (end - start) * value;

  window.setStoryTime = (time) => {
    if (time >= 9.9) time = 0;
    const forgetting = ramp(time, 1.65, 3.25);
    const remembering = ramp(time, 8.3, 8.93);
    const ghost = forgetting * (1 - remembering);
    const reset = ramp(time, 9.26, 9.9);
    const map = ramp(time, 2.6, 3.7) * (1 - reset);
    const notice = ramp(time, 6.57, 7.06) * (1 - reset);
    const walkIn = ramp(time, 3.32, 3.73);
    const firstLeg = progress(time, 3.5, 4.58);
    const secondLeg = progress(time, 4.58, 6);
    const finalLeg = ramp(time, 6, 6.58);
    const walkerX = 716 + 184 * firstLeg + 133 * secondLeg + 112 * finalLeg;
    const walkerY = 495 + 65 * firstLeg - 28 * secondLeg - 18 * finalLeg;

    memo.style.transform = `translate(${24 * ghost}px, ${44 * ghost}px) scale(${1 - .22 * ghost})`;
    memo.style.opacity = 1 - .31 * ghost;
    for (const [index, item] of items.entries()) {
      const recover = ramp(time, 8.31 + index * .085, 8.65 + index * .085);
      const fade = forgetting * (1 - recover);
      const flash = recover * (1 - ramp(time, 8.95, 9.66));
      item.style.opacity = 1 - .78 * fade;
      item.style.filter = fade ? `blur(${3.8 * fade}px)` : 'none';
      item.style.color = `color-mix(in srgb, var(--lime) ${flash * 100}%, var(--text))`;
    }
    location.style.opacity = lerp(.47, 1, map);
    radius.style.borderColor =
      `color-mix(in srgb, #c8f25a52, var(--lime) ${ramp(time, 5.99, 6.57) * (1 - reset) * 66}%)`;
    walker.style.opacity = walkIn * (1 - reset);
    walker.style.visibility = walkIn > 0 && reset < 1 ? 'visible' : 'hidden';
    walker.style.transform = `translate(${walkerX - 22}px, ${walkerY - 22}px)`;
    notification.style.opacity = notice;
    notification.style.visibility = notice > 0 ? 'visible' : 'hidden';
    notification.style.transform = `translateY(${(1 - notice) * -26}px)`;
    for (const [index, pulse] of pulses.entries()) {
      const start = 5.99 + index * .14;
      const wave = progress(time, start, start + .54);
      pulse.style.opacity = time < start ? 0 : (1 - wave) ** 1.5;
      pulse.style.transform = `scale(${.94 + .85 * wave})`;
    }

    // Invisible layers cannot change the picture during the opening and ending holds.
    return time <= 1.65 ? 'opening' : time;
  };
})();
