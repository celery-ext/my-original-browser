function applyMenuModeRadios(menuDisplayMode) {
  document.querySelectorAll('input[name="menuDisplayMode"]').forEach((input) => {
    input.checked = input.value === menuDisplayMode;
  });
}

function applyTabPositionUi(tabBarPosition) {
  document.querySelectorAll('[data-tab-position]').forEach((button) => {
    const pos = button.getAttribute('data-tab-position');
    const isImplemented = pos === 'top';
    button.disabled = !isImplemented;
    button.classList.toggle('is-active', pos === tabBarPosition);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  if (!window.settingsApi) {
    return;
  }

  const initial = await window.settingsApi.get();
  applyMenuModeRadios(initial.menuDisplayMode);
  applyTabPositionUi(initial.tabBarPosition);

  document.querySelectorAll('input[name="menuDisplayMode"]').forEach((input) => {
    input.addEventListener('change', async (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) {
        return;
      }
      await window.settingsApi.set({ menuDisplayMode: target.value });
    });
  });

  document.querySelectorAll('[data-tab-position]').forEach((button) => {
    button.addEventListener('click', async () => {
      const pos = button.getAttribute('data-tab-position');
      if (!pos || pos !== 'top') {
        return;
      }
      await window.settingsApi.set({ tabBarPosition: pos });
      applyTabPositionUi(pos);
    });
  });

  window.settingsApi.onChanged((next) => {
    applyMenuModeRadios(next.menuDisplayMode);
    applyTabPositionUi(next.tabBarPosition);
  });
});
